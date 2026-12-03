import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
process.on('uncaughtException',e=>{console.error(e.name+': '+e.message);process.exit(1)});
const src=readFileSync('worker/index.js','utf8');
const mod=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {demo,getState,vehicleMovement,servicePart,review,crmAccess};').toString('base64'));
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+f,'utf8'));
function add(table,values){
  const v={...values};for(const c of sql.prepare('PRAGMA table_info('+table+')').all())if(!(c.name in v)&&c.notnull&&!c.dflt_value)v[c.name]=c.type==='INTEGER'?0:'';
  const keys=Object.keys(v);sql.prepare('INSERT INTO '+table+'('+keys.join(',')+') VALUES('+keys.map(()=>'?').join(',')+')').run(...keys.map(k=>v[k]));
}
const DB={prepare(s){const stmt=sql.prepare(s);return {bind(...p){return {first:async()=>stmt.get(...p)||null,all:async()=>({results:stmt.all(...p)}),run:async()=>({meta:stmt.run(...p)})}}}},async batch(stmts){sql.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sql.exec('COMMIT');return out}catch(e){sql.exec('ROLLBACK');throw e}}};
for(const n of [1,2]){
  add('customers',{id:'c'+n,name:'Customer '+n});
  add('staff',{id:'t'+n,name:'Tech '+n,email:'tech'+n+'@example.test',role:'Technik'});
  add('machines',{id:'m'+n,customer_id:'c'+n,serial:'S'+n,abo_annual_price:100000});
  add('jobs',{id:'j'+n,report_started:1,title:'Job '+n,customer_id:'c'+n,machine_id:'m'+n,staff_id:'t'+n,type:'Störung',status:'Offen',mail_id:null});
  add('duty_shifts',{id:'d'+n,staff_id:'t'+n,start:'2026-11-19',end:'2026-11-20'});
  add('time_entries',{id:'e'+n,employee:'tech'+n+'@example.test',customer_id:'c'+n,job_id:'j'+n,activity:'Reparatur',start:'2026-11-19T08:00:00Z',end:'2026-11-19T09:00:00Z'});
}
add('stock',{id:'s',sku:'PART-1',name:'Dichtung',quantity:10,purchase:100,sale:500,supplier:'Private supplier'});
const tech=sql.prepare('SELECT * FROM staff WHERE id=?').get('t1'),env={DB};
await mod.vehicleMovement(DB,{staff_id:'t2',stock_id:'s',quantity:5,movement:'Aus Zentrallager übernehmen',reason:'Auffüllen'},tech,tech.email);
assert.equal(sql.prepare('SELECT quantity FROM vehicle_stock WHERE staff_id=?').get('t1').quantity,5);
assert.equal(sql.prepare('SELECT * FROM vehicle_stock WHERE staff_id=?').get('t2'),undefined);
assert.equal(sql.prepare('SELECT quantity FROM stock').get().quantity,5);
await mod.servicePart(DB,{job_id:'j1',stock_id:'s',qty:2,inventory_source:'vehicle'},tech);
await assert.rejects(()=>mod.servicePart(DB,{job_id:'j2',stock_id:'s',qty:1,inventory_source:'vehicle'},tech));
await assert.rejects(()=>mod.vehicleMovement(DB,{stock_id:'s',quantity:1,movement:'Bestand erfassen',reason:'Korrektur'},tech,tech.email));
const state=await mod.getState(env,tech,tech.email);
for(const [key,id] of [['jobs','j1'],['customers','c1'],['machines','m1'],['duty','d1']])assert.deepEqual(state[key].map(x=>x.id),[id]);
assert.deepEqual(state.time.map(x=>x.employee),[tech.email]);
assert.equal(state.machines[0].abo_annual_price,undefined);assert.equal(state.stock[0].purchase,undefined);assert.equal(state.stock[0].supplier,undefined);assert.equal(state.aboCatalog,undefined);
assert.equal(state.vehicleStock[0].reserved,2);
sql.prepare("UPDATE jobs SET review_state='Zur Prüfung' WHERE id='j1'").run();
await mod.review(DB,{id:'j1',approve:true});
assert.equal(sql.prepare('SELECT quantity FROM vehicle_stock').get().quantity,3);
assert.equal(sql.prepare('SELECT quantity FROM stock').get().quantity,5);
await assert.rejects(()=>mod.review(DB,{id:'j1',approve:true}));
const deficit=async()=>{const v=(await mod.getState(env,tech,tech.email)).vehicleStock[0];return Math.max(0,Math.max(v.target_quantity,v.minimum)-v.quantity+v.reserved);};
assert.equal(await deficit(),2);
const refill={stock_id:'s',quantity:2,movement:'Aus Zentrallager übernehmen',reason:'Auffüllen',booking_key:'refill-test'};
await mod.vehicleMovement(DB,refill,tech,tech.email);
await mod.vehicleMovement(DB,refill,tech,tech.email);
assert.equal(await deficit(),0);
assert.equal(sql.prepare('SELECT quantity FROM stock').get().quantity,3);
await mod.vehicleMovement(DB,{stock_id:'s',quantity:1,movement:'Aus Fahrzeug entnehmen',reason:'Werkstatt'},tech,tech.email);
assert.equal(await deficit(),1);
assert.equal(sql.prepare('SELECT quantity FROM stock').get().quantity,3);
add('access_requests',{user_id:'office',email:'office@example.test',name:'Office',role:'Administrator',status:'approved',staff_id:null});
assert.equal((await mod.crmAccess(env,'office@example.test','office')).admin,true);
async function post(path,body){return mod.default.fetch(new Request('https://crm.test/api/'+path,{method:'POST',headers:{origin:'https://crm.test','content-type':'application/json','oai-authenticated-user-email':tech.email,'oai-authenticated-user-id':'tech-user'},body:JSON.stringify(body)}),env)}
const profile={staff_id:'t1',brand:'Ford',model:'Transit',plate:'ag 12345'};
const officePost=payload=>mod.default.fetch(new Request('https://crm.test/api/vehicle-profile',{method:'POST',headers:{origin:'https://crm.test','content-type':'application/json','oai-authenticated-user-email':'office@example.test','oai-authenticated-user-id':'office'},body:JSON.stringify(payload)}),env);
assert.equal((await officePost(profile)).status,200);
assert.equal((await officePost({...profile,model:'Transit Custom'})).status,200);
assert.equal((await officePost({...profile,staff_id:'t2',plate:'ZH 54321'})).status,200);
assert.equal((await post('vehicle-profile',{...profile,staff_id:'t2'})).status,403);
const ownVehicle=(await mod.getState(env,tech,tech.email)).vehicleProfiles;
assert.equal(ownVehicle.length,1);
assert.equal(ownVehicle[0].staff_id,'t1');
assert.equal(ownVehicle[0].model,'Transit Custom');
assert.equal(ownVehicle[0].plate,'AG 12345');
const absence={employee:tech.email,day:'2026-11-23',kind:'Ferien',hours:8.5};
assert.equal((await post('absence',absence)).status,200);
assert.equal((await post('absence',{...absence,employee:'tech2@example.test'})).status,400);
assert.equal((await post('absence',{...absence,edit:true,hours:4.25})).status,200);
assert.equal((await mod.getState(env,tech,tech.email)).absences[0].minutes,255);
assert.equal((await post('absence',{...absence,remove:true})).status,200);
assert.equal((await post('review',{id:'j1',approve:true})).status,403);
assert.equal((await post('bexio',{})).status,403);
assert.equal((await post('staff',{id:'t2',name:'Spoof'})).status,400);
assert.equal((await post('clock',{action:'start',customer_id:'c1',job_id:'j1',activity:'Fahrzeit',description:'Zum Kunden',employee:'tech2@example.test'})).status,200);
const running=sql.prepare('SELECT * FROM time_entries WHERE end IS NULL').get();assert.equal(running.employee,tech.email);assert.equal(running.description,'Zum Kunden');
console.log('PASS migrations, own-data isolation, protected admin APIs, administrator role, clock identity, vehicle transfers, reservations and approval debit');

const examples=[await mod.demo(DB,true),await mod.demo(DB,true)];
assert.notEqual(examples[0].id,examples[1].id);
for(const {id} of examples){
  assert.equal(sql.prepare('SELECT status FROM jobs WHERE id=?').get(id).status,'Offen');
  assert.equal(sql.prepare('SELECT count(*) n FROM dispatch_alerts WHERE source_id=?').get(id).n,0);
}
console.log('PASS fresh demo faults without dispatch alerts');
