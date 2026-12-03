import {readFileSync,readdirSync,writeFileSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';
process.on('uncaughtException',e=>{console.error(e.name+': '+e.message);process.exit(1)});
const {default:worker}=await import('../dist/server/index.js');const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+f,'utf8'));
function add(t,v){const a={...v};for(const c of sql.prepare('PRAGMA table_info('+t+')').all())if(!(c.name in a)&&c.notnull&&c.dflt_value===null)a[c.name]=c.type==='INTEGER'?0:'';const k=Object.keys(a);sql.prepare('INSERT INTO '+t+'('+k.join(',')+') VALUES('+k.map(()=>'?').join(',')+')').run(...k.map(x=>a[x]))}
const DB={prepare(s){const st=sql.prepare(s);return{bind(...p){return{first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>({meta:st.run(...p)})}}}},async batch(sts){sql.exec('BEGIN');try{const r=[];for(const s of sts)r.push(await s.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
import {createHmac,randomBytes} from 'node:crypto';
const email='admin@example.invalid',origin='https://test.invalid',env={DB,PKS_ADMIN_EMAILS:email,SERVORA_MFA_KEY:randomBytes(32).toString('hex')};
function call(path,fields,cookie='',identity=email){
  return worker.fetch(new Request(origin+path,{method:fields?'POST':'GET',headers:{origin,cookie,'oai-authenticated-user-id':identity,'oai-authenticated-user-email':identity},body:fields?new URLSearchParams(fields):undefined}),env);
}
async function register(response){
  const html=await response.text();
  assert.match(html,/<svg/);
  const seed=html.match(/<code>([A-Z2-7]+)</)[1],packet=html.match(/name="packet" value="([^"]+)"/)[1];
  const bits=[...seed].map(c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('');
  const step=Buffer.alloc(8);step.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
  const h=createHmac('sha1',Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2)))).update(step).digest();
  const code=String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0');
  const result=await call('/zweifaktor',{action:'enroll',packet,code});
  assert.equal(result.status,200);
  return {cookie:result.headers.get('set-cookie').split(';')[0],recovery:(await result.text()).match(/<code>([a-f0-9-]+)</)[1],code};
}
assert.equal((await call('/buero')).status,200);
assert.equal((await call('/zweifaktor?next=/technik')).headers.get('location'),'/technik');
assert.equal((await call('/api/state',null,'','')).status,401);
env.SERVORA_REQUIRE_MFA='true';
assert.equal((await call('/technik')).status,303);
assert.equal((await call('/api/documents/test/pdf')).status,401);
const first=await register(await call('/zweifaktor'));
assert.equal((await call('/buero',null,first.cookie)).status,200);
assert.equal((await call('/api/state',null,first.cookie,'other@example.invalid')).status,401);
assert.equal((await call('/zweifaktor',{action:'verify',code:first.code})).status,403);
const second=await register(await call('/zweifaktor',{action:'recover',recovery:first.recovery}));
assert.equal((await call('/api/state',null,first.cookie)).status,401);
assert.equal((await call('/zweifaktor',{action:'recover',recovery:first.recovery})).status,403);
assert.equal((await call('/zweifaktor/abmelden',null,second.cookie)).status,303);
assert.equal((await call('/api/state',null,second.cookie)).status,401);
console.log('PASS enrollment, account scope, protected documents, replay, device recovery and logout');
assert.equal((await call('/zweifaktor',{action:'duo'})).status,403);
Object.assign(env,{DUO_API_HOSTNAME:'api-test.duosecurity.com',DUO_INTEGRATION_KEY:'test',DUO_SECRET_KEY:'test'});
let decision='bypass';
globalThis.fetch=async(url,init)=>{
  assert.equal(JSON.parse(init.body).username,email);
  return Response.json({stat:'OK',response:{result:'allow',status:decision}});
};
assert.equal((await call('/zweifaktor',{action:'duo'})).status,403);
assert.equal((await call('/zweifaktor',{action:'duo'})).status,429);
decision='allow';sql.exec('UPDATE mfa_accounts SET last_push=0');
const approved=await call('/zweifaktor',{action:'duo'});
assert.equal(approved.status,303);
assert.equal((await call('/buero',null,approved.headers.get('set-cookie').split(';')[0])).status,200);
console.log('PASS simulated Duo approval, bypass rejection, cooldown and session');
