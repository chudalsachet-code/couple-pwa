const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v209 three boxes in a row: left left, middle centre, right right',()=>{
 const css=read('themes.css');const layer=css.slice(css.indexOf('v208: any row'));
 for(const sel of ['pay-hero-stats','pay-person-strip','summary-strip','account-tiles']){
  assert.match(layer,new RegExp('\\.'+sel+':has\\(> :nth-child\\(3\\):last-child\\) > :first-child'));
  assert.match(layer,new RegExp('\\.'+sel+':has\\(> :nth-child\\(3\\):last-child\\) > :nth-child\\(2\\)'));
  assert.match(layer,new RegExp('\\.'+sel+':has\\(> :nth-child\\(3\\):last-child\\) > :nth-child\\(3\\)'));
 }
 assert.match(layer,/text-align: left; justify-items: start;/);
 assert.match(layer,/text-align: center; justify-items: center;/);
 assert.match(layer,/text-align: right; justify-items: end;/);
 assert.doesNotMatch(layer,/!important/);
 assert.match(read('desktop.css'),/add-chooser:has\(> :nth-child\(3\):last-child\) > :nth-child\(3\) \{ align-items: flex-end; text-align: right; \}/);
});
test('v209 payday date box fits day and JAN',()=>{
 assert.match(read('themes.css'),/#view-pay \.pd-item \{ grid-template-columns: 56px/);
 assert.match(read('themes.css'),/#view-pay \.pd-date \{ width: 56px;[^}]*border-radius: 16px; \}/);
 assert.match(read('theme.css'),/\.pd-date \{ flex:0 0 56px; width:56px;/);
 assert.match(read('sw.js'),/couple-pwa-v267/);
});
