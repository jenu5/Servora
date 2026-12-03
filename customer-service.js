// Office workspace and the isolated, machine-specific customer intake.
const csAll=async(db,sql,...args)=>(await q(db,sql,...args).all()).results;
const csEscape=value=>safeHTML(String(value??''));
const csUrl=(view,params={})=>'/api/kundenservice?'+new URLSearchParams({view,...params});
const csLink=(label,url)=>'<a class="action" href="'+csEscape(url)+'">'+csEscape(label)+'</a>';
const csDate=value=>value?String(value).slice(0,10).split('-').reverse().join('.'):'–';
const csTag=(label,content)=>'<label>'+csEscape(label)+content+'</label>';
const csInput=(key,label,type='text',value='',required=false)=>csTag(label,'<input name="'+key+'" type="'+type+'" value="'+csEscape(value)+'" '+(required?'required':'')+'>');
const csOptions=(items,key='')=>items.map(([value,name])=>'<option value="'+csEscape(value)+'" '+(value===key?'selected':'')+'>'+csEscape(name)+'</option>').join('');
const csSelect=(key,label,items,value='')=>csTag(label,'<select name="'+key+'">'+csOptions(items,value)+'</select>');
const csForm=(action,fields,button,ids={})=>'<form method="post" data-op="'+action+'">'+Object.entries(ids).map(([k,v])=>'<input type="hidden" name="'+k+'" value="'+csEscape(v)+'">').join('')+fields+'<button>'+csEscape(button)+'</button><output role="status"></output></form>';
function csBrowser(){
  const terms=document.getElementById('pikett-terms');
  if(terms){
    const urgency=terms.form.elements.urgency,consent=terms.form.elements.pikett_consent;
    const syncTerms=()=>{
      const urgent=urgency.value==='Dringend / Pikett';
      terms.hidden=!urgent;terms.disabled=!urgent;
      if(!urgent)consent.checked=false;
    };
    urgency.addEventListener('change',syncTerms);
    window.addEventListener('pageshow',syncTerms);
    syncTerms();
  }
  document.addEventListener('submit',async event=>{
    if(event.target.hasAttribute('data-sales-native'))return;
    event.preventDefault();
    const form=event.target,btn=form.querySelector('button'),out=form.querySelector('output');
    if(form.id==='office-search'){
      const term=form.elements.term.value.trim();
      if(term)location.assign('/buero#suche='+encodeURIComponent(term));
      return;
    }
    if(btn.disabled)return;
    btn.disabled=true;
    try{
      const data=Object.fromEntries(new FormData(form));
      if(['qr-report','case-photo'].includes(form.dataset.op)){
        const file=data.photo;
        delete data.photo;
        if(file?.size){
          if(file.size>20000000)throw Error('Bitte ein kleineres Foto wählen (maximal 20 MB).');
          const source=URL.createObjectURL(file);
          try{
            const pic=new Image();pic.src=source;await pic.decode();
            const c=document.createElement('canvas'),scale=Math.min(1,900/Math.max(pic.width,pic.height));
            c.width=Math.max(1,Math.round(pic.width*scale));c.height=Math.max(1,Math.round(pic.height*scale));
            c.getContext('2d').drawImage(pic,0,0,c.width,c.height);data.photo=c.toDataURL('image/jpeg',0.68);
          }finally{URL.revokeObjectURL(source);}
        }
      }
      const url=form.dataset.op==='qr-report'?location.pathname:form.dataset.op.startsWith('case-')?'/api/case-work':'/api/kundenservice';
      let result;
      do {
        const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,op:form.dataset.op})});
        result=await response.json();if(!response.ok)throw Error(result.error||'Speichern fehlgeschlagen.');
        if(result.next!=null){data.offset=result.next;out.textContent='Import läuft …';}
      }while(result.next!=null);
      if(form.dataset.op==='qr-report'){form.replaceChildren(Object.assign(document.createElement('p'),{textContent:result.qrReceipt?'Ihre Störungsmeldung ist eingegangen. Unser Kundendienst meldet sich innerhalb von 24 Stunden bei Ihnen. '+(result.sms==='accepted'?'Die Bestätigung wurde dem SMS-Dienst übergeben.':'Der SMS-Versand konnte nicht bestätigt werden.'):'Vielen Dank. Ihre Störung wurde beim PKS-Kundendienst erfasst.'}));}
      else location.reload();
    }catch(e){out.textContent=e.message;btn.disabled=false;}
  });
}
function csPage(title,content,office=true,status=200){
  const officeSearch=office?'<form id="office-search" role="search" class="noprint"><input type="search" name="term" required aria-label="CRM-Schnellsuche" placeholder="Kunde, Telefon oder Seriennummer suchen …" enterkeyhint="search" autocomplete="off"></form>':'';
  return new Response('<!doctype html><html lang="de-CH"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>'+csEscape(title)+' · SERVORA</title><style>*{box-sizing:border-box}body{background:#f7f5f2;color:#241f1d;font:16px/1.45 system-ui;margin:0}main{max-width:850px;margin:auto;padding:24px 16px 65px}header{border-bottom:3px solid #f07843;padding:10px 0;display:flex;justify-content:space-between;align-items:center}h1{font-size:clamp(1.65rem,4vw,2.55rem)}h2{font-size:1.18rem}h3{font-size:1rem}section,details{margin:14px 0;background:white;border:1px solid #e1d9d3;border-radius:12px;padding:16px}article{padding:10px 0;border-bottom:1px solid #eee}article:last-child{border:0}p{white-space:pre-line;overflow-wrap:anywhere}summary{cursor:pointer;font-weight:650}form{display:grid;gap:10px;margin:12px 0}label{display:grid;gap:4px;font-weight:550}input,select,textarea,button,.action{padding:9px 12px;border-radius:7px;border:1px solid #c9c0b8;font:inherit;max-width:100%}textarea{min-height:75px}button,.action{width:fit-content;cursor:pointer;color:#7b3215;background:#fff8f1;font-weight:650}.action{display:inline-block;text-decoration:none;margin:2px}output{color:#9d3312}small{color:#665c55}.qr{max-width:62mm;display:block}a{color:#8c391a}@media print{.noprint,header,form{display:none}body,section{background:white;border:0}main{padding:0}}header:has(#office-search){position:sticky;top:0;z-index:2;display:grid;grid-template-columns:1fr auto;gap:5px 12px;background:#f7f5f2}#office-search{grid-column:1/-1;margin:0}#office-search input{width:100%;background:white;font-size:16px}@media print{header:has(#office-search){display:none}}#pikett-terms{min-width:0;margin:6px 0;padding:14px;border:1px solid #dfbba7;border-radius:8px;background:#fff9f4}#pikett-terms[hidden]{display:none}#pikett-terms legend{font-weight:700}#pikett-terms .terms-check{display:flex;align-items:flex-start;gap:10px;border-top:1px solid #dfbba7;padding:14px 0 4px;margin-top:10px}#pikett-terms input{width:20px;height:20px;flex:none;accent-color:#a74417}'+standaloneControlStyles()+'</style><main><header><b>SERVORA <small>by PKS</small></b>'+(office?csLink('Zum Büro-CRM','/buero'):'PKS Kaffeemaschinen AG')+officeSearch+'</header><h1>'+csEscape(title)+'</h1>'+content+'</main><script>('+csBrowser.toString()+')()</script></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; form-action 'self'; frame-ancestors 'self'"}});
}
async function csTasks(db,today){
  const calls=await csAll(db,"SELECT h.*,c.name,c.phone FROM cs_history h JOIN customers c ON c.id=h.customer_id WHERE h.due<>'' AND h.done='' ORDER BY h.due,h.created");
  const quotes=await csAll(db,"SELECT f.*,d.customer_id,d.customer_name name,c.phone FROM cs_quotes f JOIN documents d ON d.id=f.document_id JOIN customers c ON c.id=d.customer_id WHERE d.kind='Offerte' AND d.status='Versendet' AND f.done='' ORDER BY f.due");
  return {calls,quotes,count:[...calls,...quotes].filter(r=>r.due<=today).length};
}
function csTel(number){
  const dial=String(number||'').replace(/[^\d+]/g,'');
  return dial?csLink(number,'tel:'+dial):'';
}
async function csTaskPage(db){
  const today=serviceDay(now()),{calls,quotes}=await csTasks(db,today);
  const item=(r,quote)=>'<article><b>'+csEscape(r.name)+'</b> · '+csDate(r.due)+' '+csTel(r.phone)+(quote?' '+csLink('Offerte als PDF','/api/documents/'+encodeURIComponent(r.document_id)+'/pdf?view=inline'):'<p>'+csEscape(r.note)+'</p><small>Zuständig · '+csEscape(r.owner)+'</small>')+' '+csLink('Kundenverlauf',csUrl('kunde',{customer:r.customer_id}))+csForm(quote?'quote-done':'call-done','',quote?'Nachfassung erledigt':'Rückruf erledigt',{id:quote?r.document_id:r.id})+'</article>';
  const group=(label,list,quote)=>'<section><h2>'+label+'</h2>'+(list.filter(r=>r.due<=today).map(r=>item(r,quote)).join('')||'<p>Heute ist nichts fällig.</p>')+'<details><summary>Später fällig ('+list.filter(r=>r.due>today).length+')</summary>'+list.filter(r=>r.due>today).map(r=>item(r,quote)).join('')+'</details></section>';
  return csPage('Rückrufe und Offerten',group('Rückrufe',calls,false)+group('Offerten nachfassen',quotes,true));
}
async function csCustomerPage(db,c,email){
  const [sites,contacts,machines,staff,history,received,sent,offers]=await Promise.all([
    csAll(db,'SELECT * FROM cs_sites WHERE customer_id=? ORDER BY name',c.id),
    csAll(db,'SELECT * FROM cs_contacts WHERE customer_id=? ORDER BY name',c.id),
    csAll(db,'SELECT m.*,s.site_id FROM machines m LEFT JOIN cs_machine_site s ON s.machine_id=m.id WHERE m.customer_id=? ORDER BY m.serial',c.id),
    csAll(db,"SELECT name,email FROM staff WHERE email<>'' ORDER BY name"),
    csAll(db,'SELECT * FROM cs_history WHERE customer_id=? ORDER BY created DESC',c.id),
    csAll(db,`SELECT DISTINCT i.id,i.received created,i.subject note,i.body message,'E-Mail eingegangen' channel FROM inbox i LEFT JOIN jobs j ON j.mail_id=i.id WHERE coalesce(j.customer_id,json_extract(CASE WHEN json_valid(i.shipment) THEN i.shipment ELSE '{}' END,'$.customer_id'),(SELECT min(id) FROM customers WHERE lower(email)=lower(i.sender) AND email<>'' HAVING count(*)=1))=?`,c.id),
    csAll(db,"SELECT e.created,e.subject note,'E-Mail versendet' channel,e.employee,d.id document FROM document_emails e JOIN documents d ON d.id=e.document_id WHERE d.customer_id=? AND e.state='accepted'",c.id),
    csAll(db,"SELECT d.id,d.status,d.created,f.due,coalesce(f.days,7) days FROM documents d LEFT JOIN cs_quotes f ON f.document_id=d.id WHERE d.customer_id=? AND d.kind='Offerte' AND d.status IN ('Entwurf','Versendet') ORDER BY d.created DESC",c.id)]);
  const names=new Map(staff.map(s=>[s.email,s.name||s.email]));if(!names.has(email))names.set(email,email);
  const siteOpts=[['','Kein Standort'],...sites.map(s=>[s.id,s.name])],model=m=>[m.brand,m.model,m.serial].filter(Boolean).join(' · ');
  const fieldNote=csTag('Gespräch, Nachricht oder Vereinbarung','<textarea name="note" maxlength="4000" required></textarea>');
  let body='<section><h2>Kundenverlauf</h2><details><summary>Kontakt erfassen oder Rückruf planen</summary>'+csForm('note',csSelect('channel','Kontaktart',['Telefon','E-Mail','Notiz'].map(x=>[x,x]))+fieldNote+csSelect('machine','Maschine',[['','Ohne Maschine'],...machines.map(m=>[m.id,model(m)])])+csInput('due','Rückruf am (optional)','date')+csSelect('owner','Zuständig für den Rückruf',[...names],email),'Eintrag speichern',{customer:c.id})+'</details>';
  const resolved=await csAll(db,"SELECT completed_at created,'Telefonisch erledigt' channel,resolution_note note,resolved_by employee,machine_id FROM jobs WHERE customer_id=? AND resolution='Telefonisch erledigt'",c.id);
  const timeline=[...history,...received,...sent,...resolved].sort((a,b)=>b.created.localeCompare(a.created));
  body+=timeline.map(h=>'<article><b>'+csEscape(h.channel)+'</b> · '+csDate(h.created)+'<p>'+csEscape(h.note)+'</p>'+(h.message?'<details><summary>Nachricht lesen</summary><p>'+csEscape(h.message)+'</p></details>':'')+(h.document?csLink('Dokument öffnen','/api/documents/'+encodeURIComponent(h.document)+'/pdf?view=inline'):'')+'<small>'+csEscape([names.get(h.employee)||h.employee,machines.find(m=>m.id===h.machine_id)?.serial,h.due?'Rückruf '+csDate(h.due)+' · '+(names.get(h.owner)||h.owner)+(h.done?' · erledigt':''):''].filter(Boolean).join(' · '))+'</small></article>').join('')||'<p>Noch keine Kontakte protokolliert.</p>';
  body+='</section><section><h2>Standorte und Ansprechpersonen</h2><p>Rechnungsadresse · '+csEscape(c.address)+'</p>';
  const siteFields=s=>csInput('name','Standortname','text',s.name,true)+csInput('address','Einsatz- und Lieferadresse','text',s.address,true)+csInput('access_note','Zugang zum Standort','text',s.access_note)+csInput('delivery_note','Hinweise für Lieferungen','text',s.delivery_note);
  const contactFields=s=>csInput('name','Name','text',s.name,true)+csSelect('site','Standort',siteOpts,s.site_id||'')+csInput('role','Funktion','text',s.role)+csInput('phone','Direktnummer','tel',s.phone)+csInput('email','E-Mail','email',s.email);
  for(const s of sites)body+='<article><b>'+csEscape(s.name)+'</b><p>'+csEscape([s.address,s.access_note,s.delivery_note].filter(Boolean).join('\n'))+'</p><details><summary>Standort bearbeiten</summary>'+csForm('site',siteFields(s),'Speichern',{customer:c.id,id:s.id})+'</details></article>';
  body+='<details><summary>Standort hinzufügen</summary>'+csForm('site',siteFields({}),'Standort speichern',{customer:c.id})+'</details>';
  for(const s of contacts)body+='<article><b>'+csEscape(s.name)+'</b> '+csEscape([s.role,sites.find(x=>x.id===s.site_id)?.name].filter(Boolean).join(' · '))+' '+csTel(s.phone)+' '+csEscape(s.email)+'<details><summary>Kontakt bearbeiten</summary>'+csForm('contact',contactFields(s),'Speichern',{customer:c.id,id:s.id})+'</details></article>';
  body+='<details><summary>Ansprechperson hinzufügen</summary>'+csForm('contact',contactFields({}),'Kontakt speichern',{customer:c.id})+'</details>';
  if(sites.length)for(const m of machines)body+='<details><summary>'+csEscape(model(m))+' · '+csEscape(sites.find(s=>s.id===m.site_id)?.name||'Standort zuordnen')+'</summary>'+csForm('assign',csSelect('site','Maschinenstandort',siteOpts,m.site_id||''),'Zuordnung speichern',{customer:c.id,machine:m.id})+'</details>';
  body+='</section><section><h2>Offerten nachfassen</h2>'+offers.map(d=>'<details><summary>Offerte vom '+csDate(d.created)+' · '+csEscape(d.status)+(d.due?' · fällig '+csDate(d.due):'')+'</summary>'+csLink('Offerte öffnen','/api/documents/'+encodeURIComponent(d.id)+'/pdf?view=inline')+csForm('quote-days',csTag('Tage ab Versand','<input type="number" name="days" min="1" max="365" value="'+Number(d.days)+'" required>'),'Frist speichern',{id:d.id})+'</details>').join('')+(offers.length?'':'<p>Keine offenen Offerten.</p>')+'</section>';
  return csPage(c.name,body);
}
function csQrImage(value){
  const code=new PKSTestQR(-1,0);code.addData(value);code.make();
  const n=code.getModuleCount();let path='';
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(code.isDark(r,c))path+='M'+(c+4)+' '+(r+4)+'h1v1h-1z';
  return '<svg class="qr" viewBox="0 0 '+(n+8)+' '+(n+8)+'" role="img" aria-label="QR-Code für die Störungsmeldung" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+path+'"/></svg>';
}
async function csMachinePage(db,m,url,publicOrigin){
  const key=await q(db,'SELECT token FROM cs_qr WHERE machine_id=? AND customer_id=?',m.id,m.customer_id).first();
  let origin=url.origin,external=false;
  if(publicOrigin){
    try{const u=new URL(publicOrigin);if(u.protocol==='https:'&&!u.username&&!u.password){origin=u.origin;external=true;}}catch{}
  }
  const addr=key?origin+'/meldung/'+key.token:'';
  const availability=external?'':'<p class="noprint">Integration ausstehend · Der QR-Code lässt sich mit CRM-Zugang testen. Für Kunden ohne Login braucht das Meldeformular eine öffentliche Adresse.</p>';
  return csPage('Störung per QR-Code melden',availability+'<section><h2>'+csEscape([m.brand,m.model].join(' '))+'</h2><p>Seriennummer '+csEscape(m.serial)+'</p>'+(key?csQrImage(addr)+'<p>Code scannen und Störung an PKS melden.</p><div class="noprint">'+csLink('Meldeformular öffnen',addr)+' <button onclick="window.print()">Etikett drucken</button>'+csForm('qr-revoke','','Code deaktivieren',{machine:m.id})+'</div>':csForm('qr-create','','Maschinen-Code erstellen',{machine:m.id}))+'</section>');
}
const pikettTerms={
  version:'2026-12-02.1',
  agreement:'Ich akzeptiere die Pikettbedingungen der PKS Kaffeemaschinen AG und die darin beschriebenen möglichen Zusatzkosten.',
  sections:[
    ['Wann Pikett wählen?', 'Wählen Sie Pikett bei einem dringenden Ausfall, etwa wenn alle Kaffeemaschinen ausfallen oder eine Maschine stark Wasser verliert. Für Geschmacksanpassungen, Dosierungen und gewöhnliche Wartungen wählen Sie «Normal».'],
    ['Rückruf und Abklärung', 'Beschreiben Sie die Störung nach bestem Wissen, geben Sie den genauen Standort an und bleiben Sie unter der angegebenen Nummer erreichbar. PKS klärt die Störung zuerst telefonisch und bespricht mit Ihnen, ob ein sofortiger Einsatz vor Ort nötig ist. Die Eingangsbestätigung ist keine Zusage einer Ankunftszeit.'],
    ['Kosten eines Soforteinsatzes', 'Die Meldung allein löst keine Pauschale aus. Ist ein sofortiger Einsatz erforderlich, beträgt die Notfallpauschale Montag bis Freitag (ausser an Feiertagen) von 07.00 bis vor 18.00 Uhr CHF 80.00 (CHF 86.48 inkl. MWST). Nachts sowie an Samstagen, Sonntagen und Feiertagen beträgt sie CHF 150.00 (CHF 162.15 inkl. MWST). Kann PKS den Einsatz auf einen Folgetag einplanen, entfällt die Notfallpauschale.'],
    ['Arbeit, Fahrt und Abo', 'Es gelten die vereinbarten Abo- und Garantieleistungen. Für ungedeckte Regiearbeit gelten CHF 171.00 pro Stunde (CHF 184.85 inkl. MWST), für die Fahrt ohne entsprechende Abo-Deckung CHF 160.00 pauschal (CHF 172.96 inkl. MWST). Auf verrechenbare Arbeitszeit und Fahrkosten beträgt der Zuschlag an Sonntagen und Feiertagen 100 %. An den übrigen Tagen beträgt er samstags ganztägig und montags bis freitags von 18.00 bis vor 07.00 Uhr 50 %. Die genannten Bruttopreise enthalten 8,1 % MWST.'],
    ['Missbrauch und unnötige Einsätze', 'Wer wissentlich eine falsche Notfallmeldung macht oder durch Verweigerung einer zumutbaren telefonischen Abklärung einen vermeidbaren Einsatz verursacht, dem kann PKS den dadurch tatsächlich entstandenen und dokumentierten Zusatzaufwand zu den genannten Ansätzen berechnen. Eine in gutem Glauben gemeldete Störung gilt auch dann nicht als Missbrauch, wenn sie sich als weniger dringend herausstellt.']
  ]
};
function pikettTermsField(){
  return '<fieldset id="pikett-terms" hidden disabled><legend>Pikettbedingungen (AGB)</legend>'+
    pikettTerms.sections.map(([title,text])=>'<p><strong>'+csEscape(title)+'</strong><br>'+csEscape(text)+'</p>').join('')+
    '<small>Fassung '+csEscape(pikettTerms.version)+'</small><label class="terms-check"><input type="checkbox" name="pikett_consent" required value="'+csEscape(pikettTerms.version)+'"><span>'+csEscape(pikettTerms.agreement)+'</span></label></fieldset>';
}

const qrSmsText='PKS Kaffeemaschinen AG: Wir haben Ihre Störungsmeldung erhalten. Unser Kundendienst meldet sich innerhalb von 24 Stunden bei Ihnen.';
function qrSmsReady(env){
  return Boolean(env.TWILIO_ACCOUNT_SID&&env.TWILIO_API_KEY_SID&&env.TWILIO_API_KEY_SECRET&&env.TWILIO_MESSAGING_SERVICE_SID);
}
function qrMobile(phone){
  let to=phone.replace(/\(0\)(?=[\s.-]*\d)/,'').replace(/[\s()./-]/g,'');
  if(to.startsWith('00'))to='+'+to.slice(2);
  else if(to.startsWith('0'))to='+41'+to.slice(1);
  if(!/^\+[1-9]\d{7,14}$/.test(to)||to.startsWith('+41')&&!/^\+417\d{8}$/.test(to))return '';
  return to;
}
async function qrSmsReceipt(env,jobId){
  // Claim once, before contacting the provider. A timeout can follow an accepted POST.
  let state='unknown';
  try{
    const db=env.DB,r=await q(db,'SELECT sms_state,sms_to FROM cs_submissions WHERE job_id=?',jobId).first();
    if(r?.sms_state!=='pending')return json({ok:true,qrReceipt:true,sms:r?.sms_state==='accepted'?'accepted':'unconfirmed'});
    if(!qrSmsReady(env))return json({ok:true,qrReceipt:true,sms:'unconfirmed'});
    const claim=await q(db,"UPDATE cs_submissions SET sms_state='submitting' WHERE job_id=? AND sms_state='pending'",jobId).run();
    if(claim.meta.changes){
      let sid='';
      try{
        const res=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+encodeURIComponent(env.TWILIO_ACCOUNT_SID)+'/Messages.json',{
          method:'POST',redirect:'error',signal:AbortSignal.timeout(6500),
          headers:{Authorization:'Basic '+btoa(env.TWILIO_API_KEY_SID+':'+env.TWILIO_API_KEY_SECRET),'Content-Type':'application/x-www-form-urlencoded'},
          body:new URLSearchParams({To:r.sms_to,MessagingServiceSid:env.TWILIO_MESSAGING_SERVICE_SID,Body:qrSmsText})
        });
        if(res.ok){
          const message=await res.json();
          if(/^SM[a-f0-9]{32}$/i.test(message.sid)){
            state=['failed','undelivered','canceled'].includes(message.status)?'failed':'accepted';sid=message.sid;
          }
        }else if(res.status>=400&&res.status<500)state='failed';
      }catch{/* Keep uncertain submissions for review, without a second send. */}
      await q(db,'UPDATE cs_submissions SET sms_state=?,sms_sid=? WHERE job_id=?',state,sid,jobId).run();
    }
  }catch{console.error('QR-SMS-Status prüfen.');}
  return json({ok:true,qrReceipt:true,sms:state==='accepted'?'accepted':'unconfirmed'});
}

