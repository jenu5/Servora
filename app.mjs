import {randomBytes,randomUUID,createHash,scryptSync,timingSafeEqual} from 'node:crypto';
import worker from './crm.mjs';
import {database} from './database.mjs';
import schema from './schema.json' with {type:'json'};

class InputError extends Error {}
const secret=()=>randomBytes(32).toString('hex');
const digest=s=>createHash('sha256').update(s).digest('hex');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=s=>String(s??'').trim();
function check(test,message){if(!test)throw new InputError(message);}
function encodePassword(password,salt=randomBytes(16).toString('hex')){
  check(typeof password==='string'&&password.length>=12&&password.length<=256,'Bitte ein Passwort mit 12 bis 256 Zeichen wählen.');
  return salt+':'+scryptSync(password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024}).toString('hex');
}
function matches(password,stored){
  if(typeof password!=='string'||password.length<12||password.length>256)return false;
  return timingSafeEqual(Buffer.from(encodePassword(password,stored.split(':')[0])),Buffer.from(stored));
}
function page(title,body,status=200){
  return new Response('<!doctype html><html lang="de-CH"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' · SERVORA</title><style>*{box-sizing:border-box}body{margin:0;background:#f6f4ef;color:#222;font:16px/1.5 system-ui}main{width:min(100%,650px);margin:auto;padding:32px 18px}img{width:154px;border-radius:6px}section,form{padding:20px;background:white;border-radius:10px;margin:12px 0}section form{padding:0}h1{font-size:1.65rem}label,input,select{display:block;width:100%}input,select,button{font:inherit;padding:10px;border:1px solid #888;border-radius:6px}label{margin:12px 0}button{background:#b24418;color:white;border:0;cursor:pointer}a{color:#8e3614}code{overflow-wrap:anywhere;font-size:1.15em}</style><main><img src="/servora-logo.jpg" alt="SERVORA by PKS"><h1>'+esc(title)+'</h1>'+body+'</main></html>',{status,headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff','Content-Security-Policy':"frame-ancestors 'none'; form-action 'self'; base-uri 'none'"}});
}
const field=(label,name,type='text',value='',attr='')=>'<label>'+esc(label)+'<input required type="'+type+'" name="'+name+'" value="'+esc(value)+'" '+attr+'></label>';
const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
const form=(action,fields,button)=>'<form method="post" action="'+action+'">'+fields+'<button>'+esc(button)+'</button></form>';
const pass=(label,name,auto)=>field(label,name,'password','',`maxlength="256" autocomplete="${auto}"`);
const username=v=>field('Benutzername','username','text',v,'maxlength="120" autocomplete="username" autocapitalize="none" spellcheck="false"');
const redirect=(path,cookie)=>new Response(null,{status:303,headers:{Location:path,'Cache-Control':'no-store',...(cookie?{'Set-Cookie':cookie}:{})}});
const cookie=(t,age)=>'__Host-servora='+t+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age;
const roles=['Technik','Disposition','Administrator'];
const dummy=encodePassword(secret());

export function createHostedApp(client, config={}) {
  const db=database(client);
  const atomic=db.atomic;
  const env={DB:db,settingsMfaAvailable:/^[a-f0-9]{64}$/i.test(config.SERVORA_MFA_KEY||'')};
  for(const key of ['BEXIO_API_TOKEN','GOOGLE_MAPS_BROWSER_KEY','GOOGLE_PLACES_API_KEY',
      'M365_CLIENT_ID','M365_CLIENT_SECRET','M365_TENANT_ID','PKS_MAIL_SENDER',
      'SERVORA_AI_KEY','SERVORA_AI_MODEL','SERVORA_OVERPASS_URL',
      'TWILIO_ACCOUNT_SID','TWILIO_API_KEY_SECRET','TWILIO_API_KEY_SID','TWILIO_MESSAGING_SERVICE_SID']) {
    if(config[key]) env[key]=config[key];
  }
  const pilotLogin=clean(config.SERVORA_MFA_PILOT).toLowerCase();
  async function requiresMfa(login){
    if(config.SERVORA_REQUIRE_MFA==='true'||login.toLowerCase()===pilotLogin)return true;
    try{
      const rule=await db.prepare("SELECT values_json FROM servora_program_settings WHERE area='zugang' ORDER BY id DESC LIMIT 1").get();
      return rule?JSON.parse(rule.values_json).allMfa===true:false;
    }catch(error){
      if(/no such table: (?:main\.)?servora_program_settings/i.test(error.message))return false;
      throw error;
    }
  }
  const factorProof=raw=>digest('servora/mfa/session/'+raw);
  const verifiedFactor=db.prepare(`SELECT 1 FROM mfa_sessions s JOIN mfa_accounts a
    ON a.user_id=s.user_id AND a.recovery=s.factor_id
    WHERE s.token_hash=? AND s.user_id=? AND s.expires>?`);

  async function challenge(request,user,raw) {
    const url=new URL(request.url);
    // Password sessions issued before the pilot must authenticate again before enrollment.
    if(!raw.startsWith('m1.'))return redirect('/login',cookie('',0));
    if(!/^[a-f0-9]{64}$/i.test(config.SERVORA_MFA_KEY||'')){
      return page('Zwei-Faktor-Anmeldung','<p>Die Administration muss den MFA-Schlüssel in Vercel prüfen.</p>',503);
    }
    const home=user.role==='Technik'?'/technik':'/buero';
    const proof=factorProof(raw);
    if(await verifiedFactor.get(proof,user.member,Math.floor(Date.now()/1000))){
      return url.pathname==='/zweifaktor'?redirect(user.must_change?'/passwort':home):null;
    }
    if(url.pathname!=='/zweifaktor'){
      return url.pathname.startsWith('/api/')?Response.json({error:'Zwei-Faktor-Anmeldung erforderlich.'},{status:401,headers:{'Cache-Control':'no-store'}}):redirect('/zweifaktor');
    }
    url.search='';url.searchParams.set('next',home);
    const headers=new Headers();
    for(const name of ['content-type','origin']){
      if(request.headers.has(name))headers.set(name,request.headers.get(name));
    }
    headers.set('oai-authenticated-user-id',user.member);
    headers.set('oai-authenticated-user-email',user.email);
    const factorRequest=new Request(url,{method:request.method,headers,
      ...(request.method==='POST'?{body:await request.arrayBuffer()}:{})});
    const result=await worker.fetch(factorRequest,{...env,SERVORA_REQUIRE_MFA:'true',SERVORA_MFA_KEY:config.SERVORA_MFA_KEY});
    // Bind the worker's one-time proof to this password session, including recovery.
    const factorCookie=result.headers.get('set-cookie');
    if(factorCookie){
      const token=/^__Host-servora-mfa=([a-f0-9]{64});/.exec(factorCookie)?.[1];
      if(!token)throw new Error('Unexpected MFA response');
      const bound=await db.prepare('UPDATE OR IGNORE mfa_sessions SET token_hash=? WHERE token_hash=? AND user_id=?').run(proof,digest(token),user.member);
      if(!bound.meta.changes&&!await verifiedFactor.get(proof,user.member,Math.floor(Date.now()/1000)))throw new Error('MFA session unavailable');
      result.headers.delete('set-cookie');
    }
    result.headers.set('Referrer-Policy','same-origin');
    result.headers.set('Cache-Control','private, no-store');
    result.headers.set('Content-Security-Policy',"frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
    return result;
  }
  const selectMember=db.prepare('SELECT * FROM access_requests WHERE lower(email)=?');
  let ready=false;
  async function isReady() {
    if(!ready) ready=Boolean(await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='servora_web_v132'").get());
    return ready;
  }
  async function setup(request) {
    if(await isReady())return redirect('/login');
    const key=config.SERVORA_SETUP_KEY;
    if(!key || key.length<32)return page('Einrichtung ausstehend','<p>In Vercel einen SERVORA_SETUP_KEY mit mindestens 32 zufälligen Zeichen hinterlegen und erneut deployen.</p>',503);
    if(request.method==='GET')return page('SERVORA einrichten',form('/einrichten',
      pass('Einrichtungsschlüssel aus Vercel','token','off')+
      field('Dein Name','name')+field('Deine E-Mail','email','email')+
      username('jenusan')+pass('Neues Admin-Passwort (mindestens 12 Zeichen)','password','new-password')+
      pass('Passwort wiederholen','confirm','new-password'),'Testdatenbank einrichten'));
    const data=new URLSearchParams(await request.text());
    check(timingSafeEqual(Buffer.from(digest(data.get('token')||'')),Buffer.from(digest(key))),'Einrichtungsschlüssel prüfen.');
    const email=clean(data.get('email')).toLowerCase(), name=clean(data.get('name'));
    const login=clean(data.get('username')).toLowerCase(),member=randomUUID();
    nameOK(login);
    check(name.length>0 && name.length<=160 && email.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Name und E-Mail prüfen.');
    check(data.get('password')===data.get('confirm'),'Die Passwörter stimmen nicht überein.');
    const hashed=encodePassword(data.get('password'));
    const occupied=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB 'libsql_*' AND name NOT GLOB 'turso_*' AND name NOT GLOB '_litestream_*' LIMIT 1").get();
    check(!occupied,'Diese Datenbank enthält bereits Tabellen. Bitte eine leere SERVORA-Datenbank verwenden.');
    // A single write batch rolls back the schema and account together on failure.
    await client.batch([
      'CREATE TABLE servora_web_v132 (version INTEGER PRIMARY KEY)',
      ...schema,
      'CREATE TABLE servora_passwords(member TEXT PRIMARY KEY REFERENCES access_requests(user_id), username TEXT NOT NULL COLLATE NOCASE UNIQUE, password TEXT NOT NULL, must_change INTEGER NOT NULL)',
      'CREATE TABLE servora_sessions(hash TEXT PRIMARY KEY, member TEXT REFERENCES servora_passwords(member), expires INTEGER NOT NULL)',
      'CREATE TABLE servora_login_attempts(login TEXT PRIMARY KEY, since INTEGER NOT NULL, attempts INTEGER NOT NULL)',
      {sql:"INSERT INTO access_requests (user_id,email,name,status,role,staff_id,created,updated) VALUES(?,?,?,'approved','Administrator',NULL,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING",args:[member,email,name]},
      {sql:"INSERT INTO servora_passwords SELECT user_id,?,?,0 FROM access_requests WHERE lower(email)=? AND status='approved' AND role='Administrator'",args:[login,hashed,email]},
      'CREATE TABLE servora_setup_check(ok INTEGER NOT NULL CHECK(ok=1))',
      'INSERT INTO servora_setup_check SELECT count(*) FROM servora_passwords',
      'DROP TABLE servora_setup_check',
      'INSERT INTO servora_web_v132 VALUES(132)'
    ],'write');
    ready=true;
    return redirect('/login');
  }
  const selectLogin=db.prepare('SELECT p.*,a.name,a.email,a.role,a.status,a.staff_id FROM servora_passwords p JOIN access_requests a ON a.user_id=p.member WHERE username=?');

  function nameOK(s){check(/^[a-z0-9][a-z0-9._@+-]{1,119}$/i.test(s),'Der Benutzername braucht mindestens zwei Zeichen. Erlaubt sind Buchstaben, Ziffern und . _ @ + -');}
  async function activate(member,login,password,change){
    nameOK(login);check(!await selectLogin.get(login),'Der Benutzername wird bereits verwendet.');
    await db.prepare('INSERT INTO servora_passwords VALUES(?,?,?,?)').run(member,login,encodePassword(password),change);
  }
  async function adminPage(){
    const members=await db.prepare('SELECT a.*,p.username FROM access_requests a LEFT JOIN servora_passwords p ON p.member=a.user_id ORDER BY a.name').all();
    const staff=await db.prepare("SELECT id,name FROM staff WHERE role='Technik' ORDER BY name").all();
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
  async function assigned(data){
    const role=data.get('role'),staff=role==='Technik'?data.get('staff'):null;
    check(roles.includes(role),'Ungültige Rolle.');
    if(role==='Technik')check(staff&&await db.prepare("SELECT 1 FROM staff WHERE id=? AND role='Technik'").get(staff),'Bitte den Techniker auswählen.');
    return {role,staff};
  }
  async function handle(request){
    const url=new URL(request.url),path=url.pathname,post=request.method==='POST';
    if(post&&request.headers.get('origin')!==url.origin)return new Response('Unzulässiger Ursprung',{status:403});
    if(!['POST','GET','HEAD'].includes(request.method))return new Response(null,{status:405});
    if(!post&&['/servora-logo.jpg','/servora-192.png','/servora-512.png','/manifest.webmanifest'].includes(path))return worker.fetch(request,env);
    if(path==='/einrichten'){
      if(request.method==='HEAD')return new Response(null,{status:405});
      try{return await setup(request);}catch(error){if(error instanceof InputError)return page('Einrichtung prüfen','<p>'+esc(error.message)+'</p><a href="/einrichten">Zur Einrichtung</a>',400);throw error;}
    }
    if(!await isReady())return redirect('/einrichten');
    const raw=(request.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-servora=((?:m1\.)?[a-f0-9]{64})(?:;|$)/)?.[1];
    const user=raw?await db.prepare(`SELECT p.*,a.role,a.name,a.email FROM servora_sessions s JOIN servora_passwords p ON s.member=p.member JOIN access_requests a ON a.user_id=p.member WHERE s.hash=? AND s.expires>? AND a.status='approved'`).get(digest(raw),Date.now()):null;
    try{
      const controls=['/login','/access','/passwort'];
      const data=post&&controls.includes(path)?new URLSearchParams(await request.text()):new URLSearchParams();
      const pw=data.get('password');
      if(path==='/login'){
        if(!post)return page('Bei SERVORA anmelden',form(path,username('')+pass('Passwort','password','current-password'),'Anmelden')+'<p>Deinen Benutzernamen und dein erstes Passwort erhältst du von der PKS-Administration.</p>');
        const login=clean(data.get('username')).toLowerCase();
        if(login.length>120)return page('Anmeldung prüfen','<p>Benutzername zu lang.</p>',400);
        const now=Date.now();
        await db.prepare('DELETE FROM servora_login_attempts WHERE since<?').run(now-900000);
        const bucket=await db.prepare('INSERT INTO servora_login_attempts VALUES(?,?,1) ON CONFLICT(login) DO UPDATE SET attempts=attempts+1 RETURNING attempts').get(login,now);
        if(bucket.attempts>8)return page('Bitte später versuchen','<p>Bitte in 15 Minuten erneut anmelden.</p>',429);
        const u=await selectLogin.get(login);
        if(!matches(pw,u?.password||dummy)||u?.status!=='approved')return page('Anmeldung fehlgeschlagen','<p>Benutzername, Passwort oder Freigabe prüfen.</p><a href="/login">Erneut versuchen</a>',401);
        await db.prepare('DELETE FROM servora_login_attempts WHERE login=?').run(login);const t=(await requiresMfa(u.username)?'m1.':'')+secret();
        await atomic(async()=>{await db.prepare('DELETE FROM servora_sessions WHERE expires<=? OR hash=?').run(Date.now(),digest(raw||''));const saved=await db.prepare('INSERT INTO servora_sessions SELECT ?,member,? FROM servora_passwords WHERE member=? AND password=?').run(digest(t),Date.now()+28800000,u.member,u.password);check(saved.meta.changes===1,'Bitte erneut anmelden.');});
        return redirect(u.must_change?'/passwort':u.role==='Technik'?'/technik':'/buero',cookie(t,28800));
      }
      if(!user)return path.startsWith('/api/')?Response.json({error:'Anmeldung erforderlich.'},{status:401}):redirect('/login');
      if(path==='/zweifaktor/abmelden'||path==='/logout'){
        await db.prepare('DELETE FROM servora_sessions WHERE hash=?').run(digest(raw));return redirect('/login',cookie('',0));
      }
      if(await requiresMfa(user.username)){
        const result=await challenge(request,user,raw);
        if(result)return result;
      }
      if(path==='/passwort'){
        if(!post)return page('Eigenes Passwort festlegen',form(path,pass('Bisheriges Passwort oder Startpasswort','current','current-password')+pass('Neues Passwort (mindestens 12 Zeichen)','password','new-password')+pass('Neues Passwort wiederholen','confirm','new-password'),'Speichern und neu anmelden'));
        check(matches(data.get('current'),user.password)&&pw===data.get('confirm')&&pw!==data.get('current'),'Bisheriges Passwort und die beiden Eingaben für das neue Passwort prüfen.');
        await atomic(async()=>{await db.prepare('UPDATE servora_passwords SET password=?,must_change=0 WHERE member=?').run(encodePassword(pw),user.member);await db.prepare('DELETE FROM servora_sessions WHERE member=?').run(user.member);});
        return redirect('/login',cookie('',0));
      }
      if(user.must_change)return path.startsWith('/api/')?Response.json({error:'Bitte zuerst das Startpasswort ändern.'},{status:403}):redirect('/passwort');
      if(path==='/access'){
        if(user.role!=='Administrator')return page('Mein Konto','<p>'+esc(user.name)+'</p><a href="/passwort">Passwort ändern</a>',post?403:200);
        if(!post)return adminPage();
        const action=data.get('action'),start=secret().slice(0,24);
        let login=clean(data.get('username')).toLowerCase();
        await atomic(async()=>{
          if(action==='create'){
            const {role,staff}=await assigned(data),email=clean(data.get('email')).toLowerCase(),name=clean(data.get('name')),member=randomUUID();
            check(name&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!await selectMember.get(email),'Name und E-Mail prüfen. Vorhandene Personen oben auswählen.');
            await db.prepare("INSERT INTO access_requests VALUES(?,?,?,'approved',?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)").run(member,email,name,role,staff);
            await activate(member,login,start,1);return;
          }
          const member=data.get('member'),m=await db.prepare('SELECT * FROM access_requests WHERE user_id=?').get(member);
          check(m&&m.user_id!==user.member,'Für das eigene Konto bitte «Eigenes Passwort ändern» wählen.');
          if(action==='update'){
            const {role,staff}=await assigned(data),status=data.get('status');check(['approved','blocked'].includes(status),'Ungültiger Status.');
            await db.prepare('UPDATE access_requests SET role=?,staff_id=?,status=?,updated=CURRENT_TIMESTAMP WHERE user_id=?').run(role,staff,status,member);
          }else{
            check(m.status==='approved','Bitte den Zugang zuerst freigeben.');
            if(action==='activate')await activate(member,login,start,1);
            else {check(action==='reset','Unbekannte Aktion.');const old=await db.prepare('SELECT username FROM servora_passwords WHERE member=?').get(member);check(old,'Bitte zuerst den Zugang einrichten.');login=old.username;await db.prepare('UPDATE servora_passwords SET password=?,must_change=1 WHERE member=?').run(encodePassword(start),member);}
          }
          await db.prepare('DELETE FROM servora_sessions WHERE member=?').run(member);
        });
        return action==='update'?redirect('/access'):page('Startpasswort erstellt','<section><p>Benutzername <strong>'+esc(login)+'</strong></p><p>Persönliches Startpasswort <code>'+start+'</code></p><p>Gib es nur dieser Person. Bei der ersten Anmeldung legt sie ihr eigenes Passwort fest.</p></section><a href="/access">Zur Benutzerverwaltung</a>');
      }
      if(path==='/buero'&&user.role==='Technik'||path==='/'&&user.role==='Technik')return redirect('/technik');
      const headers=new Headers(request.headers);
      for(const k of [...headers.keys()])if(k.startsWith('oai-')||k==='cookie')headers.delete(k);
      headers.set('oai-authenticated-user-id',user.member);headers.set('oai-authenticated-user-email',user.email);
      return await worker.fetch(new Request(request.url,{method:request.method,headers,...(post?{body:await request.arrayBuffer()}:{})}),env);
    }catch(error){
      if(error instanceof InputError)return page('Eingabe prüfen','<p>'+esc(error.message)+'</p><a href="/">Zurück</a>',400);
      if(String(error.code||'').startsWith('SQLITE_CONSTRAINT'))return page('Eingabe prüfen','<p>Diese Eingabe kollidiert mit bestehenden Daten.</p><a href="/">Zurück</a>',409);
      throw error;
    }
  }
  return handle;
}
