const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('v262 all 3-box text centre, supersedes v259',()=>{
 const css=read('phase1.css');const layer=css.slice(css.indexOf('v260 3-box'),css.indexOf('v261 calendar layers'));
 assert.ok(css.indexOf('v260 3-box')>css.indexOf('v259 3-box'));
 for(const sel of ['summary-strip','pay-person-strip','home-stats','pay-hero-stats','account-tiles','life-3box','hm-stats','ap-totals','dash-stats'])
  assert.ok(layer.includes('.'+sel),sel);
 assert.match(layer,/text-align:center!important;justify-items:center!important;align-items:center!important/);
 assert.doesNotMatch(layer,/text-align:(left|right)/);
 assert.match(layer,/\.pay-person-strip>button \.label\{justify-content:center!important\}/);
 assert.match(read('sw.js'),/couple-pwa-v263/);assert.match(read('js/account.js'),/APP_VERSION = 'v263'/);
});
