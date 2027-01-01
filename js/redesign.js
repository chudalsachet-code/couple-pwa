/* v212: quick add, global search, help tour, first-use hints. */
(function(){
'use strict';
const FEATURES=[
 ['Today','home','See today at a glance'],['Roster','roster','Shifts and calendar'],['Pay','pay','Hours and estimated pay'],
 ['Bills','expenses','Bills, goals and budgets'],['Shop','shopping','List, chores and pantry'],['Alerts','reminders','Reminders and documents'],
 ['Savings goals','expenses','goals'],['Budget limits','expenses','budgets'],['Receipt scan','expenses','receipt'],['Voice add','expenses','voice'],
 ['Our 2027','home','year2027'],['Food & calories','home','food'],['Holiday ideas','home','holiday'],['Date ideas','home','dates'],['Chores','shopping','chores'],
 ['Pantry','shopping','pantry'],['Meal planner','shopping','meals'],['Documents','reminders','docs'],['Car','reminders','car'],
 ['Payslip check','pay','payslip'],['Free days','roster','free'],['Roster photo','roster','rosterphoto']];
const HINTS={
 home:['Your day in one place. Tap + to add anything.','Got it'],
 roster:['Tap a day, then Add shift.','Got it'],
 pay:['Your hours and estimated pay live here.','Got it'],
 expenses:['Tap Add transaction for bills and spending.','Got it'],
 shopping:['Add items here. Chores and pantry are below.','Got it'],
 reminders:['Reminders, documents and car dates live here.','Got it']};
function go(tab){document.querySelector(`[data-tab="${tab}"]`)?.click()}
function close(){const d=document.querySelector('.rd-sheet'),s=document.querySelector('.rd-scrim');if(!d){s?.remove();return}if(window.UI?.spatialClose)window.UI.spatialClose(d,()=>{d.remove();s?.remove()});else{d.remove();s?.remove()}}
function sheet(title,sub,body){
 close();const s=document.createElement('div');s.className='rd-scrim';s.onclick=close;
 const d=document.createElement('section');d.className='rd-sheet';d.setAttribute('role','dialog');d.setAttribute('aria-label',title);
 d.innerHTML=`<h2>${title}</h2><p>${sub}</p>`;d.append(body);document.body.append(s,d);
 d.querySelector('input,button')?.focus({preventScroll:true});return d;
}
function openFeature(f){
 go(f[1]);close();
 setTimeout(()=>{
  if(f[2]==='food')document.querySelector('[data-open-food]')?.click();
  else if(f[2]==='holiday')document.querySelector('[data-open-holiday]')?.click();
  else if(f[2])document.querySelector(`[data-life-open="${f[2]}"]`)?.click();
 },350);
}
function quickAdd(){
 const g=document.createElement('div');g.className='rd-grid';
 [['＋ Shift','roster'],['＋ Bill','expenses'],['＋ Shop item','shopping'],['＋ Reminder','reminders'],['🎙 Voice add','expenses','voice'],['🍽 Food','home','food']]
 .forEach(([label,tab,act])=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>openFeature([label,tab,act]);g.append(b)});
 sheet('Quick add','Pick one. We take you to the right place.',g);
}
function search(){
 const wrap=document.createElement('div');
 const input=document.createElement('input');input.className='rd-search';input.placeholder='Search: goal, chore, car…';input.setAttribute('aria-label','Search features');
 const list=document.createElement('div');list.className='rd-list';wrap.append(input,list);
 const render=q=>{list.innerHTML='';FEATURES.filter(f=>f.join(' ').toLowerCase().includes(q.toLowerCase())).slice(0,12)
  .forEach(f=>{const b=document.createElement('button');b.textContent=f[0];b.onclick=()=>openFeature(f);list.append(b)})};
 input.oninput=()=>render(input.value);render('');sheet('Search','Find anything in the app.',wrap);
}
function help(){
 const list=document.createElement('div');list.className='rd-list';
 [['Today','Your day at a glance'],['Roster','Shifts and free days'],['Pay','Money in'],['Bills','Money out'],['Shop','List, chores, pantry'],['Alerts','Reminders and expiry dates'],['+ button','Add anything, from anywhere']]
 .forEach(([a,b])=>{const d=document.createElement('button');d.textContent=`${a} — ${b}`;d.onclick=close;list.append(d)});
 sheet('Help','One page, one job. Tap + to add.',list);
}
const hintDone={};
function hints(){
 Object.entries(HINTS).forEach(([tab,[text,action]])=>{
  if(hintDone[tab]===undefined){try{hintDone[tab]=!!localStorage.getItem('rd_hint_'+tab)}catch(e){hintDone[tab]=false}}
  const view=document.getElementById('view-'+tab);if(!view||hintDone[tab]||view.querySelector('.rd-hint'))return;
  const h=document.createElement('div');h.className='rd-hint';
  h.innerHTML=`<p>${text}</p>`;const b=document.createElement('button');b.textContent=action;
  b.onclick=()=>{hintDone[tab]=true;try{localStorage.setItem('rd_hint_'+tab,'1')}catch(e){}h.remove()};h.append(b);view.prepend(h);
 });
}

const FAB_KEY='rd_fab_pos_v1',FAB_HOLD_MS=1000,FAB_SIZE=60,FAB_EDGE=12;
function clampFab(x,y){return{x:Math.min(Math.max(FAB_EDGE,x),Math.max(FAB_EDGE,innerWidth-FAB_SIZE-FAB_EDGE)),y:Math.min(Math.max(FAB_EDGE,y),Math.max(FAB_EDGE,innerHeight-FAB_SIZE-FAB_EDGE))}}
function snapFab(x,y){const c=clampFab(x,y);return{x:(c.x+FAB_SIZE/2<innerWidth/2)?FAB_EDGE:Math.max(FAB_EDGE,innerWidth-FAB_SIZE-FAB_EDGE),y:c.y}}
function placeFab(fab,p){fab.style.left=p.x+'px';fab.style.top=p.y+'px';fab.style.right='auto';fab.style.bottom='auto'}
function makeDraggable(fab){
 try{const p=JSON.parse(localStorage.getItem(FAB_KEY)||'null');if(p&&isFinite(p.x)&&isFinite(p.y))placeFab(fab,snapFab(p.x,p.y))}catch(e){}
 let timer=0,pid=null,startX=0,startY=0,offX=0,offY=0,dragging=false,suppress=false;
 const cancel=()=>{clearTimeout(timer);timer=0};
 fab.addEventListener('contextmenu',e=>e.preventDefault());
 fab.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'&&e.button!==0)return;
  pid=e.pointerId;startX=e.clientX;startY=e.clientY;dragging=false;
  const r=fab.getBoundingClientRect();offX=e.clientX-r.left;offY=e.clientY-r.top;
  cancel();timer=setTimeout(()=>{
   if(pid===null)return;dragging=true;suppress=true;fab.classList.add('is-dragging');
   try{fab.setPointerCapture(pid)}catch(err){}
   placeFab(fab,clampFab(r.left,r.top));navigator.vibrate?.(15);
  },FAB_HOLD_MS);
 });
 fab.addEventListener('pointermove',e=>{
  if(e.pointerId!==pid)return;
  if(!dragging){if(Math.hypot(e.clientX-startX,e.clientY-startY)>10)cancel();return}
  e.preventDefault();placeFab(fab,clampFab(e.clientX-offX,e.clientY-offY));
 });
 const end=e=>{
  if(e.pointerId!==pid)return;cancel();
  if(dragging){
   const r=fab.getBoundingClientRect(),p=snapFab(r.left,r.top);placeFab(fab,p);
   try{localStorage.setItem(FAB_KEY,JSON.stringify(p))}catch(err){}
   fab.classList.remove('is-dragging');dragging=false;
   setTimeout(()=>{suppress=false},350);
  }
  pid=null;
 };
 fab.addEventListener('pointerup',end);fab.addEventListener('pointercancel',end);
 fab.addEventListener('click',e=>{
  if(suppress){e.preventDefault();e.stopPropagation();suppress=false;return}
  quickAdd();
 });
 addEventListener('resize',()=>{const r=fab.getBoundingClientRect();if(fab.style.left)placeFab(fab,snapFab(r.left,r.top))});
}

