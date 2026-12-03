import {readFileSync,readdirSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';
const src=readFileSync('worker/index.js','utf8');const {saveGroup,closeByPhone,addServiceMonths,finishService,scheduleService}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {saveGroup,closeByPhone,addServiceMonths,finishService,scheduleService};').toString('base64'));
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
function insert(table,values){const data={};for(const c of db.prepare('PRAGMA table_info('+table+')').all()){if(c.dflt_value!==null&&!Object.hasOwn(values,c.name))continue;data[c.name]=Object.hasOwn(values,c.name)?values[c.name]:c.notnull?(c.type==='INTEGER'?0:''):null}const keys=Object.keys(data);db.prepare('INSERT INTO '+table+' ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')').run(...Object.values(data))}
const DB={prepare(sql){const stmt=db.prepare(sql);return{bind(...p){return{first:()=>stmt.get(...p)||null,all:()=>({results:stmt.all(...p)}),run:()=>({meta:stmt.run(...p)})}}}},batch(stmts){db.exec('BEGIN');try{const r=stmts.map(s=>s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};

insert('customers',{id:'c',name:'Customer',phone:'044 123 45 67'});
insert('machines',{id:'m',customer_id:'c',serial:'S1',brand:'Thermoplan',model:'BW4'});
insert('staff',{id:'t',name:'Techniker',role:'Technik'});
insert('service_tasks',{id:'task',customer_id:'c',machine_id:'m',service_due:'2026-12-19',call_due:'2026-11-19',status:'open'});
const input={task_id:'task',schedule_date:'2026-12-18',schedule_time:'09:30',detail:'Kunde öffnet Seiteneingang.',staff_id:''};
await assert.rejects(()=>scheduleService({DB},{...input,schedule_time:''}),/Uhrzeit/);
assert.equal(db.prepare('SELECT count(*) n FROM jobs').get().n,0);
const result=await scheduleService({DB},input);
let job=db.prepare('SELECT * FROM jobs WHERE id=?').get(result.id);
assert.equal(job.start,'2026-12-18T09:30');assert.equal(job.customer_id,'c');assert.equal(job.machine_id,'m');assert.equal(job.phone,'044 123 45 67');assert.equal(job.detail,input.detail);
assert.equal(db.prepare('SELECT scheduled_job_id FROM service_tasks WHERE id=?').get('task').scheduled_job_id,result.id);
await scheduleService({DB},{...input,staff_id:'t',schedule_time:'10:15',detail:'Neue Hinweise'});
job=db.prepare('SELECT * FROM jobs WHERE id=?').get(result.id);assert.equal(job.status,'Geplant');assert.equal(job.staff_id,'t');assert.equal(job.start,'2026-12-18T10:15');assert.equal(job.detail,'Neue Hinweise');
assert.equal(db.prepare('SELECT count(*) n FROM jobs').get().n,1);
console.log('PASS service scheduling date/time, optional technician, customer/machine inheritance, notes, rescheduling without duplicates');

// Separate office sessions schedule the same reminder before either sees the other's save.
db.exec("UPDATE machines SET service_due='2027-12-19' WHERE id='m'");
insert('service_tasks',{id:'race',customer_id:'c',machine_id:'m',service_due:'2027-12-19',call_due:'2027-11-19',status:'open'});
const raceInput={...input,task_id:'race',schedule_date:'2027-12-17',staff_id:'t'};
const parallel=await Promise.all([scheduleService({DB},raceInput),scheduleService({DB},raceInput)]);
assert.equal(parallel[0].id,parallel[1].id);
assert.equal(db.prepare("SELECT count(*) n FROM jobs WHERE start='2027-12-17T09:30'").get().n,1);
await closeByPhone(DB,{table:'jobs',id:parallel[0].id,phone:'044 123 45 67',note:'Rückfrage geklärt, Wartung bleibt fällig.'},'Büro');
assert.deepEqual({...db.prepare("SELECT scheduled_job_id,status FROM service_tasks WHERE id='race'").get()},{scheduled_job_id:null,status:'open'});
const next=await scheduleService({DB},raceInput);
assert.notEqual(next.id,parallel[0].id);
const booked=db.prepare('SELECT * FROM jobs WHERE id=?').get(next.id);
await saveGroup({DB},'jobs',{...booked,paper_report:undefined,status:'Abgesagt'},null);
assert.deepEqual({...db.prepare("SELECT scheduled_job_id,status FROM service_tasks WHERE id='race'").get()},{scheduled_job_id:null,status:'open'});
console.log('PASS simultaneous booking, phone closure and cancellation leave the next service schedulable');
