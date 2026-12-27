const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const themes=read('themes.css'),desktop=read('desktop.css'),layer=themes.slice(themes.indexOf('v121 header date'));
test('header date lowered, never clipped',()=>{
 assert.match(layer,/\.app-header\{[^}]*height:auto;min-height:calc\(78px \+ env\(safe-area-inset-top,0px\)\)/);
 assert.match(layer,/padding-top:calc\(18px \+ env\(safe-area-inset-top,0px\)\)/);
 assert.match(layer,/\.header-date\{[^}]*line-height:1\.45/);
 assert.match(desktop,/\.app-header \{\s*\n?\s*position: sticky;[^}]*height: auto; padding: 26px var\(--desk-pad\) 12px;/s);
});
test('pay hero stats rounded panels, visible chevrons, compact export',()=>{
 assert.match(layer,/\.pay-hero-stats>div[^{]*\{[^}]*border-radius:16px;padding:12px 14px/);
 assert.match(layer,/\.pay-nav-btn\{[^}]*width:40px;height:40px[^}]*color:var\(--text\)/s);
 assert.match(read('js/pay.js'),/&#8249;/);assert.match(read('js/pay.js'),/&#8250;/);
 assert.match(layer,/\.pay-export-actions button\{height:40px;min-height:40px/);
});
test('payday planner spans desktop, entries two-up; SW v121',()=>{
 assert.match(desktop,/#view-pay \.pd-card \{ grid-column: 1 \/ -1/);
 assert.match(desktop,/#view-pay \.pd-card \{ display: grid; grid-template-columns: repeat\(2,/);
 assert.match(read('sw.js'),/couple-pwa-v121/);
});
