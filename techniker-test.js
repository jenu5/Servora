function technikerTest() {
  const $ = id => document.getElementById(id);
  const key = 'servora-technik-praxistest-v1';
  const initial = () => ({ clock:null, entries:[], reports:{} });
  let data = JSON.parse(sessionStorage.getItem(key) || 'null') || initial();
  const save = () => sessionStorage.setItem(key, JSON.stringify(data));
  const customers = ['Café Limmat (Test)', 'Bistro Aare (Test)'];
  const tasks = ['Fahrzeit','Reparatur','Einstellarbeiten','Installation','Wartung'];
  const machines = ['Thermoplan BW4 · TEST-1001', 'Franke A600 · TEST-1002'];
  const issues = ['Wasser unter der Maschine','Kaffeeauslauf tropft'];
  const money = n => new Intl.NumberFormat('de-CH',{style:'currency',currency:'CHF'}).format(n);
  const elapsed = ms => new Date(Math.max(0,ms)).toISOString().slice(11,19);
  function timer() { $('timer').textContent = data.clock ? elapsed(Date.now()-data.clock.start) : '00:00:00'; }
  function render() {
    timer();
    $('customer').disabled=!!data.clock;
    if(data.clock){$('customer').value=data.clock.customer;if(!$('activity').value)$('activity').value=data.clock.activity;}
    $('switch').hidden=!data.clock;$('switch').disabled=!data.clock||!$('activity').value||$('activity').value===data.clock.activity;
    $('clock').textContent=data.clock?'Ausstempeln':'Zeit starten';
    $('clock').disabled=!data.clock&&(!$('customer').value||!$('activity').value);
    $('entries').replaceChildren(...data.entries.map(e=>{
      const p=document.createElement('p');p.textContent=customers[e.customer]+' · '+e.activity+' · '+elapsed(e.end-e.start);return p;
    }));
    $('orders').replaceChildren(...customers.map((name,i)=>{
      const card=document.createElement('article'),title=document.createElement('h2'),detail=document.createElement('p'),button=document.createElement('button');
      title.textContent=name;detail.textContent=machines[i]+' · '+issues[i];button.textContent=data.reports[i]?.sent?'Eingereichten Rapport ansehen':'Rapport öffnen';
      button.onclick=()=>openReport(i);card.append(title,detail,button);return card;
    }));
  }
  function screen(id){for(const section of document.querySelectorAll('section'))section.hidden=section.id!==id;for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.page===(id==='report'?'jobs':id)));}
  for(const b of document.querySelectorAll('nav button'))b.onclick=()=>screen(b.dataset.page);
  for(const [id,items] of [['customer',customers],['activity',tasks]])items.forEach((name,i)=>$(id).add(new Option(name,id==='customer'?String(i):name)));
  $('activity').onchange=$('customer').onchange=render;
  $('clock').onclick=()=>{
    if(data.clock){data.entries.unshift({...data.clock,end:Date.now()});data.clock=null;}
    else if($('activity').value&&$('customer').value)data.clock={customer:$('customer').value,activity:$('activity').value,start:Date.now()};
    save();render();
  };
  $('switch').onclick=()=>{
    if(!data.clock||!$('activity').value||data.clock.activity===$('activity').value)return;
    const at=Date.now();data.entries.unshift({...data.clock,end:at});
    data.clock={...data.clock,activity:$('activity').value,start:at};save();render();
  };
  let selected=0;
  const catalog=[{sku:'TEST-001',name:'Dichtungssatz',value:'20'},{sku:'TEST-002',name:'Auslaufventil',value:'85'}];
  attachPartSearch($('part-search'),$('suggestions'),catalog,p=>{$('part').value=p?.value||'0';total();});
  function workMinutes(i){
    const rows=data.clock?[...data.entries,{...data.clock,end:Date.now()}]:data.entries;
    return Math.round(rows.filter(e=>Number(e.customer)===i&&e.activity!=='Fahrzeit').reduce((sum,e)=>sum+e.end-e.start,0)/60000);
  }
  $('use-time').onclick=()=>{$('minutes').value=workMinutes(selected);total();};
  const fields=['work','minutes','part','quantity','notes'];
  function total(){
    const labor=(Number($('minutes').value)||0)*171/60,material=Number($('part').value)*Number($('quantity').value);
    $('total').textContent='Arbeit '+money(labor)+' + Material '+money(material)+' + Fahrpauschale CHF 160.00 = '+money(labor+material+160)+' exkl. MWST';
  }
  function openReport(i){
    selected=i;const r=data.reports[i]||{};
    $('report-title').textContent=customers[i];$('machine').textContent=machines[i]+' · '+issues[i];
    const minutes=workMinutes(i);
    const defaults={minutes,quantity:1,part:0};
    for(const f of fields){$(f).value=r[f]??defaults[f]??'';$(f).disabled=!!r.sent;}
    const part=catalog.find(p=>p.value===String(r.part));$('part-search').value=part?part.name+' · '+part.sku:'';
    $('suggestions').replaceChildren();$('part-search').disabled=!!r.sent;$('use-time').hidden=!!r.sent;
    $('status').textContent=r.sent?'Zur Prüfung eingereicht (Test)':r.work?'Entwurf gespeichert':'Entwurf';
    $('draft').hidden=$('send').hidden=!!r.sent;total();screen('report');
  }
  $('form').oninput=total;
  $('form').onsubmit=e=>{
    e.preventDefault();const sent=e.submitter.id==='send';
    if(sent&&!$('work').value.trim()){$('work').focus();$('status').textContent='Bitte die ausgeführten Arbeiten beschreiben.';return;}
    data.reports[selected]={...Object.fromEntries(fields.map(f=>[f,$(f).value])),sent};
    save();render();openReport(selected);
  };
  render();screen('time');setInterval(timer,1000);
}

