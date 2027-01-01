/* v242 Phase 1: 4-tab shell mapping, Today Glance|Dashboard.
   Reuses existing views/data only; backend untouched. */
(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));
const money=n=>window.Region?.money?window.Region.money(n):'$'+Number(n||0).toFixed(2);
const go=tab=>window.AppNav?.go?window.AppNav.go(tab):document.querySelector(`[data-tab="${tab}"]`)?.click();
const SHELL={home:'today',roster:'roster',pay:'money',expenses:'money',reminders:'money',shopping:'life',history:'life',admin:'life'};

/* ---------- shell ---------- */
document.addEventListener('click',e=>{
  if(e.target.closest('[data-quick-add]')){e.preventDefault();window.Redesign?.quickAdd?.()}
  const sub=e.target.closest('[data-p1-go]');
  if(sub){e.preventDefault();go(sub.dataset.p1Go)}
});
function syncActive(){
  const visible=[...document.querySelectorAll('.tab-view')].find(v=>!v.classList.contains('hidden'));
  if(!visible)return;
  const shell=SHELL[visible.id.replace('view-','')];
  document.querySelectorAll('.phase1-nav .nav-item[data-shell]').forEach(b=>{
    const on=b.dataset.shell===shell;
    b.classList.toggle('active',on);
    if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
  const name=window.DB?.currentPersonName||'';
  const ini=document.querySelector('[data-more-initial]');
  if(ini&&name)ini.textContent=name.trim().charAt(0).toUpperCase();
}
const SUBNAVS={
  roster:[['Roster','roster'],['Pay','pay']],
  pay:[['Bills','expenses'],['Pay','pay'],['Alerts','reminders']],
  expenses:[['Bills','expenses'],['Pay','pay'],['Alerts','reminders']],
  reminders:[['Bills','expenses'],['Pay','pay'],['Alerts','reminders']],
};
function injectSubnav(view){
  const tab=view.id.replace('view-','');
  if(tab==='shopping'&&!view.querySelector(':scope > .p1-life-hub')){
    const hub=document.createElement('section');hub.className='p1-life-hub';hub.setAttribute('aria-label','Life and fun');
    hub.innerHTML='<h2>Life &amp; fun</h2><div class="p1-life-hub-grid">'+[['Date ideas','dates'],['Our 2027 💛','year2027'],['Daily Duel ⚔️','duel'],['Documents','docs'],['Car','car'],['Anniversary & gifts','gifts']]
      .map(([l,k])=>`<button type="button" data-life-open="${k}">${l}</button>`).join('')+
      '<button type="button" data-open-holiday>Holiday ideas</button></div>';
    const card=view.querySelector(':scope > .shopping-card');if(card)card.after(hub);else view.append(hub);
  }
  if(!SUBNAVS[tab]||view.querySelector(':scope > .p1-subnav'))return;
  const nav=document.createElement('div');nav.className='p1-subnav';nav.setAttribute('aria-label','Section');
  nav.innerHTML=SUBNAVS[tab].map(([label,t])=>`<button type="button" data-p1-go="${t}" aria-pressed="${t===tab}">${label}</button>`).join('');
  view.prepend(nav);
}

/* ---------- Today Dashboard ---------- */
let mode='glance',filter='everyone',dashEdit=false,data=null,loading=false;
const WIDGETS=[
 {id:'hours',label:'Hours this week',viz:['column','horizontal','kpi','table','heatmap']},
 {id:'money',label:'Money in / out',viz:['stacked','donut','kpi','table']},
 {id:'bills',label:'Bills paid / due',viz:['donut','ring','stacked','pills','table']},
 {id:'safe',label:'Spending trend',viz:['line','sparkline','column','kpi']},
 {id:'spending',label:'Spending by category',viz:['horizontal','donut','column','table']},
 {id:'shopping',label:'Shopping',viz:['ring','pills','kpi','table']},
 {id:'reminders',label:'Reminders',viz:['pills','kpi','table','heatmap']},
 {id:'pay',label:'Pay & income',viz:['kpi','pills']}];
const VIZ_LABEL={kpi:'KPI card',ring:'Progress ring',pills:'Status pills',column:'Column chart',horizontal:'Horizontal bars',stacked:'Stacked bar',donut:'Donut',line:'Line chart',sparkline:'Sparkline',heatmap:'Heatmap calendar',table:'Compact table'};
const prefKey=()=>'couple_pwa_dashboard_'+(window.DB?.currentUser?.id||'guest');
function prefs(){try{const v=JSON.parse(localStorage.getItem(prefKey())||'{}');
  return{order:Array.isArray(v.order)?v.order:WIDGETS.map(w=>w.id),hidden:v.hidden||{},viz:v.viz||{}}}catch(_){return{order:WIDGETS.map(w=>w.id),hidden:{},viz:{}}}}
function savePrefs(p){try{localStorage.setItem(prefKey(),JSON.stringify(p))}catch(_){}}
const members=()=>{
  const list=(window.DB?.members||[]).map(m=>String(m.display_name||'').trim()).filter(Boolean);
  const me=window.DB?.currentPersonName||'';
  return [...new Set([me,...list].filter(Boolean))];
};
const mineName=()=>window.DB?.currentPersonName||'';
const personOf=r=>String(r.person||r.paid_by||r.for_person||'').trim();
const inFilter=r=>filter==='everyone'||personOf(r).toLowerCase()===filter.toLowerCase()||
  (filter===mineName()&&(r.owner_id&&r.owner_id===window.DB?.currentUser?.id));
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
function series(id){
  const today=iso(new Date()),weekAgo=iso(new Date(Date.now()-6*864e5));
  const shifts=(data?.shifts||[]).filter(r=>(r.entry_type||'Shift')==='Shift'&&inFilter(r));
  const expenses=(data?.expenses||[]).filter(inFilter);
  const recurring=(data?.recurring||[]).filter(r=>r.is_active!==false);
  if(id==='hours'){
    const days=[...Array(7)].map((_,i)=>iso(new Date(Date.now()-(6-i)*864e5)));
    return days.map(d=>({label:d.slice(8),value:Math.round(shifts.filter(s=>s.shift_date===d)
      .reduce((a,s)=>a+(window.PayUtils?.durationHours(s.start_time,s.end_time)||0),0)*10)/10,unit:'h'}));
  }
  if(id==='money'){
    const out=expenses.filter(e=>String(e.expense_date||e.created_at||'').slice(0,10)>=weekAgo)
      .reduce((a,e)=>a+Number(e.amount||0),0);
    const due=recurring.filter(r=>r.next_due&&r.next_due<=iso(new Date(Date.now()+7*864e5)))
      .reduce((a,r)=>a+Number(r.amount||0),0);
    const pays=(window.LifeView?.load?.().actualPay||[]).filter(p=>p.date>=weekAgo&&p.date<=today&&inFilter(p));const actual=pays.reduce((a,p)=>a+Number(p.amount||0),0);
    return[{label:actual>0?'Money in · Actual':'Money in · Estimate',value:actual,money:1},{label:'Spent 7d',value:out,money:1},{label:'Due 7d',value:due,money:1}];
  }
  if(id==='bills'){
    const due=recurring.filter(r=>r.next_due&&r.next_due<=iso(new Date(Date.now()+7*864e5))).length;
    return[{label:'Due soon',value:due},{label:'Later',value:Math.max(0,recurring.length-due)}];
  }
  if(id==='safe'){
    return[...Array(7)].map((_,i)=>{const d=iso(new Date(Date.now()-(6-i)*864e5));
      return{label:d.slice(8),value:expenses.filter(e=>String(e.expense_date||e.created_at||'').slice(0,10)===d)
        .reduce((a,e)=>a+Number(e.amount||0),0),money:1}});
  }
  if(id==='spending'){
    const by={};expenses.forEach(e=>{const k=e.category||'Other';by[k]=(by[k]||0)+Number(e.amount||0)});
    return Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([label,value])=>({label,value,money:1}));
  }
  if(id==='shopping'){
    const items=data?.shopping||[];
    return[{label:'To buy',value:items.filter(i=>!i.done&&!i.checked).length},
           {label:'Done',value:items.filter(i=>i.done||i.checked).length}];
  }
  if(id==='reminders'){
    const items=(data?.reminders||[]).filter(inFilter);
    return[{label:'Pending',value:items.filter(r=>r.status==='pending').length},
           {label:'Done',value:items.filter(r=>r.status!=='pending').length}];
  }
  return[];
}
const fmt=(r)=>r.money?money(r.value):String(Math.round(r.value*10)/10)+(r.unit||'');
function vizHtml(widget,viz){
  if(widget.id==='pay'){
    if(filter!=='everyone'&&filter.toLowerCase()!==mineName().toLowerCase())
      return '<p class="p1-lock" aria-label="Private">🔒</p><p class="p1-sub">Private — only they can see their income.</p>';
    const pays=(window.LifeView?.load?.().actualPay||[]);const t=window.ActualPay?.totals(pays)||{month:0};
    return `<p class="p1-sub">Actual pay this month ${money(t.month)} · estimate in Roster → Pay.</p><div class="p1-edit-row"><button type="button" data-p1-go="pay">Open Pay</button></div>`;
  }
  const rows=series(widget.id),total=rows.reduce((a,r)=>a+r.value,0),max=Math.max(1,...rows.map(r=>r.value));
  if(!rows.length||total===0)return '<p class="p1-sub">Nothing yet.</p>';
  if(viz==='kpi')return `<div class="p1-kpi">${fmt({value:total,money:rows[0].money,unit:rows[0].unit})}</div><p class="p1-sub">${esc(rows.map(r=>r.label+' '+fmt(r)).join(' · '))}</p>`;
  if(viz==='pills')return `<div class="p1-pills">${rows.map(r=>`<span class="p1-pill">${esc(r.label)} · ${fmt(r)}</span>`).join('')}</div>`;
  if(viz==='table')return `<table class="p1-table"><tbody>${rows.map(r=>`<tr><td>${esc(r.label)}</td><td>${fmt(r)}</td></tr>`).join('')}</tbody></table>`;
  if(viz==='horizontal')return `<div class="p1-bars">${rows.map(r=>`<div class="p1-bar-row"><span>${esc(r.label)}</span><strong>${fmt(r)}</strong><span class="p1-bar-track"><span class="p1-bar-fill" style="display:block;width:${Math.round(r.value/max*100)}%"></span></span></div>`).join('')}</div>`;
  if(viz==='column')return `<div class="p1-cols">${rows.map(r=>`<span class="p1-col"><i style="height:${Math.max(4,Math.round(r.value/max*78))}px"></i>${esc(r.label)}<small>${fmt(r)}</small></span>`).join('')}</div>`;
  if(viz==='stacked'){const cols=['var(--p1-accent)','#94A3B8','#F59E0B','#EC4899','#22C55E','#6366F1'];
    return `<div class="p1-stacked">${rows.map((r,i)=>`<i style="width:${total?r.value/total*100:0}%;background:${cols[i%cols.length]}"></i>`).join('')}</div><div class="p1-pills">${rows.map(r=>`<span class="p1-pill">${esc(r.label)} · ${fmt(r)}</span>`).join('')}</div>`}
  if(viz==='donut'||viz==='ring'){
    const pct=total?Math.round((rows[0].value/total)*100):0;
    return `<div class="${viz==='donut'?'p1-donut':'p1-ring'}" style="background:conic-gradient(var(--p1-accent) ${pct}%,var(--sun-recess) 0)"><b>${pct}%</b></div><p class="p1-sub">${esc(rows.map(r=>r.label+' '+fmt(r)).join(' · '))}</p>`;
  }
  if(viz==='line'||viz==='sparkline'){
    const pts=rows.map((r,i)=>`${rows.length<2?50:i/(rows.length-1)*100},${92-r.value/max*80}`).join(' ');
    return `<svg class="p1-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"/></svg><p class="p1-sub">${esc(rows.map(r=>r.label+' '+fmt(r)).join(' · '))}</p>`;
  }
  if(viz==='heatmap')return `<div class="p1-heat">${rows.map(r=>`<i class="${r.value?'on':''}" title="${esc(r.label)} ${fmt(r)}"></i>`).join('')}</div><p class="p1-sub">${esc(rows.map(r=>r.label+' '+fmt(r)).join(' · '))}</p>`;
  return vizHtml(widget,'kpi');
}
async function loadData(){
  if(loading)return;loading=true;
  try{
    const[shifts,expenses,recurring,shopping,reminders]=await Promise.all([
      window.DB.listShifts().catch(()=>[]),window.DB.listExpenses().catch(()=>[]),
      window.DB.listRecurring().catch(()=>[]),window.DB.listShopping().catch(()=>[]),
      window.DB.listReminders().catch(()=>[])]);
    data={shifts,expenses,recurring,shopping,reminders};
  }catch(_){data={shifts:[],expenses:[],recurring:[],shopping:[],reminders:[]}}
  loading=false;renderDash();
}
function renderDash(){
  const host=document.querySelector('.p1-dashboard');if(!host)return;
  const p=prefs(),order=[...p.order,...WIDGETS.map(w=>w.id).filter(id=>!p.order.includes(id))];
  const filters=['everyone',...members()];
  host.innerHTML=`<div class="p1-dash-tools"><div class="p1-filter" role="group" aria-label="Filter by person">
    ${filters.map(f=>`<button type="button" data-p1-filter="${esc(f)}" aria-pressed="${filter===f}">${f==='everyone'?'Everyone':(f===mineName()?'Me · '+esc(f):esc(f))}</button>`).join('')}
    </div><button type="button" data-p1-dash-edit aria-pressed="${dashEdit}">${dashEdit?'Done':'Edit'}</button></div>
    ${data?`<div class="p1-widgets">${order.map(id=>WIDGETS.find(w=>w.id===id)).filter(Boolean)
      .filter(w=>dashEdit||!p.hidden[w.id]).map(w=>{
        const viz=p.viz[filter+':'+w.id]&&w.viz.includes(p.viz[filter+':'+w.id])?p.viz[filter+':'+w.id]:w.viz[0];
        return `<section class="p1-widget${p.hidden[w.id]?' p1-widget--hidden':''}" data-p1-widget="${w.id}"${p.hidden[w.id]?' data-p1-hidden="1"':''}><header><h3>${w.label}${p.hidden[w.id]?' (hidden)':''}</h3>
        ${p.hidden[w.id]?'':`<button type="button" class="p1-viz-btn" data-p1-viz="${w.id}" aria-label="Show ${w.label} as">📊</button>`}</header>
        ${p.hidden[w.id]?'':vizHtml(w,viz)}
        ${dashEdit?`<div class="p1-edit-row"><button type="button" data-p1-move="${w.id}:-1">↑</button><button type="button" data-p1-move="${w.id}:1">↓</button><button type="button" data-p1-hide="${w.id}">${p.hidden[w.id]?'Show':'Hide'}</button></div>`:''}
        </section>`}).join('')}</div>`:'<p class="p1-sub">Loading your visuals…</p>'}
    ${dashEdit?'<div class="p1-edit-row"><button type="button" data-p1-dash-reset>Reset visuals</button></div><p class="p1-sub">Saved for you on this device.</p>':''}`;
}
function vizPicker(widget){
  const p=prefs(),current=p.viz[filter+':'+widget.id]||widget.viz[0];
  const body=document.createElement('div');body.className='p1-picker';
  body.innerHTML=widget.viz.map(v=>`<button type="button" data-p1-viz-pick="${v}" aria-pressed="${v===current}">${VIZ_LABEL[v]}${v===current?' ✓':''}</button>`).join('');
  body.addEventListener('click',e=>{
    const b=e.target.closest('[data-p1-viz-pick]');if(!b)return;
    const next=prefs();next.viz[filter+':'+widget.id]=b.dataset.p1VizPick;savePrefs(next);
    document.querySelector('.rd-scrim')?.click();renderDash();
    window.UI?.notify?.('Visual saved for '+(filter==='everyone'?'Everyone':filter));
  });
  // Reuse the redesign sheet chrome.
  const g=document.createElement('div');g.append(body);
  const scrim=document.createElement('div');scrim.className='rd-scrim';
  const sheet=document.createElement('section');sheet.className='rd-sheet';sheet.setAttribute('role','dialog');
  sheet.setAttribute('aria-label','Show as');sheet.innerHTML=`<button type="button" class="rd-close" aria-label="Close">×</button><h2>Show as</h2><p>${esc(widget.label)}</p>`;sheet.append(g);
  scrim.onclick=()=>{sheet.remove();scrim.remove()};
  document.body.append(scrim,sheet);
}
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-p1-mode]');
  if(t){mode=t.dataset.p1Mode;injectToday(true);if(mode==='dashboard'&&!data)loadData();return}
  const f=e.target.closest('[data-p1-filter]');
  if(f){filter=f.dataset.p1Filter;renderDash();return}
  if(e.target.closest('[data-p1-dash-edit]')){dashEdit=!dashEdit;renderDash();return}
  const mv=e.target.closest('[data-p1-move]');
  if(mv){const[id,d]=mv.dataset.p1Move.split(':');const p=prefs();const card=mv.closest('[data-p1-widget]');
    const sib=Number(d)<0?card?.previousElementSibling:card?.nextElementSibling;
    if(!card||!sib?.dataset?.p1Widget)return;
    if(Number(d)<0)card.parentElement.insertBefore(card,sib);else card.parentElement.insertBefore(sib,card);
    const dom=[...card.parentElement.querySelectorAll(':scope > [data-p1-widget]')].map(c=>c.dataset.p1Widget);
    p.order=[...dom,...WIDGETS.map(w=>w.id).filter(x=>!dom.includes(x))];savePrefs(p);renderDash();return}
  const hd=e.target.closest('[data-p1-hide]');
  if(hd){const p=prefs(),id=hd.dataset.p1Hide;p.hidden[id]=!p.hidden[id];savePrefs(p);
    const card=hd.closest('[data-p1-widget]');const cardTop=card?.getBoundingClientRect().top;
    if(card&&p.hidden[id]){card.classList.add('p1-widget--hidden');card.dataset.p1Hidden='1';[...card.children].forEach(c=>{if(c.tagName!=='HEADER'&&!c.classList.contains('p1-edit-row'))c.remove()});hd.textContent='Show'}
    renderDash();
    // v267: keep the tapped widget at the same viewport offset.
    const next=document.querySelector(`[data-p1-widget="${id}"]`);
    if(next&&cardTop!==undefined){const delta=next.getBoundingClientRect().top-cardTop;
      if(Math.abs(delta)>1){const sc=window.PageScroll?.scroller();
        if(sc)sc.scrollTop=Math.max(0,sc.scrollTop+delta);
        else window.PageScroll?.to(Math.max(0,window.PageScroll.y()+delta))}}
    return}
  if(e.target.closest('[data-p1-dash-reset]')){savePrefs({order:WIDGETS.map(w=>w.id),hidden:{},viz:{}});renderDash();return}
  const vz=e.target.closest('[data-p1-viz]');
  if(vz){const w=WIDGETS.find(x=>x.id===vz.dataset.p1Viz);if(w)vizPicker(w)}
});

