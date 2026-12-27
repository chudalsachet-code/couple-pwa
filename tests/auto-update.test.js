const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v198 update auto-applies on open/foreground, no loop',()=>{
 const app=read('js/app.js');
 assert.match(app,/register\('\.\/sw\.js', \{ updateViaCache: 'none' \}\)/);
 assert.match(app,/maybeAutoApply\(registration, 'boot'\)/);
 assert.match(app,/awayMs >= 120000 \? 'foreground' : 'banner'/);
 assert.match(app,/pwa-auto-update-at/);
 assert.match(app,/Date\.now\(\) - last < 120000/);
 assert.match(app,/userBusy\(\)/);
 assert.match(app,/postMessage\(\{ type: 'SKIP_WAITING' \}\)/);
 assert.match(app,/showPwaUpdate\(registration\)/); // banner fallback kept
});
test('v198 version visible in More menu',()=>{
 assert.match(read('index.html'),/data-app-version/);
 assert.match(read('js/account.js'),/window\.APP_VERSION = APP_VERSION/);
 assert.match(read('js/app.js'),/\[data-app-version\]/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v198'/);
 assert.match(read('sw.js'),/couple-pwa-v198/);
});
test('v198 alignment final layer + inline children',()=>{
 const css=read('themes.css');
 const layer=css.slice(css.lastIndexOf('v198: version line'));
 assert.match(layer,/dash-tile\.tile-left > \* \{ text-align: left !important/);
 assert.match(layer,/dash-tile\.tile-right > \* \{ text-align: right !important/);
 assert.match(layer,/hm-stat:last-child \{[^}]*text-align: right !important/);
 assert.ok(css.trimEnd().endsWith('text-align: left !important; }'),'alignment layer is last in themes.css');
 const exp=read('js/expenses.js');
 assert.match(exp,/dueTile\('Due in 7 days', dash\.due7, 'left'\)/);
 assert.match(exp,/dueTile\('Due in 30 days', dash\.due30, 'right'\)/);
 assert.match(exp,/style="display:block;width:100%;text-align:\$\{align\}"/);
});
