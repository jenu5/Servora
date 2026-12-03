import {readFileSync,readdirSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';
const src=readFileSync('worker/index.js','utf8');const {saveGroup,closeByPhone,addServiceMonths,finishService}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {saveGroup,closeByPhone,addServiceMonths,finishService};').toString('base64'));
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
function insert(table,values){const data={};for(const c of db.prepare('PRAGMA table_info('+table+')').all()){if(c.dflt_value!==null&&!Object.hasOwn(values,c.name))continue;data[c.name]=Object.hasOwn(values,c.name)?values[c.name]:c.notnull?(c.type==='INTEGER'?0:''):null}const keys=Object.keys(data);db.prepare('INSERT INTO '+table+' ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')').run(...Object.values(data))}
const DB={prepare(sql){const stmt=db.prepare(sql);return{bind(...p){return{first:()=>stmt.get(...p)||null,all:()=>({results:stmt.all(...p)}),run:()=>({meta:stmt.run(...p)})}}}},batch(stmts){db.exec('BEGIN');try{const r=stmts.map(s=>s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};

insert('customers',{id:'c',name:'Customer'});
const base={customer_id:'c',brand:'Thermoplan',model:'BW4',serial:'WATER-1',location:'',installed:'',service_due:'',warranty:'',notes:'',filter_model:'C500',total_hardness:'18.5',carbonate_hardness:'12,2',filter_bypass:'30',filter_capacity:'4500'};
const saved=await saveGroup({DB},'machines',base,null);
let m=db.prepare('SELECT * FROM machines WHERE id=?').get(saved.id);
assert.equal(m.filter_model,'C500');assert.equal(m.total_hardness,18.5);assert.equal(m.carbonate_hardness,12.2);assert.equal(m.filter_bypass,30);assert.equal(m.filter_capacity,4500);
for(const patch of [{filter_model:'C900'},{filter_bypass:'15'},{total_hardness:'-1'},{carbonate_hardness:'NaN'},{filter_capacity:'2.5'}])await assert.rejects(()=>saveGroup({DB},'machines',{...base,id:saved.id,...patch},null));
await saveGroup({DB},'machines',{...base,id:saved.id,total_hardness:'0',carbonate_hardness:'',filter_bypass:'',filter_capacity:'0'},null);
m=db.prepare('SELECT * FROM machines WHERE id=?').get(saved.id);assert.equal(m.total_hardness,0);assert.equal(m.carbonate_hardness,null);assert.equal(m.filter_bypass,null);assert.equal(m.filter_capacity,0);
const legacy={...base,id:saved.id};for(const key of ['filter_model','total_hardness','carbonate_hardness','filter_bypass','filter_capacity'])delete legacy[key];await saveGroup({DB},'machines',legacy,null);
assert.equal(db.prepare('SELECT filter_model FROM machines WHERE id=?').get(saved.id).filter_model,'C500');
console.log('PASS per-machine filter storage, decimal hardness, percent selection, litre capacity, invalid input, empty versus zero, preserving fields from older clients');