/* v245 Glance exactly once, no empty height: morph/cache/premium can preserve stale nodes
   (slot above Arrange, second home-page/bento list). Keep first of each
   section id/class, hero first, premium slot directly below hero. */
const GLANCE_SECTIONS=['.hm-hero','.hm-dues-card','.hm-focus-card','.hm-coming-card','.hm-next7-card','.hm-recent-expenses','.hm-overview-card','.rd-safe','.rd-usuals','.rd-activity','.bento-pulse'];
function dedupeGlance(view){
  if(!view)return;
  const keepFirst=(sel,root=view)=>{const all=[...root.querySelectorAll(sel)];all.slice(1).forEach(n=>n.remove());return all[0]};
  keepFirst(':scope > .p1-today-toggle');keepFirst(':scope > .p1-dashboard');
  // v247: cached/morphed toggle can carry duplicate mode buttons too.
  ['glance','dashboard'].forEach(m=>keepFirst(`[data-p1-mode="${m}"]`));
  const page=keepFirst('.home-page');if(!page)return;
  const grid=keepFirst('.bento-grid',page);if(!grid)return;
  const seen=new Set();
  [...grid.querySelectorAll('[data-bento]')].forEach(n=>{const id=n.dataset.bento;if(seen.has(id))n.remove();else seen.add(id)});
  GLANCE_SECTIONS.forEach(sel=>keepFirst(sel,view));
  const hero=grid.querySelector('[data-bento="shift"]'); // v248 user order wins, no re-pinning
  const bills=grid.querySelector('[data-bento="bills"]');
  const slot=keepFirst('[data-rd-home]',view);
  // v245: dedupe/morph left empty wrappers + stale hidden attrs that
  // occupied a huge invisible gap. Empty = removed, Glance = visible.
  [...grid.children].forEach(n=>{
    const body=[...n.children].filter(c=>!c.classList?.contains('bento-head'));
    if(n!==slot&&!n.dataset.bentoHidden&&!body.some(c=>(c.textContent||'').trim()||c.querySelector?.('button,input,select,textarea,img,svg')))n.remove();
    else if(n!==slot&&!n.dataset.bentoHidden){n.hidden=false;n.removeAttribute('hidden')}
  });
  if(slot&&!(slot.textContent||'').trim()&&!slot.querySelector('button,input,select,textarea'))slot.remove();
  const liveSlot=grid.querySelector('[data-rd-home]');
  if(liveSlot&&hero&&!liveSlot.dataset.p1Placed){liveSlot.dataset.p1Placed='1';grid.insertBefore(liveSlot,hero.nextSibling)}
}
function injectToday(force){
  const view=document.getElementById('view-home');if(!view)return;
  dedupeGlance(view);
  let toggle=view.querySelector(':scope > .p1-today-toggle');
  if(!toggle){
    toggle=document.createElement('div');toggle.className='p1-today-toggle';
    toggle.innerHTML='<button type="button" data-p1-mode="glance">Glance</button><button type="button" data-p1-mode="dashboard">Dashboard</button>';
    view.prepend(toggle);
  }
  toggle.querySelectorAll('[data-p1-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.p1Mode===mode)));
  // Arrange lives in the toggle row. v247: exactly one Arrange/Done.
  // Morph preserves the toggle row while
  // each home render mints a fresh .bento-tools in .home-page; moving it
  // in without removing the old one stacked Done Done D… off-screen and
  // left the newest button unbound. Keep the fresh tools, drop the rest,
  // and sync its label from the page's edit class.
  const allTools=[...view.querySelectorAll('.bento-tools')];
  const tools=allTools.find(t=>t.closest('.home-page'))||allTools[0]||null;
  allTools.forEach(t=>{if(t!==tools)t.remove()});
  if(tools&&tools.parentElement!==toggle)toggle.append(tools);
  if(tools){
    tools.hidden=mode!=='glance';
    const editing=!!view.querySelector('.home-page.bento-edit');
    const btn=tools.querySelector('[data-bento-edit]');
    if(btn){btn.textContent=editing?'Done':'Arrange';btn.setAttribute('aria-pressed',String(editing))}
  }
  let dash=view.querySelector(':scope > .p1-dashboard');
  if(mode==='dashboard'){
    if(!dash){dash=document.createElement('div');dash.className='p1-dashboard';toggle.after(dash);renderDash()}
    [...view.children].forEach(c=>{if(c!==toggle&&c!==dash)c.hidden=true});
    dash.hidden=false;
  }else{
    if(dash)dash.hidden=true;
    [...view.children].forEach(c=>{if(c!==toggle&&c!==dash)c.hidden=false});
  }
  if(force)syncActive();
}
/* Glance drag-shift: long-press a card, drag, others shift (DOM order),
   drop saves into the existing bento order key. */
function glanceDrag(){
  const grid=document.querySelector('#view-home .bento-grid');
  if(!grid||grid.dataset.p1Drag)return;grid.dataset.p1Drag='1';
  grid.addEventListener('pointerdown',e=>{
    const card=e.target.closest('.bento-card');
    if(!card||e.target.closest('button,a,input,select,textarea'))return;
    const startY=e.clientY;let timer=setTimeout(()=>{
      card.classList.add('p1-dragging');navigator.vibrate?.(15);
      const move=ev=>{
        const sib=[...grid.children].find(c=>c!==card&&ev.clientY<c.getBoundingClientRect().top+c.offsetHeight/2);
        if(sib)grid.insertBefore(card,sib);else grid.append(card);
      };
      const up=()=>{
        card.classList.remove('p1-dragging');
        removeEventListener('pointermove',move);removeEventListener('pointerup',up);
        try{const key='couple_pwa_bento_v1';const p=JSON.parse(localStorage.getItem(key)||'{}');
          p.order=[...grid.children].map(c=>c.dataset.bento).filter(Boolean);
          localStorage.setItem(key,JSON.stringify(p))}catch(_){}
      };
      addEventListener('pointermove',move);addEventListener('pointerup',up,{once:true});
    },400);
    const cancel=ev=>{if(Math.abs(ev.clientY-startY)>10){clearTimeout(timer);removeEventListener('pointermove',cancel)}};
    addEventListener('pointermove',cancel);
    addEventListener('pointerup',()=>{clearTimeout(timer);removeEventListener('pointermove',cancel)},{once:true});
  });
}
let queued=false;
function refresh(){
  if(queued)return;queued=true;
  requestAnimationFrame(()=>{queued=false;syncActive();
    document.querySelectorAll('.tab-view').forEach(injectSubnav);
    injectToday();glanceDrag();
    if(mode==='dashboard'&&data&&!document.querySelector('.p1-dashboard .p1-widgets'))renderDash();
  });
}
window.addEventListener('db:write',()=>{if(mode==='dashboard'){data=null;loadData()}});
new MutationObserver(refresh).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
document.addEventListener('DOMContentLoaded',refresh);refresh();
window.Phase1={go,WIDGETS,_test:{series:()=>series,SHELL,dedupeGlance,GLANCE_SECTIONS}};
})();
