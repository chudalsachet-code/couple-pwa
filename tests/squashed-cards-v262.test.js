const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const css=fs.readFileSync('phase1.css','utf8');
const layer=css.slice(css.indexOf('/* v262 screenshot faults'));
test('v262 no page child shrinks below content',()=>{
 assert.ok(layer.length>100);
 // flex scroller: every direct child, not just section/article
 assert.match(layer,/#app-screen \.tab-view:not\(\.hidden\)>\*\{flex:0 0 auto!important\}/);
 // grid view rows + nested containers keep content height
 assert.match(layer,/#view-expenses\{grid-auto-rows:min-content\}/);
 assert.match(layer,/#view-expenses>\*\{min-height:min-content\}/);
 assert.match(layer,/\.bento-grid>\*/);
 assert.match(layer,/\.tab-view section,\.tab-view article,\.tab-view \.card/);
});
test('v262 toggle full height, stats centred, descenders safe',()=>{
 assert.match(layer,/\.p1-today-toggle\{[^}]*min-height:52px/);
 assert.match(layer,/\.home-stats>\.home-stat\{align-items:center!important;text-align:center!important/);
 assert.match(layer,/\.home-stats>\.home-stat>span,\.home-stats>\.home-stat>strong\{[^}]*text-align:center!important/);
 assert.match(layer,/\.tab-view h2,\.tab-view h3[^}]*line-height:1\.45!important;padding-bottom:\.14em;overflow:visible/);
 assert.match(fs.readFileSync('sw.js','utf8'),/couple-pwa-v264/);
 assert.match(fs.readFileSync('js/account.js','utf8'),/APP_VERSION = 'v264'/);
});
