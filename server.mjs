import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, createHash, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import worker from './dist/server/index.js';

const root=dirname(fileURLToPath(import.meta.url));
const origin='http://127.0.0.1:17831';
const secret=()=>randomBytes(32).toString('hex');
const digest=s=>createHash('sha256').update(s).digest('hex');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=s=>String(s??'').trim();
function check(test,message){if(!test)throw new Error(message);}
function encodePassword(password,salt=randomBytes(16).toString('hex')){
  check(typeof password==='string'&&password.length>=12&&password.length<=256,'Bitte ein Passwort mit 12 bis 256 Zeichen wählen.');
  return salt+':'+scryptSync(password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024}).toString('hex');
}
function matches(password,stored){
  if(typeof password!=='string'||password.length<12||password.length>256)return false;
  return timingSafeEqual(Buffer.from(encodePassword(password,stored.split(':')[0])),Buffer.from(stored));
}
function page(title,body,status=200){
  return new Response('<!doctype html><html lang="de-CH"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' · SERVORA</title><style>*{box-sizing:border-box}body{margin:0;background:#f6f4ef;color:#222;font:16px/1.5 system-ui}main{width:min(100%,650px);margin:auto;padding:32px 18px}img{width:154px;border-radius:6px}section,form{padding:20px;background:white;border-radius:10px;margin:12px 0}section form{padding:0}h1{font-size:1.65rem}label,input,select{display:block;width:100%}input,select,button{font:inherit;padding:10px;border:1px solid #888;border-radius:6px}label{margin:12px 0}button{background:#b24418;color:white;border:0;cursor:pointer}a{color:#8e3614}code{overflow-wrap:anywhere;font-size:1.15em}</style><main><img src="/servora-logo.jpg" alt="SERVORA by PKS"><h1>'+esc(title)+'</h1>'+body+'</main></html>',{status,headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"frame-ancestors 'none'; form-action 'self'; base-uri 'none'"}});
}
const field=(label,name,type='text',value='',attr='')=>'<label>'+esc(label)+'<input required type="'+type+'" name="'+name+'" value="'+esc(value)+'" '+attr+'></label>';
const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
const form=(action,fields,button)=>'<form method="post" action="'+action+'">'+fields+'<button>'+esc(button)+'</button></form>';
const pass=(label,name,auto)=>field(label,name,'password','',`maxlength="256" autocomplete="${auto}"`);
const username=v=>field('Benutzername','username','text',v,'maxlength="120" autocomplete="username" autocapitalize="none" spellcheck="false"');
const redirect=(path,cookie)=>new Response(null,{status:303,headers:{Location:path,'Cache-Control':'no-store',...(cookie?{'Set-Cookie':cookie}:{})}});
const cookie=(t,age)=>'servora_local='+t+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age;
const roles=['Technik','Disposition','Administrator'];
const dummy=encodePassword(secret());

export function createApp(dataDir,{recover=false}={}){
  mkdirSync(dataDir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(resolve(dataDir,'servora.sqlite'));
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS standalone_migrations(name TEXT PRIMARY KEY)');
  function atomic(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
  for(const f of readdirSync(resolve(root,'drizzle')).filter(n=>n.endsWith('.sql')).sort()){
    if(!db.prepare('SELECT 1 FROM standalone_migrations WHERE name=?').get(f))atomic(()=>{
      db.exec(readFileSync(resolve(root,'drizzle',f),'utf8'));db.prepare('INSERT INTO standalone_migrations VALUES(?)').run(f);
    });
  }
  db.exec(`CREATE TABLE IF NOT EXISTS servora_passwords(member TEXT PRIMARY KEY REFERENCES access_requests(user_id), username TEXT NOT NULL COLLATE NOCASE UNIQUE, password TEXT NOT NULL, must_change INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS servora_sessions(hash TEXT PRIMARY KEY,member TEXT REFERENCES servora_passwords(member),expires INTEGER NOT NULL);`);
  const selectMember=db.prepare('SELECT * FROM access_requests WHERE lower(email)=?');
  // Import only the account directory. A listing alone cannot authenticate a user.
  if(!db.prepare("SELECT 1 FROM standalone_migrations WHERE name='account-directory'").get())atomic(()=>{
    for(const item of JSON.parse(readFileSync(resolve(root,'mitarbeitende.json'),'utf8'))){
      const email=item.email.toLowerCase(),role=item.role;
      if(!roles.includes(role)||selectMember.get(email))continue;
      const staff=item.staff_id?db.prepare("SELECT id FROM staff WHERE (id=? OR name=?) AND role='Technik' ORDER BY id=? DESC LIMIT 1").get(item.staff_id,item.staff_name,item.staff_id):null;
      if(role==='Technik'&&!staff)continue;
      db.prepare("INSERT OR IGNORE INTO access_requests VALUES(?,?,?,'approved',?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)").run(randomUUID(),email,item.name,role,staff?.id??null);
    }
    db.prepare("INSERT INTO standalone_migrations VALUES('account-directory')").run();
  });
  const adapter={
    prepare(sql){
      const stmt=db.prepare(sql);
      return {bind(...v){
        const execute=()=>({meta:stmt.run(...v)});
        return {first:async()=>stmt.get(...v)||null,all:async()=>({results:stmt.all(...v)}),run:async()=>execute(),execute};
      }};
    },
    async batch(statements){return atomic(()=>statements.map(s=>s.execute()));}
  };
  const env = {DB:adapter};
  // Optional service configuration belongs to the computer running SERVORA.
  for (const key of [
    'BEXIO_API_TOKEN', 'GOOGLE_MAPS_BROWSER_KEY', 'GOOGLE_PLACES_API_KEY',
    'M365_CLIENT_ID', 'M365_CLIENT_SECRET', 'M365_TENANT_ID', 'PKS_MAIL_SENDER',
    'SERVORA_AI_KEY', 'SERVORA_AI_MODEL', 'SERVORA_OVERPASS_URL',
    'TWILIO_ACCOUNT_SID', 'TWILIO_API_KEY_SECRET', 'TWILIO_API_KEY_SID',
    'TWILIO_MESSAGING_SERVICE_SID'
  ]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const bootstrap=secret(),recovery=recover?secret():null;
  let recoveryUsed=false;
  const hasLogin=()=>!!db.prepare('SELECT 1 FROM servora_passwords LIMIT 1').get();
  const selectLogin=db.prepare('SELECT p.*,a.name,a.email,a.role,a.status,a.staff_id FROM servora_passwords p JOIN access_requests a ON a.user_id=p.member WHERE username=?');
  const attempts=new Map();
  function nameOK(s){check(/^[a-z0-9][a-z0-9._@+-]{1,119}$/i.test(s),'Der Benutzername braucht mindestens zwei Zeichen. Erlaubt sind Buchstaben, Ziffern und . _ @ + -');}
  function activate(member,login,password,change){
    nameOK(login);check(!selectLogin.get(login),'Der Benutzername wird bereits verwendet.');
    db.prepare('INSERT INTO servora_passwords VALUES(?,?,?,?)').run(member,login,encodePassword(password),change);
  }
  function adminPage(){
    const members=db.prepare('SELECT a.*,p.username FROM access_requests a LEFT JOIN servora_passwords p ON p.member=a.user_id ORDER BY a.name').all();
    const staff=db.prepare("SELECT id,name FROM staff WHERE role='Technik' ORDER BY name").all();
    const roleOptions=r=>roles.map(x=>'<option '+(x===r?'selected':'')+'>'+x+'</option>').join('');
    const teamOptions=id=>'<option value="">Auswählen</option>'+staff.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===id?'selected':'')+'>'+esc(s.name)+'</option>').join('');
    const assignments=(r,id)=>'<label>Rolle<select name="role">'+roleOptions(r)+'</select></label><label>Mitarbeiter bei Rolle Technik<select name="staff">'+teamOptions(id)+'</select></label>';
    return page('Benutzerverwaltung','<p><a href="/">Zum CRM</a> · <a href="/passwort">Eigenes Passwort ändern</a></p>'+members.map(m=>{
      const id=hidden('member',m.user_id);
      return '<section><h2>'+esc(m.name)+'</h2><p>'+esc(m.email)+' · '+esc(m.role)+' · '+(m.status==='blocked'?'Gesperrt':m.username?'Benutzername: '+esc(m.username):'Passwortzugang ausstehend')+'</p>'+
        (m.username?'':form('/access',hidden('action','activate')+id+username(m.email.split('@')[0]),'Startpasswort erstellen'))+
        (m.username?form('/access',hidden('action','reset')+id,'Neues Startpasswort erstellen'):'')+
        form('/access',hidden('action','update')+id+assignments(m.role,m.staff_id)+'<label>Status<select name="status"><option value="approved">Freigegeben</option><option value="blocked" '+(m.status==='blocked'?'selected':'')+'>Gesperrt</option></select></label>','Rolle und Freigabe speichern')+'</section>';
    }).join('')+'<h2>Benutzer hinzufügen</h2>'+form('/access',hidden('action','create')+field('Name','name')+field('E-Mail','email','email')+username('')+assignments('Technik',''),'Zugang erstellen'));
  }
  function assigned(data){
    const role=data.get('role'),staff=role==='Technik'?data.get('staff'):null;
    check(roles.includes(role),'Ungültige Rolle.');
    if(role==='Technik')check(staff&&db.prepare("SELECT 1 FROM staff WHERE id=? AND role='Technik'").get(staff),'Bitte den Techniker auswählen.');
    return {role,staff};
  }
  async function handle(request){
    const url=new URL(request.url),path=url.pathname,post=request.method==='POST';
    if(url.origin!==origin||post&&request.headers.get('origin')!==origin)return new Response('Unzulässiger Ursprung',{status:403});
    if(!['POST','GET'].includes(request.method))return new Response(null,{status:405});
    if(!post&&['/servora-logo.jpg','/servora-192.png','/servora-512.png','/manifest.webmanifest'].includes(path))return worker.fetch(request,env);
    const raw=(request.headers.get('cookie')||'').match(/(?:^|;\s*)servora_local=([a-f0-9]{64})(?:;|$)/)?.[1];
    const user=raw?db.prepare(`SELECT p.*,a.role,a.name,a.email FROM servora_sessions s JOIN servora_passwords p ON s.member=p.member JOIN access_requests a ON a.user_id=p.member WHERE s.hash=? AND s.expires>? AND a.status='approved'`).get(digest(raw),Date.now()):null;
    try{
      const controls=['/einrichten','/wiederherstellen','/login','/access','/passwort'];
      const data=post&&controls.includes(path)?new URLSearchParams(await request.text()):new URLSearchParams();
      const pw=data.get('password');
      if(path==='/einrichten'||path==='/wiederherstellen'){
        const first=path==='/einrichten',token=post?data.get('token'):url.searchParams.get('token');
        check(first?!hasLogin()&&token===bootstrap:!!recovery&&!recoveryUsed&&token===recovery,'Öffne den persönlichen Einrichtungslink aus dem lokalen Startfenster.');
        if(post){
          const email=clean(data.get('email')).toLowerCase(),m=selectMember.get(email);
          check(pw===data.get('confirm'),'Die Passwörter stimmen nicht überein.');
          check(m?.role==='Administrator'&&m.status==='approved','Wähle die Adresse eines vorbereiteten Administratorkontos.');
          if(first)activate(m.user_id,clean(data.get('username')).toLowerCase(),pw,0);
          else {check(db.prepare('SELECT 1 FROM servora_passwords WHERE member=?').get(m.user_id),'Für dieses Konto ist kein Passwort eingerichtet.');atomic(()=>{db.prepare('UPDATE servora_passwords SET password=?,must_change=0 WHERE member=?').run(encodePassword(pw),m.user_id);db.prepare('DELETE FROM servora_sessions WHERE member=?').run(m.user_id);});recoveryUsed=true;}
          return redirect('/login');
        }
        return page(first?'Administratorkonto einrichten':'Admin-Passwort zurücksetzen',form(path,hidden('token',token)+field('E-Mail des Administrators','email','email','jenu5@icloud.com')+(first?username('jenusan'):'')+pass('Eigenes Passwort (mindestens 12 Zeichen)','password','new-password')+pass('Passwort wiederholen','confirm','new-password'),'Passwort speichern'));
      }
      if(path==='/login'){
        if(!post)return page('Bei SERVORA anmelden',form(path,username('')+pass('Passwort','password','current-password'),'Anmelden')+'<p>Deinen Benutzernamen und dein erstes Passwort erhältst du von der PKS-Administration.</p>');
        const login=clean(data.get('username')).toLowerCase();
        const cut=Date.now()-900000;
        for(const [k,v] of attempts)if(v.since<cut)attempts.delete(k);
        const bucket=attempts.get(login)||{since:Date.now(),n:0}; if(bucket.n>=8)return page('Bitte später versuchen','<p>Bitte in 15 Minuten erneut anmelden.</p>',429);
        attempts.set(login,{...bucket,n:bucket.n+1});
        const u=selectLogin.get(login);
        if(!matches(pw,u?.password||dummy)||u?.status!=='approved')return page('Anmeldung fehlgeschlagen','<p>Benutzername, Passwort oder Freigabe prüfen.</p><a href="/login">Erneut versuchen</a>',401);
        attempts.delete(login);const t=secret();
        atomic(()=>{db.prepare('DELETE FROM servora_sessions WHERE expires<=? OR hash=?').run(Date.now(),digest(raw||''));db.prepare('INSERT INTO servora_sessions VALUES(?,?,?)').run(digest(t),u.member,Date.now()+28800000);});
        return redirect(u.must_change?'/passwort':u.role==='Technik'?'/technik':'/buero',cookie(t,28800));
      }
      if(!user)return path.startsWith('/api/')?Response.json({error:'Anmeldung erforderlich.'},{status:401}):redirect('/login');
      if(path==='/zweifaktor/abmelden'||path==='/logout'){
        db.prepare('DELETE FROM servora_sessions WHERE hash=?').run(digest(raw));return redirect('/login',cookie('',0));
      }
      if(path==='/passwort'){
        if(!post)return page('Eigenes Passwort festlegen',form(path,pass('Bisheriges Passwort oder Startpasswort','current','current-password')+pass('Neues Passwort (mindestens 12 Zeichen)','password','new-password')+pass('Neues Passwort wiederholen','confirm','new-password'),'Speichern und neu anmelden'));
        check(matches(data.get('current'),user.password)&&pw===data.get('confirm')&&pw!==data.get('current'),'Bisheriges Passwort und die beiden Eingaben für das neue Passwort prüfen.');
        atomic(()=>{db.prepare('UPDATE servora_passwords SET password=?,must_change=0 WHERE member=?').run(encodePassword(pw),user.member);db.prepare('DELETE FROM servora_sessions WHERE member=?').run(user.member);});
        return redirect('/login',cookie('',0));
      }
      if(user.must_change)return path.startsWith('/api/')?Response.json({error:'Bitte zuerst das Startpasswort ändern.'},{status:403}):redirect('/passwort');
      if(path==='/access'){
        if(user.role!=='Administrator')return page('Mein Konto','<p>'+esc(user.name)+'</p><a href="/passwort">Passwort ändern</a>',post?403:200);
        if(!post)return adminPage();
        const action=data.get('action'),start=secret().slice(0,24);
        let login=clean(data.get('username')).toLowerCase();
        atomic(()=>{
          if(action==='create'){
            const {role,staff}=assigned(data),email=clean(data.get('email')).toLowerCase(),name=clean(data.get('name')),member=randomUUID();
            check(name&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!selectMember.get(email),'Name und E-Mail prüfen. Vorhandene Personen oben auswählen.');
            db.prepare("INSERT INTO access_requests VALUES(?,?,?,'approved',?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)").run(member,email,name,role,staff);
            activate(member,login,start,1);return;
          }
          const member=data.get('member'),m=db.prepare('SELECT * FROM access_requests WHERE user_id=?').get(member);
          check(m&&m.user_id!==user.member,'Für das eigene Konto bitte «Eigenes Passwort ändern» wählen.');
          if(action==='update'){
            const {role,staff}=assigned(data),status=data.get('status');check(['approved','blocked'].includes(status),'Ungültiger Status.');
            db.prepare('UPDATE access_requests SET role=?,staff_id=?,status=?,updated=CURRENT_TIMESTAMP WHERE user_id=?').run(role,staff,status,member);
          }else{
            check(m.status==='approved','Bitte den Zugang zuerst freigeben.');
            if(action==='activate')activate(member,login,start,1);
            else {check(action==='reset','Unbekannte Aktion.');const old=db.prepare('SELECT username FROM servora_passwords WHERE member=?').get(member);check(old,'Bitte zuerst den Zugang einrichten.');login=old.username;db.prepare('UPDATE servora_passwords SET password=?,must_change=1 WHERE member=?').run(encodePassword(start),member);}
          }
          db.prepare('DELETE FROM servora_sessions WHERE member=?').run(member);
        });
        return action==='update'?redirect('/access'):page('Startpasswort erstellt','<section><p>Benutzername <strong>'+esc(login)+'</strong></p><p>Persönliches Startpasswort <code>'+start+'</code></p><p>Gib es nur dieser Person. Bei der ersten Anmeldung legt sie ihr eigenes Passwort fest.</p></section><a href="/access">Zur Benutzerverwaltung</a>');
      }
      if(path==='/buero'&&user.role==='Technik'||path==='/'&&user.role==='Technik')return redirect('/technik');
      const headers=new Headers(request.headers);
      for(const k of [...headers.keys()])if(k.startsWith('oai-')||k==='cookie')headers.delete(k);
      headers.set('oai-authenticated-user-id',user.member);headers.set('oai-authenticated-user-email',user.email);
      return await worker.fetch(new Request(request.url,{method:request.method,headers,...(post?{body:await request.arrayBuffer()}:{})}),env);
    }catch(e){const msg=/UNIQUE/.test(e.message)?'Diese Zuordnung ist bereits vergeben.':e.code?.startsWith('ERR_SQLITE')?'Speichern fehlgeschlagen. Bitte Eingaben prüfen.':e.message;return page('Eingabe prüfen','<p>'+esc(msg)+'</p><a href="/">Zur Startseite</a>',400);}
  }
  return {handle,startupPath:!hasLogin()?'/einrichten?token='+bootstrap:recover?'/wiederherstellen?token='+recovery:'/login',close:()=>db.close()};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const dataDir=process.env.SERVORA_LOCAL_DATA||resolve(process.env.LOCALAPPDATA||root,'SERVORA-Passwort-CRM');
  const app=createApp(dataDir,{recover:process.argv.includes('--recover')});
  const server=http.createServer(async(req,res)=>{
    try{
      if(req.headers.host!=='127.0.0.1:17831'){res.writeHead(403);res.end();return;}
      let size=0;const chunks=[];for await(const b of req){size+=b.length;if(size>2000000){res.writeHead(413);res.end();return;}chunks.push(b);}
      const r=await app.handle(new Request(origin+req.url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}));
      res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
    }catch{res.writeHead(500);res.end('Lokaler Serverfehler.');}
  });
  server.on('error',()=>{console.error('Start fehlgeschlagen. Ist SERVORA schon auf Port 17831 geöffnet?');app.close();process.exitCode=1;});
  server.listen(17831,'127.0.0.1',()=>{const url=origin+app.startupPath;console.log('SERVORA · Dieses Fenster geöffnet lassen.\n'+url);if(process.platform==='win32')spawn('rundll32',['url.dll,FileProtocolHandler',url],{detached:true,stdio:'ignore'}).unref();});
}
