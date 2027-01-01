const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('v259 3-box rows pill-proof nth-of-type left centre right',()=>{
 const css=read('phase1.css');const layer=css.slice(css.indexOf('v259 3-box'));
 for(const sel of ['summary-strip','pay-person-strip','home-stats'])
  for(let n=1;n<=3;n++) assert.match(layer,new RegExp('\\.'+sel+':has\\(>button:nth-of-type\\(3\\):last-of-type\\)>button:nth-of-type\\('+n+'\\)'));
 for(const sel of ['pay-hero-stats','account-tiles','life-3box','hm-stats'])
  for(let n=1;n<=3;n++) assert.match(layer,new RegExp('\\.'+sel+':has\\(>div:nth-of-type\\(3\\):last-of-type\\)>div:nth-of-type\\('+n+'\\)'));
 assert.match(layer,/\.ap-totals:has\(>span:nth-of-type\(3\):last-of-type\)>span:nth-of-type\(3\)/);
 assert.match(layer,/\.dash-stats>\.dash-tile:nth-child\(3n\+1\)\{text-align:left!important/);
 assert.match(layer,/\.dash-stats>\.dash-tile:nth-child\(3n\+2\)\{text-align:center!important/);
 assert.match(layer,/\.dash-stats>\.dash-tile:nth-child\(3n\)\{text-align:right!important/);
 assert.match(layer,/text-align:left!important;justify-items:start!important/);
 assert.match(layer,/text-align:center!important;justify-items:center!important/);
 assert.match(layer,/text-align:right!important;justify-items:end!important/);
 // slide-pill span prepended by ui.js is the shift root cause
 assert.match(read('js/ui.js'),/container\.prepend\(pill\)/);
 assert.match(read('js/ui.js'),/\['\.summary-strip', 'button\.stat-card\.is-active'/);
});
test('v259 weather Now inverse ink/paper visible all colours modes, pill hidden',()=>{
 const css=read('phase1.css');const layer=css.slice(css.indexOf('v259 3-box'));
 assert.match(layer,/#view-roster \.wx-days>\.slide-pill\{display:none!important\}/);
 assert.match(layer,/#view-roster \.wx\[data-weather\] \.wx-days>button\.is-on\{\s*background:var\(--sun-ink\)!important;color:var\(--sun-paper\)!important/);
 assert.match(layer,/button\.is-on i\{\s*display:block;color:var\(--sun-paper\)!important;opacity:1!important;visibility:visible!important\}/);
 // ink/paper contrast for every colour x mode definition in phase1.css
 const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
 const defs=[...css.matchAll(/--sun-paper:(#[0-9A-Fa-f]{6});--sun-card:#[0-9A-Fa-f]{6};--sun-recess:#[0-9A-Fa-f]{6};--sun-recess-2:#[0-9A-Fa-f]{6};--sun-ink:(#[0-9A-Fa-f]{6})/g)];
 assert.equal(defs.length,10);
 for(const[,paper,ink]of defs){const[a,b]=[lum(paper),lum(ink)].sort((x,y)=>y-x);assert.ok((a+.05)/(b+.05)>=7,`${paper} vs ${ink}`)}
 assert.match(read('sw.js'),/couple-pwa-v262/);assert.match(read('js/account.js'),/APP_VERSION = 'v262'/);
});
