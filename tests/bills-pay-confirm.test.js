const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const exp=fs.readFileSync('js/expenses.js','utf8'),home=fs.readFileSync('js/home.js','utf8'),shop=fs.readFileSync('js/shopping.js','utf8');
test('no visible X delete, swipe source hidden',()=>{assert.ok(!exp.includes('>×</button>'));assert.ok(!shop.includes('>×</button>'));assert.match(exp,/swipe-source/);assert.match(shop,/swipe-source/);});
test('pay confirmation everywhere',()=>{assert.match(exp,/data-pay-recurring[\s\S]*UI\.confirm\(`Mark/);assert.match(exp,/Mark paid:.*pays/);assert.match(home,/data-pay-due[\s\S]*UI\.confirm\(`Mark/);});
test('clear labels and totals',()=>{assert.match(exp,/Saved for this bill/);assert.match(exp,/one-time spending this month/);assert.match(exp,/due in 30 days/);assert.ok(!exp.includes("status.label === 'Paid' ? 'Paid'"));});
