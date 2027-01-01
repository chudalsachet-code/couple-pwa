const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('SW v251',()=>{assert.match(read('sw.js'),/couple-pwa-v251/);assert.match(read('js/account.js'),/APP_VERSION = 'v251'/);});
test('income survives logout, backfills to table, partner read-only RLS + grants',()=>{
  const db=read('js/db.js');assert.match(db,/!k\.endsWith\('_my_income'\)/);
  assert.match(db,/push my on-device income up once/);
  const sql=read('supabase/migrations/20261227180000_member_income.sql');
  assert.match(sql,/member_income_household_read/);assert.match(sql,/user_id = auth\.uid\(\)/);
  assert.match(sql,/grant select, insert, update, delete on public\.member_income to authenticated/);
});
test('food photo shrinks, never stored, dropped after estimate',()=>{
  const f=read('js/food.js');
  assert.match(f,/shrinkPhoto/);assert.match(f,/1280/);assert.match(f,/revokeObjectURL/);
  assert.match(f,/imagePart\.inlineData\.data = ''/);assert.match(f,/Photo not saved anywhere/);
  assert.doesNotMatch(f,/checkImage\(file\)/,'no 5.5MB refusal in food');
  assert.doesNotMatch(f,/localStorage\.setItem\([^)]*(photo|image|base64)/i);
  assert.match(read('supabase/migrations/20261227190000_food_log.sql'),/grant select, insert, update, delete on public\.food_log/);
  assert.doesNotMatch(read('supabase/migrations/20261227190000_food_log.sql'),/photo|image|base64/i);
});
test('holiday free days only within roster-known range',()=>{
  global.window={};global.document={addEventListener(){}};global.localStorage={getItem:()=>null,setItem(){},removeItem(){}};eval(read('js/holiday.js'));
  const H=window.HolidayView;
  assert.deepEqual(H.freeStretches(new Set(['2026-12-28']),'2026-12-27'),[],'one shift tomorrow != 89 free days');
  const busy=new Set(['2026-12-27','2026-12-31']);
  assert.deepEqual(H.freeStretches(busy,'2026-12-27'),[{start:'2026-12-28',end:'2026-12-30',days:3}]);
});
test('CSP allows supabase/weather/fonts, no inline script',()=>{
  const h=read('index.html');
  assert.match(h,/Content-Security-Policy/);assert.match(h,/script-src 'self';/);
  assert.match(h,/wss:\/\/kgyhwtagbhaoagxyzklg\.supabase\.co/);
  assert.match(h,/api\.open-meteo\.com/);assert.match(h,/fonts\.gstatic\.com/);
  assert.doesNotMatch(h,/<script>\s/);assert.match(h,/js\/boot\.js/);
  assert.match(read('sw.js'),/js\/boot\.js/);
});
test('owner delete household + all users: UI, function safeguards',()=>{
  const a=read('js/admin.js');
  assert.match(a,/Delete household \+ all users/);assert.match(a,/owner-delete-household/);
  assert.match(a,/askPassword\('Enter your password to confirm deleting household/);
  assert.match(a,/not set up in Supabase yet/);
  const fn=read('supabase/functions/owner-delete-household/index.ts');
  assert.match(fn,/is_account_approver/);assert.match(fn,/signInWithPassword/);
  assert.match(fn,/contains an app owner/);assert.match(fn,/auth\.admin\.deleteUser/);
  assert.match(fn,/owner_delete_household/);assert.doesNotMatch(fn,/from "\.\//,'self-contained');
  assert.match(read('supabase/config.toml'),/\[functions\.owner-delete-household\][\s\S]*?verify_jwt = true/);
});
test('password guidance 12+ unique',()=>{
  assert.match(read('index.html'),/12\+ characters, unique to this app/);
  assert.match(read('js/app.js'),/password\.length < 12/);
});
