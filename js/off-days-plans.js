(() => {
'use strict';
const AI_TTL=7200000, NEARBY_TTL=2700000, state={signature:'',rosterSignature:'',day:'',ready:false,rows:[],members:[],timer:null,loading:false,error:'',cards:[],windows:[],nearby:[]};
const safeRead=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(_){return null}};
const safeWrite=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const addDays=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return iso(d)};
const dayName=s=>new Date(s+'T12:00:00').toLocaleDateString('en-AU',{weekday:'long'});
const isShift=r=>(r.entry_type||'Shift').toLowerCase()==='shift';
function minutes(v){if(!v)return null;if(window.PayUtils?.parseTimeMinutes)return window.PayUtils.parseTimeMinutes(v);const m=String(v).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);if(!m)return null;let h=+m[1],n=+(m[2]||0);if(n>59||h>23)return null;if(m[3]){if(h<1||h>12)return null;h=h%12+(m[3].toLowerCase()==='pm'?12:0)}return h*60+n}
// A shift as minutes from midnight of `startDate`; an end at or before the start runs into the next day.
function span(row,startDate){
 const day=Math.round((new Date(row.shift_date+'T12:00:00')-new Date(startDate+'T12:00:00'))/86400000)*1440,from=minutes(row.start_time),to=minutes(row.end_time);
 if(from===null||to===null)return{from:day,to:day+1440};
 return{from:day+from,to:day+to+(to<=from?1440:0)}
}
function classifyWindows(rows,members,startDate,days=7){
 const names=(members||[]).map(m=>String(m.display_name||m.name||'').trim().toLowerCase()).filter(Boolean);if(!names.length)return[];
 // Includes the day before, so last night's shift still counts this morning.
 const entries=(rows||[]).filter(r=>isShift(r)&&r.shift_date>=addDays(startDate,-1)&&r.shift_date<addDays(startDate,days)).map(r=>({...span(r,startDate),known:names.includes(String(r.person||'').trim().toLowerCase())}));
 const out=[],suffix=names.length===1?'You off':names.length===2?'Both off':'Everyone off';
 for(let i=0;i<days;i++){const date=addDays(startDate,i),base=i*1440,day=entries.filter(e=>e.from<base+1440&&e.to>base);
  if(!day.length){out.push({date,windowType:'dayoff',windowLabel:dayName(date)+' · '+suffix,start_time:'',end_time:''});continue}
  if(day.some(e=>!e.known))continue;
  if(day.every(e=>e.to<base+1020))out.push({date,windowType:'evening',windowLabel:dayName(date)+' evening · '+suffix,start_time:'17:00',end_time:'23:59'});
  if(day.every(e=>e.from>base+720))out.push({date,windowType:'morning',windowLabel:dayName(date)+' morning · '+suffix,start_time:'00:00',end_time:'12:00'});
 }
 const p={dayoff:0,evening:1,morning:2};return out.sort((a,b)=>a.date.localeCompare(b.date)||p[a.windowType]-p[b.windowType]).slice(0,3)
}
function weatherFor(date){const c=safeRead('couple_pwa_weather'),d=c?.days?.[date];if(!d)return null;const t=Number(d.temp);return{icon:String(d.icon||'🌤️'),temp:Number.isFinite(t)?Math.round(t):null,description:String(d.description||''),rain:Number(d.rain||0),location:String(c.place||'').split(',')[0].trim()}}
async function locationGranted(){try{return(await navigator.permissions?.query?.({name:'geolocation'}))?.state==='granted'}catch(_){return false}}
async function nearbyFor(dates){
 const cfg=window.APP_CONFIG||{};if(!cfg.OFF_DAYS_NEARBY_ENABLED||!cfg.OFF_DAYS_NEARBY_URL||!await locationGranted())return[];
 const weather=safeRead('couple_pwa_weather');if(!weather||!Number.isFinite(+weather.lat)||!Number.isFinite(+weather.lon))return[];
 const lat=+weather.lat,lon=+weather.lon,key='offdays_nearby_'+lat.toFixed(2)+'_'+lon.toFixed(2)+'_'+dates[0]+'_'+dates[dates.length-1],old=safeRead(key);
 if(old?.at&&Date.now()-old.at<NEARBY_TTL&&Array.isArray(old.items))return old.items;
 const q='[out:json][timeout:12];(node(around:5000,'+lat+','+lon+')[name][amenity~"arts_centre|cinema|community_centre|library|museum|theatre|restaurant|cafe"];way(around:5000,'+lat+','+lon+')[name][leisure~"park|garden|sports_centre"];relation(around:5000,'+lat+','+lon+')[name][tourism~"museum|gallery|attraction"];);out center tags 12;';
 try{const res=await fetch(cfg.OFF_DAYS_NEARBY_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:new URLSearchParams({data:q}),signal:AbortSignal.timeout(14000)});if(!res.ok)return[];const data=await res.json(),items=(data.elements||[]).map(x=>({title:String(x.tags?.name||'').trim(),category:String(x.tags?.amenity||x.tags?.leisure||x.tags?.tourism||'place').replace(/_/g,' ')})).filter(x=>x.title).slice(0,8);safeWrite(key,{at:Date.now(),items});return items}catch(_){return[]}
}
function weatherSummary(windows){const byDate={};for(const w of windows){const x=weatherFor(w.date);if(x)byDate[w.date]={icon:x.icon,temp:x.temp,description:x.description,rain:x.rain}}const first=windows.map(w=>weatherFor(w.date)).find(Boolean);return{summary:Object.entries(byDate).map(([d,w])=>d+': '+w.description+(w.temp===null?'':', '+w.temp+'°C')+(w.rain>=60?', rainy':'')).join('; ').slice(0,500),location:first?.location||'',byDate}}
function preferences(){const raw=safeRead('couple_pwa_household_preferences')||safeRead('household_preferences')||[];const list=Array.isArray(raw)?raw:(typeof raw==='string'?raw.split(/[,\n]/):[]);return list.map(x=>String(x).trim().slice(0,90)).filter(x=>x&&!/\d/.test(x)&&!/\b(street|st|road|rd|avenue|ave|drive|dr|court|ct|crescent|cres)\b/i.test(x)).slice(0,8)}
function cacheKey(windows,weather){return('offdays_ai_'+String(window.DB?.currentHouseholdId||'household')+'_'+windows.map(x=>x.date+':'+x.windowType).join('|')+'_'+windows.map(x=>weather.byDate[x.date]?.description||'unknown').join('|')).replace(/[^a-zA-Z0-9_-]/g,'_')}
async function requestPlans(windows,members,nearby,weather){
 const session=await window.supabaseClient?.auth?.getSession?.(),token=session?.data?.session?.access_token;if(!token)throw new Error('Sign in again to get shared plan ideas.');
 const planner={windowType:windows[0]?.windowType||'dayoff',dates:windows.map(x=>({date:x.date,windowType:x.windowType,windowLabel:x.windowLabel})),memberCount:members.length,weather,nearby:nearby.slice(0,8).map(x=>({title:x.title,category:x.category})),preferences:preferences()};
 const res=await fetch(window.APP_CONFIG.SUPABASE_URL+'/functions/v1/dynamic-processor',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,apikey:window.APP_CONFIG.SUPABASE_ANON_KEY},body:JSON.stringify({mode:'off-day-planner',model:'gemini-3.5-flash-lite',planner})});
 const data=await res.json().catch(()=>({}));if(!res.ok){const e=new Error(data?.error||'Plan suggestions unavailable ('+res.status+').');e.status=res.status;e.retryAfter=res.headers.get('Retry-After');throw e}
 if(!Array.isArray(data.cards)||!data.cards.length)throw new Error('The planner returned an invalid response.');
 return data.cards.slice(0,3).map((c,i)=>({windowLabel:String(c.windowLabel||windows[i]?.windowLabel||''),title:String(c.title||'Make time for something enjoyable').slice(0,100),description:String(c.description||'Choose something simple to enjoy together.').slice(0,360),nearbyUsed:Boolean(c.nearbyUsed&&nearby.length)}))
}
function weatherChip(date){const w=weatherFor(date);return w?'<span class="odp-weather">'+esc(w.icon)+' '+(w.temp===null?'':esc(w.temp+'°C'))+'</span>':''}
function render(root,opts={}){
 if(!root)return;const windows=opts.windows||[],cards=opts.cards||[],nearby=opts.nearby||[],days=[...new Set(windows.map(x=>x.date))];
 root.innerHTML='<div class="hm-card-head"><h2>Off Days &amp; Plans</h2><span class="odp-count">'+days.length+' shared off day'+(days.length===1?'':'s')+'</span></div>'+
 (opts.loading?'<article class="odp-card odp-skeleton" aria-label="Loading plan ideas"><span></span><span></span><span></span></article>':
 !windows.length?(opts.error?'<p class="odp-note">'+esc(opts.error)+'</p><button type="button" class="hm-add" data-odp-retry>Retry</button>':'<p class="hm-empty">No shared off days in the next 7 days.</p>'):
 !cards.length?windows.map(w=>'<div class="odp-free"><span class="odp-window">'+esc(w.windowLabel)+'</span>'+weatherChip(w.date)+'</div>').join('')+(nearby.length?'<small class="odp-nearby">Nearby: '+nearby.slice(0,4).map(x=>esc(x.title)).join(' · ')+'</small>':'')+(opts.error?'<p class="odp-note">'+esc(opts.error)+'</p>':'')+'<div class="odp-actions"><button type="button" class="odp-ask" data-odp-ideas>Get plan ideas</button></div>':
 cards.map((card,i)=>{const info=windows[i]||windows.find(x=>x.windowLabel===card.windowLabel)||windows[0],near=card.nearbyUsed&&nearby.length?'<small class="odp-nearby">Nearby: '+nearby.slice(0,2).map(x=>esc(x.title)).join(' · ')+'</small>':'';const alreadyAdded=state.rows.some(row=>row.shift_date===info.date&&(row.entry_type||'Shift')!=='Shift'&&String(row.company||row.label||'').trim()===card.title);return '<article class="odp-card"><div class="odp-card-top"><span class="odp-window">'+esc(card.windowLabel||info.windowLabel)+'</span>'+weatherChip(info.date)+'</div><h3>'+esc(card.title)+'</h3><p>'+esc(card.description)+'</p><div class="odp-meta">'+near+'</div><div class="odp-actions"><button type="button" class="hm-add" data-odp-add="'+i+'" '+(alreadyAdded?'disabled':'')+'>'+(alreadyAdded?'Added to Roster':'Add to Roster')+'</button><button type="button" class="odp-ask" data-odp-ask="'+i+'">Ask AI</button></div></article>'}).join('')+
 (opts.error&&cards.length?'<p class="odp-note">'+esc(opts.error)+'</p><button type="button" class="odp-retry" data-odp-ideas>Retry</button>':'<div class="odp-actions"><button type="button" data-odp-ideas>New ideas</button></div>')+
 (windows.length&&!nearby.length?'<p class="odp-footnote">No verified nearby places are available; these ideas focus on general activities.</p>':nearby.length?'<p class="odp-footnote">Nearby place names from OpenStreetMap contributors.</p>':''));
 root.querySelectorAll('[data-odp-add]').forEach(b=>b.addEventListener('click',async()=>{const i=+b.dataset.odpAdd,card=cards[i],info=windows[i]||windows[0];if(!card||!info||b.disabled)return;b.disabled=true;try{const saved=await window.DB.addShift({shift_date:info.date,person:window.DB.currentPersonName,company:card.title,label:card.title,start_time:'',end_time:'',entry_type:'Event',color:'#7c3aed'});window.UI?.notify?.(saved?.queued?'Plan queued and will sync when you are online.':'Plan added to your roster.');await window.HomeView?.refresh?.()}catch(e){window.UI?.notify?.(e?.message||'Could not add this plan.');b.disabled=false}}));
 root.querySelectorAll('[data-odp-ask]').forEach(b=>b.addEventListener('click',()=>{const i=+b.dataset.odpAsk,c=cards[i],w=windows[i]||windows[0];if(!c||!w)return;const prompt='Help us plan '+w.windowType+' time on '+w.date+'. Suggested idea: '+c.title+'. '+c.description+' Tailor this to our household and ask before adding anything to the roster.';window.AIWidget?.openPage?.();setTimeout(()=>window.AIView?.prefill?.(prompt),80)}));
 root.querySelector('[data-odp-retry]')?.addEventListener('click',()=>refresh(state.rows,{force:true}));
 root.querySelector('[data-odp-ideas]')?.addEventListener('click',askForIdeas);
}
async function runRefresh(force=false){
 const root=document.getElementById('off-days-plans');if(!root)return;
 if(!state.members.length){state.members=Array.isArray(window.DB?.members)?window.DB.members.filter(member=>String(member.display_name||'').trim()):[];if(!state.members.length){try{state.members=await window.DB.listHouseholdMembers()}catch(_){state.members=[]}}const expected=Number(window.DB?.currentHouseholdMemberCount||1);if(state.members.length<expected){if(expected>1){state.ready=true;state.error='Could not verify all household members. Try again when the roster is synced.';render(root,{windows:[],error:state.error});return}state.members=[{display_name:window.DB?.currentPersonName||'You'}]}}
 const windows=classifyWindows(state.rows,state.members,iso(new Date()),7);state.windows=windows;
 if(!windows.length){state.cards=[];state.error='';state.ready=true;state.signature='no-shared-off-days';render(root,{windows});return}
 const weather=weatherSummary(windows),key=cacheKey(windows,weather),cached=safeRead(key),fresh=cached?.at&&Date.now()-cached.at<AI_TTL&&Array.isArray(cached.cards);
 state.cards=fresh?cached.cards:[];state.nearby=fresh?cached.nearby||[]:await nearbyFor(windows.map(x=>x.date));state.error='';state.ready=true;state.signature=key;
 render(document.getElementById('off-days-plans'),{cards:state.cards,windows,nearby:state.nearby})
}
// The only path that calls the AI planner, so the hourly limit is spent only when someone taps.
async function askForIdeas(){
 const windows=state.windows;if(state.loading||!windows.length)return;state.loading=true;
 const root=()=>document.getElementById('off-days-plans'),weather=weatherSummary(windows),key=cacheKey(windows,weather);
 render(root(),{loading:true,windows});
 try{const nearby=await nearbyFor(windows.map(x=>x.date)),cards=await requestPlans(windows,state.members,nearby,weather);safeWrite(key,{at:Date.now(),cards,nearby});state.cards=cards;state.nearby=nearby;state.error=''}
 catch(e){state.error=e?.message||'Plan suggestions are temporarily unavailable.';const last=safeRead(key);if(last?.cards?.length){state.cards=last.cards;state.nearby=last.nearby||[];state.error='Showing your last saved suggestions. '+state.error}}
 state.loading=false;render(root(),{cards:state.cards,windows,nearby:state.nearby,error:state.error})
}
function refresh(rows,options={}){
 const root=document.getElementById('off-days-plans');if(!root)return;
 if(!window.APP_CONFIG?.OFF_DAYS_PLANS_ENABLED){root.hidden=true;return}root.hidden=false;
 state.rows=rows||[];const signature=JSON.stringify((rows||[]).filter(isShift).map(x=>[x.id,x.shift_date,x.person,x.start_time,x.end_time]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))),day=iso(new Date());
 if(!options.force&&state.ready&&state.rosterSignature===signature&&state.day===day){render(root,{cards:state.cards,windows:state.windows,nearby:state.nearby,error:state.error});return}
 if(state.rosterSignature!==signature||state.day!==day){state.members=[];state.ready=false;state.windows=[];state.cards=[];state.nearby=[];state.error=''}
 state.rosterSignature=signature;state.day=day;clearTimeout(state.timer);render(root,{loading:true,windows:state.windows});state.timer=setTimeout(()=>runRefresh(Boolean(options.force)),350)
}
window.OffDaysPlansLogic=Object.freeze({classifyWindows,weatherFor,cacheKey,AI_TTL,NEARBY_TTL,isFresh:(entry,now=Date.now(),ttl=AI_TTL)=>Boolean(entry?.at&&now-entry.at<ttl)});
window.OffDaysPlans=Object.freeze({refresh});
})();