import {readFileSync,readdirSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';
const src=readFileSync('worker/index.js','utf8');const {saveGroup,closeByPhone,addServiceMonths,finishService,calculateAbo,aboCatalog}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {saveGroup,closeByPhone,addServiceMonths,finishService,calculateAbo,aboCatalog};').toString('base64'));
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
function insert(table,values){const data={};for(const c of db.prepare('PRAGMA table_info('+table+')').all()){if(c.dflt_value!==null&&!Object.hasOwn(values,c.name))continue;data[c.name]=Object.hasOwn(values,c.name)?values[c.name]:c.notnull?(c.type==='INTEGER'?0:''):null}const keys=Object.keys(data);db.prepare('INSERT INTO '+table+' ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')').run(...Object.values(data))}
const DB={prepare(sql){const stmt=db.prepare(sql);return{bind(...p){return{first:()=>stmt.get(...p)||null,all:()=>({results:stmt.all(...p)}),run:()=>({meta:stmt.run(...p)})}}}},batch(stmts){db.exec('BEGIN');try{const r=stmts.map(s=>s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};

assert.equal(Object.values(aboCatalog).reduce((n,f)=>n+f.variants.length,0),24);
for(const [family,f] of Object.entries(aboCatalog))for(const variant of f.variants){
 const input={abo_family:family,abo_variant:variant[0],abo_mode:'Standard',abo_addons:[]};
 assert.equal(calculateAbo(input).abo_annual_price,variant[2]*100);
 const all=f.addons.map(a=>a[0]),subtotal=variant[2]+f.addons.reduce((n,a)=>n+a[2],0);
 assert.equal(calculateAbo({...input,abo_mode:'Vollservice',abo_addons:all}).abo_annual_price,Math.round(subtotal*130));
}
const compact={abo_family:'bw4compact',abo_variant:'CT1',abo_mode:'Standard'};
assert.deepEqual(aboCatalog.bw4compact.addons.find(([code])=>code==='2M'),['2M','Doppelmühle',95]);
for(const codes of [['2G'],['2M'],['2M','2G']]){
 const saved=calculateAbo({...compact,abo_addons:codes});
 assert.equal(saved.abo_addons,'["2M"]');
 assert.equal(saved.abo_annual_price,147500);
}
const choice={abo_family:'bw4',abo_variant:'CT1',abo_mode:'Vollservice',abo_addons:['2G','2M']};
assert.equal(calculateAbo(choice).abo_annual_price,258700);
assert.equal(calculateAbo({...choice,abo_addons:['2G','2G']}).abo_annual_price,252200);
assert.equal(calculateAbo({abo_family:'bw4compact',abo_variant:'CTM1, RS office',abo_mode:'Vollservice',abo_addons:['2M']}).abo_annual_price,238550);
assert.throws(()=>calculateAbo({...choice,abo_addons:['TS']}),/Aufpreis/);
assert.throws(()=>calculateAbo({...choice,abo_variant:'Other'}),/Variante/);
insert('customers',{id:'c',name:'Customer'});
const base={customer_id:'c',brand:'Thermoplan',model:'BW4',serial:'ABO1',location:'',installed:'',service_due:'',warranty:'',notes:''};
const saved=await saveGroup({DB},'machines',{...base,...choice,abo_annual_price:1},null);
assert.equal(db.prepare('SELECT abo_annual_price FROM machines WHERE id=?').get(saved.id).abo_annual_price,258700);
await saveGroup({DB},'machines',{...base,id:saved.id},null);
assert.equal(db.prepare('SELECT abo_annual_price FROM machines WHERE id=?').get(saved.id).abo_annual_price,258700);
await saveGroup({DB},'machines',{...base,id:saved.id,abo_family:'',abo_variant:'',abo_mode:'Standard',abo_addons:[]},null);
assert.equal(db.prepare('SELECT abo_annual_price FROM machines WHERE id=?').get(saved.id).abo_annual_price,null);
console.log('PASS all 24 base prices, accessories and fullservice calculation, office price, validation, server-computed saved total, older-client preservation and clearing');
