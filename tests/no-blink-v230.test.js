const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
test('v234 no blink morph optimistic silent',()=>{
 const ui=fs.readFileSync('js/ui.js','utf8'),shop=fs.readFileSync('js/shopping.js','utf8'),app=fs.readFileSync('js/app.js','utf8'),life=fs.readFileSync('js/life.js','utf8');
 assert.match(ui,/no-blink morph/);assert.match(ui,/morphChildren\(el,tpl\.content\)/);assert.doesNotMatch(ui,/el\.innerHTML = html/);
 assert.doesNotMatch(shop,/Updating shopping|Adding to the shared|Removing shopping/);assert.match(shop,/optimistic in place/);
 assert.doesNotMatch(app,/Syncing…/);assert.doesNotMatch(life,/is-busy/);
 assert.match(fs.readFileSync('sw.js','utf8'),/couple-pwa-v236/);});
