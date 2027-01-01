const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v247 no Glance gap: empty wrappers removed, no entrance opacity',()=>{
 const js=read('js/phase1.js'),css=read('phase1.css');
 assert.match(js,/body\.some\(c=>\(c\.textContent\|\|''\)\.trim\(\)/);
 assert.match(js,/slot&&!\(slot\.textContent\|\|''\)\.trim\(\)/);
 assert.match(css,/#view-home \.bento-card\{animation:none;min-height:0/);
 assert.match(css,/#view-home \.bento-card:empty,#view-home \[data-rd-home\]:empty\{display:none!important\}/);
 assert.match(css,/#view-home \[hidden\]\{display:none!important\}/);
 assert.match(css,/grid-auto-rows:min-content/);
});
test('v247 reference pill: slide-pill square gone, dot only, raised circle',()=>{
 const css=read('phase1.css');
 assert.match(css,/\.phase1-nav>\.slide-pill\{display:none!important\}/);
 assert.match(css,/left:18px;right:18px/);
 assert.match(css,/height:54px;min-height:54px/);
 assert.match(css,/\.nav-item\.active[^{]*\{background:transparent!important;color:var\(--p1-accent\)\}/);
 assert.match(css,/nav-quick-plus\{width:50px;height:50px[^}]*aspect-ratio:1;border-radius:50%;transform:translateY\(-12px\)/);
 assert.match(css,/overflow:visible/);
});
test('v247 Ask AI above nav, version pins',()=>{
 const css=read('phase1.css');
 assert.match(css,/ai-widget-launcher\{bottom:calc\(var\(--p1-nav-h\) \+ 10px\)!important/);
 assert.match(read('sw.js'),/couple-pwa-v264/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v264'/);
});
