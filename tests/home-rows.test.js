const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const themes=read('themes.css'),layer=themes.slice(themes.indexOf('Home rows (v123'));
test('home rows explicit grid areas icon|copy|amount, SW v123',()=>{
 assert.match(read('sw.js'),/couple-pwa-v123/);
 assert.match(layer,/\.hm-recent-row\{[^}]*grid-template-columns:40px minmax\(0,1fr\) auto;[^}]*grid-template-areas:"icon copy amount"/);
 assert.match(layer,/\.hm-event\{[^}]*grid-template-areas:"icon copy away"/);
 assert.match(layer,/\.hm-due-row\{[^}]*grid-template-areas:"icon date amount" "icon copy paid"/);
 assert.match(layer,/\.hm-category-symbol\{grid-area:icon;width:40px;height:40px/);
 assert.match(layer,/\.hm-recent-copy[^}]*\{grid-area:copy/);
 assert.match(layer,/\.hm-recent-amount[^}]*\{grid-area:amount/);
 assert.match(layer,/min-height:64px/);
 const desk=read('desktop.css');
 assert.match(desk,/grid-template-areas: "icon copy amount"/);
});
test('dues empty one line, no duplicate/sun/helper',()=>{
 const home=read('js/home.js');
 assert.equal((home.match(/No active bills due/g)||[]).length,1);
 assert.match(home,/No active bills due · Next 30 days/);
 assert.doesNotMatch(home,/Set-aside amounts are managed/);
 assert.match(layer,/\.hm-empty::before\{content:none!important/);
});
test('section head buttons small pills',()=>{
 assert.match(layer,/\.hm-add\{height:38px;min-height:38px;max-height:40px/);
});
