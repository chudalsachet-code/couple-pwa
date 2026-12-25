const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function load(){const window={APP_CONFIG:{OFF_DAYS_PLANS_ENABLED:true},DB:{currentPersonName:'Alex',currentHouseholdId:'h'}};const map=new Map();const context=vm.createContext({window,localStorage:{getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)},document:{getElementById:()=>null},navigator:{},Date,setTimeout,clearTimeout,fetch:async()=>{throw Error('offline')}});vm.runInContext(fs.readFileSync('js/off-days-plans.js','utf8'),context);return{logic:window.OffDaysPlansLogic,window,map}}
test('all-day shared off detection requires no shift for every member',()=>{const{logic}=load(),members=[{display_name:'Alex'},{display_name:'Sam'}],rows=[{entry_type:'Shift',shift_date:'2026-12-26',person:'Alex',start_time:'09:00',end_time:'15:00'}],result=logic.classifyWindows(rows,members,'2026-12-25',3);assert.ok(result.some(x=>x.date==='2026-12-25'&&x.windowType==='dayoff'));assert.ok(!result.some(x=>x.date==='2026-12-26'&&x.windowType==='dayoff'))});
test('evening and morning windows are classified across all household members',()=>{const{logic}=load(),members=[{display_name:'Alex'},{display_name:'Sam'}],rows=[{entry_type:'Shift',shift_date:'2026-12-25',person:'Alex',start_time:'07:00',end_time:'15:00'},{entry_type:'Shift',shift_date:'2026-12-25',person:'Sam',start_time:'09:00',end_time:'16:00'}],result=logic.classifyWindows(rows,members,'2026-12-25',1);assert.ok(result.some(x=>x.windowType==='evening'));assert.ok(!result.some(x=>x.windowType==='morning'));const morning=logic.classifyWindows([{entry_type:'Shift',shift_date:'2026-12-25',person:'Alex',start_time:'13:00',end_time:'21:00'}],members,'2026-12-25',1);assert.ok(morning.some(x=>x.windowType==='morning'));const unknown=logic.classifyWindows([{entry_type:'Shift',shift_date:'2026-12-25',person:'Unmatched',start_time:'07:00',end_time:'15:00'}],members,'2026-12-25',1);assert.ok(!unknown.some(x=>x.windowType==='evening'||x.windowType==='morning'))});
test('AI result cache is fresh for two hours and expires afterwards',()=>{const{logic}=load(),entry={at:100000};assert.equal(logic.isFresh(entry,100000+logic.AI_TTL-1),true);assert.equal(logic.isFresh(entry,100000+logic.AI_TTL+1),false);assert.equal(logic.AI_TTL,7200000)});
test('AI cache key is scoped to household, dates and weather bucket',()=>{const{logic,window}=load(),windows=[{date:'2026-12-25',windowType:'dayoff'}],a=logic.cacheKey(windows,{byDate:{'2026-12-25':{description:'Sunny'}}});window.DB.currentHouseholdId='other';const b=logic.cacheKey(windows,{byDate:{'2026-12-25':{description:'Sunny'}}});assert.notEqual(a,b);assert.notEqual(a,logic.cacheKey(windows,{byDate:{'2026-12-25':{description:'Rain'}}}))});
test('empty nearby data is explicitly passed and prompt forbids invented places',()=>{const client=fs.readFileSync('js/off-days-plans.js','utf8'),edge=fs.readFileSync('supabase/functions/gemini-proxy/index.ts','utf8');assert.match(client,/nearby:nearby\.slice\(0,8\)/);assert.match(client,/No verified nearby places are available; these ideas focus on general activities/);assert.match(client,/AIView\?\.prefill\?\.\(prompt\)/);assert.match(edge,/The nearby array is empty: do not invent or imply nearby venues/);assert.match(edge,/responseMimeType: "application\/json"/)});
test('planner-specific rate limit is separate from standard AI quota',()=>{const edge=fs.readFileSync('supabase/functions/gemini-proxy/index.ts','utf8'),sql=fs.readFileSync('supabase/migrations/20261225190000_off_day_planner_rate_limit.sql','utf8');assert.match(edge,/p_intent: "off-day-planner", p_limit: 6, p_window_seconds: 3600/);assert.match(edge,/"Retry-After": String\(retryAfter\)/);assert.match(sql,/primary key\(user_id,intent\)/i);assert.match(sql,/enable row level security/i)});

test('the strict planner schema accepts neutral full-day-off windows',()=>{const edge=fs.readFileSync('supabase/functions/gemini-proxy/index.ts','utf8');assert.ok(edge.includes('const allowedTypes = ["dayoff", "weekend", "evening", "morning"]'))});

test('a night shift blocks that evening and the next morning', () => {
  const { logic } = load();
  const rows = [{ entry_type: 'Shift', shift_date: '2026-12-28', person: 'Alex', start_time: '10:00 PM', end_time: '06:00 AM' }];
  const got = logic.classifyWindows(rows, [{ display_name: 'Alex' }], '2026-12-28', 2).map(w => w.date + ' ' + w.windowType);
  assert.deepEqual([...got], ['2026-12-28 morning', '2026-12-29 evening']);
});

test('the AI planner is only called from the ideas button', () => {
  const source = fs.readFileSync('js/off-days-plans.js', 'utf8');
  assert.equal(source.match(/requestPlans\(/g).length, 2); // definition and askForIdeas
  assert.match(source, /data-odp-ideas\]'\)\?\.addEventListener\('click',askForIdeas\)/);
});
