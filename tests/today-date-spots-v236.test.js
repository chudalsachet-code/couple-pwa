const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const TS=require('../js/today-spots.js');
test('aggregation: bills7 reminders chores monitors + filters',()=>{
 const a=TS.aggregateToday({bills:[{id:1,description:'Rent',amount:500,next_due:'2027-01-03'},{id:2,description:'Later',amount:9,next_due:'2027-02-01'}],
 reminders:[{id:3,title:'Call',status:'pending',remind_at:'2027-01-01T09:00'},{id:4,title:'Snoozed',status:'pending',remind_at:'2027-01-01T09:00',snoozedUntil:'2027-01-02'}],
 chores:[{id:5,name:'Bathroom',who:'Sachet',nextDueDate:'2027-01-01'},{id:6,name:'Floors',who:'Sandhya',nextDueDate:'2027-01-01'}],
 monitors:[{id:7,title:'Rego',lastStatus:'watch',nextCheckDate:'2027-02-01'}]},'2027-01-01',{assignee:'me',me:'Sachet'});
 assert.equal(a.bills.length,1);assert.equal(a.reminders.length,1);assert.equal(a.cleaning.length,1);assert.equal(a.monitors.length,1);});
test('chore rotation + cadence, monitor check',()=>{
 const c=TS.completeChore({name:'Kitchen',who:'Sachet',turn:true,cadence:'weekly'},['Sachet','Sandhya'],'2027-01-01');
 assert.equal(c.who,'Sandhya');assert.equal(c.nextDueDate,'2027-01-08');assert.equal(c.doneOn,'2027-01-01');
 const m=TS.checkMonitor({title:'Rego',checkCadenceDays:30},'ok','2027-01-01');
 assert.equal(m.nextCheckDate,'2027-01-31');});
test('date spot filters weather pick legacy norm',()=>{
 const spots=[{id:1,title:'Beach',area:'Bondi',costTier:'free',setting:'outdoor',weatherFit:'sunny',status:'idea'},
 {id:2,title:'Cafe',suburb:'Newtown',budget:'$$',setting:'indoor',weatherFit:'rainy_ok',status:'Want to go'}];
 assert.equal(TS.filterSpots(spots,{status:'active',weatherAware:true},'rainy').length,1);
 assert.equal(TS.filterSpots(spots,{search:'bondi'}).length,1);
 assert.equal(TS.pickSpot(spots,()=>0).title,'Beach');});
test('migration spec tables rpc rls rollback',()=>{
 const sql=read('supabase/migrations/20270101130000_today_and_date_spots.sql');
 for(const x of [/household_chores/,/household_monitors/,/household_date_spots/,/get_today_dashboard/,/security invoker/,
 /account_active_guard/,/revoke all .* from public, anon/,/one_next_up/,/rating between 1 and 5/,/url ~\* '\^https:/])assert.match(sql,x);
 assert.match(read('supabase/rollback/20270101130000_today_and_date_spots.down.sql'),/drop table if exists public\.household_chores/);});
test('db layer queue + UI wiring, nav stays 6',()=>{
 const db=read('js/db.js'),life=read('js/life.js'),home=read('js/home.js'),idx=read('index.html');
 for(const x of [/fetchTodayDashboard/,/saveChore/,/saveMonitor/,/saveDateSpot/,/snoozeReminder/,/idempotencyKey/])assert.match(db,x);
 for(const x of [/Essential reminders/,/Essential reminders/,/Cleaning & chores/,/Monitoring/,/Pick for me/,/Next up/,/Mark visited/,/Weather fit/])assert.match(life,x);
 assert.match(home,/todaySectionsHtml/);assert.match(idx,/today-spots\.js/);
 assert.equal((idx.match(/class="nav-item/g)||[]).length,5);});
