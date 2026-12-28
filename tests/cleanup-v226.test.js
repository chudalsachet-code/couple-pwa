const test=require('node:test');const assert=require('node:assert/strict');const fs=require('fs');const path=require('path');const root=path.join(__dirname,'..');const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('cleanup v226 dead code gone, auth selectors possible',()=>{
 for(const f of ['js/pay.js','js/roster.js','js/expenses.js','js/db.js','js/ui.js']) assert.doesNotMatch(read(f),/runScheduleSave|const bsLabel|payerTotals|amtAutoHideTimer|getTaxPercent|markReminderNotified|addDueRecurring/);
 assert.doesNotMatch(read('styles.css'),/#auth-screen[^{,]*#auth-screen/);
 assert.match(read('index.html'),/signup-password" type="password" minlength="12"/);
 assert.match(read('js/push.js'),/Warm tap/);
 assert.match(read('docs/NEXT_SUPABASE_STEPS.md'),/Step B — Already applied/);
});