/* v227 scroll chrome: ONLY the top header hides, while scrolling
   down toward the bottom; it returns at once on scroll up anywhere
   mid-page and after 2s idle. The bottom menu bar NEVER hides — it
   is fixed flush to the bottom edge (see redesign.css) and no code
   here touches it. Header is a fixed top overlay (sticky slot
   scrolled away, so it could never return); shell top padding is set
   to its measured height, safe-area counted once inside the header.
   At/near the page bottom the header always shows (rubber-band too). */
const HEADER_IDLE_MS=2000,CHROME_DOWN_PX=28,CHROME_UP_PX=12,CHROME_TOP_PX=24,CHROME_BOTTOM_PX=96;
function chromeMaxY(){
 const de=document.documentElement,body=document.body;
 return Math.max(de?de.scrollHeight:0,body?body.scrollHeight:0)-(innerHeight||0);
}
function chromeNearBottom(y,maxY){return maxY<=CHROME_TOP_PX||y>=maxY-CHROME_BOTTOM_PX}
function chromeBlocked(){
 const a=document.activeElement;
 if(a&&a.matches&&a.matches('input,textarea,select,[contenteditable]'))return true;
 return !!document.querySelector('.sheet-scrim,.ui-sheet-backdrop,.rd-sheet,.rd-scrim,.header-more-menu[open],#ai-widget-panel:not([hidden]),.ui-confirm,.time-modal-backdrop,.cal-picker-backdrop,.theme-sheet,.roster-date-popover');
}
function scrollChrome(){
 const mq=matchMedia('(max-width:699px)'),header=document.querySelector('.app-header');
 if(!header)return;
 /* Exact content offset: shell padding-top = measured header height
    (which already includes the safe-area padding — never add it
    again). Re-measure on any header resize: sign-in reveal, font
    load, rotation, text-size change. Height 0 while the app screen
    is hidden is ignored so the CSS fallback stands until visible. */
 const measureHeader=()=>{const h=header.offsetHeight;if(h>0)document.documentElement.style.setProperty('--rd-header-h',h+'px')};
 measureHeader();
 if(window.ResizeObserver)new ResizeObserver(measureHeader).observe(header);
 addEventListener('resize',measureHeader);
 let lastY=scrollY||0,acc=0,headerTimer=0,ticking=false;
 const show=()=>document.documentElement.classList.remove('rd-header-hidden');
 const atBottom=()=>chromeNearBottom(Math.max(0,scrollY||0),chromeMaxY());
 const hide=()=>{if(mq.matches&&!chromeBlocked()&&!atBottom())document.documentElement.classList.add('rd-header-hidden')};
 /* Idle timer is (re)armed synchronously on every scroll event,
    not inside rAF, so dropped/coalesced frames can never lose a show.
    Header returns after 2s idle. */
 const armStop=()=>{clearTimeout(headerTimer);
  headerTimer=setTimeout(()=>{acc=0;show()},HEADER_IDLE_MS)};
 const onScroll=()=>{
  armStop(); // v228: atBottom() scrollHeight read moved into rAF below
  if(ticking)return;ticking=true;requestAnimationFrame(()=>{ticking=false;
   const raw=scrollY||0,y=Math.max(0,raw),d=raw-lastY;lastY=raw;
   if(!mq.matches||y<=CHROME_TOP_PX||chromeNearBottom(y,chromeMaxY())||chromeBlocked()){acc=0;show();return}
   if(!d)return;
   /* Accumulate every delta, even 1px/frame slow drags — discarding
      small deltas meant a gentle scroll up never brought chrome back. */
   acc=(acc>0)===(d>0)?acc+d:d;
   if(acc>=CHROME_DOWN_PX&&y>140){hide();acc=0}
   else if(acc<=-CHROME_UP_PX){show();acc=0}
  });
 };
 addEventListener('scroll',onScroll,{passive:true});
 /* Momentum can end after the last scroll event: re-arm on scrollend so
    the header returns 2s after scrolling truly stops. */
 addEventListener('scrollend',armStop,{passive:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)show()});
 addEventListener('pageshow',show);
 document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('.nav-item'))show()});
 document.addEventListener('focusin',()=>{if(chromeBlocked())show()});
 mq.addEventListener?mq.addEventListener('change',()=>{if(!mq.matches)show()}):mq.addListener(()=>{if(!mq.matches)show()});
}

