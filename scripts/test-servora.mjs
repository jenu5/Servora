import {readFileSync,readdirSync,writeFileSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';
process.on('uncaughtException',e=>{console.error(e.name+': '+e.message);process.exit(1)});
const {default:worker}=await import('../dist/server/index.js');const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+f,'utf8'));
function add(t,v){const a={...v};for(const c of sql.prepare('PRAGMA table_info('+t+')').all())if(!(c.name in a)&&c.notnull&&c.dflt_value===null)a[c.name]=c.type==='INTEGER'?0:'';const k=Object.keys(a);sql.prepare('INSERT INTO '+t+'('+k.join(',')+') VALUES('+k.map(()=>'?').join(',')+')').run(...k.map(x=>a[x]))}
const DB={prepare(s){const st=sql.prepare(s);return{bind(...p){return{first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>({meta:st.run(...p)})}}}},async batch(sts){sql.exec('BEGIN');try{const r=[];for(const s of sts)r.push(await s.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
add('customers',{id:'c',name:'Testfirma',email:'recipient@example.invalid'});add('machines',{id:'m',customer_id:'c',brand:'Thermoplan',model:'BW4',serial:'TEST-MAIL'});add('staff',{id:'t',role:'Technik',email:'tech@example.invalid'});
const env={DB,PKS_ADMIN_EMAILS:'admin@example.invalid'};
async function call(path,body,options=env,email='admin@example.invalid'){return worker.fetch(new Request('https://test.invalid'+path,{method:body?'POST':'GET',headers:{origin:'https://test.invalid','content-type':'application/json','oai-authenticated-user-id':email,'oai-authenticated-user-email':email},body:body?JSON.stringify(body):undefined}),options)}

const job = {id:'service',report_started:1,customer_id:'c',machine_id:'m',staff_id:'t',title:'Dichtung ersetzen',status:'Erledigt',review_state:'Zur Prüfung',start:'2026-11-20T09:00',created:'2026-11-20T08:00:00Z',minutes:30,duration:60};
add('jobs',job);
add('stock',{id:'p',sku:'P1',name:'Dichtung',quantity:4,purchase:1100,sale:2000});
add('job_parts',{job_id:'service',stock_id:'p',qty:2,label:'Dichtung',price:2000});
const pdf=await call('/api/rapport/service/pdf');
assert.equal(pdf.status,200);
assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,4).toString(),'%PDF');
const actualRev=sql.prepare('SELECT rev FROM jobs WHERE id=?').get(job.id).rev;
assert.notEqual((await call('/api/review',{id:job.id,approve:true,rev:actualRev-1})).status,200);
assert.equal(sql.prepare("SELECT quantity FROM stock WHERE id='p'").get().quantity,4);
assert.equal(sql.prepare("SELECT count(*) n FROM documents WHERE job_id='service'").get().n,0);
const approval=await call('/api/review',{id:job.id,approve:true,rev:actualRev});
assert.equal(approval.status,200,await approval.text());
assert.notEqual((await call('/api/review',{id:job.id,approve:true})).status,200);
const bills=sql.prepare("SELECT * FROM documents WHERE job_id='service'").all();
assert.equal(bills.length,1);assert.equal(bills[0].status,'Entwurf');
assert.equal(JSON.parse(bills[0].lines).reduce((n,l)=>n+l.qty*l.price,0),28550);
assert.equal(sql.prepare("SELECT quantity FROM stock WHERE id='p'").get().quantity,2);
assert.equal(sql.prepare("SELECT cost_material FROM jobs WHERE id='service'").get().cost_material,2200);
add('jobs',{...job,id:'next',status:'Geplant'});
assert.throws(()=>add('jobs',{...job,id:'overlap',status:'Geplant',start:'2026-11-20T09:59'}),/SERVORA_OVERLAP/);
add('jobs',{...job,id:'adjacent',status:'Geplant',start:'2026-11-20T10:00'});
assert.equal((await call('/api/state',null,env,'tech@example.invalid')).status,200);
console.log('PASS Rapport-PDF, Rechnungsentwurf, minutengenaue Arbeit, Fahrpauschale, Materialkosten, Doppelbuchung und wiederholte Freigabe.');

// A stock shortfall can be approved once and a confirmed receipt credited once.
sql.exec("UPDATE stock SET minimum=5 WHERE id='p'");
const approvalBody={approve:true,stock_id:'p',qty:3};
assert.equal((await call('/api/purchase',approvalBody)).status,200);
assert.equal((await call('/api/purchase',approvalBody)).status,400);
const purchase=sql.prepare("SELECT * FROM purchase_requests WHERE stock_id='p'").get();
for(let attempt=0;attempt<2;attempt++)assert.equal((await call('/api/purchase',{receive:true,id:purchase.id})).status,200);
assert.equal(sql.prepare("SELECT quantity FROM stock WHERE id='p'").get().quantity,5);
assert.equal(sql.prepare("SELECT status FROM purchase_requests WHERE id=?").get(purchase.id).status,'Eingegangen');

add('machines',{id:'first-service',customer_id:'c',brand:'Thermoplan',model:'BW4',serial:'LEAP-TEST',installed:'2024-02-29'});
assert.equal(sql.prepare("SELECT service_due FROM machines WHERE id='first-service'").get().service_due,'2025-02-28');
assert.equal((await call('/api/state')).status,200);
assert.equal(sql.prepare("SELECT call_due FROM service_tasks WHERE machine_id='first-service'").get().call_due,'2025-01-28');
console.log('PASS Mindestbestand, Freigabe, doppelte Zustellung, erster Jahresservice und Dispo-Erinnerung.');

// Exercise the linked new-machine workflow through the same routes as the office.
async function submit(route,body){
  const response=await call('/api/'+route,body);
  const output=await response.json();
  assert.equal(response.status,200,route+' '+JSON.stringify(output));
  return output;
}
await submit('machine-advice',{customer_id:'c',cups:'120',milk:'on',twoGrinders:'on'});
const advice=sql.prepare("SELECT updated FROM machine_advice WHERE customer_id='c'").get();
const order=await submit('advice-order',{customer_id:'c',version:advice.updated});
assert.equal((await submit('advice-order',{customer_id:'c',version:advice.updated})).id,order.id);
const offer={kind:'Offerte',status:'Entwurf',customer_id:'c',machine_order_id:order.id,machine_order_revision:1,sale_abo_variant:'CTM1, RS oder UT',lines:[{label:'BW4 compact',qty:1,price:9500},{label:'Installationspauschale',qty:1,price:500}],vat:8.1};
const quote=await submit('documents',offer);
const companion=sql.prepare("SELECT * FROM documents WHERE sale_abo_parent=?").get(quote.id);
assert.equal(JSON.parse(companion.lines)[0].price,198500);
await submit('documents',{...offer,id:quote.id,status:'Angenommen'});
const installation=await submit('order-confirmed',{id:order.id});
await submit('machine-preparation',{id:order.id,serial:'INSTALL-TEST',previous:''});
const delivery=await submit('machine-fulfilment',{id:quote.id,step:'deliver'});
await submit('report-start',{id:installation.id});
await submit('jobs',{id:installation.id,submit_report:true,status:'In Arbeit',report:'Installiert und geprüft',minutes:90,service_date:'2026-11-24'});
await submit('review',{id:installation.id,approve:true});
const machine=sql.prepare("SELECT * FROM machines WHERE serial='INSTALL-TEST'").get();
assert.equal(machine.customer_id,'c');assert.equal(machine.service_due,'2027-11-24');
const finalBill=sql.prepare('SELECT * FROM documents WHERE source_id=?').get(quote.id);
assert.equal(finalBill.machine_id,machine.id);assert.equal(finalBill.status,'Entwurf');
assert.equal(JSON.parse(finalBill.lines).reduce((sum,x)=>sum+x.qty*x.price,0),1000000);
assert.equal(sql.prepare('SELECT machine_id FROM documents WHERE id=?').get(delivery.id).machine_id,machine.id);
assert.equal(sql.prepare('SELECT machine_id FROM documents WHERE id=?').get(companion.id).machine_id,machine.id);
await submit('winter-storage',{machine_id:machine.id,location:'Regal A',received:'2025-12-01'});
const storage=sql.prepare("SELECT id FROM winter_storage WHERE machine_id=?").get(machine.id);
await submit('winter-storage',{return_id:storage.id,returned:'2026-03-01'});
console.log('PASS Beratung bis Installation, Abo-Offerte, Lieferschein, Fakturierung, erster Service und Winterlager.');

const sr={order_key:'sr-test',customer_id:'c',quantity:2,model:'racer',variant:'2 Gruppen',notes:'Farbe auf Anfrage',delivery_day:''};
assert.equal((await call('/api/sanremo-order',sr)).status,200);
assert.equal((await call('/api/sanremo-order',sr)).status,200);
assert.equal(sql.prepare('SELECT count(*) n FROM sanremo_orders').get().n,1);
assert.equal((await call('/api/sanremo-order',{...sr,variant:'nicht vorhanden'})).status,400);
assert.equal((await call('/api/sanremo-order',{...sr,revision:1,quantity:3})).status,200);
assert.equal((await call('/api/sanremo-confirm',{id:sr.order_key,revision:2})).status,400);
assert.equal((await call('/api/sanremo-order',{...sr,revision:3})).status,400);
assert.equal((await call('/api/sanremo-order',sr,env,'tech@example.invalid')).status,403);
const srDoc=await call('/api/sanremo-pdf/sr-test');
assert.equal(srDoc.status,200);assert.equal(Buffer.from(await srDoc.arrayBuffer()).subarray(0,4).toString(),'%PDF');
for(const file of ['sr-racer.webp','sr-sheet-9.webp'])assert.equal((await call('/api/sanremo-image/'+file)).headers.get('Content-Type'),'image/webp');
console.log('PASS Sanremo-Bestellung, PDF, Produktbild, Grafik und Bürorechte');

const state=(await (await call('/api/state')).json()),unit=state.machineOrders.find(o=>o.parent===sr.order_key&&o.payload.unit===1);
assert.equal(unit.family,'Sanremo');assert.equal(state.machineOrders.filter(o=>o.parent===sr.order_key).length,3);
const srOffer={...offer,machine_order_id:unit.id,sale_abo_variant:'Racer 2 GR',lines:[{label:'Sanremo Café Racer',qty:1,price:8000},{label:'Installationspauschale',qty:1,price:500}]};
const doc=await submit('documents',srOffer);
const abo=sql.prepare('SELECT * FROM documents WHERE sale_abo_parent=?').get(doc.id);
assert.equal(JSON.parse(abo.lines)[0].price,155000);assert.equal(JSON.parse(abo.abo_snapshot).brand,'Sanremo');
assert.equal((await call('/api/documents/'+abo.id+'/pdf')).status,200);
await submit('documents',{...srOffer,id:doc.id,status:'Angenommen'});
const work=await submit('order-confirmed',{id:unit.id});
await submit('machine-preparation',{id:unit.id,serial:'SANR-1234',previous:''});
await submit('machine-fulfilment',{id:doc.id,step:'deliver'});
await submit('report-start',{id:work.id});
await submit('jobs',{id:work.id,submit_report:true,status:'In Arbeit',report:'Installiert',minutes:60,service_date:'2026-12-02'});
await submit('review',{id:work.id,approve:true});
const sm=sql.prepare("SELECT * FROM machines WHERE serial='SANR-1234'").get();assert.equal(sm.brand,'Sanremo');assert.equal(sm.model,'Café Racer');
const si=sql.prepare('SELECT * FROM documents WHERE source_id=?').get(doc.id);assert.equal(si.status,'Entwurf');assert.equal(si.machine_id,sm.id);
assert.equal(JSON.parse(si.lines).reduce((sum,x)=>sum+x.qty*x.price,0),850000);
assert.equal(sql.prepare('SELECT machine_id FROM documents WHERE id=?').get(abo.id).machine_id,sm.id);
console.log('PASS Sanremo-Verkauf, separates Abo-PDF, Aufbereitung, Auslieferung, Maschinenportfolio und Rechnung');
await submit('sanremo-order',{...sr,order_key:'grinder',quantity:1,model:'xone',variant:'Standard'});
const grinderQuote={...srOffer,machine_order_id:'sr-grinder-1',lines:[{label:'X-ONE',qty:1,price:1200}],sale_abo_variant:''};
assert.equal((await call('/api/documents',grinderQuote)).status,400);
const grinder=await submit('documents',{...grinderQuote,sale_abo_year:210});
assert.equal(JSON.parse(sql.prepare('SELECT lines FROM documents WHERE sale_abo_parent=?').get(grinder.id).lines)[0].price,21000);
console.log('PASS Individuelles Abo für Kaffeemühle ohne hinterlegten Jahrestarif');

for(const [model,variant,year] of [['opera','3 Gruppen',2150],['zoe','2 Gruppen · SED',1350]]){
  const key='test-'+model;
  await submit('sanremo-order',{...sr,order_key:key,quantity:1,model,variant});
  const path='/api/machine-quote-draft/sr-'+key+'-1';
  assert.equal((await call(path,null,env,'tech@example.invalid')).status,403);
  const {draft}=await (await call(path)).json();
  assert.equal(draft.customer_id,'c');
  assert.equal(draft.lines[0].price,'');
  assert.equal(draft.lines[1].price,500);
  const form={...draft,lines:draft.lines.map((l,i)=>({...l,qty:String(l.qty),price:String(i===0?4500:l.price)})),source_id:'',abo_document:false,vat:'8.1',offer_until:'',discount_mode:'Prozent',discount_value:'0'};
  const {id}=await submit('documents',form);
  assert.equal((await submit('documents',form)).id,id);
  assert.equal((await (await call(path)).json()).document_id,id);
  const children=sql.prepare('SELECT * FROM documents WHERE sale_abo_parent=?').all(id);
  assert.equal(children.length,1);
  assert.equal(JSON.parse(children[0].lines)[0].price,year*100);
  for(const status of ['Versendet','Angenommen','Angenommen']){
    await submit('documents',{...form,id,status});
    const saved=sql.prepare('SELECT status FROM documents WHERE id=?').get(id);
    assert.equal(saved.status,status);
    assert.deepEqual(sql.prepare('SELECT id,status FROM documents WHERE sale_abo_parent=?').all(id).map(d=>[d.id,d.status]),[[children[0].id,'Entwurf']]);
  }
  for(const doc of [id,children[0].id]){
    const pdf=await call('/api/documents/'+doc+'/pdf');
    assert.equal(pdf.status,200);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
  }
}
console.log('PASS Opera und Zoe: Bestellentwurf, Speichern, Wiederöffnen und beide Offert-PDFs');

const coffee={label:'Kaffee',shop_key:'cc-1',qty:2,price:26.5,bill_price:26.5};
const shopQuote=await submit('documents',{kind:'Offerte',status:'Entwurf',customer_id:'c',lines:[coffee]});
assert.equal(sql.prepare('SELECT vat FROM documents WHERE id=?').get(shopQuote.id).vat,260);
const shipBody={kind:'Lieferschein',status:'Entwurf',customer_id:'c',delivery_address:'Musterstrasse 1',delivery_method:'Post',postage_service:'PostPac Economy',postage_weight:'1500',delivery_date:'2026-12-04',lines:[coffee]};
const shopSlip=await submit('documents',shipBody);
await submit('dispatch-sent',{id:shopSlip.id});
const coffeeInvoice=sql.prepare('SELECT * FROM documents WHERE source_id=?').get(shopSlip.id);
assert.equal(coffeeInvoice.vat,260);assert.equal(coffeeInvoice.status,'Entwurf');
assert.equal(JSON.parse(coffeeInvoice.lines)[0].price,2650);
assert.equal(JSON.parse(coffeeInvoice.lines).at(-1).price,Math.round(900/1.026));
assert.equal((await call('/api/documents',{...shipBody,lines:[coffee,{...coffee,shop_key:'cc-12'}]})).status,400);
const cupQuote=await submit('documents',{kind:'Offerte',status:'Entwurf',customer_id:'c',lines:[{...coffee,shop_key:'cc-12',price:10.5}]});
assert.equal(sql.prepare('SELECT vat FROM documents WHERE id=?').get(cupQuote.id).vat,810);
assert.equal((await call('/api/documents',{...shipBody,lines:[{...coffee,shop_key:'cc-6',bill_price:''}]})).status,400);
console.log('PASS Coffeeconcept: Warenofferte ohne Maschine, Versand mit Rechnungsentwurf und Porto, Preisbestätigung, MWST');

const page=await (await call('/buero')).text();
const dispensers=JSON.parse(page.match(/,britaModels=(\[[^\n]+\]);/)[1]);
assert.equal(dispensers.length,7);
for(const model of dispensers){
  assert.ok(model.image.startsWith('https://cdn.brita.net/')&&!model.image.includes('placeholder'));
  await submit('sanremo-order',{...sr,quantity:1,model:model.id,variant:model.variants[0],order_key:model.id});
  const unitId='sr-'+model.id+'-1';
  const {draft}=await (await call('/api/machine-quote-draft/'+unitId)).json();
  assert.equal(JSON.parse(draft.order_snapshot).model,'BRITA '+model.name);
  assert.ok((await call('/api/sanremo-pdf/'+model.id)).headers.get('Content-Disposition').includes('BRITA'));
  if(model.id!=='brita-aquarite')continue;
  const priced={...draft,sale_abo_year:400,lines:draft.lines.map((l,i)=>({...l,price:i?500:3000}))};
  const q=await submit('documents',priced);
  assert.equal(JSON.parse(sql.prepare('SELECT abo_snapshot FROM documents WHERE sale_abo_parent=?').get(q.id).abo_snapshot).brand,'BRITA');
  await submit('documents',{...priced,id:q.id,status:'Angenommen'});
  const job=await submit('order-confirmed',{id:unitId});
  await submit('machine-preparation',{id:unitId,serial:'BRITA-TEST-001',previous:''});
  await submit('machine-fulfilment',{id:q.id,step:'deliver'});
  await submit('report-start',{id:job.id});
  await submit('jobs',{id:job.id,submit_report:true,status:'In Arbeit',report:'Installiert',minutes:60,service_date:'2026-12-02'});
  await submit('review',{id:job.id,approve:true});
  const machine=sql.prepare("SELECT * FROM machines WHERE serial='BRITA-TEST-001'").get();
  assert.equal(machine.brand,'BRITA');assert.equal(machine.model,model.name);assert.equal(machine.customer_id,'c');
  const invoice=sql.prepare('SELECT * FROM documents WHERE source_id=?').get(q.id);
  assert.equal(invoice.machine_id,machine.id);assert.equal(invoice.status,'Entwurf');
  assert.equal(JSON.parse(invoice.lines).reduce((sum,x)=>sum+x.qty*x.price,0),350000);
}
console.log('PASS Alle BRITA-Modelle im Bestellformular, Aquarite bis Installationsrapport und Rechnungsentwurf');

const salesBody={kind:'Offerte',status:'Entwurf',customer_id:'c',lines:[
  {...coffee,qty:3,price:19.95},{shop_key:'cc-2',label:'Kaffee',qty:2,price:12.35}
],discount_mode:'Prozent',discount_value:12.5};
const offerForShipping=await submit('documents',salesBody);
const conversion={id:offerForShipping.id};
assert.equal((await call('/api/shipping-from-offer',conversion)).status,400);
await submit('documents',{...salesBody,id:offerForShipping.id,status:'Angenommen'});
sql.prepare("UPDATE customers SET address='Rechnungsadresse 1',delivery_address='Lieferadresse 2' WHERE id='c'").run();
assert.equal((await call('/api/shipping-from-offer',conversion,env,'tech@example.invalid')).status,403);
const slips=await Promise.all([submit('shipping-from-offer',conversion),submit('shipping-from-offer',conversion)]);
assert.equal(slips[0].id,slips[1].id);
const dispatchId=slips[0].id;
const dispatchRecord=sql.prepare('SELECT * FROM documents WHERE id=?').get(dispatchId);
assert.equal(dispatchRecord.kind,'Lieferschein');assert.equal(dispatchRecord.status,'Entwurf');
assert.equal(dispatchRecord.address,'Lieferadresse 2');
assert.deepEqual(JSON.parse(dispatchRecord.lines).map(l=>[l.shop_key,l.qty,l.bill_price]),[['cc-1',3,1995],['cc-2',2,1235]]);
assert.equal(sql.prepare('SELECT count(*) n FROM documents WHERE source_id=?').get(dispatchId).n,0);
assert.equal((await call('/api/dispatch-sent',{id:dispatchId})).status,400); // Porto noch offen
await submit('documents',{id:dispatchId,status:'Entwurf',postage_service:'Eigener Tarif',postage_manual:'10.26',delivery_address:'Lieferadresse 2',delivery_method:'Post',delivery_date:'2026-12-05'});
const shipped=await submit('dispatch-sent',{id:dispatchId});
assert.equal((await submit('dispatch-sent',{id:dispatchId})).invoice_id,shipped.invoice_id);
const billed=sql.prepare('SELECT * FROM documents WHERE id=?').get(shipped.invoice_id);
assert.equal(billed.address,'Rechnungsadresse 1');assert.equal(billed.status,'Entwurf');assert.equal(billed.vat,260);
assert.deepEqual(JSON.parse(billed.lines).map(l=>[l.qty,l.price]),[[3,1995],[2,1235],[1,1000]]);
assert.equal(billed.discount_cents,1057);assert.equal(billed.discount_mode,'CHF');assert.equal(billed.discount_value,10.57);
assert.equal((await submit('shipping-from-offer',conversion)).id,dispatchId);
assert.equal((await call('/api/documents',{...salesBody,id:offerForShipping.id,status:'Entwurf'})).status,409);
assert.equal((await call('/api/documents/'+shipped.invoice_id+'/pdf')).status,200);
console.log('PASS angenommene Warenofferte: eine Lieferung, abweichende Lieferadresse, individuelle Preise, Rabatt auf Ware, Porto und einmalige Rechnung');

// Five customer-service workflows use only local fixtures and synthetic providers.
{
  const route='/api/kundenservice',customer='c',machine='m';
  const save=async(op,data={})=>submit('kundenservice',{op,...data});
  await save('site',{customer,name:'Testfiliale',address:'Testweg 8',access_note:'Rampe 1',delivery_note:'Warenannahme'});
  const site=sql.prepare('SELECT id FROM cs_sites WHERE customer_id=?').get(customer).id;
  await save('contact',{customer,site,name:'Testkontakt',phone:'0440000000'});
  await save('assign',{customer,site,machine});
  assert.equal(sql.prepare('SELECT location FROM machines WHERE id=?').get(machine).location,'Testweg 8');
  await save('note',{customer,machine,channel:'Telefon',note:'Test Rückruf',due:'2020-01-01',owner:'admin@example.invalid'});
  let state=await (await call('/api/state')).json();
  assert.equal(state.customerTasks.calls.at(0).note,'Test Rückruf');
  assert.match(await (await call(route+'?view=kunde&customer=c')).text(),/Testfiliale/);
  await save('call-done',{id:state.customerTasks.calls[0].id});
  add('documents',{id:'cs-offer',customer_id:customer,customer_name:'Testfirma',kind:'Offerte',status:'Entwurf',created:new Date().toISOString(),lines:'[]'});
  await save('quote-days',{id:'cs-offer',days:12});
  sql.exec("UPDATE documents SET status='Versendet' WHERE id='cs-offer'");
  assert.equal(sql.prepare("SELECT julianday(due)-julianday(sent) d FROM cs_quotes WHERE document_id='cs-offer'").get().d,12);
  assert.match(await (await call(route+'?view=aufgaben')).text(),/cs-offer/);
  sql.exec("UPDATE documents SET status='Abgelehnt' WHERE id='cs-offer'");
  assert.doesNotMatch(await (await call(route+'?view=aufgaben')).text(),/cs-offer/);
  await save('qr-create',{machine});
  const token=sql.prepare('SELECT token FROM cs_qr WHERE machine_id=?').get(machine).token;
  const page=await (await call(route+'?view=maschine&machine=m')).text();
  assert.match(page,/<svg class="qr"/);
  const publicPath='/meldung/'+token,publicPage=await call(publicPath,null,env,'');
  assert.equal(publicPage.status,200);
  const qrHtml=await publicPage.text();
  assert.doesNotMatch(qrHtml,/Testfirma|Testweg|admin@example|Rampe 1/);
  const version=qrHtml.match(/name="pikett_consent" required value="([^"]+)"/)[1];
  assert.match(qrHtml,/id="pikett-terms" hidden disabled/);
  assert.doesNotMatch(qrHtml,/type="checkbox"[^>]*checked/);
  const nonce=crypto.randomUUID(),form={detail:'Wasserverlust Test',reporter:'Testperson',phone:'079 555 01 00',urgency:'Dringend / Pikett',nonce,photo:'data:image/jpeg;base64,/9j/2Q=='};
  for(const consent of [undefined,false,'alte Fassung']){
    assert.equal((await call(publicPath,{...form,pikett_consent:consent},env,'')).status,400);
  }
  assert.equal(sql.prepare('SELECT count(*) n FROM cs_submissions WHERE nonce=?').get(nonce).n,0);
  form.pikett_consent=version;
  let res=await call(publicPath,form,env,'');assert.equal(res.status,200,await res.text());
  assert.equal((await call(publicPath,form,env,'')).status,200);
  const js=sql.prepare("SELECT j.* FROM cs_submissions s JOIN jobs j ON j.id=s.job_id WHERE s.nonce=?").all(nonce);
  assert.equal(js.length,1);assert.equal(js[0].customer_id,customer);assert.equal(js[0].address,'Testweg 8');assert.equal(Boolean(js[0].report_started),false);
  assert.equal(sql.prepare('SELECT count(*) n FROM photos WHERE job_id=?').get(js[0].id).n,1);
  const consent=sql.prepare('SELECT * FROM pikett_consents WHERE job_id=?').get(js[0].id);
  assert.equal(consent.reporter,form.reporter);assert.equal(consent.version,version);assert.ok(consent.accepted_at);
  assert.match(consent.terms,/gutem Glauben/);
  const caseHtml=await (await call('/api/case-work?job='+js[0].id)).text();
  assert.match(caseHtml,/Bestätigte Fassung/);
  await save('qr-revoke',{machine});assert.equal((await call(publicPath,null,env,'')).status,404);
  assert.equal((await call(route+'?view=status',null,env,'tech@example.invalid')).status,403);
  assert.equal((await call(route,{op:'qr-create',machine},env,'tech@example.invalid')).status,403);
  assert.equal((await call(route+'?view=aufgaben',null,env,'')).status,401);
  const backupHeaders={'x-backup-key':'test-key','x-backup-outcome':'OK'};
  let u=await worker.fetch(new Request('https://test.invalid/api/backup-status',{method:'POST',headers:backupHeaders}),env);
  assert.equal(u.status,403);
  u=await worker.fetch(new Request('https://test.invalid/api/backup-status',{method:'POST',headers:backupHeaders}),{...env,SERVORA_BACKUP_STATUS_KEY:'test-key'});assert.equal(u.status,200);
  assert.equal((await call('/api/bexio',{offset:0})).status,400);
  const failed=sql.prepare("SELECT id FROM cs_integrations WHERE kind='bexio' AND outcome='Fehler' ORDER BY rowid DESC").get();
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async()=>Response.json([]);
    assert.equal((await call(route,{op:'retry',id:failed.id},{...env,BEXIO_API_TOKEN:'test-token'})).status,200);
  }finally{globalThis.fetch=original;}
  const mail=await worker.fetch(new Request('https://test.invalid/api/webhook/mail',{method:'POST',headers:{'x-pks-inbox-key':'local-test','content-type':'application/json'},body:JSON.stringify({sender:'recipient@example.invalid',subject:'Kontakt Testnachricht',body:'Guten Tag',message_id:'cs-mail'})}),{...env,PKS_INBOX_SECRET:'local-test'});
  assert.equal(mail.status,200,await mail.text());
  assert.match(await (await call(route+'?customer=c')).text(),/Kontakt Testnachricht/);
  const health=await (await call(route+'?view=status')).text();
  assert.match(health,/Wiederherstellung geprüft/);assert.match(health,/Kontaktimport|Kontakte verarbeitet/);
  assert.doesNotMatch(health,/test-token|recipient@example.invalid/);
  console.log('PASS Kundenverlauf, Rückruf, Offertennachfassung, Filialen, QR-Störung mit Foto und Duplikatschutz, Rollen, Statusmeldungen und Importwiederholung.');
}

