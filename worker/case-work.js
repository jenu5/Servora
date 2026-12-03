const stepChoices=['Heute erledigen','Rückmeldung ausstehend','Ersatzteil fehlt','Folgetermin vereinbaren','Termin vereinbart'];
const warrantyChoices=['Prüfung offen','Beim Lieferanten gemeldet','Rücksendung','Gutschrift ausstehend','Abgeschlossen'];
const caseHref=job=>'/api/case-work?job='+encodeURIComponent(job);
const caseStages=async db=>csAll(db,`SELECT s.*,CASE WHEN s.step='Ersatzteil fehlt' AND EXISTS(SELECT 1 FROM job_material_availability a WHERE a.job_id=s.job_id AND a.stock_id=s.stock_id) AND NOT EXISTS(SELECT 1 FROM job_material_availability a WHERE a.job_id=s.job_id AND a.need>a.held) THEN 'Folgetermin vereinbaren' ELSE s.step END AS current_step FROM case_steps s`);
const caseDates=d=>!d||(/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d+'T'));
function caseMoney(value){if(value===''||value==null)return null;const s=String(value).replace(',','.');assert(/^\d{1,8}(\.\d{1,2})?$/.test(s),'Gutschrift in Franken eingeben.');return Math.round(Number(s)*100);}
async function casePage(env,j,tech){
  const db=env.DB,st=await q(db,'SELECT * FROM case_steps WHERE job_id=?',j.id).first()||{};
  const events=await csAll(db,'SELECT * FROM case_events WHERE job_id=? AND (office_only=0 OR ?=1) ORDER BY id DESC',j.id,tech?0:1);
  const arts=await csAll(db,'SELECT id,name,sku FROM stock ORDER BY name');
  const ss=tech?[tech]:await rows(db,'staff'),who=ss.map(s=>[s.id,s.name]);
  if(st.owner&&!who.some(([id])=>id===st.owner))who.push([st.owner,'Bisherige Zuständigkeit']);
  const ids={job:j.id,version:st.updated||''};
  const materialField=csTag('Fehlendes Ersatzteil (bei Materialbedarf erforderlich)','<input list="articles" name="sku" maxlength="100" value="'+csEscape(arts.find(x=>x.id===st.stock_id)?.sku||'')+'"><datalist id="articles">'+arts.map(a=>'<option value="'+csEscape(a.sku)+'">'+csEscape(a.name)+'</option>').join('')+'</datalist>');
  let body='<p>'+csEscape(j.title)+'</p><section><h2>Nächster Schritt</h2>';
  if(!['Erledigt','Abgesagt'].includes(j.status))body+=csForm('case-step',csSelect('step','Aktion',stepChoices.map(x=>[x,x]),st.step)+csSelect('owner','Zuständig',[['','Disposition'],...who],st.owner??j.staff_id??'')+csInput('due','Wiedervorlage','date',st.due)+materialField+csTag('Benötigte Menge','<input name="qty" type="number" min="1" max="1000" value="'+Number((await q(db,'SELECT qty FROM job_material_plan WHERE job_id=? AND stock_id=?',j.id,st.stock_id||'').first())?.qty||1)+'">')+csInput('note','Hinweis an die Disposition','text',st.note),'Schritt speichern',ids);
  else body+='<p>Auftrag abgeschlossen.</p>';
  body+='</section>';
  if(!tech){
    const acceptance=await q(db,'SELECT * FROM pikett_consents WHERE job_id=?',j.id).first();
    if(acceptance){
      const saved=JSON.parse(acceptance.terms);
      const stamp=new Intl.DateTimeFormat('de-CH',{timeZone:'Europe/Zurich',dateStyle:'medium',timeStyle:'medium'}).format(new Date(acceptance.accepted_at));
      body+='<section><h2>Zustimmung zu den Pikettbedingungen</h2><p>'+csEscape(acceptance.reporter)+' · '+csEscape(stamp)+' (Schweizer Zeit)</p><details><summary>Bestätigte Fassung '+csEscape(acceptance.version)+'</summary>'+saved.sections.map(([title,text])=>'<p><strong>'+csEscape(title)+'</strong><br>'+csEscape(text)+'</p>').join('')+'<p>'+csEscape(saved.agreement)+'</p></details></section>';
    }
    const receipt=await q(db,'SELECT sms_state FROM cs_submissions WHERE job_id=?',j.id).first();
    const delivery={unconfigured:'Integration ausstehend · keine SMS versendet.',pending:'Versand ausstehend.',submitting:'Übergabe begonnen · Status noch unbestätigt.',accepted:'Dem SMS-Dienst übergeben.',failed:'SMS-Dienst meldet einen Fehler.',unknown:'Übergabe unbestätigt.'};
    if(delivery[receipt?.sms_state])body+='<section><h2>SMS-Eingangsbestätigung</h2><p>'+delivery[receipt.sms_state]+'</p></section>';
    const w=await q(db,'SELECT * FROM warranty_cases WHERE job_id=?',j.id).first()||{};
    const m=j.machine_id&&await row(db,'machines',j.machine_id);
    const prior=m?await csAll(db,"SELECT p.label,p.qty,j.created,j.service_date FROM job_parts p JOIN jobs j ON j.id=p.job_id WHERE j.machine_id=? AND j.id<>? AND j.review_state='Freigegeben' ORDER BY j.created DESC",m.id,j.id):[];
    body+='<section><h2>Garantie und Reklamation</h2><p>'+csEscape(m?[m.brand,m.model,m.serial].join(' · '):'Keine Maschine zugeordnet')+'</p><p>Installation · '+csDate(m?.installed)+'<br>Garantie hinterlegt bis · '+csDate(m?.warranty)+'</p><details><summary>Früher eingesetzte Ersatzteile ('+prior.length+')</summary>'+prior.map(p=>'<p>'+csDate(p.service_date||p.created)+' · '+csEscape(p.qty+' × '+p.label)+'</p>').join('')+'</details>';
    body+=csForm('case-warranty',csSelect('status','Bearbeitung',warrantyChoices.map(x=>[x,x]),w.status)+csInput('supplier','Lieferant','text',w.supplier)+csInput('reference','Lieferantenreferenz / RMA','text',w.reference)+csInput('returned','Zurückgesendet am','date',w.returned)+csInput('tracking','Sendungsnummer','text',w.tracking)+csInput('expected','Erwartete Gutschrift in CHF','text',w.expected==null?'':(w.expected/100).toFixed(2))+csInput('received','Erhaltene Gutschrift in CHF','text',w.received==null?'':(w.received/100).toFixed(2))+csInput('note','Fehlerbild oder Vereinbarung','text',w.note),'Garantiefall speichern',{job:j.id,version:w.updated||''});
    const photos=await csAll(db,'SELECT id,caption FROM photos WHERE job_id=?',j.id);
    body+=photos.map(p=>csLink(p.caption||'Foto öffnen','/api/photo/'+encodeURIComponent(p.id))).join('')+csForm('case-photo',csTag('Foto der Reklamation','<input type="file" name="photo" accept="image/*" required>'),'Foto speichern',{job:j.id})+'</section>';
  }
  body+='<section><h2>Fallverlauf</h2>'+events.map(e=>'<p>'+csDate(e.created)+' · '+csEscape(e.label)+'</p>').join('')+(events.length?'':'<p>Noch keine Änderungen.</p>')+'</section>';
  return csPage('Auftragsbearbeitung',csLink(tech?'Zur Techniker-App':'Zur Disposition',tech?'/technik':'/buero')+body,!tech);
}
async function caseSave(env,j,data,tech,email){
  const db=env.DB,op=data.op,at=now(),version=clean(data.version,40);
  if(op==='case-photo'){
    assert(!tech,'Nur für das Büro.');const photo=clean(data.photo,510000);
    assert(photo.length<=500000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(photo),'Bitte ein kleineres JPEG-Foto wählen.');
    await insert(db,'photos',{id:id(),job_id:j.id,created:at,caption:'Reklamationsfoto',category:'Sonstiges',data:photo}).run();return {ok:true};
  }
  let record,table,description;const writes=[];
  if(op==='case-step'){
    assert(!['Erledigt','Abgesagt'].includes(j.status)&&stepChoices.includes(data.step),'Auftrag oder Schritt ist nicht mehr offen.');
    const owner=clean(data.owner,120),due=clean(data.due,10);
    assert(caseDates(due)&&(!owner||await row(db,'staff',owner)),'Wiedervorlage oder Zuständigkeit prüfen.');
    if(tech&&owner&&owner!==tech.id)assert(owner===(await q(db,'SELECT owner FROM case_steps WHERE job_id=?',j.id).first())?.owner,'Zuständigkeit prüfen.');
    const missing=data.step==='Ersatzteil fehlt',article=missing&&await q(db,'SELECT id,sku FROM stock WHERE sku=? COLLATE NOCASE',clean(data.sku,100)).first();
    if(missing){
      const qty=Number(data.qty);assert(article&&Number.isInteger(qty)&&qty>0&&qty<=1000,'Artikelnummer aus dem Katalog und benötigte Menge wählen.');
      const prev=await q(db,'SELECT holder FROM job_material_plan WHERE job_id=? AND stock_id=?',j.id,article.id).first();assert(!prev?.holder,'Dieser Artikel ist bereits im Fahrzeug reserviert. Fahrzeugbestand zuerst prüfen.');
      writes.push(q(db,"INSERT INTO job_material_plan(job_id,stock_id,qty,created,pending_delivery) VALUES(?,?,?,?,1) ON CONFLICT(job_id,stock_id) DO UPDATE SET qty=excluded.qty,pending_delivery=1",j.id,article.id,qty,at));
    }
    table='case_steps';record={step:data.step,owner,due,note:clean(data.note,1000),stock_id:article?.id||null};description=data.step+(article?' · '+article.sku:'')+(record.note?' · '+record.note:'');
  }else{
    assert(op==='case-warranty'&&!tech&&warrantyChoices.includes(data.status),'Garantiefall oder Berechtigung prüfen.');
    const returned=clean(data.returned,10);assert(caseDates(returned),'Rücksendedatum prüfen.');
    table='warranty_cases';record={status:data.status,supplier:clean(data.supplier,180),reference:clean(data.reference,120),returned,tracking:clean(data.tracking,150),expected:caseMoney(data.expected),received:caseMoney(data.received),note:clean(data.note,1000)};description='Garantie · '+data.status+(record.reference?' · '+record.reference:'');
  }
  const keys=Object.keys(record),values=Object.values(record),revision=id();
  const statement=q(db,'INSERT INTO '+table+'(job_id,'+keys.join(',')+',updated) SELECT '+[j.id,...values,revision].map(()=>'?').join(',')+' WHERE ?=coalesce((SELECT updated FROM '+table+' WHERE job_id=?),\'\') ON CONFLICT(job_id) DO UPDATE SET '+[...keys,'updated'].map(k=>k+'=excluded.'+k).join(','),j.id,...values,revision,version,j.id);
  // A stale submission aborts the whole batch before any material or log write.
  const guard=q(db,'INSERT INTO case_events(job_id,label,created,office_only) VALUES(CASE WHEN (SELECT updated FROM '+table+' WHERE job_id=?)=? THEN ? ELSE NULL END,?,?,?)',j.id,revision,j.id,description+' · '+email,at,op==='case-warranty'?1:0);
  try{await db.batch([statement,guard,...writes]);}catch(e){if(String(e).includes('case_events.job_id'))throw new InputError('Der Fall wurde inzwischen bearbeitet. Bitte neu laden.');throw e;}
  return {ok:true};
}