async function csPublic(request,env,token){
  if(!env.DB)return json({error:'Kundendienst vorübergehend nicht erreichbar.'},503);
  const db=env.DB, lookupSql='SELECT m.id,m.customer_id,m.location,c.phone,c.address,c.delivery_address,s.address AS site_address FROM cs_qr k JOIN machines m ON m.id=k.machine_id AND m.customer_id=k.customer_id JOIN customers c ON c.id=m.customer_id LEFT JOIN cs_machine_site ms ON ms.machine_id=m.id LEFT JOIN cs_sites s ON s.id=ms.site_id AND s.customer_id=c.id WHERE k.token=?';
  const general=token==='kundendienst';
  const m=general?{}:/^[a-f0-9]{64}$/.test(token)&&await q(db,lookupSql,token).first();
  if(!m)return csPage('Maschinencode ungültig','<p>Bitte wenden Sie sich an den PKS-Kundendienst.</p>',false,404);
  if(request.method==='GET'){
    const identification=general?csInput('business','Betrieb / Kundenname','text','',true)+csInput('address','Einsatzadresse mit PLZ und Ort','text','',true)+csInput('serial','Maschinen-Seriennummer (falls bekannt)'):'';
    const urgency=csTag('Dringlichkeit','<select name="urgency" required><option value="">Bitte wählen</option><option>Normal</option><option>Dringend / Pikett</option></select>');
    return csPage('Störung melden',csForm('qr-report',identification+csInput('reporter','Name der meldenden Person','text','',true)+csInput('phone',general?'Telefonnummer für Rückfragen':'Natelnummer für Rückruf und SMS-Bestätigung','tel','',true)+urgency+pikettTermsField()+csTag('Was funktioniert an der Maschine nicht?','<textarea name="detail" required minlength="4" maxlength="3000"></textarea>')+csTag('Foto (optional)','<input type="file" name="photo" accept="image/*">'),'Störung an PKS senden',{nonce:id()}),false);
  }
  if(request.method!=='POST')return json({error:'Methode nicht verfügbar.'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Ungültiger Ursprung.'},403);
  if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'JSON erforderlich.'},415);
  const reader=request.body?.getReader();if(!reader)return json({error:'Eingabe fehlt.'},400);
  const decoder=new TextDecoder();let bytes=0,text='';
  while(true){
    const {value,done}=await reader.read();if(done)break;
    bytes+=value.byteLength;if(bytes>550000){await reader.cancel();return json({error:'Das Foto ist zu gross.'},413);}
    text+=decoder.decode(value,{stream:true});
  }
  text+=decoder.decode();
  let input;try{input=JSON.parse(text)}catch{return json({error:'Ungültige Eingabe.'},400);}
  if(!input||typeof input!=='object')return json({error:'Ungültige Eingabe.'},400);
  const detail=clean(input.detail,3000),phone=clean(input.phone,50),nonce=clean(input.nonce,64);
  if(detail.length<4||!/^([0-9a-f]{8}-[0-9a-f-]{27})$/i.test(nonce))return json({error:'Beschreibung prüfen und Formular gegebenenfalls neu öffnen.'},400);
  const reporter=clean(input.reporter,150),urgency=clean(input.urgency,30);
  if(reporter.length<2||!/^\+?[\d ()/.-]+$/.test(phone)||!/^\d{7,15}$/.test(phone.replace(/\D/g,''))||!['Normal','Dringend / Pikett'].includes(urgency))return json({error:'Bitte Namen, gültige Rückrufnummer und Dringlichkeit angeben.'},400);
  const mobile=general?'':qrMobile(phone);
  if(!general&&!mobile)return json({error:'Bitte eine gültige Natelnummer eingeben, zum Beispiel 079 123 45 67. Für ausländische Nummern die Landesvorwahl verwenden.'},400);
  const business=clean(input.business,200),address=clean(input.address,400),serial=clean(input.serial,100);
  if(general&&(!business||!address))return json({error:'Betrieb und vollständige Einsatzadresse sind erforderlich.'},400);
  const previous=()=>general?q(db,'SELECT job_id FROM public_fault_intake WHERE nonce=?',nonce).first():q(db,'SELECT job_id FROM cs_submissions WHERE machine_id=? AND nonce=?',m.id,nonce).first();
  const prior=await previous();
  if(prior)return general?json({ok:true}):qrSmsReceipt(env,prior.job_id);
  const urgentRequest=urgency==='Dringend / Pikett';
  if(urgentRequest&&input.pikett_consent!==pikettTerms.version)return json({error:'Bitte die aktuellen Pikettbedingungen lesen und das Kästchen ankreuzen. Falls die Fassung geändert wurde, das Formular neu laden.'},400);
  const photo=input.photo||'';
  if(photo&&(typeof photo!=='string'||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(photo)))return json({error:'Bitte ein Foto als JPEG aufnehmen.'},400);
  const job=id(),created=now(),data={id:job,type:'Störung',title:'Störungsmeldung per QR-Code',status:'Offen',reporter_name:reporter,reported_urgency:urgency,priority:urgency==='Dringend / Pikett'||urgentAlert('faults',Date.parse(created)/1000)?'Dringend':'Normal',customer_id:m.customer_id||null,machine_id:m.id||null,phone,address:general?address:m.site_address||m.location||customerDestination(m),detail:general?[business,serial?'Seriennummer · '+serial:'',detail].filter(Boolean).join('\n'):detail,start:'',duration:60,report:'',minutes:0,parts:'',created,intake_state:'Entwurf',intake_note:general?'Webmeldung · Kunden- und Maschinenzuordnung prüfen':'Kundenmeldung über Maschinen-QR-Code'};
  const keys=Object.keys(data);
  const writes=general?[insert(db,'jobs',data),insert(db,'public_fault_intake',{nonce,job_id:job,created})]:[q(db,'INSERT INTO jobs('+keys.join(',')+') SELECT '+keys.map(()=>'?').join(',')+' WHERE EXISTS(SELECT 1 FROM cs_qr WHERE machine_id=? AND customer_id=? AND token=?)',...Object.values(data),m.id,m.customer_id,token),insert(db,'cs_submissions',{machine_id:m.id,nonce,job_id:job,created,sms_to:mobile,sms_state:qrSmsReady(env)?'pending':'unconfigured'})];
  if(urgentRequest)writes.push(insert(db,'pikett_consents',{job_id:job,reporter,accepted_at:created,version:pikettTerms.version,terms:JSON.stringify(pikettTerms)}));
  if(photo)writes.push(insert(db,'photos',{id:id(),job_id:job,caption:'Kundenfoto zur Störung',data:photo,created,category:'Störungsmeldung'}));
  try{await db.batch(writes);}catch(e){const prior=await previous();if(prior)return general?json({ok:true}):qrSmsReceipt(env,prior.job_id);if(String(e).includes('CS_LIMIT'))return json({error:'Zu dieser Maschine liegen bereits mehrere Meldungen vor. Bitte kontaktieren Sie PKS telefonisch.'},429);return json({error:'Die Meldung konnte nicht gespeichert werden.'},503);}
  return general?json({ok:true}):qrSmsReceipt(env,job);
}
const csKinds={mail:'E-Mail-Eingang',bexio:'Bexio-Kundenimport',backup:'Datensicherung'};
async function csLog(db,kind,outcome,detail,retry='',prior=''){
  const batch=[insert(db,'cs_integrations',{id:id(),created:now(),kind,outcome,detail,retry})];
  if(prior)batch.push(q(db,"UPDATE cs_integrations SET retry='' WHERE id=?",prior));
  batch.push(q(db,"DELETE FROM cs_integrations WHERE created<strftime('%Y-%m-%dT%H:%M:%fZ','now','-90 days') AND id NOT IN (SELECT id FROM cs_integrations WHERE kind=? AND outcome='OK' ORDER BY created DESC LIMIT 1) AND kind=?",kind,kind));
  await db.batch(batch);
}
async function csImport(env,kind,input,prior=''){
  let result;
  try{
    result=kind==='mail'?await receiveMail(env.DB,input,'webhook',phoneDeskSenders(env),env):await importBexio(env,input);
  }catch(e){
    const retry=kind==='mail'?Object.fromEntries(['sender','subject','body','message_id','received'].map(k=>[k,clean(input[k],k==='body'?30000:600)])):{offset:Number(input.offset)||0};
    const detail=kind==='mail'?'Nachricht konnte nicht verarbeitet werden. Nachrichten-ID und Eingangsformat prüfen.':env.BEXIO_API_TOKEN?'Kontaktimport fehlgeschlagen. Verbindung und Berechtigung prüfen.':'Integration ausstehend · Bexio-Zugang fehlt.';
    await csLog(env.DB,kind,'Fehler',detail,JSON.stringify(retry),prior);throw e;
  }
  await csLog(env.DB,kind,'OK',kind==='mail'?(result.duplicate?'Bereits erfasste Nachricht erkannt.':'Nachricht verarbeitet.'):(result.count+' Kontakte verarbeitet'+(result.next===null?' · Import abgeschlossen.':' · weitere Seite ausstehend.')),'',prior);
  return result;
}
async function csHealth(env){
  const db=env.DB;let html='';
  for(const [kind,label] of Object.entries(csKinds)){
    const recent=await csAll(db,'SELECT id,outcome,detail,created, length(retry)>0 AS can_retry FROM cs_integrations WHERE kind=? ORDER BY created DESC,rowid DESC LIMIT 12',kind);
    const last=await q(db,"SELECT created FROM cs_integrations WHERE kind=? AND outcome='OK' ORDER BY created DESC LIMIT 1",kind).first();
    const failed=await q(db,"SELECT created,detail FROM cs_integrations WHERE kind=? AND outcome='Fehler' ORDER BY created DESC LIMIT 1",kind).first();
    const config=kind==='mail'?env.PKS_INBOX_SECRET:kind==='bexio'?env.BEXIO_API_TOKEN:env.SERVORA_BACKUP_STATUS_KEY;
    const stamp=s=>new Intl.DateTimeFormat('de-CH',{timeZone:'Europe/Zurich',dateStyle:'short',timeStyle:'short'}).format(new Date(s));
    html+='<section><h2>'+label+'</h2><p>'+(!config?'Integration ausstehend':recent[0]?csEscape(recent[0].outcome)+' · '+stamp(recent[0].created):'Eingerichtet · noch kein Lauf gemeldet')+'</p><p>Letzter bestätigter Erfolg · '+(last?stamp(last.created):'kein Nachweis')+'</p>';
    if(failed)html+='<p>Letzter Fehler · '+stamp(failed.created)+'<br>'+csEscape(failed.detail)+'</p>';
    for(const r of recent)html+='<article><small>'+stamp(r.created)+' · '+csEscape(r.outcome)+'</small><p>'+csEscape(r.detail)+'</p>'+(config&&r.can_retry?csForm('retry','','Erneut versuchen',{id:r.id}):'')+'</article>';
    if(kind==='backup')html+='<p>Der externe Sicherungsdienst meldet das Ergebnis nach seiner Wiederherstellungsprüfung. Wiederholung auf dem Sicherungsserver.</p>';
    html+='</section>';
  }
  html+='<section><h2>SMS-Bestätigung für Maschinen-QR-Meldungen</h2><p>'+(qrSmsReady(env)?'Twilio-Zugang konfiguriert':'Integration ausstehend · Twilio-Zugang und SMS-Absender einrichten.')+'</p><p>Den Status der Übergabe findest du im jeweiligen Auftrag unter «Nächster Schritt und Garantiefall».</p></section>';
  return csPage('Integrationskontrolle',html);
}
async function csPost(env,input,email,admin){
  const db=env.DB,op=input.op;
  if(op==='retry'){
    assert(admin,'Administration erforderlich.');
    const run=await row(db,'cs_integrations',clean(input.id));
    // On subsequent Bexio pages the original retry record has already been settled.
    if(run?.kind==='bexio'&&Number(input.offset)>0)return csImport(env,'bexio',{offset:input.offset});
    assert(run?.retry,'Dieser Lauf ist bereits verarbeitet oder kann nicht wiederholt werden.');
    return csImport(env,run.kind,JSON.parse(run.retry),run.id);
  }
  if(op==='call-done'){
    const result=await q(db,"UPDATE cs_history SET done=? WHERE id=? AND due<>''",now(),clean(input.id)).run();assert(result.meta.changes,'Rückruf nicht gefunden.');return {ok:true};
  }
  if(op==='quote-days'||op==='quote-done'){
    const d=await row(db,'documents',clean(input.id));assert(d?.kind==='Offerte'&&['Versendet','Entwurf'].includes(d.status),'Offerte ist abgeschlossen oder fehlt.');
    if(op==='quote-done'){assert(d.status==='Versendet','Offerte noch nicht versendet.');await q(db,'UPDATE cs_quotes SET done=? WHERE document_id=?',now(),d.id).run();}
    else{const days=Number(input.days);assert(Number.isInteger(days)&&days>=1&&days<=365,'Bitte 1 bis 365 Tage wählen.');await q(db,"INSERT INTO cs_quotes(document_id,days) VALUES(?,?) ON CONFLICT(document_id) DO UPDATE SET days=excluded.days,due=CASE WHEN sent='' THEN '' ELSE date(sent,'+'||excluded.days||' days') END,done=''",d.id,days).run();}
    return {ok:true};
  }
  const machine=input.machine?await row(db,'machines',clean(input.machine)):null;
  if(op==='qr-create'||op==='qr-revoke'){
    assert(machine,'Maschine fehlt.');
    if(op==='qr-create')await q(db,'INSERT OR IGNORE INTO cs_qr(machine_id,customer_id,token) SELECT id,customer_id,lower(hex(randomblob(32))) FROM machines WHERE id=?',machine.id).run();
    else await q(db,'DELETE FROM cs_qr WHERE machine_id=?',machine.id).run();
    return {ok:true};
  }
  const c=await row(db,'customers',clean(input.customer));assert(c,'Kunde fehlt.');
  if(input.machine)assert(machine?.customer_id===c.id,'Maschine gehört zu einem anderen Kunden.');
  const site=input.site?await row(db,'cs_sites',clean(input.site)):null;
  if(input.site)assert(site?.customer_id===c.id,'Standort gehört zu einem anderen Kunden.');
  if(op==='assign'){
    assert(machine,'Maschine fehlt.');
    if(site)await db.batch([q(db,'INSERT INTO cs_machine_site VALUES(?,?) ON CONFLICT(machine_id) DO UPDATE SET site_id=excluded.site_id',machine.id,site.id),q(db,'UPDATE machines SET location=? WHERE id=? AND customer_id=?',site.address,machine.id,c.id)]);
    else await q(db,'DELETE FROM cs_machine_site WHERE machine_id=?',machine.id).run();
  }else if(op==='site'||op==='contact'){
    const table=op==='site'?'cs_sites':'cs_contacts',name=clean(input.name,200);assert(name,'Name fehlt.');
    const v=op==='site'?{name,address:clean(input.address,500),access_note:clean(input.access_note,700),delivery_note:clean(input.delivery_note,700)}:{name,site_id:site?.id||null,role:clean(input.role,120),email:clean(input.email,254),phone:clean(input.phone,50)};
    if(op==='site')assert(v.address,'Adresse fehlt.');
    if(input.id){const record=await row(db,table,clean(input.id));assert(record?.customer_id===c.id,'Eintrag gehört zu einem anderen Kunden.');
      const writes=[updateStatement(db,table,record.id,v)];
      if(op==='site')writes.push(q(db,'UPDATE machines SET location=? WHERE customer_id=? AND id IN(SELECT machine_id FROM cs_machine_site WHERE site_id=?)',v.address,c.id,record.id));
      await db.batch(writes);
    }else await insert(db,table,{id:id(),customer_id:c.id,...v}).run();
  }else if(op==='note'){
    const note=clean(input.note,4000),due=clean(input.due,10),owner=clean(input.owner,254);
    assert(note&&['Telefon','E-Mail','Notiz'].includes(input.channel),'Kontaktart und Notiz auswählen.');
    if(due){assert(/^\d{4}-\d{2}-\d{2}$/.test(due)&&Number.isFinite(Date.parse(due))&&new Date(due).toISOString().startsWith(due+'T'),'Rückrufdatum prüfen.');assert(owner===email||await q(db,'SELECT id FROM staff WHERE email=?',owner).first(),'Zuständigkeit prüfen.');}
    await insert(db,'cs_history',{id:id(),customer_id:c.id,machine_id:machine?.id||null,channel:input.channel,note,due,owner:due?owner:'',employee:email,created:now()}).run();
  }else throw new InputError('Unbekannte Kundenservice-Aktion.');
  return {ok:true};
}