{
  const res=await call('/meldung/kundendienst',null,env,'');
  assert.equal(res.status,200);assert.equal(res.headers.get('x-servora-intake'),'1');
  const page=await res.text();
  for(const field of ['reporter','phone','urgency','address','business'])assert.match(page,new RegExp('name="'+field+'"[^>]*required'));
  const data={reporter:'Muster Melderin',phone:'+41 55 555 01 00',detail:'Pumpe undicht',urgency:'Dringend / Pikett',business:'Testbetrieb',address:'Testweg 5',nonce:crypto.randomUUID()};
  assert.equal((await call('/meldung/kundendienst',data,env,'')).status,400);
  data.pikett_consent=page.match(/name="pikett_consent" required value="([^"]+)"/)[1];
  for(const key of ['phone','reporter','urgency','address'])assert.equal((await call('/meldung/kundendienst',{...data,[key]:''},env,'')).status,400);
  for(let n=0;n<2;n++)assert.equal((await call('/meldung/kundendienst',data,env,'')).status,200);
  const job=sql.prepare("SELECT j.* FROM public_fault_intake i JOIN jobs j ON j.id=i.job_id WHERE i.nonce=?").get(data.nonce);
  assert.equal(sql.prepare('SELECT version FROM pikett_consents WHERE job_id=?').get(job.id).version,data.pikett_consent);
  assert.equal(job.priority,'Dringend');assert.equal(job.phone,data.phone);assert.equal(job.reporter_name,data.reporter);assert.equal(job.reported_urgency,data.urgency);
  assert.equal(job.customer_id,null);assert.equal(job.immediate,0);
  sql.prepare('UPDATE jobs SET customer_id=?,machine_id=?,staff_id=? WHERE id=?').run('c','m','t',job.id);
  add('stock',{id:'wait-pump',name:'Testpumpe',sku:'TESTPUMP',quantity:0});
  const step={job:job.id,op:'case-step',step:'Ersatzteil fehlt',owner:'t',qty:1,sku:'TESTPUMP',note:'Pumpe nachliefern',version:''};
  assert.equal((await call('/api/case-work',step,env,'tech@example.invalid')).status,200);
  assert.equal((await call('/api/case-work',step)).status,400);
  const current=async()=>(await (await call('/api/state')).json()).caseSteps.find(s=>s.job_id===job.id).current_step;
  assert.equal(await current(),'Ersatzteil fehlt');
  await submit('job-material-plan',{action:'order',job_id:job.id,stock_id:'wait-pump'});
  const po=sql.prepare("SELECT id FROM purchase_requests WHERE stock_id='wait-pump' AND status='Freigegeben'").get();
  await submit('purchase',{receive:true,id:po.id});assert.equal(await current(),'Folgetermin vereinbaren');
  sql.prepare("UPDATE jobs SET start='2030-01-07T09:00' WHERE id=?").run(job.id);assert.equal(await current(),'Termin vereinbart');
  const claim={op:'case-warranty',job:job.id,status:'Gutschrift ausstehend',reference:'RMA-123',supplier:'Testlieferant',expected:'176.55',returned:'2026-12-02',tracking:'TEST',version:''};
  assert.equal((await call('/api/case-work',claim,env,'tech@example.invalid')).status,400);
  assert.equal((await call('/api/case-work',claim)).status,200);
  const office=await (await call('/api/case-work?job='+job.id)).text();
  assert.match(office,/176.55/);assert.match(office,/RMA-123/);assert.match(office,/Termin ·/);
  assert.doesNotMatch(await (await call('/api/case-work?job='+job.id,null,env,'tech@example.invalid')).text(),/RMA-123|Testlieferant/);
  const photo=sql.prepare("SELECT p.id,p.job_id FROM photos p JOIN cs_submissions s ON s.job_id=p.job_id WHERE p.caption='Kundenfoto zur Störung' LIMIT 1").get();
  assert.ok(photo);assert.equal((await call('/api/photo/'+photo.id)).status,200);
  assert.notEqual((await call('/api/photo/'+photo.id,null,env,'tech@example.invalid')).status,200);
  const source=readFileSync('worker/index.js','utf8');
  assert.ok(source.indexOf("jobSectionPanel('fault-photos'")<source.indexOf("if(!record.report_started){",source.indexOf('function jobForm(')));
  console.log('PASS Öffentliche Meldung, Pflichtfelder, Pikett, Auftragfoto ohne Rapport, Wareneingang und Folgetermin, RMA und Rollentrennung.');
}

