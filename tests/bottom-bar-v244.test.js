const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v246 slim pill 56, circle 52, icons 22, dot only',()=>{
 const css=read('phase1.css');
 assert.match(css,/height:56px;min-height:56px/);
 assert.match(css,/nav-quick-plus\{width:52px;height:52px;min-width:52px;min-height:52px;flex:0 0 52px;\s*aspect-ratio:1/);
 assert.match(css,/nav-ico\{width:22px;height:22px/);
 assert.match(css,/nav-item\.active[^{]*\{background:transparent!important\}/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\) 64px/);
});
test('v246 Ask AI compact with reserved space',()=>{
 const css=read('phase1.css');
 assert.match(css,/--p1-ai-h:40px/);
 assert.match(css,/padding-bottom:calc\(var\(--p1-nav-h\) \+ var\(--p1-ai-h\) \+ 24px\)/);
 assert.match(css,/height:40px!important;min-height:40px!important/);
});
test('v246 Glance hero first, premium below hero, Arrange in toggle',()=>{
 assert.match(read('js/home.js'),/bentoOrder=\['shift','bills'/);
 assert.match(read('js/premium.js'),/hero\.after\(slot\)/);
 assert.match(read('js/phase1.js'),/Arrange lives in the toggle row/);
 assert.match(read('sw.js'),/couple-pwa-v246/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v246'/);
});
