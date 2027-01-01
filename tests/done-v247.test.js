const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v247 exactly one Arrange/Done: fresh tools kept, duplicates removed',()=>{
 const js=read('js/phase1.js');
 assert.match(js,/const allTools=\[\.\.\.view\.querySelectorAll\('\.bento-tools'\)\]/);
 assert.match(js,/allTools\.find\(t=>t\.closest\('\.home-page'\)\)/);
 assert.match(js,/allTools\.forEach\(t=>\{if\(t!==tools\)t\.remove\(\)\}\)/);
 assert.match(js,/btn\.textContent=editing\?'Done':'Arrange'/);
 assert.match(js,/\['glance','dashboard'\]\.forEach\(m=>keepFirst\(`\[data-p1-mode=/);
});
test('v247 Done tap works: delegated once on persistent root',()=>{
 const home=read('js/home.js');
 assert.match(home,/root\.dataset\.bentoEditBound/);
 assert.match(home,/root\.addEventListener\('click',e=>\{if\(e\.target\.closest\('\[data-bento-edit\]'\)\)\{bentoEdit=!bentoEdit;render\(\)\}\}\)/);
 assert.doesNotMatch(home,/querySelector\('\[data-bento-edit\]'\)\?\.addEventListener/);
});
test('v247 toggle row fits phone, version pins',()=>{
 const css=read('phase1.css');
 assert.match(css,/\.p1-today-toggle\{max-width:100%;box-sizing:border-box;overflow:hidden/);
 assert.match(css,/\.p1-today-toggle>\[data-p1-mode\]\{flex:1 1 0;min-width:0/);
 assert.match(css,/\.p1-today-toggle \.bento-tools\{flex:0 0 auto/);
 assert.match(read('sw.js'),/couple-pwa-v247/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v247'/);
});