{
  const vm=await import('node:vm'),src=readFileSync('worker/index.js','utf8');
  const state=await (await call('/api/state')).json(),target={};
  const model=state.machines.find(m=>m.id==='m');
  const fixture=state.customers.find(c=>c.id===model.customer_id);fixture.phone='+41 44 321 00 67';
  const context=vm.createContext({state,$:()=>target,esc:String,button:(s,a)=>String(a),customerDestination:c=>c.address,phoneLink:String,localDate:String});
  vm.runInContext(src.slice(src.indexOf('  function searchCRM('),src.indexOf('  function dispositionBoard(')),context);
  for(const needle of [model.serial,'0443210067','Testfiliale']){
    context.needle=needle;vm.runInContext('searchCRM(needle)',context);
    assert.match(target.innerHTML,/data-fault-customer="c"/);assert.match(target.innerHTML,/Letzter Service/);
  }
  console.log('PASS Schnellsuche nach Filiale, Schweizer Direktnummer und Maschinen-Seriennummer.');
}

{
  const machine='m',route='/api/kundenservice';
  await submit('kundenservice',{op:'qr-create',machine});
  const url='/meldung/'+sql.prepare('SELECT token FROM cs_qr WHERE machine_id=?').get(machine).token;
  const configured={...env,TWILIO_ACCOUNT_SID:'AC_test',TWILIO_API_KEY_SID:'SK_test',TWILIO_API_KEY_SECRET:'fixture',TWILIO_MESSAGING_SERVICE_SID:'MG_test'};
  const original=globalThis.fetch;
  let count=0,failure=false;
  const data={reporter:'Testmeldung',phone:'0041 (0)79 555 02 03',urgency:'Normal',detail:'Test mit SMS',nonce:crypto.randomUUID()};
  try{
    globalThis.fetch=async(u,opts)=>{
      count++;
      assert.equal(u,'https://api.twilio.com/2010-04-01/Accounts/AC_test/Messages.json');
      assert.equal(opts.body.get('To'),'+41795550203');
      assert.match(opts.body.get('Body'),/Störungsmeldung erhalten.*innerhalb von 24 Stunden/);
      assert.ok(sql.prepare('SELECT 1 FROM cs_submissions WHERE nonce=?').get(data.nonce));
      if(failure)throw Error('simulated timeout');
      return Response.json({sid:'SM'+'a'.repeat(32),status:'queued'},{status:201});
    };
    assert.equal((await call(url,{...data,phone:'044 555 00 01'},configured,'')).status,400);
    assert.equal(count,0);
    for(let i=0;i<2;i++)assert.equal((await (await call(url,data,configured,'')).json()).sms,'accepted');
    assert.equal(count,1);
    assert.equal(sql.prepare('SELECT count(*) n FROM pikett_consents p JOIN cs_submissions s ON s.job_id=p.job_id WHERE s.nonce=?').get(data.nonce).n,0);
    data.nonce=crypto.randomUUID();failure=true;
    for(let i=0;i<2;i++)assert.equal((await (await call(url,data,configured,'')).json()).sms,'unconfirmed');
    assert.equal(count,2);
    assert.equal(sql.prepare('SELECT sms_state FROM cs_submissions WHERE nonce=?').get(data.nonce).sms_state,'unknown');
    data.nonce=crypto.randomUUID();
    assert.equal((await (await call(url,data,env,'')).json()).sms,'unconfirmed');assert.equal(count,2);
    assert.equal(sql.prepare('SELECT sms_state FROM cs_submissions WHERE nonce=?').get(data.nonce).sms_state,'unconfigured');
    const other=await call('/meldung/kundendienst',{...data,nonce:crypto.randomUUID(),business:'Test',address:'Testweg 3'},configured,'');
    assert.equal(other.status,200);assert.equal(count,2);
    assert.match(await (await call(route+'?view=status')).text(),/Twilio-Zugang und SMS-Absender/);
    console.log('PASS QR-SMS nach Speicherung, Mobilnummer, 24-Stunden-Text, Duplikate, Timeout, fehlender Anbieter und Abgrenzung zum allgemeinen Formular.');
  }finally{globalThis.fetch=original;}
}

