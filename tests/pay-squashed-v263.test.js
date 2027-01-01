const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v265 Pay cards never squash or overlap',()=>{
 const css=read('phase1.css'),layer=css.slice(css.indexOf('/* v263 Pay squashed'));
 assert.match(layer,/#view-pay\{grid-auto-rows:min-content;align-content:start\}/);
 assert.match(layer,/#view-pay>\*\{flex:0 0 auto!important;min-height:min-content\}/);
 for(const sel of ['.ap-card','.pd-card','.pay-hero-card','.pay-person-strip','.pd-item','.pay-comp-row','.pay-rate-row','.company-pay-schedule','.pay-shift-item'])
  assert.ok(layer.includes('#view-pay '+sel),sel);
 assert.match(layer,/grid-auto-rows:min-content;align-content:start\}/);
 assert.match(layer,/@media\(max-width:899px\)\{\s*#app-screen #view-pay:not\(\.hidden\)\{display:flex;flex-direction:column\}/);
 assert.match(read('sw.js'),/couple-pwa-v266/);assert.match(read('js/account.js'),/APP_VERSION = 'v266'/);});
