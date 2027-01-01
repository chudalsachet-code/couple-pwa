const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
function load(){const store={};global.window={DB:{currentHouseholdId:'h1',currentUser:{id:'u1'},currentPersonName:'Sachet'},Region:{money:v=>'$'+Number(v).toFixed(2)},addEventListener(){}};
global.document={readyState:'complete',hidden:false,addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],documentElement:{dataset:{},classList:{toggle(){}}},body:{}};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v}};global.MutationObserver=class{observe(){}};global.navigator={onLine:true};
eval(read('js/premium.js'));return global.window.Premium;}
test('v262 usual calendar cells, toggle, summary',()=>{const P=load();
 const cells=P.usualDateCells('2027-02-01',['2027-02-03','2027-02-15'],'2027-02-01',['2027-02-03']);
 assert.equal(cells.length,42);assert.equal(cells[0].date,'2027-02-01'); // Monday
 assert.deepEqual(cells.filter(c=>c.selected).map(c=>c.date),['2027-02-03','2027-02-15']);
 assert.equal(cells.find(c=>c.date==='2027-02-03').existing,true);
 assert.equal(cells.find(c=>c.date==='2027-02-01').today,true);
 assert.deepEqual(P.toggleUsualDate(['2027-02-15'],'2027-02-03'),['2027-02-03','2027-02-15']);
 assert.deepEqual(P.toggleUsualDate(['2027-02-03','2027-02-15'],'2027-02-03'),['2027-02-15']);
 assert.match(P.usualSummary({company:'Rose Lodge',start:'7:00 AM',end:'3:00 PM'},['2027-02-15','2027-02-03']),
  /Rose Lodge · 7:00 AM–3:00 PM · .*3 Feb.*15 Feb/);
 assert.match(P.usualSummary({company:'Rose Lodge',start:'7:00 AM',end:'3:00 PM'},[]),/No dates selected/);});
