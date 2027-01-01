const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v265 Meal planner + Food & calories UI removed, data kept',()=>{
 for(const f of ['index.html','js/home.js','js/phase1.js','js/redesign.js','js/premium.js']){
  const s=read(f);
  assert.doesNotMatch(s,/data-open-food|Food & calories|Meal planner|data-life-open="meals"/,f);}
 const life=read('js/life.js');
 assert.doesNotMatch(life,/section\('meals', 'Meal planner'/);
 assert.match(life,/return chores \+ pantry;/);
 assert.match(life,/meals: \[\]/,'saved meal data kept harmless, no migration');
 assert.doesNotMatch(read('js/home.js'),/FoodView\?\.homeCardHtml/);
 assert.match(read('sw.js'),/couple-pwa-v265/);});
test('v265 installment progress has no divider line above it',()=>{
 const css=read('phase1.css');
 assert.match(css,/\.inst-card \.mini-row\{border-bottom:0!important\}/);
 assert.match(read('js/expenses.js'),/loan-progress inst-progress/,'progress bar kept');});
