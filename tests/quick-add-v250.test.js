const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('v250 quick add opens forms in place, no navigation',()=>{
 const js=read('js/redesign.js');
 for(const label of ['＋ Shift','＋ Bill','＋ Shop item','＋ Reminder','＋ Chore','🍽 Food','💛 Date spot','＋ Pay received'])
  assert.ok(js.includes(label),label);
 assert.match(js,/openHostSheet\('view-roster'/);
 assert.match(js,/openHostSheet\('view-expenses'.*openRecurring/);
 assert.match(js,/openHostSheet\('view-reminders'/);
 assert.match(js,/DB\.addShopping/);
 assert.match(js,/LifeView\.mutate\(d=>d\.chores\.push/);
 assert.match(js,/FoodView\?\.open/);
 assert.match(js,/LifeView\?\.openDates/);
 assert.match(js,/ActualPay\?\.formHtml/);
 const qa=js.slice(js.indexOf('function quickAdd'),js.indexOf('function search'));
 assert.doesNotMatch(qa,/openFeature|AppNav|go\(/,'quick add must not navigate');
 assert.match(read('phase1.css'),/\.tab-view\.hidden\.qa-host\{display:block!important;visibility:hidden/);
 assert.match(read('phase1.css'),/qa-host \.form-sheet\.is-open/);
 assert.match(read('js/actual-pay.js'),/formHtml\(\)/);
 assert.match(read('sw.js'),/couple-pwa-v250/);
});
