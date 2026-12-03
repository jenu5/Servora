import {readFileSync,readdirSync,writeFileSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';
process.on('uncaughtException',e=>{console.error(e.name+': '+e.message);process.exit(1)});
const {default:worker}=await import('../dist/server/index.js');const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+f,'utf8'));
function add(t,v){const a={...v};for(const c of sql.prepare('PRAGMA table_info('+t+')').all())if(!(c.name in a)&&c.notnull&&c.dflt_value===null)a[c.name]=c.type==='INTEGER'?0:'';const k=Object.keys(a);sql.prepare('INSERT INTO '+t+'('+k.join(',')+') VALUES('+k.map(()=>'?').join(',')+')').run(...k.map(x=>a[x]))}
const DB={prepare(s){const st=sql.prepare(s);return{bind(...p){return{first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>({meta:st.run(...p)})}}}},async batch(sts){sql.exec('BEGIN');try{const r=[];for(const s of sts)r.push(await s.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
add('customers',{id:'c',name:'Testfirma',contact:'Anna Muster',address:'Musterweg 1, 8953 Dietikon',email:'recipient@example.invalid'});add('machines',{id:'m',customer_id:'c',brand:'Thermoplan',model:'BW4',serial:'TEST-MAIL'});add('staff',{id:'t',role:'Technik',email:'tech@example.invalid'});
const env={DB,PKS_ADMIN_EMAILS:'admin@example.invalid'};
async function call(path,body,options=env,email='admin@example.invalid'){return worker.fetch(new Request('https://test.invalid'+path,{method:body?'POST':'GET',headers:{origin:'https://test.invalid','content-type':'application/json','oai-authenticated-user-id':email,'oai-authenticated-user-email':email},body:body?JSON.stringify(body):undefined}),options)}
const config={abo_family:'bw4',abo_variant:'CT1',abo_mode:'Standard',abo_addons:'["2G"]'};
const r=await call('/api/documents',{kind:'Abovertrag',customer_id:'c',machine_id:'m',status:'Entwurf',abo_document:true,abo_config:config,contract_start:'2027-01-01',vat:8.1,lines:[{label:'tampered',qty:1,price:1}]});const doc=await r.json();assert.equal(r.status,200,JSON.stringify(doc));
const saved=sql.prepare('SELECT * FROM documents WHERE id=?').get(doc.id);assert.equal(JSON.parse(saved.lines)[0].price,194000);assert.equal(saved.vat,810);assert.equal(saved.contract_end,'2027-12-31');assert.equal(sql.prepare('SELECT abo_family FROM machines').get().abo_family,'');
const message={document_id:doc.id,request_id:crypto.randomUUID(),to:'recipient@example.invalid',subject:'Test Abovertrag',body:'Fiktive Testnachricht'};
assert.equal((await call('/api/document-send',message)).status,400);assert.equal(sql.prepare('SELECT count(*) n FROM document_emails').get().n,0);
const ready={...env,M365_TENANT_ID:'test',M365_CLIENT_ID:'test',M365_CLIENT_SECRET:'test',PKS_MAIL_SENDER:'sender@example.invalid'};
const original=globalThis.fetch;let sends=0,fail=false;globalThis.fetch=async(url,init)=>{if(String(url).includes('oauth2'))return Response.json({access_token:'mock-token'});assert.match(String(url),/sender%40example.invalid\/sendMail$/);const m=JSON.parse(init.body);assert.equal(m.message.toRecipients[0].emailAddress.address,message.to);assert.equal(m.message.attachments[0].contentType,'application/pdf');assert.equal(Buffer.from(m.message.attachments[0].contentBytes,'base64').subarray(0,4).toString(),'%PDF');sends++;if(fail)throw Error('network');return new Response(null,{status:202})};
try{
  const sent=await call('/api/document-send',message,ready);assert.equal(sent.status,200,await sent.text());assert.equal(sends,1);assert.equal(sql.prepare('SELECT status FROM documents WHERE id=?').get(doc.id).status,'Versendet');
  assert.equal((await call('/api/document-send',message,ready)).status,200);assert.equal(sends,1);
  assert.equal((await call('/api/document-send',{...message,request_id:crypto.randomUUID()},ready,'tech@example.invalid')).status,403);assert.equal(sends,1);
  fail=true;assert.equal((await call('/api/document-send',{...message,request_id:crypto.randomUUID()},ready)).status,400);assert.equal(sends,2);
  assert.equal(sql.prepare("SELECT count(*) n FROM document_emails WHERE state='unknown'").get().n,1);
  assert.equal((await call('/api/document-send',{...message,request_id:crypto.randomUUID()},ready)).status,400);assert.equal(sends,2);
}finally{globalThis.fetch=original}
console.log('PASS standalone Abo price snapshot, VAT/term, real PDF attachment with mocked Microsoft API, configuration gate, technician denial, idempotency and uncertain-send lock');

// Uploaded documents are linked to the customer and optionally the machine.
const pdfFile=await call('/api/documents/'+doc.id+'/pdf'),fileBytes=Buffer.from(await pdfFile.arrayBuffer());
const upload={customer_id:'c',machine_id:'m',category:'Rechnung',filename:'Test Rechnung.pdf',data:'data:application/pdf;base64,'+fileBytes.toString('base64')};
const up=await call('/api/portfolio-upload',upload),upBody=await up.json();assert.equal(up.status,200,JSON.stringify(upBody));
assert.equal((await call('/api/portfolio-file/'+upBody.id)).headers.get('content-type'),'application/pdf');
assert.equal((await call('/api/portfolio-file/'+upBody.id,undefined,env,'tech@example.invalid')).status,403);
assert.equal((await call('/api/portfolio-upload',upload,env,'tech@example.invalid')).status,403);
add('customers',{id:'other',name:'Other'});add('machines',{id:'other-machine',customer_id:'other',serial:'OTHER'});
assert.equal((await call('/api/portfolio-upload',{...upload,machine_id:'other-machine'})).status,400);
assert.equal((await call('/api/portfolio-upload',{...upload,data:'data:application/pdf;base64,'+Buffer.from('<html>unsafe</html>').toString('base64')})).status,400);
const listing=await (await call('/api/state')).json();assert.equal(listing.portfolioFiles[0].customer_id,'c');assert.equal(listing.portfolioFiles[0].machine_id,'m');assert.equal(listing.portfolioFiles[0].data,undefined);
console.log('PASS customer/machine portfolio uploads, file content validation, download and technician access isolation');

if(process.env.PKS_QA==='1'){
 const state=await (await call('/api/state')).json();
 const html=await (await call('/')).text();
 const mock='<script>window.fetch=async(url)=>new Response(JSON.stringify('+JSON.stringify(state)+'),{headers:{"Content-Type":"application/json"}});</script>';
 writeFileSync('.qa/dist/index.html',html.replace('<head>','<head>'+mock));
}

const samplePdf=await call('/api/test-qr-invoice');
assert.equal(samplePdf.status,200, 'office can generate a QR demo');
writeFileSync('/tmp/pks-qr-live-output.pdf',Buffer.from(await samplePdf.arrayBuffer()));
assert.equal((await call('/api/test-qr-invoice',undefined,env,'tech@example.invalid')).status,403);
const invoice=await call('/api/documents',{kind:'Rechnung',status:'Entwurf',customer_id:'c',machine_id:'m',lines:[{label:'Arbeit',qty:1,price:100}],vat:8.1});
const invoiceId=(await invoice.json()).id;
const testInvoice=await call('/api/documents/'+invoiceId+'/pdf?qr=test');
assert.equal(testInvoice.status,200);
writeFileSync('/tmp/pks-qr-live-existing.pdf',Buffer.from(await testInvoice.arrayBuffer()));
console.log('PASS separate QR demo and invoice preview with sample creditor; technician has no access');

const code=sql.prepare("SELECT acceptance_code FROM document_emails WHERE state='accepted' AND document_id=?").get(doc.id).acceptance_code;
assert.ok(code);
const mailEnv={...env,PKS_INBOX_SECRET:'test-inbox-secret-for-contract-flow'};
async function mailReply(mid,sender,body){
 const res=await worker.fetch(new Request('https://test.invalid/api/webhook/mail',{method:'POST',headers:{'content-type':'application/json','x-pks-inbox-key':mailEnv.PKS_INBOX_SECRET},body:JSON.stringify({message_id:mid,sender,subject:'Antwort Vertrag',body})}),mailEnv);
 assert.equal(res.status,200,await res.text());
}
const bill=key=>sql.prepare('SELECT * FROM documents WHERE source_id=?').all(key);
await mailReply('wrong-sender','other@example.invalid','ABO ANNEHMEN '+code);
await mailReply('quoted',message.to,'Ich habe noch eine Frage.\n> ABO ANNEHMEN '+code);
assert.equal(bill(doc.id).length,0);
await mailReply('approved',message.to,'ABO ANNEHMEN '+code+'\n\n> Originalnachricht');
await mailReply('approved',message.to,'ABO ANNEHMEN '+code);
assert.equal(bill(doc.id).length,1);assert.equal(bill(doc.id)[0].machine_id,'m');assert.equal(bill(doc.id)[0].lines,saved.lines);
const accepted=sql.prepare('SELECT * FROM documents WHERE id=?').get(doc.id);assert.equal(accepted.accepted_via,'E-Mail');assert.equal(accepted.status,'Aktiv');
const again=await call('/api/accept-contract',{id:doc.id});assert.equal((await again.json()).id,bill(doc.id)[0].id);
const blocked=await call('/api/documents',{kind:'Abovertrag',customer_id:'c',machine_id:'m',status:'Entwurf',abo_config:config,contract_start:'2028-01-01',lines:[{label:'Jahresabo',qty:1,price:0}]});
assert.equal(blocked.status,409);
add('machines',{id:'m2',customer_id:'c',brand:'Thermoplan',model:'BW4',serial:'TEST-SECOND'});
const second=await call('/api/documents',{kind:'Abovertrag',customer_id:'c',machine_id:'m2',status:'Entwurf',abo_document:true,abo_config:config,contract_start:'2028-01-01',vat:8.1,discount_mode:'Prozent',discount_value:10,lines:[{label:'Jahresabo',qty:1,price:0}]});
const secondId=(await second.json()).id;
assert.equal((await call('/api/accept-contract',{id:secondId},env,'tech@example.invalid')).status,403);
assert.equal((await call('/api/accept-contract',{id:secondId})).status,200);assert.equal(bill(secondId)[0].discount_cents,19400);
assert.equal(sql.prepare('SELECT accepted_via FROM documents WHERE id=?').get(secondId).accepted_via,'Manuell');
console.log('PASS explicit email and manual acceptance, reject unrelated replies, technician isolation, single discounted invoice per contract');

const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());
const cancel=await call('/api/cancel-abo',{contract_id:secondId,cancelled_on:day});
assert.equal(cancel.status,200,JSON.stringify(await cancel.clone().json()));
const after=(await (await call('/api/state')).json()).documents.find(d=>d.id===secondId);
assert.equal(after.cancelled_on,day);assert.equal(after.subscription.label,after.ends_on<day?'Beendet':'Gekündigt');
assert.equal(bill(secondId).length,1);
const {subscriptionPeriod,subscriptionInfo}=await import('data:text/javascript;base64,'+Buffer.from(readFileSync('worker/index.js','utf8')+'\nexport {subscriptionPeriod,subscriptionInfo}').toString('base64'));
const renew={kind:'Abovertrag',status:'Aktiv',contract_start:'2024-02-29',contract_end:'2025-02-27'};
assert.deepEqual(subscriptionPeriod(renew,'2028-02-28'),{start:'2027-02-28',end:'2028-02-28',deadline:'2028-01-29'});
assert.equal(subscriptionPeriod(renew,'2028-02-29').start,'2028-02-29');
assert.equal(subscriptionInfo({...renew,status:'Gekündigt',ends_on:'2028-02-28'},'2028-02-29').occupied,false);
console.log('PASS subscription reservation, cancellation, anniversary renewal and expiration');
// A notice on the deadline ends this term, one day later ends the next term.
for(const [serial,receipt,expected] of [['ON','2023-12-01','2023-12-31'],['LATE','2023-12-02','2024-12-31']]){
  add('machines',{id:serial,customer_id:'c',serial});
  add('documents',{id:serial,kind:'Abovertrag',status:'Aktiv',customer_id:'c',machine_id:serial,contract_start:'2022-01-01',contract_end:'2022-12-31',accepted_at:'2021-11-01T08:00:00Z',lines:'[]'});
  const req={contract_id:serial,cancelled_on:receipt};
  const res=await call('/api/cancel-abo',req);
  assert.equal((await res.json()).end,expected);
  assert.equal((await (await call('/api/cancel-abo',req)).json()).end,expected);
  assert.equal(sql.prepare('SELECT count(*) n FROM reserved_abo_machines WHERE machine_id=?').get(serial).n,0);
}

// Changing invoice terms moves the same reminder. Paying or cancelling withdraws it.
const issued={kind:'Rechnung',status:'Offen',customer_id:'c',machine_id:'m',invoice_date:'2024-02-19',payment_days:10,vat:8.1,lines:[{label:'Testleistung',qty:1,price:100}]};
const paymentId=(await(await call('/api/documents',issued)).json()).id;
assert.ok(paymentId);
const dueRows=()=>sql.prepare('SELECT available_on FROM invoice_reminders WHERE invoice_id=?').all(paymentId);
assert.deepEqual(dueRows().map(r=>r.available_on),['2024-03-01']);
const reminderPdf=()=>call('/api/documents/'+paymentId+'/pdf?mahnung=1');
assert.equal((await reminderPdf()).status,200);
writeFileSync('/tmp/pks-reminder-terms.pdf',Buffer.from(await(await reminderPdf()).arrayBuffer()));
const overdue=async()=>(await(await call('/api/state')).json()).reminders.some(r=>r.invoice_id===paymentId);
assert.equal(await overdue(),true);
for(const bad of [9,31,10.5])assert.equal((await call('/api/documents',{...issued,id:paymentId,payment_days:bad})).status,400);
assert.equal((await call('/api/documents',{...issued,id:paymentId,invoice_date:'2024-02-30'})).status,400);
const edit=details=>call('/api/documents',{...issued,id:paymentId,...details});
assert.equal((await edit({payment_days:14})).status,200);
assert.deepEqual(dueRows().map(r=>r.available_on),['2024-03-05']);
assert.equal((await edit({invoice_date:'2099-01-01',payment_days:30})).status,200);
assert.equal(await overdue(),false);
for(const status of ['Bezahlt','Storniert','Entwurf']){
 assert.equal((await edit({status})).status,200);
 assert.equal(await overdue(),false);
 assert.equal((await reminderPdf()).status,404);
}
console.log('PASS invoice date/term validation, leap day, single reminder, future cutoff and withdrawal');
const recordedDate=()=>sql.prepare('SELECT paid_on FROM documents WHERE id=?').get(paymentId).paid_on;
assert.equal((await edit({status:'Bezahlt',paid_on:'2024-02-26'})).status,200);
assert.equal(recordedDate(),'2024-02-26');
assert.equal((await edit({status:'Bezahlt',paid_on:'2024-02-30'})).status,400);
assert.equal((await edit({status:'Offen'})).status,200);
assert.equal(recordedDate(),null);
for(const order of ['approval-first','acceptance-first']){
 add('jobs',{id:order,customer_id:'c',machine_id:'m',review_state:'Zur Prüfung'});
 const offer={...issued,kind:'Offerte',status:'Entwurf',job_id:order};
 const offerId=(await(await call('/api/documents',offer)).json()).id;
 const approve=()=>sql.prepare("UPDATE jobs SET review_state='Freigegeben' WHERE id=?").run(order);
 if(order==='approval-first')approve();
 assert.equal((await call('/api/documents',{...offer,id:offerId,status:'Angenommen'})).status,200);
 if(order==='acceptance-first')approve();
 const invoices=sql.prepare("SELECT * FROM documents WHERE kind='Rechnung' AND source_id=?").all(offerId);
 assert.equal(invoices.length,1);assert.equal(invoices[0].status,'Entwurf');
 sql.prepare("UPDATE documents SET status='Offen' WHERE id=?").run(invoices[0].id);
 for(let i=0;i<2;i++)assert.equal((await call('/api/credit-invoice',{id:invoices[0].id})).status,200);
 assert.equal(sql.prepare('SELECT status FROM documents WHERE id=?').get(invoices[0].id).status,'Gutgeschrieben');
 assert.equal(sql.prepare("SELECT count(*) n FROM documents WHERE kind='Gutschrift' AND source_id=?").get(invoices[0].id).n,1);
}

const serviceBill=await call('/api/documents',{...issued,service_from:'2026-11-10',service_until:'2026-11-12'});
assert.equal(serviceBill.status,200);
const accountingId=(await serviceBill.json()).id;
assert.equal(sql.prepare('SELECT service_until FROM documents WHERE id=?').get(accountingId).service_until,'2026-11-12');
assert.equal((await call('/api/documents',{...issued,service_from:'2026-11-12',service_until:'2026-11-10'})).status,400);
await call('/api/documents',{...issued,id:accountingId,status:'Bezahlt'});
assert.ok(sql.prepare('SELECT id FROM accounting_revisions WHERE document_id=?').get(accountingId));

const bookingTest=await call('/api/documents',{...issued,invoice_date:'2025-01-06'});
assert.equal(bookingTest.status,200);
const bookingId=(await bookingTest.json()).id;
const payment=(previous,amount_cents)=>call('/api/partial-payment',{id:bookingId,previous,amount_cents});
assert.equal((await payment(0,3000)).status,200);
assert.equal((await payment(0,3000)).status,400);
assert.equal((await payment(3000,2000)).status,200);
const balanceRow=sql.prepare('SELECT paid_cents,status FROM documents WHERE id=?');
assert.equal(balanceRow.get(bookingId).paid_cents,5000);
assert.equal(balanceRow.get(bookingId).status,'Offen');
const partialReminderPdf=await call('/api/documents/'+bookingId+'/pdf?mahnung=1');
assert.equal(partialReminderPdf.status,200);
writeFileSync('/tmp/servora-teilzahlung-mahnung.pdf',Buffer.from(await partialReminderPdf.arrayBuffer()));
assert.equal((await payment(5000,5811)).status,400);
assert.equal((await payment(5000,5810)).status,200);
assert.equal(balanceRow.get(bookingId).status,'Bezahlt');
assert.equal((await call('/api/documents/'+bookingId+'/pdf?mahnung=1')).status,404);
console.log('PASS consecutive partial payments, stale duplicate, overpayment, final settlement and reminder');

const delivery={kind:'Lieferschein',status:'Entwurf',customer_id:'c',delivery_date:'2026-11-23',delivery_method:'Post',postage_weight:1200,delivery_address:'Ersatzteillager\nVersandweg 10\n8953 Dietikon',lines:[{label:'TS-100 – Tropfschalenabdeckung',qty:1,bill_price:29.70}]};
const note=await call('/api/documents',delivery),noteId=(await note.json()).id;
assert.equal(note.status,200);
const slip=sql.prepare('SELECT * FROM documents WHERE id=?').get(noteId);
assert.equal(slip.machine_id,null);assert.equal(slip.job_id,null);assert.equal(slip.address,delivery.delivery_address);
assert.equal(JSON.parse(slip.lines)[0].price,0);
const printed=await call('/api/documents/'+noteId+'/pdf');
assert.equal(printed.status,200);assert.match(printed.headers.get('content-disposition'),/LS-/);
writeFileSync('/tmp/servora-lieferschein-pruefung.pdf',Buffer.from(await printed.arrayBuffer()));
assert.equal((await call('/api/documents',{...delivery,id:noteId,machine_id:'m',status:'Versendet'})).status,200);
assert.equal((await call('/api/documents',{...delivery,machine_id:'unknown'})).status,400);
assert.equal((await call('/api/documents',{...delivery,delivery_address:' '})).status,400);
console.log('PASS postal delivery, editable delivery address, optional machine and generated PDF');

add('stock',{id:'cleaner',sku:'PKS-123',name:'Milchreiniger'});
const dispatchEnv={...env,PKS_PHONE_DESK_SENDERS:'desk@example.invalid'};
const mail={message_id:'postal-1',sender:'desk@example.invalid',subject:'Bestellung Reinigungsmittel',body:'Firma: Testfirma\nLieferadresse: Lager 5, 8953 Dietikon\nBitte 2 Flaschen Milchreiniger schicken.'};
const incoming=await (await call('/api/receive',mail,dispatchEnv)).json();
assert.equal(incoming.category,'Versandauftrag');
assert.equal((await (await call('/api/receive',mail,dispatchEnv)).json()).duplicate,true);
const inbox=sql.prepare('SELECT * FROM inbox WHERE id=?').get(incoming.id);
const suggestion=JSON.parse(inbox.shipment);
assert.equal(suggestion.customer_id,'c');assert.equal(suggestion.address,'Lager 5, 8953 Dietikon');assert.deepEqual(suggestion.lines,[{label:'PKS-123 – Milchreiniger',qty:2}]);
assert.equal(sql.prepare('SELECT count(*) n FROM jobs WHERE mail_id=?').get(inbox.id).n,0);
const draft={...delivery,dispatch_mail_id:inbox.id,lines:suggestion.lines,delivery_address:suggestion.address};
const order=await (await call('/api/documents',draft)).json();assert.ok(order.id);
assert.equal((await (await call('/api/documents',draft)).json()).id,order.id);
assert.equal((await call('/api/dispatch-sent',order,env,'tech@example.invalid')).status,403);
assert.equal((await call('/api/dispatch-sent',order)).status,200);
assert.equal(sql.prepare('SELECT resolution FROM inbox WHERE id=?').get(inbox.id).resolution,'Versand abgeschlossen');
const mixed=await (await call('/api/receive',{...mail,message_id:'mixed',body:mail.body+' Maschine defekt, bitte Techniker.'},dispatchEnv)).json();
assert.equal(mixed.category,'Störung');assert.ok(sql.prepare('SELECT shipment FROM inbox WHERE id=?').get(mixed.id).shipment);
const ordinary=await (await call('/api/receive',{...mail,message_id:'repair-only',subject:'Defekt',body:'Reinigungsmittel läuft aus, bitte Techniker.'},dispatchEnv)).json();
assert.equal(ordinary.category,'Störung');assert.equal(sql.prepare('SELECT shipment FROM inbox WHERE id=?').get(ordinary.id).shipment,null);
console.log('PASS dispatch mail, quantity and address, mixed requests, duplicates, office dispatch and completion');
const shipInvoice=sql.prepare("SELECT * FROM documents WHERE source_id=? AND kind='Rechnung'").get(noteId);
assert.equal(shipInvoice.status,'Entwurf');assert.equal(shipInvoice.vat,810);
assert.deepEqual(JSON.parse(shipInvoice.lines),[{label:'TS-100 – Tropfschalenabdeckung',qty:1,price:2970},{label:'Porto · PostPac Economy',qty:1,price:833}]);
assert.equal((await call('/api/dispatch-sent',order)).status,200);
assert.equal(sql.prepare("SELECT count(*) n FROM documents WHERE source_id=?").get(order.id).n,1);
const docWithoutMachine=sql.prepare("SELECT * FROM documents WHERE source_id=?").get(order.id);
assert.equal((await call('/api/documents',{kind:'Rechnung',id:docWithoutMachine.id,status:'Entwurf',customer_id:'c',lines:JSON.parse(docWithoutMachine.lines).map(x=>({...x,price:x.price/100}))})).status,200);
for(const [service,weight,day,expected] of [
 ['PostPac Priority',2000,'2026-11-22',1050],['PostPac Priority',2001,'2026-11-22',1350],['PostPac Economy',30000,'2026-11-22',2100],['PostPac Economy',30001,'2026-11-22',null],['B-Post B5',51,'2026-11-22',100],['B-Post B5',51,'2027-01-01',135],['A-Post B4',1000,'2027-01-01',275]]){
 const r=await (await call('/api/documents',{...delivery,postage_service:service,postage_weight:weight,delivery_date:day})).json();
 assert.equal(sql.prepare('SELECT postage_gross FROM documents WHERE id=?').get(r.id).postage_gross,expected);
}
const invalid=await (await call('/api/documents',{...delivery,postage_weight:0})).json();
assert.equal((await call('/api/dispatch-sent',invalid)).status,400);
assert.equal(sql.prepare('SELECT status FROM documents WHERE id=?').get(invalid.id).status,'Entwurf');
const noStock=await (await call('/api/documents',{...delivery,lines:[{label:'Freitext',qty:1}]})).json();
assert.equal((await call('/api/dispatch-sent',noStock)).status,400);
console.log('PASS domestic postage, tariff change, atomic draft invoice, replay, missing prices and optional machine');
const packed={id:noteId,carrier:'Post',number:'99.123456.98765432'};
for(const carrier of ['Post','DHL','Planzer']){
 assert.equal((await call('/api/tracking',{...packed,carrier})).status,200);
 const entry=sql.prepare('SELECT * FROM delivery_tracking WHERE slip_id=?').get(noteId);
 assert.equal(entry.carrier,carrier);
}
assert.equal((await call('/api/tracking',packed,env,'tech@example.invalid')).status,403);
assert.equal((await call('/api/tracking',{...packed,carrier:'Andere'})).status,400);
sql.prepare('DELETE FROM documents WHERE id=?').run(shipInvoice.id);
assert.equal((await call('/api/dispatch-sent',{id:noteId})).status,200);
assert.equal((await call('/api/dispatch-sent',{id:noteId})).status,200);
assert.equal(sql.prepare("SELECT count(*) n FROM documents WHERE source_id=? AND status='Entwurf'").get(noteId).n,1);
console.log('PASS legacy draft repair, single invoice, tracking updates after dispatch, office permissions');