{
  const contractId='abc12345-0000-4000-8000-000000000001';
  add('documents',{id:contractId,kind:'Abovertrag',customer_id:'c',status:'Entwurf',customer_name:'Testfirma',created:'2026-12-02T10:00:00Z',lines:'[]',vat:810});
  const number=sql.prepare('SELECT document_number FROM documents WHERE id=?').get(contractId).document_number;
  assert.match(number,/^ABO-/);
  const pdf=await call('/api/documents/'+contractId+'/pdf');
  assert.equal(pdf.status,200);
  assert.ok(pdf.headers.get('Content-Disposition').includes('Abovertrag-'+number+'.pdf'));
  console.log('PASS Vertragsnummer mit ABO-Kürzel im gespeicherten Abo und beim PDF-Download.');
}

{
  const sales='/api/vertrieb';
  async function submitSales(fields,email='admin@example.invalid'){
    return worker.fetch(new Request('https://test.invalid'+sales,{method:'POST',headers:{origin:'https://test.invalid','oai-authenticated-user-id':email,'oai-authenticated-user-email':email},body:new URLSearchParams(fields)}),env);
  }
  for(const view of ['','finder','bestand','kampagnen']){
    const r=await call(sales+'?view='+view);
    assert.equal(r.status,200,view+' '+(await r.clone().text()).slice(-250));
  }
  const c={op:'new',name:'Testbäckerei Verkauf AG',region:'Dietikon',sector:'Bäckereien',source:'Eigene Recherche',value:'2500',campaign:'Kaffee-Check',referrer:'Test',reason:'Neue Filiale'};
  const fresh=await submitSales(c);assert.equal(fresh.status,303,await fresh.clone().text());
  const key=new URL(fresh.headers.get('location'),'https://test.invalid').searchParams.get('id');
  const read=()=>sql.prepare('SELECT * FROM sales_opportunities WHERE id=?').get(key);
  assert.equal(read().value_cents,250000);assert.ok(read().due);
  const again=await submitSales(c);assert.equal(again.headers.get('location'),fresh.headers.get('location'));
  assert.equal((await submitSales({...c,name:'Testfirma'})).status,400);
  assert.equal((await call(sales,null,env,'tech@example.invalid')).status,403);
  assert.equal((await submitSales(c,'tech@example.invalid')).status,403);
  assert.equal((await submitSales({op:'tip',job:'service',reason:'Kunde fragt nach einem Wartungsabo'},'tech@example.invalid')).status,303);
  assert.equal((await submitSales({op:'tip',job:'nicht-mein-auftrag',reason:'Test'},'tech@example.invalid')).status,400);
  assert.equal((await submitSales({op:'draft',id:key,revision:read().revision,draft:'Mein persönlicher Text'})).status,303);assert.equal(read().draft,'Mein persönlicher Text');
  assert.equal((await submitSales({op:'block',id:key,revision:read().revision})).status,303);
  assert.equal((await submitSales({op:'draft',id:key,revision:read().revision,draft:'Gesperrt'})).status,400);
  assert.equal((await submitSales({op:'unblock',id:key,revision:read().revision})).status,303);
  const r=await submitSales({op:'edit',id:key,revision:read().revision,phase:'Gewonnen',value:'2500',campaign:'Kaffee-Check',referrer:'Test'});assert.equal(r.status,303);assert.ok(read().won_on);assert.equal(read().due,'');
  const dashboard=await (await call(sales)).text();assert.match(dashboard,/Neukunden gewonnen diesen Monat<strong>1/);
  const campaign=await (await call(sales+'?view=kampagnen')).text();assert.match(campaign,/Kaffee-Check/);
  console.log('PASS Vertriebsdashboard, Bestandsanalyse, Dubletten, Rollen, Technikerhinweis, Entwurf, Kontaktsperre, Wiedervorlage, Abschluss und Kampagne.');
}