/* v233 desktop shell: injected only >=900px, phone DOM untouched.
   Shortcuts click the existing More items — no duplicate logic. */
function deskShell(){
 const mq=matchMedia('(min-width:900px)');
 const build=()=>{
  document.querySelectorAll('[data-desk-shell]').forEach(e=>e.remove());
  if(!mq.matches)return;
  const nav=document.querySelector('.bottom-nav');if(!nav)return;
  const el=(tag,cls,html)=>{const e=document.createElement(tag);e.className=cls;e.dataset.deskShell='1';e.innerHTML=html;return e};
  const who=window.DB?.currentPersonName||'Our household';
  nav.prepend(el('div','desk-brand',`<strong>Our Roster</strong><small>${who}</small>`));
  const actions=el('div','desk-actions','');
  const mkBtn=(label,fn,primary)=>{const b=document.createElement('button');b.type='button';b.className='desk-btn'+(primary?' desk-btn--primary':'');b.innerHTML=label;b.onclick=fn;return b};
  actions.append(mkBtn('＋ <span>Quick add</span>',quickAdd,true),mkBtn('⌕ <span>Search</span>',search));
  nav.append(actions);
  const clickMore=sel=>()=>document.querySelector('.header-more-popover '+sel)?.click();
  const groups=[['Money',[['Savings goals','[data-life-open="goals"]'],['Budget limits','[data-life-open="budgets"]'],['Receipt scan','[data-life-open="receipt"]']]],
   ['Home',[['Chores','[data-life-open="chores"]'],['Pantry','[data-life-open="pantry"]'],['Meal planner','[data-life-open="meals"]'],['Documents','[data-life-open="docs"]']]],
   ['Fun',[['Our 2027 💛','[data-life-open="year2027"]'],['Daily Duel ⚔️','[data-life-open="duel"]'],['Date ideas','[data-life-open="dates"]'],['Holiday ideas','[data-open-holiday]']]],
   ['Settings',[['Profile','[data-open-profile]'],['Theme','[data-open-themes]'],['Export','[data-open-export]']]]];
  groups.forEach(([name,items])=>{
   nav.append(el('div','desk-group',name));
   items.forEach(([label,sel])=>{const b=el('button','desk-link',`<span>${label}</span>`);b.type='button';b.title=label;b.onclick=clickMore(sel);nav.append(b)});
  });
  const foot=el('div','desk-foot','');
  const out=document.createElement('button');out.type='button';out.className='desk-link';out.innerHTML='<span>Log out</span>';out.onclick=()=>document.getElementById('logout-btn')?.click();
  const ver=document.createElement('div');ver.className='desk-version';ver.textContent='Version '+(window.APP_VERSION||'');
  foot.append(out,ver);nav.append(foot);
  const head=document.querySelector('.header-actions');
  if(head){const sb=el('button','desk-head-btn','⌕ Search');sb.type='button';sb.onclick=search;
   const qb=el('button','desk-head-btn desk-head-btn--primary','＋ Quick add');qb.type='button';qb.onclick=quickAdd;
   head.prepend(sb,qb);}
 };
 build();mq.addEventListener?mq.addEventListener('change',build):mq.addListener(build);
 document.addEventListener('keydown',e=>{if(mq.matches&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}});
}
function init(){
 deskShell();
 scrollChrome();
 if(document.querySelector('.rd-fab'))return;
 const fab=document.createElement('button');fab.className='rd-fab';fab.textContent='+';
 fab.setAttribute('aria-label','Quick add. Hold to move.');fab.title='Quick add — hold to move';document.body.append(fab);makeDraggable(fab);
 const more=document.querySelector('.header-more-popover');
 /* More always opens at its top — a retained internal scroll
    position left the first rows half-cut under the panel edge. */
 const moreMenu=document.querySelector('.header-more-menu');
 if(more&&moreMenu)moreMenu.addEventListener('toggle',()=>{if(moreMenu.open)more.scrollTop=0});
 if(more&&!more.querySelector('[data-rd-search]')){
  const mk=(label,fn,attr)=>{const b=document.createElement('button');b.type='button';b.className='header-menu-item';b.dataset[attr]='1';b.innerHTML=`<span>${label}</span>`;b.onclick=fn;more.prepend(b)};
  mk('Help / tour',help,'rdHelp');mk('Search',search,'rdSearch');
 }
 // Clearer first-use labels, ids/data-tab untouched.
 const labels={home:'Today',pay:'Pay',expenses:'Bills'};
 Object.entries(labels).forEach(([tab,label])=>{const el=document.querySelector(`[data-tab="${tab}"] span:last-child`);if(el)el.textContent=label});
 hints();
 // v228 perf: was hints() on EVERY DOM mutation batch (6 view queries +
 // 6 localStorage reads per tap render). Now: only when a tab view's
 // content is replaced, coalesced to one run per frame, and the
 // observer disconnects once every hint is dismissed.
 let hintQueued=false;
 const hintObserver=new MutationObserver(muts=>{
  if(Object.keys(HINTS).every(t=>hintDone[t])){hintObserver.disconnect();return}
  const relevant=muts.some(m=>m.target?.classList?.contains?.('tab-view')||[...m.addedNodes].some(n=>n.nodeType===1&&(n.classList?.contains('tab-view')||n.classList?.contains('home-page'))));
  if(!relevant||hintQueued)return;hintQueued=true;
  requestAnimationFrame(()=>{hintQueued=false;hints()});
 });
 hintObserver.observe(document.body,{childList:true,subtree:true});
}
window.Redesign={quickAdd,search,help,FEATURES,HINTS,_chrome:{HEADER_IDLE_MS,CHROME_DOWN_PX,CHROME_UP_PX,CHROME_BOTTOM_PX,chromeBlocked,chromeMaxY,chromeNearBottom},_fab:{clampFab,snapFab,FAB_HOLD_MS,FAB_KEY}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
