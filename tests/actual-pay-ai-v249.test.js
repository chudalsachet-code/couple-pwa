const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v249 actual pay segment form totals variance hourly',()=>{
 const js=read('js/actual-pay.js');
 assert.match(js,/Actual pay/);assert.match(js,/Add pay received/);assert.match(js,/periodStart/);
 assert.match(js,/function totals/);assert.match(js,/function variance/);assert.match(js,/effectiveHourly/);
 assert.match(js,/data-ap-edit/);assert.match(js,/data-ap-del/);assert.match(js,/View only/);
});
test('v249 actual first in money safe dashboard quickadd life sync',()=>{
 assert.match(read('js/money.js'),/actualPays/);assert.match(read('js/money.js'),/incomeSource/);
 assert.match(read('js/premium.js'),/Actual pay/);assert.match(read('js/phase1.js'),/Money in · Actual/);
 assert.match(read('js/redesign.js'),/Pay received/);assert.match(read('js/life.js'),/actualPay: \[\]/);
 assert.match(read('index.html'),/actual-pay\.js/);assert.match(read('sw.js'),/couple-pwa-v249/);
});
test('v249 Ask AI one tap full sheet close input',()=>{
 assert.match(read('js/app.js'),/closest\('#ai-widget-launcher'\)[\s\S]*AIWidget\?\.open/);
 assert.match(read('ai.css'),/v249 Ask AI one tap/);assert.match(read('ai.css'),/z-index:90/);
 assert.match(read('js/app.js'),/ai-widget-minimize/);
});