function technikerTestPage() {
  return `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SERVORA Technik · Praxistest</title><link rel="icon" href="/servora-32.png"><style>
*{box-sizing:border-box}body{margin:0;background:#f7f6f3;color:#24211f;font:16px/1.45 system-ui,sans-serif}header{background:#111;padding:16px max(18px,calc((100vw - 580px)/2));display:flex;align-items:center;gap:16px;color:white}header img{width:125px}main{max-width:610px;margin:auto;padding:18px 16px 95px}h1{font-size:30px;line-height:1.15}h2{font-size:19px}article,form{padding:18px;background:white;border:1px solid #ddd8cf;border-radius:14px;margin-bottom:12px}label{display:block;font-weight:600;margin:12px 0}select,textarea,input,button{font:inherit;width:100%;padding:12px;border-radius:9px;border:1px solid #bcb7ae;background:white;color:inherit}button{font-weight:650;cursor:pointer}button:disabled{opacity:.48}#timer{font:700 42px system-ui;text-align:center;font-variant-numeric:tabular-nums;margin:8px}#clock,#send{background:#ff872d;border:0}nav{position:fixed;bottom:0;left:0;right:0;display:flex;background:#141414;justify-content:center;padding:8px 12px max(8px,env(safe-area-inset-bottom));gap:10px}nav button{width:150px;background:#282828;color:white;border:0}nav button[aria-pressed=true]{color:#ff9d58}small{color:#625c56}button+button{margin-top:7px}nav button+button{margin-top:0}[hidden]{display:none!important}</style></head><body><header><img src="/servora-logo.jpg" alt="SERVORA by PKS"><b>Techniker-App</b></header><main><small>Praxistest · Fiktive Aufträge · Speicherung in diesem Browser-Tab</small>
<section id="time"><h1>Zeit erfassen</h1><article><div id="timer"></div><label>Kunde<select id="customer"><option value="">Kunde wählen</option></select></label><label>Tätigkeit<select id="activity"><option value="">Tätigkeit wählen</option></select></label><button id="switch" hidden>Tätigkeit wechseln</button><button id="clock"></button></article><h2>Mein Stundenprotokoll</h2><div id="entries"></div></section>
<section id="jobs" hidden><h1>Meine Aufträge</h1><div id="orders"></div></section>
<section id="report" hidden><h1>Arbeitsrapport</h1><h2 id="report-title"></h2><p id="machine"></p><form id="form"><p id="status" role="status"></p><label>Ausgeführte Arbeiten<textarea id="work" rows="3"></textarea></label><label>Arbeitsminuten<input id="minutes" type="number" min="0" max="1440" required></label><button type="button" id="use-time">Arbeitszeit von Stoppuhr übernehmen</button><label>Ersatzteil suchen<input id="part-search" autocomplete="off" placeholder="Teilenummer oder Name"></label><div id="suggestions"></div><input type="hidden" id="part" value="0"><label>Stück<input id="quantity" type="number" min="1" max="999" required></label><label>Kundenwünsche und Bemerkungen<textarea id="notes"></textarea></label><p id="total"></p><button id="draft">Entwurf speichern</button><button id="send">Testrapport einreichen</button></form></section>
</main><nav aria-label="Technikerfunktionen"><button data-page="time">Stempeln</button><button data-page="jobs">Meine Aufträge</button></nav><script>${attachPartSearch.toString()}
(${technikerTest.toString()})();</script></body></html>`;
}