{
  const path='/api/vertrieb';
  let page=await (await call(path+'?view=finder')).text();
  assert.match(page,/Hotel Conti Dietikon/);assert.match(page,/Steiner-Beck Dietikon/);assert.match(page,/Integration ausstehend/);
  page=await (await call(path+'?view=finder&region=Dietikon&sector=Restaurants')).text();
  assert.match(page,/Taverne zur Krone/);assert.doesNotMatch(page,/Landgasthof Leuen|Hotel Conti Dietikon/);
  const previousFetch=globalThis.fetch;
  try{
    let outbound=0;
    globalThis.fetch=async(url,options)=>{
      outbound++;assert.equal(url,'https://api.openai.com/v1/responses');
      const body=JSON.parse(options.body);assert.deepEqual(JSON.parse(body.input),{gemeinde:'Dietikon',land:'Schweiz',branche:'Hotels'});
      const entry={name:'Musterhotel Recherche',gemeinde:'Dietikon',quelle:'https://hotel.example.invalid/betrieb',beobachtung:'Frühstück',gespraechsidee:'Kapazität besprechen'};
      return Response.json({output:[{type:'web_search_call',status:'completed',action:{sources:[{url:entry.quelle}]}},{type:'message',content:[{type:'output_text',text:JSON.stringify({betriebe:[entry,{...entry,name:'Ohne Quellenbeleg',quelle:'https://other.example.invalid/'},{...entry,name:'Falscher Ort',gemeinde:'Bern'}]})}]}]});
    };
    const request=(email,options)=>worker.fetch(new Request('https://test.invalid'+path,{method:'POST',headers:{origin:'https://test.invalid','oai-authenticated-user-id':email,'oai-authenticated-user-email':email},body:new URLSearchParams({op:'research',region:'Dietikon',sector:'Hotels'})}),options);
    const configured={...env,SERVORA_AI_KEY:'test',SERVORA_AI_MODEL:'test'};
    assert.equal((await request('tech@example.invalid',configured)).status,403);assert.equal(outbound,0);
    assert.equal((await request('admin@example.invalid',env)).status,400);assert.equal(outbound,0);
    const result=await request('admin@example.invalid',configured);assert.equal(result.status,200);assert.equal(outbound,1);
    const html=await result.text();assert.match(html,/Musterhotel Recherche/);assert.doesNotMatch(html,/Falscher Ort|Ohne Quellenbeleg/);
    assert.equal(sql.prepare("SELECT count(*) n FROM sales_opportunities WHERE name='Musterhotel Recherche'").get().n,0);
  }finally{globalThis.fetch=previousFetch;}
  console.log('PASS KI-Neukundenfinder: lokale Recherche, Filter, Bürorechte, echte Quellenbedingung im simulierten Anbieteraufruf und Übernahme erst per Formular.');
}

add('jobs',{...job,id:'support-only',type:'Wartung',resolution:'Telefonisch erledigt',report_started:null,review_state:'Entwurf',completed_at:'2027-12-19T12:00:00Z'});
const beforeDue=sql.prepare("SELECT service_due FROM machines WHERE id='m'").get().service_due;
assert.equal((await call('/api/state')).status,200);
assert.equal(sql.prepare("SELECT count(*) n FROM service_tasks WHERE source_job_id='support-only'").get().n,0);
assert.equal(sql.prepare("SELECT service_due FROM machines WHERE id='m'").get().service_due,beforeDue);
console.log('PASS phone-only closure does not advance the machine service cycle on reload');