test('v262 tap opens dates, confirm only selected, cancel no save',()=>{const js=read('js/premium.js'),css=read('phase1.css');
 assert.match(js,/if \(u\.kind === 'shift'\) \{ openUsualDates\(u, data\.shifts\); return; \}/);
 assert.doesNotMatch(js,/Shift tomorrow/);
 assert.match(js,/data-usual-date/);assert.match(js,/aria-pressed/);
 assert.match(js,/for \(const date of selected\)[\s\S]*addShift\(\{ shift_date: date, company: u\.company/);
 assert.match(js,/data-cancel>Cancel/);assert.match(js,/scrim\.onclick = \(\) => \{ if \(!saving\) closeSheet\(\); \}/);
 assert.match(js,/Confirm \$\{selected\.length/);assert.match(js,/already added/);
 assert.match(css,/\.rd-usual-cal\{display:grid;grid-template-columns:repeat\(7/);
 assert.match(css,/\.rd-usual-day\.is-selected/);
 assert.match(read('sw.js'),/couple-pwa-v267/);assert.match(read('js/account.js'),/APP_VERSION = 'v267'/);});

test('v262 sequence: cancel saves nothing, confirm saves selected only', async () => {
  class El {
    constructor(tag='div'){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.className='';this._html='';this.status={textContent:''};}
    setAttribute(k,v){this[k]=v;}
    append(...n){this.children.push(...n);}
    remove(){this.removed=true;}
    set innerHTML(html){this._html=html;this.children=[];
      for(const m of html.matchAll(/<button([^>]*)>/g)){const b=new El('button');const a=m[1];
        for(const d of a.matchAll(/data-([a-z-]+)="([^"]*)"/g))
          b.dataset[d[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=d[2];
        if(/data-cancel/.test(a))b.dataset.cancel='';
        if(/data-usual-confirm/.test(a))b.dataset.usualConfirm='';
        b.pressed=/aria-pressed="true"/.test(a);b.disabled=/\bdisabled\b/.test(a);this.children.push(b);}}
    get innerHTML(){return this._html;}
    querySelector(sel){
      if(sel==='.rd-usual-status')return this.status;
      if(sel==='[data-cancel]')return this.children.find(x=>x.dataset.cancel!==undefined);
      if(sel==='[data-usual-confirm]')return this.children.find(x=>x.dataset.usualConfirm!==undefined);
      return null;}
    querySelectorAll(sel){
      if(sel==='[data-usual-month]')return this.children.filter(x=>x.dataset.usualMonth!==undefined);
      if(sel==='[data-usual-date]')return this.children.filter(x=>x.dataset.usualDate);
      return [];}
  }
  const body=new El('body');const saved=[];
  global.window={DB:{currentHouseholdId:'h1',currentUser:{id:'u1'},currentPersonName:'Sachet',
      addShift:async r=>{saved.push(r);return{id:'s'+saved.length,...r};},deleteShift:async()=>{}},
    Region:{money:v=>'$'+v},UI:{notify(){}},addEventListener(){}};
  global.document={readyState:'complete',hidden:false,body,addEventListener(){},
    createElement:t=>new El(t),
    querySelector:sel=>body.children.find(x=>!x.removed&&x.className.split(' ').includes(sel.slice(1)))||null,
    querySelectorAll:()=>[],documentElement:{dataset:{},classList:{toggle(){}}}};
  global.localStorage={getItem:()=>null,setItem(){}};global.MutationObserver=class{observe(){}};global.navigator={onLine:true};
  eval(read('js/premium.js'));
  const P=global.window.Premium,u={kind:'shift',company:'Rose Lodge',start:'7:00 AM',end:'3:00 PM'};
  const sheet=()=>body.children.filter(x=>!x.removed&&x.className.includes('rd-usual-dates')).at(-1);
  P.openUsualDates(u,[]);
  assert.match(sheet().innerHTML,/Rose Lodge · 7:00 AM–3:00 PM/);
  sheet().querySelector('[data-cancel]').onclick();
  assert.equal(saved.length,0);assert.equal(sheet(),undefined);
  P.openUsualDates(u,[]);
  // clear preselected tomorrow, then pick two exact dates
  for(const b of sheet().querySelectorAll('[data-usual-date]').filter(x=>x.pressed)) b.onclick();
  const picks=[sheet().querySelectorAll('[data-usual-date]')[20].dataset.usualDate,
               sheet().querySelectorAll('[data-usual-date]')[22].dataset.usualDate];
  for(const date of picks)
    sheet().querySelectorAll('[data-usual-date]').find(x=>x.dataset.usualDate===date).onclick();
  assert.match(sheet().innerHTML,/Confirm 2 shifts/);
  await sheet().querySelector('[data-usual-confirm]').onclick();
  assert.deepEqual(saved.map(x=>x.shift_date),picks.sort());
  assert.ok(saved.every(x=>x.company==='Rose Lodge'&&x.start_time==='7:00 AM'&&x.end_time==='3:00 PM'));
  assert.equal(sheet(),undefined);
});

test('v262 Roster screenshot fixes',()=>{const r=read('js/roster.js'),css=read('phase1.css');
 assert.doesNotMatch(r,/data-p2-layer="holidays"/);
 assert.match(r,/showHolidays: true/);assert.match(r,/legend-holiday/);
 assert.match(r,/window\.Region\.holidayName\(dateStr\)/);
 assert.match(css,/\.p1-subnav\{padding:6px 2px 12px/);
 assert.match(css,/tab-view:not\(\.hidden\)\{padding-top:12px/);
 assert.match(css,/\.wx-days button\.is-on\{background:var\(--sun-card\)!important;color:var\(--sun-ink\)!important/);
 assert.match(css,/\.wx \.p2-layers\.wx-layers\{display:grid;[^}]*width:auto;max-width:none/);
 assert.match(css,/\.p2-layer input\[type="checkbox"\]\[role="switch"\]\{flex:0 0 40px;width:40px;height:24px/);
 assert.match(css,/summary-strip \.stat-card::after\{[^}]*bottom:8px[^}]*border-radius:999px[^}]*background:var\(--member/);});
