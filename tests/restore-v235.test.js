const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('v235 version pins',()=>{assert.match(read('sw.js'),/couple-pwa-v235/);assert.match(read('js/account.js'),/APP_VERSION = 'v235'/);});
test('PR107-109 fixes restored',()=>{
 assert.match(read('js/db.js'),/sessionStillAllowed/);
 assert.match(read('js/db.js'),/DUPLICATE_BILL/);
 assert.match(read('js/db.js'),/23505/);
 assert.match(read('js/app.js'),/leaveIfSignInRevoked/);
 assert.match(read('js/ui.js'),/holdsListeners/);
 assert.match(read('redesign.css'),/ai-page-locked/);
 assert.match(read('themes.css'),/food-add \{ flex-wrap: wrap/);
 for(const f of ['20261227180000_member_income','20261227190000_food_log','20261228180000_life_features']){
   const sql=read(`supabase/migrations/${f}.sql`);
   assert.match(sql,/account_active_guard/);assert.match(sql,/revoke all .* from public, anon/);}
});
test('life sync safety + Our 2027 kept',()=>{
 const life=read('js/life.js');
 for(const x of [/stampEdits/,/markGone/,/mergeRemoved/,/pendingSync\) await syncNow/,/JSON\.parse\(JSON\.stringify\(load\(\)\)\)/,/year2027/,/dateSpots/])assert.match(life,x);
});
test('password change 12+',()=>{
 const a=read('js/account.js');
 assert.match(a,/New password \(12 or more/);assert.match(a,/minlength="12"/);assert.match(a,/length < 12/);
 assert.doesNotMatch(a,/minlength="8"/);
});
test('ai-client extracted, four callers use it',()=>{
 assert.match(read('js/ai-client.js'),/window\.AIClient = \{ callJson, extractJson \}/);
 assert.match(read('index.html'),/ai-client\.js/);assert.match(read('sw.js'),/ai-client\.js/);
 for(const f of ['js/food.js','js/holiday.js','js/life.js']){
   assert.match(read(f),/AIClient\.callJson/);assert.doesNotMatch(read(f),/dynamic-processor/);}
 global.window={};eval(read('js/ai-client.js'));
 assert.deepEqual(window.AIClient.extractJson('x {"a":1} y'),{a:1});
 assert.deepEqual(window.AIClient.extractJson('[{"a":1}]'),[{a:1}]);
});
test('Today focus first, Date Spots, migration hardened',()=>{
 const home=read('js/home.js');
 assert.match(home,/Today's home focus/);
 const render=home.slice(home.indexOf('function render()'));
 assert.ok(render.indexOf('focusHtml(today)')<render.indexOf('weekHtml(mine, today)'));
 assert.ok(render.indexOf('duesHtml(today)')<render.indexOf('weekHtml(mine, today)'));
 const life=read('js/life.js');
 for(const x of [/Our date spots/,/Want to go/,/data-spot-status/,/data-spot-del/,/Both free/,/https/])assert.match(life,x);
 const sql=read('supabase/migrations/20270101120000_date_spots_and_household_tasks.sql');
 for(const x of [/date_spots/,/household_tasks/,/account_active_guard/,/revoke all .* from public, anon/,/map_url ~\* '\^https:/])assert.match(sql,x);
 assert.match(read('supabase/rollback/20270101120000_date_spots_and_household_tasks.down.sql'),/drop table if exists public\.date_spots/);
});
