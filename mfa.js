const mfaAlphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const mfaBytes=n=>crypto.getRandomValues(new Uint8Array(n));
const mfaHex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const mfaHash=async text=>mfaHex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));
function mfaBase32(bytes){
  let out='',bits=0,acc=0;
  for(const b of bytes){acc=(acc<<8)|b;bits+=8;while(bits>=5){bits-=5;out+=mfaAlphabet[(acc>>bits)&31];}}
  return out;
}
async function mfaCrypt(keyHex,user,value,encrypt){
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(keyHex.match(/../g),h=>parseInt(h,16)),'AES-GCM',false,['encrypt','decrypt']);
  const aad=new TextEncoder().encode(user);
  if(encrypt){
    const iv=mfaBytes(12),encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,new TextEncoder().encode(value));
    return btoa(String.fromCharCode(...iv,...new Uint8Array(encrypted)));
  }
  const raw=Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.slice(0,12),additionalData:aad},key,raw.slice(12)));
}
async function mfaCode(seed,step){
  const binary=Array.from(seed,ch=>mfaAlphabet.indexOf(ch).toString(2).padStart(5,'0')).join('');
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(binary.match(/.{8}/g),b=>parseInt(b,2)),{name:'HMAC',hash:'SHA-1'},false,['sign']);
  const counter=new ArrayBuffer(8);new DataView(counter).setBigUint64(0,BigInt(step));
  const sig=new Uint8Array(await crypto.subtle.sign('HMAC',key,counter));
  const val=new DataView(sig.buffer).getUint32(sig[19]&15)&0x7fffffff;
  return String(val%1000000).padStart(6,'0');
}
const mfaCookieName='__Host-servora-mfa';
const mfaCookie=(name,token,age)=>name+'='+token+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax';
function mfaToken(request,name){return (request.headers.get('cookie')||'').split(/;\s*/).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';}
function mfaPage(title,body,status=200){
  return new Response('<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' · SERVORA</title><style>*{box-sizing:border-box}body{background:#f6f5f2;font:16px/1.5 system-ui;color:#221e1b;margin:0;padding:4vh 16px}main{margin:auto;background:white;padding:24px;border-radius:16px;max-width:500px}img{width:165px}h1{font-size:24px}input,button{font:inherit;padding:10px;border:1px solid #888;border-radius:8px;display:block;margin:8px 0 16px;max-width:100%}button{background:#ff893e;font-weight:650}code{overflow-wrap:anywhere}svg{display:block;width:min(220px,100%);height:auto}summary{cursor:pointer}a{color:#873911}</style><main><img src="/servora-logo.jpg" alt="SERVORA"><h1>'+title+'</h1>'+body+'</main></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
}
async function mfaLogout(request,env){
  const token=mfaToken(request,mfaCookieName);
  if(token&&env.DB)await q(env.DB,'DELETE FROM mfa_sessions WHERE token_hash=?',await mfaHash(token)).run();
  return new Response(null,{status:303,headers:{Location:'/signout-with-chatgpt?return_to=%2F','Set-Cookie':mfaCookie(mfaCookieName,'',0),'Cache-Control':'no-store'}});
}
function mfaQr(value){
  const code=new PKSTestQR(-1,0);code.addData(value);code.make();
  const n=code.getModuleCount();let dots='';
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(code.isDark(r,c))dots+='M'+(c+4)+' '+(r+4)+'h1v1h-1z';
  return '<svg role="img" aria-label="Authenticator-Einrichtung" viewBox="0 0 '+(n+8)+' '+(n+8)+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+dots+'"/></svg>';
}
async function mfaGate(request,env,user,email){
  const db=env.DB,url=new URL(request.url),nowSec=Math.floor(Date.now()/1000);
  const page=url.pathname==='/zweifaktor',token=mfaToken(request,mfaCookieName);
  if(token&&await q(db,'SELECT 1 FROM mfa_sessions s JOIN mfa_accounts a ON a.user_id=s.user_id AND a.recovery=s.factor_id WHERE token_hash=? AND s.user_id=? AND expires>?',await mfaHash(token),user,nowSec).first()){
    if(page)return new Response(null,{status:303,headers:{Location:'/'}});
    return null;
  }
  if(!page){
    if(url.pathname.startsWith('/api/'))return new Response(JSON.stringify({error:'Zwei-Faktor-Anmeldung erforderlich.'}),{status:401,headers:{'Content-Type':'application/json','X-Servora-MFA':'required','Cache-Control':'no-store'}});
    return new Response(null,{status:303,headers:{Location:'/zweifaktor?next='+encodeURIComponent(url.pathname+url.search),'Cache-Control':'no-store'}});
  }
  const nextRaw=url.searchParams.get('next')||'/';
  const next=/^\/(?:$|\?|buero(?:$|\?)|technik(?:$|\/test|\?)|access(?:$|\?))/.test(nextRaw)&&!/[\r\n\\]/.test(nextRaw)?nextRaw:'/';
  const account=await q(db,'SELECT * FROM mfa_accounts WHERE user_id=?',user).first();
  const form=(action,content)=>'<form method="post"><input type="hidden" name="action" value="'+action+'">'+content+'</form>';
  const codeInput='<label>Sechsstelliger Code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><button>Bestätigen</button>';
  async function setup(replaces=''){
    const seed=mfaBase32(mfaBytes(20));
    const packet=await mfaCrypt(env.SERVORA_MFA_KEY,'enroll:'+user,JSON.stringify({seed,replaces,until:nowSec+600}),true);
    const uri='otpauth://totp/SERVORA:'+encodeURIComponent(email)+'?secret='+seed+'&issuer=SERVORA&digits=6&period=30';
    return mfaPage('Authenticator einrichten','<p>Scanne diesen QR-Code in deiner Authenticator-App. Auf demselben Handy kannst du den Schlüssel manuell als zeitbasierten Schlüssel eingeben.</p>'+mfaQr(uri)+'<details><summary>Schlüssel anzeigen</summary><code>'+seed+'</code></details>'+form('enroll','<input type="hidden" name="packet" value="'+packet+'">'+codeInput));
  }
  const login=()=>mfaPage('Anmeldung bestätigen',(hasDuoPush(env)?form('duo','<button>Mit Duo Push bestätigen</button><p>Öffne die Mitteilung auf deinem Handy und bestätige die Anmeldung.</p>'):'<p>Duo Push · Integration ausstehend</p>')+form('verify',codeInput)+'<details><summary>Handy verloren?</summary>'+form('recover','<label>Wiederherstellungscode<input name="recovery" required autocomplete="off"></label><button>Neues Gerät einrichten</button>')+'</details>');
  if(request.method==='GET')return account?login():setup();
  if(request.method!=='POST'||request.headers.get('origin')!==url.origin)return mfaPage('Anfrage abgelehnt','',403);
  const limited=await q(db,'INSERT INTO mfa_attempts(user_id,since,attempts) VALUES(?,?,1) ON CONFLICT(user_id) DO UPDATE SET attempts=CASE WHEN since<=? THEN 1 ELSE attempts+1 END,since=CASE WHEN since<=? THEN excluded.since ELSE since END WHERE attempts<8 OR since<=?',user,nowSec,nowSec-600,nowSec-600,nowSec-600).run();
  if(!limited.meta.changes)return mfaPage('Bitte später versuchen','<p>Nach zehn Minuten kannst du einen neuen Code eingeben.</p>',429);
  const fields=await request.formData(),action=fields.get('action');
  const fail=()=>mfaPage('Bestätigung fehlgeschlagen','<p>Prüfe den Code und die Uhrzeit deines Geräts.</p><a href="'+safeHTML(url.pathname+url.search)+'">Erneut versuchen</a>',403);
  if(action==='duo'){
    if(!account||!hasDuoPush(env))return fail();
    const sent=await q(db,'UPDATE mfa_accounts SET last_push=? WHERE user_id=? AND last_push<=?',nowSec,user,nowSec-70).run();
    if(!sent.meta.changes)return mfaPage('Anfrage läuft','<p>Bitte warte kurz, bevor du erneut eine Mitteilung anforderst.</p>',429);
    try{if(!await confirmDuoPush(env,email))return fail();}catch{return mfaPage('Duo nicht erreichbar','<p>Öffne die Anmeldung erneut und verwende deinen Authenticator-Code.</p>',503);}
    const session=mfaHex(mfaBytes(32)),ttl=8*3600;
    await db.batch([q(db,'DELETE FROM mfa_sessions WHERE expires<=?',nowSec),q(db,'INSERT INTO mfa_sessions(token_hash,user_id,expires,factor_id) VALUES(?,?,?,?)',await mfaHash(session),user,nowSec+ttl,account.recovery)]);
    return new Response(null,{status:303,headers:{Location:next,'Cache-Control':'no-store','Set-Cookie':mfaCookie(mfaCookieName,session,ttl)}});
  }
  if(action==='recover'){
    const hash=await mfaHash(String(fields.get('recovery')||'').trim().replaceAll('-','').toLowerCase());
    return account&&account.recovery===hash?setup(hash):fail();
  }
  let seed,replaces='';
  if(action==='enroll'){
    try{
      const packet=JSON.parse(await mfaCrypt(env.SERVORA_MFA_KEY,'enroll:'+user,fields.get('packet'),false));
      if(packet.until<nowSec||(account?packet.replaces!==account.recovery:!!packet.replaces))return fail();
      seed=packet.seed;replaces=packet.replaces;
    }catch{return fail();}
  }else if(action==='verify'&&account){seed=await mfaCrypt(env.SERVORA_MFA_KEY,'seed:'+user,account.seed,false);}
  else return fail();
  let matched=-1;
  for(const offset of [0,-1,1]){const step=Math.floor(nowSec/30)+offset;if(await mfaCode(seed,step)===fields.get('code')){matched=step;break;}}
  if(matched<0)return fail();
  let recovery='',saved;
  if(action==='enroll'){
    recovery=mfaHex(mfaBytes(16));const hash=await mfaHash(recovery),cipher=await mfaCrypt(env.SERVORA_MFA_KEY,'seed:'+user,seed,true);
    saved=replaces?await q(db,'UPDATE mfa_accounts SET seed=?,recovery=?,last_step=? WHERE user_id=? AND recovery=?',cipher,hash,matched,user,replaces).run():await q(db,'INSERT OR IGNORE INTO mfa_accounts(user_id,seed,recovery,last_step) VALUES(?,?,?,?)',user,cipher,hash,matched).run();
    if(saved.meta.changes&&replaces)await q(db,'DELETE FROM mfa_sessions WHERE user_id=?',user).run();
  }else saved=await q(db,'UPDATE mfa_accounts SET last_step=? WHERE user_id=? AND seed=? AND last_step<?',matched,user,account.seed,matched).run();
  if(!saved.meta.changes)return fail();
  const session=mfaHex(mfaBytes(32)),ttl=8*3600;
  await db.batch([q(db,'DELETE FROM mfa_sessions WHERE expires<=?',nowSec),q(db,'INSERT INTO mfa_sessions(token_hash,user_id,expires,factor_id) VALUES(?,?,?,?)',await mfaHash(session),user,nowSec+ttl,recovery?await mfaHash(recovery):account.recovery),q(db,'DELETE FROM mfa_attempts WHERE user_id=?',user)]);
  const response=recovery?mfaPage('Wiederherstellungscode sichern','<p>Speichere diesen einmal angezeigten Code getrennt von deinem Handy. Damit kannst du bei Geräteverlust einen neuen Authenticator einrichten.</p><p><code>'+recovery.match(/.{4}/g).join('-')+'</code></p><a href="'+safeHTML(next)+'">Gesichert · Weiter zu SERVORA</a>'):new Response(null,{status:303,headers:{Location:next,'Cache-Control':'no-store'}});
  response.headers.set('Set-Cookie',mfaCookie(mfaCookieName,session,ttl));return response;
}

function hasDuoPush(env){
  return /^api-[a-z0-9]+\.duosecurity\.com$/.test(env.DUO_API_HOSTNAME||'') && !!env.DUO_INTEGRATION_KEY && !!env.DUO_SECRET_KEY;
}
async function confirmDuoPush(env,email){
  const host=env.DUO_API_HOSTNAME,path='/auth/v2/auth',date=new Date().toUTCString();
  const body=JSON.stringify({device:'auto',factor:'push',username:email});
  const encoder=new TextEncoder();
  const digest=async value=>mfaHex(await crypto.subtle.digest('SHA-512',encoder.encode(value)));
  const canonical=[date,'POST',host,path,'',await digest(body),await digest('')].join('\n');
  const key=await crypto.subtle.importKey('raw',encoder.encode(env.DUO_SECRET_KEY),{name:'HMAC',hash:'SHA-512'},false,['sign']);
  const signature=mfaHex(await crypto.subtle.sign('HMAC',key,encoder.encode(canonical)));
  const response=await fetch('https://'+host+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(70000),body,headers:{Date:date,'Content-Type':'application/json',Authorization:'Basic '+btoa(env.DUO_INTEGRATION_KEY+':'+signature)}});
  if(!response.ok)return false;
  const data=await response.json();
  return data.stat==='OK' && data.response?.result==='allow' && data.response?.status==='allow';
}
