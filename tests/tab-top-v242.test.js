const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v242 tab tap scrolls top incl re-tap',()=>{
 const app=read('js/app.js');
 assert.match(app,/re-tapping the active one/);
 assert.match(app,/behavior: matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches \? 'instant' : 'smooth'/);
 assert.match(app,/window\.scrollTo\(\{ top: 0, left: 0, behavior: 'instant' \}\); \/\/ v242/);
});
test('v247 compact edit, Ask AI above nav, toggle preserved',()=>{
 const css=read('phase1.css'),ui=read('js/ui.js');
 assert.match(css,/\.bento-move button\{width:40px;height:40px/);
 assert.match(css,/button\[data-bento-hide\]\{width:auto/);
 assert.match(css,/bottom:calc\(var\(--p1-nav-h\) \+ 12px\)!important/);
 assert.match(css,/\.p1-today-toggle\{display:flex;position:sticky/);
 assert.match(ui,/\.p1-today-toggle,\.p1-dashboard/);
 assert.match(read('sw.js'),/couple-pwa-v254/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v254'/);
});
