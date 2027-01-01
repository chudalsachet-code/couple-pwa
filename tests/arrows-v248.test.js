const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v250 arrows delegated once, no stacked per-render listeners',()=>{
 const home=read('js/home.js');
 assert.match(home,/root\.dataset\.bentoEditBound/);
 assert.match(home,/closest\('\[data-bento-move\]'\)/);
 assert.doesNotMatch(home,/querySelectorAll\('\[data-bento-move\]'\)\.forEach/);
 assert.doesNotMatch(home,/querySelectorAll\('\[data-bento-hide\]'\)\.forEach/);
});
test('v250 one tap moves immediately and persists DOM order, user order wins',()=>{
 const home=read('js/home.js'),phase=read('js/phase1.js');
 assert.match(home,/insertBefore\(card,target\)/);
 assert.match(home,/pr\.order=\[\.\.\.dom/);
 assert.doesNotMatch(home,/bentoOrder=\['shift','bills'/);
 assert.doesNotMatch(phase,/grid\.prepend\(hero\)/);
 assert.match(phase,/insertBefore\(card,sib\)/);
 assert.match(read('sw.js'),/couple-pwa-v250/);
});
test('v250 Roster stats/weather/Today/menu/AI',()=>{
 const css=read('phase1.css');
 assert.match(css,/summary-strip\{display:grid;grid-template-columns:repeat\(3/);
 assert.match(css,/stat-card:nth-child\(1\)\{text-align:left\}/);
 assert.match(css,/stat-card:nth-child\(2\)\{text-align:center\}/);
 assert.match(css,/stat-card:nth-child\(3\)\{text-align:right\}/);
 assert.match(css,/\.wx-temp\{font-size:34px/);
 assert.match(css,/cal-title-tag\.is-today\{display:none\}/);
 assert.match(css,/cal-menu-btn\{flex:0 0 44px/);
 assert.match(css,/#view-roster\{padding-bottom:calc\(var\(--p1-nav-h/);
});
