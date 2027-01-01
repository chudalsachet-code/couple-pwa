const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v241 glance tidy',()=>{
 const life=read('js/life.js'),css=read('phase1.css');
 assert.match(life,/today-add"><summary>\+ Add chore/);
 assert.match(life,/today-add"><summary>\+ Add watch/);
 assert.match(life,/hm-card hm-today-sec/);
 assert.doesNotMatch(life,/sec\('Bills & dues'/);
 assert.match(css,/v241 Glance tidy/);
 assert.match(css,/#view-home \.bento-head\{display:none\}/);
 assert.match(read('sw.js'),/couple-pwa-v260/);
});
