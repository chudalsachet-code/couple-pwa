const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v196 tile + To buy alignment undeniable',()=>{
 const css=read('themes.css');const layer=css.slice(css.indexOf('v196: alignment'));
 assert.match(layer,/dash-tile \{ justify-items: stretch !important; padding: var\(--space-3\) !important/);
 assert.match(layer,/dash-tile\.tile-left > \* \{ text-align: left !important/);
 assert.match(layer,/dash-tile\.tile-right > \* \{ text-align: right !important/);
 assert.match(layer,/hm-stat:last-child \{[^}]*padding-right: var\(--card-pad\) !important; text-align: right !important/);
 assert.match(read('js/home.js'),/stat\('shopping', 'To buy', toBuy, 'right'\)/);
 assert.match(read('js/expenses.js'),/dueTile\('Due in 7 days', dash\.due7, 'left'\)/);
 assert.match(read('js/expenses.js'),/dueTile\('Due in 30 days', dash\.due30, 'right'\)/);
 assert.match(read('sw.js'),/couple-pwa-v196/);
});
