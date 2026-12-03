import {readFileSync,readdirSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';import vm from 'node:vm';
const src=readFileSync('worker/index.js','utf8');const {saveDocument}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {saveDocument};').toString('base64'));
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');const migrations=readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort();for(const f of migrations.filter(f=>f<'0005'))db.exec(readFileSync('drizzle/'+f,'utf8'));
const insert=(table,values)=>{const data={};for(const c of db.prepare('PRAGMA table_info('+table+')').all()){if(c.dflt_value!==null)continue;data[c.name]=c.name in values?values[c.name]:c.notnull?(c.type==='INTEGER'?0:''):null}const keys=Object.keys(data);db.prepare('INSERT INTO '+table+' ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')').run(...Object.values(data))};
insert('customers',{id:'c1',name:'Customer 1'});insert('customers',{id:'c2',name:'Customer 2'});
insert('machines',{id:'m1',customer_id:'c1',serial:'S1',brand:'Thermoplan',model:'BW4'});insert('machines',{id:'m2',customer_id:'c2',serial:'S2'});
insert('jobs',{id:'j1',customer_id:'c1',machine_id:'m1',review_state:'Freigegeben'});
insert('documents',{id:'legacy',customer_id:'c1',job_id:'j1',kind:'Rechnung',status:'Entwurf',lines:'[]'});
insert('documents',{id:'unassigned',customer_id:'c1',kind:'Offerte',status:'Entwurf',lines:'[]'});
for(const f of migrations.filter(f=>f>='0005'))db.exec(readFileSync('drizzle/'+f,'utf8'));
assert.equal(db.prepare('SELECT machine_id FROM documents WHERE id=?').get('legacy').machine_id,'m1');assert.equal(db.prepare('SELECT machine_id FROM documents WHERE id=?').get('unassigned').machine_id,null);
const DB={prepare(sql){const stmt=db.prepare(sql);return{bind(...p){return{first:()=>stmt.get(...p)||null,run:()=>stmt.run(...p),all:()=>({results:stmt.all(...p)})}}}}};
const base={kind:'Offerte',status:'Entwurf',customer_id:'c1',machine_id:'m1',vat:8.1,lines:[{label:'Service',qty:1,price:171}]};
const d=await saveDocument(DB,base,null);assert.equal(db.prepare('SELECT machine_id FROM documents WHERE id=?').get(d.id).machine_id,'m1');
await assert.rejects(()=>saveDocument(DB,{...base,machine_id:'m2'},null),/Kaffeemaschine/);
await assert.rejects(()=>saveDocument(DB,{...base,machine_id:''},null),/Kaffeemaschine/);
const jobDoc=await saveDocument(DB,{...base,machine_id:'',job_id:'j1'},null);assert.equal(db.prepare('SELECT machine_id FROM documents WHERE id=?').get(jobDoc.id).machine_id,'m1');
await saveDocument(DB,{...base,id:d.id,status:'Angenommen'},null);
const invoice=await saveDocument(DB,{...base,kind:'Rechnung',machine_id:'',source_id:d.id},null);assert.equal(db.prepare('SELECT machine_id FROM documents WHERE id=?').get(invoice.id).machine_id,'m1');
// Exercise grouping on the actual client helper, without browser side effects.
const docs=db.prepare('SELECT * FROM documents').all();const helper=src.slice(src.indexOf('  function documentPortfolio('),src.indexOf('  function lineRow('));
const context={calendarDate:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}),card:(t,b)=>t+b,customerDestination:()=>'',catalogPhoto:()=>'',machineServiceStatus:()=>'',state:{machines:[],documents:docs,jobs:[{id:'j1',report_started:1,customer_id:'c1',machine_id:'m1',title:'Rapport Maschine 1',review_state:'Freigegeben'},{id:'j2',customer_id:'c2',machine_id:'m2',title:'Fremder Rapport'}],photos:[{id:'p1',job_id:'j1',caption:'Foto Maschine 1',created:'2026-11-19'}],portfolioFiles:[]},eventDate:String,lookup:()=>({brand:'Thermoplan',model:'BW4',serial:'S1'}),esc:String,table:(h,b)=>h.join('|')+b,cells:a=>a.join('|'),link:(title,sub,act)=>title+' '+act,pdfLink:id=>'PDF:'+id,localDate:String,num:d=>d.id,amount:()=>({total:17100}),money:new Intl.NumberFormat('de-CH'),isTech:()=>false,button:(s,a)=>s+' '+a};vm.createContext(context);vm.runInContext(src.slice(src.indexOf('  function machineHasAbo('),src.indexOf('  function subscriptionRows('))+helper,context);
const machine=vm.runInContext('documentPortfolio("c1","m1")',context),customer=vm.runInContext('documentPortfolio("c1")',context);
assert.match(machine,/Arbeitsrapporte/);assert.match(machine,/Foto Maschine 1/);assert.doesNotMatch(machine,/Fremder Rapport/);assert.match(machine,/Sonstiges/);assert.match(machine,/Abo-Dokumente/);assert.match(machine,/Offerten/);assert.match(machine,/Rechnungen/);assert.match(machine,/PDF:legacy/);assert.doesNotMatch(machine,/PDF:unassigned/);assert.match(customer,/PDF:unassigned/);
console.log('PASS document machine persistence, customer isolation, required assignment, job/source inheritance, legacy migration, separate portfolio groups');
const paidInvoice={kind:'Rechnung',status:'Bezahlt',invoice_date:'2024-01-01',payment_days:10};
for(const [day,grade] of [['06','Sehr gut'],['09','Gut'],['11','Genügend'],['12','Ungenügend']]){
  context.sample=Array(3).fill({...paidInvoice,paid_on:'2024-01-'+day});
  assert.ok(vm.runInContext('paymentHistoryCard(sample)',context).includes('<strong>'+grade+'</strong>'));
}
context.sample=[paidInvoice,{...paidInvoice,status:'Offen',paid_on:'2024-01-05'}];
assert.match(vm.runInContext('paymentHistoryCard(sample)',context),/Noch keine Zahlungsdaten/);

for(const [ratio,score] of [[0,100],[.5,85],[.5001,84],[.8,70],[.8001,69],[1,50],[1.0001,49],[1.5,25],[2,0],[4,0]]){
  assert.equal(vm.runInContext('paymentScore('+ratio+')',context),score);
}
context.sample=[{...paidInvoice,paid_on:'2024-01-01'},{...paidInvoice,paid_on:'2024-01-11'},{...paidInvoice,paid_on:'2024-02-31'},{...paidInvoice,status:'Offen',paid_on:'2024-02-10'}];
const rating=vm.runInContext('paymentHistoryCard(sample)',context);
assert.match(rating,/aria-valuenow="85"/);
assert.match(rating,/2 bezahlte Rechnungen/);
assert.match(rating,/1 bezahlte Rechnung mit unvollständigen Zahlungsdaten/);
assert.doesNotMatch(machine,/Interner SERVORA-Score/);
context.isTech=()=>true;
assert.doesNotMatch(vm.runInContext('documentPortfolio("c1")',context),/Interner SERVORA-Score/);
console.log('PASS Bonität scale, cutoffs, mixed invoices, missing data and role visibility');
