/* v249 Actual Pay: record pay received, calculations use actual first. */
(function(){'use strict';
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const money=n=>window.Region?.money?window.Region.money(n):'$'+Number(n||0).toFixed(2);
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const today=()=>iso(new Date());
const cents=v=>Math.round(Number(v||0)*100);
function list(){return (window.LifeView?.load?.().actualPay||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)))}
function inRange(p,a,b){return p.date>=a&&p.date<=b}
function totals(pays,now=today()){
 const d=new Date(now+'T12:00:00'),dow=(d.getDay()+6)%7;
 const wk=new Date(d);wk.setDate(d.getDate()-dow);
 const fn=new Date(wk);fn.setDate(wk.getDate()-7);
 const sum=(a,b)=>pays.filter(p=>inRange(p,iso(a),iso(b))).reduce((s,p)=>s+Number(p.amount||0),0);
 return{week:sum(wk,d),fortnight:sum(fn,d),month:pays.filter(p=>String(p.date).startsWith(now.slice(0,7))).reduce((s,p)=>s+Number(p.amount||0),0)};
}
function variance(actual,estimated){const diff=Math.round((actual-estimated)*100)/100;return{diff,pct:estimated>0?Math.round(diff/estimated*1000)/10:null}}
function effectiveHourly(amount,hours){return hours>0?Math.round(amount/hours*100)/100:null}
function moneyIn(pays,estimated,from,to){
 const actual=pays.filter(p=>inRange(p,from,to)).reduce((s,p)=>s+Number(p.amount||0),0);
 return actual>0?{amount:actual,source:'Actual'}:{amount:estimated||0,source:'Estimate'};
}
function hoursFor(p,shifts){
 if(!p.periodStart||!p.periodEnd)return 0;
 return (shifts||[]).filter(s=>(s.entry_type||'Shift')==='Shift'&&s.shift_date>=p.periodStart&&s.shift_date<=p.periodEnd&&(!p.company||String(s.company||'').toLowerCase()===String(p.company).toLowerCase())&&(!p.person||s.person===p.person))
  .reduce((a,s)=>a+(window.PayUtils?.durationHours(s.start_time,s.end_time)||0),0);
}
let editing=null,formOpen=false;
function sectionHtml(shifts=[]){
 const pays=list(),me=window.DB?.currentPersonName||'',t=totals(pays);
 const est=Number(localStorage.getItem('couple_pwa_est_pay_month')||0);
 const v=est?variance(t.month,est):null;
 const rows=pays.slice(0,12).map(p=>{const mine=!p.person||p.person===me;const hrs=hoursFor(p,shifts);const eff=effectiveHourly(Number(p.amount),hrs);
  return `<div class="ap-row"><span><strong>${money(p.amount)}</strong><small>${esc(p.date)}${p.company?' · '+esc(p.company):''}${p.person?' · '+esc(p.person):''}${p.periodStart?' · '+esc(p.periodStart)+'–'+esc(p.periodEnd||''):''}${eff?' · '+money(eff)+'/hr ('+hrs+'h)':''}${p.note?' · '+esc(p.note):''}</small></span>
  ${mine?`<span class="ap-btns"><button type="button" data-ap-edit="${esc(p.id)}">Edit</button><button type="button" data-ap-del="${esc(p.id)}">Delete</button></span>`:'<small>View only</small>'}</div>`}).join('');
 const e=editing||{};
 return `<section class="card ap-card" data-actual-pay><div class="ap-head"><h3>Actual pay</h3><button type="button" class="btn-primary" data-ap-add>+ Add pay received</button></div>
 <div class="ap-totals"><span>Week<strong>${money(t.week)}</strong></span><span>Fortnight<strong>${money(t.fortnight)}</strong></span><span>Month<strong>${money(t.month)}</strong></span></div>
 ${v?`<p class="ap-var">Estimated ${money(est)} · Actual ${money(t.month)} · ${v.diff>=0?'+':'−'}${money(Math.abs(v.diff))} (${v.pct>=0?'+':''}${v.pct}%)</p>`:'<p class="ap-sub">Record pay you actually received. Safe to spend, budget and Dashboard use actual first, estimate only if none recorded.</p>'}
 ${formOpen?`<form class="ap-form" data-ap-form>
  <label>Date received<input name="date" type="date" required value="${esc(e.date||today())}"></label>
  <label>Amount<input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" required value="${esc(e.amount||'')}" placeholder="0.00"></label>
  <label>Company / source<input name="company" maxlength="60" value="${esc(e.company||'')}" placeholder="e.g. Rose Lodge"></label>
  <label>Period start<input name="periodStart" type="date" value="${esc(e.periodStart||'')}"></label>
  <label>Period end<input name="periodEnd" type="date" value="${esc(e.periodEnd||'')}"></label>
  <label>Note<input name="note" maxlength="80" value="${esc(e.note||'')}"></label>
  <p class="ap-feedback" role="status"></p>
  <div class="ap-btns"><button type="button" data-ap-cancel>Cancel</button><button type="submit" class="btn-primary">Save pay</button></div></form>`:''}
 ${rows||'<p class="ap-sub">No actual pay recorded yet.</p>'}</section>`;
}
async function inject(){
 for(const id of ['view-pay','view-expenses']){
  const view=document.getElementById(id);if(!view||view.classList.contains('hidden'))continue;
  let shifts=[];try{shifts=await window.DB.listShifts()}catch(_){}
  view.querySelectorAll(':scope > [data-actual-pay]').forEach(n=>n.remove());
  const wrap=document.createElement('div');wrap.innerHTML=sectionHtml(shifts);
  const sec=wrap.firstElementChild;
  const sub=view.querySelector(':scope > .p1-subnav');
  if(sub)sub.after(sec);else view.prepend(sec);
 }
}
function save(mut){window.LifeView.mutate(d=>{d.actualPay=d.actualPay||[];mut(d)});inject();window.dispatchEvent(new CustomEvent('actualpay:changed'))}
document.addEventListener('click',async e=>{
 const add=e.target.closest('[data-ap-add]');if(add){editing=null;formOpen=true;inject();return}
 if(e.target.closest('[data-ap-cancel]')){formOpen=false;editing=null;inject();return}
 const ed=e.target.closest('[data-ap-edit]');if(ed){editing=list().find(p=>p.id===ed.dataset.apEdit);formOpen=true;inject();return}
 const del=e.target.closest('[data-ap-del]');
 if(del){const ok=window.UI?.confirm?await window.UI.confirm('Delete this pay record?','Delete'):confirm('Delete this pay record?');
  if(ok)save(d=>{d.actualPay=d.actualPay.filter(p=>p.id!==del.dataset.apDel);d.removed={...(d.removed||{}),['actualPay:'+del.dataset.apDel]:{at:Date.now(),gone:true}}});}
});
document.addEventListener('submit',e=>{
 const f=e.target.closest('[data-ap-form]');if(!f)return;e.preventDefault();
 const v=n=>f.elements[n].value.trim(),amount=Number(v('amount'));
 if(!(amount>0)||!v('date')){f.querySelector('.ap-feedback').textContent='Enter date and amount.';return}
 if(v('periodStart')&&v('periodEnd')&&v('periodEnd')<v('periodStart')){f.querySelector('.ap-feedback').textContent='Period end is before start.';return}
 const rec={id:editing?.id||(Date.now().toString(36)+Math.random().toString(36).slice(2,7)),
  date:v('date'),amount,company:v('company'),periodStart:v('periodStart'),periodEnd:v('periodEnd'),note:v('note'),
  person:window.DB?.currentPersonName||'',user_id:window.DB?.currentUser?.id||'',at:Date.now()};
 save(d=>{d.actualPay=[rec,...d.actualPay.filter(p=>p.id!==rec.id)]});
 formOpen=false;editing=null;inject();
});
let timer=0;const schedule=()=>{clearTimeout(timer);timer=setTimeout(inject,250)};
document.addEventListener('click',e=>{if(e.target.closest('.nav-item,[data-p1-go]'))schedule()});
window.addEventListener('household:changed',schedule);
window.ActualPay={list,totals,variance,effectiveHourly,moneyIn,hoursFor,sectionHtml,inject,discard(){formOpen=false;editing=null;inject()},formHtml(){formOpen=true;editing=null;return sectionHtml([])},open(){formOpen=true;editing=null;inject();document.querySelector('[data-actual-pay]')?.scrollIntoView({behavior:'smooth'})}};
schedule();
})();
