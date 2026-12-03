import {readFileSync,readdirSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';
const src=readFileSync('worker/index.js','utf8');const {saveGroup,closeByPhone,addServiceMonths,finishService,syncMachineServiceTasks}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {saveGroup,closeByPhone,addServiceMonths,finishService,syncMachineServiceTasks};').toString('base64'));
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')&&!f.startsWith('0007')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
function insert(table,values){const data={};for(const c of db.prepare('PRAGMA table_info('+table+')').all()){if(c.dflt_value!==null&&!Object.hasOwn(values,c.name))continue;data[c.name]=Object.hasOwn(values,c.name)?values[c.name]:c.notnull?(c.type==='INTEGER'?0:''):null}const keys=Object.keys(data);db.prepare('INSERT INTO '+table+' ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')').run(...Object.values(data))}
const DB={prepare(sql){const stmt=db.prepare(sql);return{bind(...p){return{first:()=>stmt.get(...p)||null,all:()=>({results:stmt.all(...p)}),run:()=>({meta:stmt.run(...p)})}}}},batch(stmts){db.exec('BEGIN');try{const r=stmts.map(s=>s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};

insert('customers',{id:'c',name:'Existing customer'});
insert('machines',{id:'m',customer_id:'c',serial:'S1',service_due:'2026-12-19'});
insert('machines',{id:'m2',customer_id:'c',serial:'S2',service_due:'2026-11-27'});
insert('machines',{id:'m3',customer_id:'c',serial:'S3',service_due:'2028-03-31'});
db.exec(readFileSync('drizzle/0007_existing_service_dates.sql','utf8'));
assert.equal(db.prepare("SELECT call_due FROM service_tasks WHERE machine_id='m'").get().call_due,'2026-11-19');
assert.equal(db.prepare("SELECT call_due FROM service_tasks WHERE machine_id='m2'").get().call_due,'2026-10-27');
assert.equal(db.prepare("SELECT call_due FROM service_tasks WHERE machine_id='m3'").get().call_due,'2028-02-29');
await syncMachineServiceTasks(DB);await syncMachineServiceTasks(DB);
assert.equal(db.prepare('SELECT count(*) n FROM service_tasks').get().n,3);
db.prepare("UPDATE machines SET service_due='2027-01-20' WHERE id='m'").run();await syncMachineServiceTasks(DB);
assert.equal(db.prepare("SELECT status FROM service_tasks WHERE machine_id='m' AND service_due='2026-12-19'").get().status,'superseded');
assert.equal(db.prepare("SELECT call_due FROM service_tasks WHERE machine_id='m' AND status='open'").get().call_due,'2026-12-20');
insert('jobs',{id:'j',customer_id:'c',machine_id:'m',type:'Wartung',status:'Erledigt',completed_at:'2027-01-20T10:00:00Z',service_date:'2027-01-20'});
const job=db.prepare("SELECT * FROM jobs WHERE id='j'").get();await finishService(DB,job,job.completed_at);await syncMachineServiceTasks(DB);
assert.equal(db.prepare("SELECT count(*) n FROM service_tasks WHERE machine_id='m' AND status IN ('open','planned')").get().n,1);
assert.equal(db.prepare("SELECT service_due FROM service_tasks WHERE machine_id='m' AND status='open'").get().service_due,'2028-01-20');
assert.equal(addServiceMonths('2026-12-19',-1),'2026-11-19');
console.log('PASS existing machine date migration, Nov 19 reminder for Dec 19, overdue reminder, month-end clamp, repeated sync, date change, report replaces legacy reminder');
