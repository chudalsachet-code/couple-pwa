const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v266 version pins',()=>{
 assert.match(read('sw.js'),/couple-pwa-v266/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v266'/);
});
test('v266 Pay page has no Export/Import box, export kept elsewhere',()=>{
 const pay=read('js/pay.js');
 assert.doesNotMatch(pay,/pay-export-actions|pay-export-csv|pay-export-ics|Export this month/);
 assert.match(read('js/roster.js'),/data-ics-export/);
 assert.match(read('js/roster.js'),/data-ics-import/);
 assert.match(read('js/transfers.js'),/PayUtils\.exportCSV\(/);
 assert.match(read('js/home.js'),/data-export="csv"/);
});
test('v266 Shopping one clean input + Add, no duplicate box',()=>{
 const shop=read('js/shopping.js');
 assert.equal((shop.match(/id="shop-input"/g)||[]).length,1);
 assert.equal((shop.match(/id="shop-add-btn"/g)||[]).length,1);
 const css=read('phase1.css');const layer=css.slice(css.indexOf('v266 Shopping'));
 assert.match(layer,/#view-shopping \.shopping-add-form\{[^}]*border:0!important;[^}]*background:transparent!important;[^}]*box-shadow:none!important/s);
 assert.match(layer,/#shop-input\{[^}]*flex:1 1 auto;min-width:0/s);
});
