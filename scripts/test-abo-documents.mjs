import {readFileSync,readdirSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';
const src=readFileSync('worker/index.js','utf8');const {saveGroup,closeByPhone,addServiceMonths,finishService,saveDocument}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {saveGroup,closeByPhone,addServiceMonths,finishService,saveDocument};').toString('base64'));
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
function insert(table,values){const data={};for(const c of db.prepare('PRAGMA table_info('+table+')').all()){if(c.dflt_value!==null&&!Object.hasOwn(values,c.name))continue;data[c.name]=Object.hasOwn(values,c.name)?values[c.name]:c.notnull?(c.type==='INTEGER'?0:''):null}const keys=Object.keys(data);db.prepare('INSERT INTO '+table+' ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')').run(...Object.values(data))}
const DB={prepare(sql){const stmt=db.prepare(sql);return{bind(...p){return{first:()=>stmt.get(...p)||null,all:()=>({results:stmt.all(...p)}),run:()=>({meta:stmt.run(...p)})}}}},batch(stmts){db.exec('BEGIN');try{const r=stmts.map(s=>s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};

insert('customers',{id:'c',name:'Café Beispiel AG (Musterdaten)',address:'Musterstrasse 12, 8000 Zürich'});
insert('machines',{id:'m',customer_id:'c',brand:'Thermoplan',model:'Black&White4 CT',serial:'DEMO-200123',location:'Kaffeebar EG',abo_family:'bw4',abo_variant:'CT1',abo_mode:'Vollservice',abo_addons:'["2G","2M"]',abo_annual_price:258700});
const base={customer_id:'c',machine_id:'m',status:'Entwurf',vat:8.1,abo_document:true,contract_start:'2027-01-01',lines:[{label:'Serviceabo',qty:1,price:2587}]};
await assert.rejects(()=>saveDocument(DB,{...base,kind:'Abovertrag',contract_start:''},null),/Vertragsbeginn/);
const contract=await saveDocument(DB,{...base,kind:'Abovertrag'},null),offer=await saveDocument(DB,{...base,kind:'Offerte'},null);
let saved=db.prepare('SELECT * FROM documents WHERE id=?').get(contract.id);
assert.equal(saved.contract_end,'2027-12-31');assert.equal(JSON.parse(saved.abo_snapshot).labor_rate,171);assert.equal(JSON.parse(saved.lines)[0].price,258700);
assert.match(saved.abo_snapshot,/Reisekosten CHF 160/);assert.match(saved.abo_snapshot,/1 Monat/);
db.prepare("UPDATE machines SET abo_variant='CTS1',abo_annual_price=304200 WHERE id='m'").run();
await saveDocument(DB,{...base,id:contract.id,kind:'Abovertrag',status:'Aktiv'},null);
saved=db.prepare('SELECT * FROM documents WHERE id=?').get(contract.id);assert.equal(JSON.parse(saved.lines)[0].price,258700);assert.equal(JSON.parse(saved.abo_snapshot).abo_variant,'CT1');
await assert.rejects(()=>saveDocument(DB,{...base,kind:'Abovertrag'},{id:'tech'}),/Techniker/);
const {writeFileSync,mkdirSync}=await import('node:fs');mkdirSync('output/pdf',{recursive:true});
const vendor=readFileSync('worker/vendor/pdf-lib.min.js','utf8'),pdfSource=readFileSync('worker/document-pdf.js','utf8');
const {documentPdf}=await import('data:text/javascript;base64,'+Buffer.from('const PDFLib=(()=>{const module={exports:{}};const exports=module.exports;'+vendor+';return module.exports;})();'+pdfSource+';export {documentPdf};').toString('base64'));
const logo=Buffer.from(src.match(/logo:'([^']+)'/)[1],'base64'),company={name:'PKS Kaffeemaschinen AG',street:'Riedstrasse 8',locality:'8953 Dietikon',phone:'044 730 43 83',email:'info@pksag.ch'};
for(const [file,key] of [['PKS_Abovertrag_Muster',contract.id],['PKS_Aboangebot_Muster',offer.id]]){
 const doc=db.prepare('SELECT * FROM documents WHERE id=?').get(key);doc.status='Entwurf';const result=await documentPdf(doc,company,logo);writeFileSync('output/pdf/'+file+'.pdf',result.bytes);
}
console.log('PASS Abo contract + offer PDF, 12-month term, stored price/terms snapshot, 171 CHF rate, technician access restriction and snapshot stability');

const discounted=await saveDocument(DB,{...base,kind:'Offerte',discount_mode:'Prozent',discount_value:10,status:'Angenommen'},null);
const getDoc=id=>db.prepare('SELECT * FROM documents WHERE id=?').get(id);
const discountedDoc=getDoc(discounted.id);
assert.equal(discountedDoc.discount_cents,25870);
const converted=await saveDocument(DB,{...base,source_id:discounted.id,kind:'Rechnung',abo_document:false},null);
assert.equal(getDoc(converted.id).discount_cents,25870);
const fixed=await saveDocument(DB,{...base,kind:'Rechnung',abo_document:false,discount_mode:'CHF',discount_value:40.55},null);
assert.equal(getDoc(fixed.id).discount_cents,4055);
await assert.rejects(()=>saveDocument(DB,{...base,kind:'Rechnung',discount_mode:'Prozent',discount_value:101},null),/100 %/);
await assert.rejects(()=>saveDocument(DB,{...base,kind:'Offerte',discount_mode:'CHF',discount_value:99999},null),/Zwischentotal/);
const pdf=await documentPdf(discountedDoc,company,logo);
writeFileSync('output/pdf/Test_Rabatt.pdf',pdf.bytes);
console.log('PASS percent and CHF discounts, validation, conversion and discounted PDF');
