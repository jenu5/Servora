import {readFileSync,readdirSync,writeFileSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';
process.on('uncaughtException',e=>{console.error(e.name+': '+e.message);process.exit(1)});
const {default:worker}=await import('../dist/server/index.js');const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+f,'utf8'));
function add(t,v){const a={...v};for(const c of sql.prepare('PRAGMA table_info('+t+')').all())if(!(c.name in a)&&c.notnull&&c.dflt_value===null)a[c.name]=c.type==='INTEGER'?0:'';const k=Object.keys(a);sql.prepare('INSERT INTO '+t+'('+k.join(',')+') VALUES('+k.map(()=>'?').join(',')+')').run(...k.map(x=>a[x]))}
const DB={prepare(s){const st=sql.prepare(s);return{bind(...p){return{first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>({meta:st.run(...p)})}}}},async batch(sts){sql.exec('BEGIN');try{const r=[];for(const s of sts)r.push(await s.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
add('customers',{id:'c',name:'Testfirma',email:'recipient@example.invalid'});add('machines',{id:'m',customer_id:'c',brand:'Thermoplan',model:'BW4',serial:'TEST-MAIL'});add('staff',{id:'t',role:'Technik',email:'tech@example.invalid'});
const env={DB,PKS_ADMIN_EMAILS:'admin@example.invalid'};
async function call(path,body,options=env,email='admin@example.invalid'){return worker.fetch(new Request('https://test.invalid'+path,{method:body?'POST':'GET',headers:{origin:'https://test.invalid','content-type':'application/json','oai-authenticated-user-id':email,'oai-authenticated-user-email':email},body:body?JSON.stringify(body):undefined}),options)}

const identity=await (await call('/api/push-key')).json();
assert.equal(Buffer.from(identity.key,'base64url').length,65);
const curve={name:'ECDH',namedCurve:'P-256'};
const device=await crypto.subtle.generateKey(curve,true,['deriveBits']);
const publicKey=Buffer.from(await crypto.subtle.exportKey('raw',device.publicKey));
const auth=crypto.getRandomValues(new Uint8Array(16));
const subscription={endpoint:'https://fcm.googleapis.com/test-device',keys:{p256dh:publicKey.toString('base64url'),auth:Buffer.from(auth).toString('base64url')}};
assert.equal((await call('/api/push-device',subscription,env,'tech@example.invalid')).status,200);
assert.equal((await call('/api/push-device',subscription)).status,200);
add('jobs',{id:'fault',type:'Störung',review_state:'Entwurf'});
sql.exec("UPDATE jobs SET review_state='Zur Prüfung' WHERE id='fault'");
sql.exec("UPDATE jobs SET review_state='Zur Prüfung' WHERE id='fault'");
const received=[];
const {hkdfSync,createDecipheriv}=await import('node:crypto');
globalThis.fetch=async(url,init)=>{
 assert.equal(url,subscription.endpoint);
 assert.equal(init.redirect,'manual');
 const record=Buffer.from(init.body),server=record.subarray(21,86);
 const peer=await crypto.subtle.importKey('raw',server,curve,false,[]);
 const shared=Buffer.from(await crypto.subtle.deriveBits({name:'ECDH',public:peer},device.privateKey,256));
 const expand=(secret,salt,info,size)=>Buffer.from(hkdfSync('sha256',secret,salt,info,size));
 const ikm=expand(shared,auth,Buffer.concat([Buffer.from('WebPush: info\0'),publicKey,server]),32);
 const key=expand(ikm,record.subarray(0,16),'Content-Encoding: aes128gcm\0',16);
 const iv=expand(ikm,record.subarray(0,16),'Content-Encoding: nonce\0',12);
 const cipher=createDecipheriv('aes-128-gcm',key,iv);cipher.setAuthTag(record.subarray(-16));
 const data=Buffer.concat([cipher.update(record.subarray(86,-16)),cipher.final()]);
 received.push(JSON.parse(data.subarray(0,-1)).kind);
 return new Response(null,{status:201});
};
let done;
await worker.fetch(new Request('https://test.invalid/api/state',{headers:{'oai-authenticated-user-email':'admin@example.invalid','oai-authenticated-user-id':'admin@example.invalid'}}),env,{waitUntil(p){done=p;}});
await done;
assert.deepEqual(received,['faults']);
assert.equal(sql.prepare('SELECT count(*) n FROM push_delivery').get().n,0);
console.log('PASS office subscriptions and encrypted fault delivery and silent report submission');

const {urgentAlert,dutyCovers}=await import('data:text/javascript;base64,'+Buffer.from(readFileSync('worker/index.js','utf8').split('const officeClock=')[1].split('async function pushRequest')[0].replace(/^/,'const officeClock=')+'export {urgentAlert,dutyCovers};').toString('base64'));
const ts=t=>Date.parse(t)/1000;
assert.equal(urgentAlert('phone',ts('2026-11-20T10:00Z')),true);
assert.equal(urgentAlert('review',ts('2026-11-20T10:00Z')),false);
assert.equal(urgentAlert('faults',ts('2026-11-20T15:00Z')),true);
assert.equal(urgentAlert('faults',ts('2026-11-21T10:00Z')),true);
const shifts=[{start:'2026-07-01T17:00',end:'2026-07-02T08:00'}];
assert.equal(dutyCovers(shifts,ts('2026-07-01T15:00Z')),true);
assert.equal(dutyCovers(shifts,ts('2026-07-02T06:00Z')),false);
