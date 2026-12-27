const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v201 update auto-applies on open/foreground, no loop',()=>{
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
test('v201 version visible in More menu',()=>{
 assert.match(read('index.html'),/data-app-version/);
 assert.match(read('js/account.js'),/window\.APP_VERSION = APP_VERSION/);
 assert.match(read('js/app.js'),/\[data-app-version\]/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v201'/);
 assert.match(read('sw.js'),/couple-pwa-v201/);
});
test('v201 alignment remade clean',()=>{
 const css=read('themes.css');
 assert.match(css,/\.bills-tile--left \{ align-items: flex-start/);
 assert.match(css,/\.home-stat--right \{ align-items: flex-end/);
 assert.doesNotMatch(read('js/expenses.js'),/dash-tile tile-/);
});
