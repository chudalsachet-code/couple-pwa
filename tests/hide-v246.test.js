const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v247 Glance Hide omits body, compact head only, persists',()=>{
 const home=read('js/home.js');
 assert.match(home,/bento-card--hidden/);assert.match(home,/data-bento-hidden/);
 assert.match(home,/\$\{hid\?'':html\}/);assert.match(home,/card\.classList\.add\('bento-card--hidden'\)/);
 assert.match(home,/localStorage\.setItem\(BENTO_KEY/);
});
test('v247 Dashboard Hide omits visual body, Show restores',()=>{
 const p=read('js/phase1.js');
 assert.match(p,/p1-widget--hidden/);assert.match(p,/p\.hidden\[w\.id\]\?'':vizHtml/);
 assert.match(p,/card\.classList\.add\('p1-widget--hidden'\)/);
 assert.match(p,/!n\.dataset\.bentoHidden/);
});
test('v247 headings descenders not clipped',()=>{
 const css=read('phase1.css');
 assert.match(css,/\.bento-head h2\{line-height:1\.45;padding:2px 0 5px/);
 assert.match(css,/\.bento-head\{overflow:visible/);
 assert.match(css,/line-height:1\.4;padding-bottom:\.1em;overflow:visible/);
 assert.match(read('sw.js'),/couple-pwa-v266/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v266'/);
});
