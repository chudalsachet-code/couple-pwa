const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('view transition only chooser step, feature+motion guarded, fallback kept',()=>{
 const js=read('js/expenses.js');
 assert.match(js,/typeof document\.startViewTransition === 'function'/);
 assert.match(js,/document\.startViewTransition\(\(\) => paintStep\(\)\)/);
 assert.match(js,/reducedMotion\(\) \|\| !card\.classList\.contains\('is-open'\)/);
 assert.match(js,/step-leave-left/); // existing fallback
 assert.equal((js.match(/startViewTransition/g)||[]).length,2);
 for(const f of ['js/app.js','js/roster.js','js/home.js']) assert.doesNotMatch(read(f),/startViewTransition/);
});
test('sheet card only named, root crossfade off, 200ms',()=>{
 const css=read('themes.css');const layer=css.slice(css.indexOf('v172: View Transition'));
 assert.match(layer,/html\.vt-expense #expense-form-card \{ view-transition-name: expense-sheet; \}/);
 assert.match(layer,/html\.vt-expense::view-transition-old\(root\)/); assert.match(read('js/expenses.js'),/classList\.add\('vt-expense'\)/);
 assert.match(layer,/animation-duration: \.2s/);
 assert.equal((css.match(/view-transition-name/g)||[]).length,1);
});
test('SW v209',()=>{assert.match(read('sw.js'),/couple-pwa-v215/);assert.match(read('js/account.js'),/APP_VERSION = 'v215'/);});
