const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const read=f=>fs.readFileSync(f,'utf8');
test('v234 no view transition ghost',()=>{assert.doesNotMatch(read('js/expenses.js'),/startViewTransition/);assert.doesNotMatch(read('js/ui.js'),/startViewTransition/);assert.match(read('redesign.css'),/view-transition-old\(root\).*animation:none!important/);});
test('SW v237',()=>{assert.match(read('sw.js'),/couple-pwa-v237/);assert.match(read('js/account.js'),/APP_VERSION = 'v237'/);});
