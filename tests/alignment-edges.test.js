const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v209 Bills tiles + Home stats remade clean, flush edges',()=>{
 const css=read('themes.css');const layer=css.slice(css.indexOf('v199: Bills tiles'));
 assert.match(layer,/\.bills-tile \{[^}]*display: flex; flex-direction: column;[^}]*padding: var\(--space-3\)/);
 assert.match(layer,/\.bills-tile--left \{ align-items: flex-start; text-align: left; \}/);
 assert.match(layer,/\.bills-tile--right \{ align-items: flex-end; text-align: right; \}/);
 assert.match(layer,/\.home-stat--left \{ align-items: flex-start; text-align: left; padding-left: var\(--card-pad\); \}/);
 assert.match(layer,/\.home-stat--right \{ align-items: flex-end; text-align: right; padding-right: var\(--card-pad\); \}/);
 assert.doesNotMatch(css,/v191:|v192:|v195:|v196:/);
 const exp=read('js/expenses.js');
 assert.match(exp,/class="bills-tile bills-tile--\$\{align\}"/);
 assert.match(exp,/dueTile\('Due in 7 days', dash\.due7, 'left'\)/);
 assert.match(exp,/dueTile\('Due in 30 days', dash\.due30, 'right'\)/);
 assert.match(exp,/bills-tile bills-tile--left"><span>Everyday/);
 assert.match(exp,/bills-tile bills-tile--right"><span>Money lent/);
 assert.doesNotMatch(exp,/dash-tile tile-/);
 const home=read('js/home.js');
 assert.match(home,/class="home-stat home-stat--\$\{align\}"/);
 assert.match(home,/stat\('shopping', 'To buy', toBuy, 'right'\)/);
 assert.doesNotMatch(home,/class="hm-stat"/);
 assert.match(read('sw.js'),/couple-pwa-v216/);
});
test('v209 robot picker one ring only',()=>{
 assert.doesNotMatch(read('js/ui.js'),/'\.bot-picker', 'button\[aria-checked/);
 assert.match(read('themes.css'),/\.bot-card\[aria-checked="true"\] \{ box-shadow: none; outline: none; \}/);
});
