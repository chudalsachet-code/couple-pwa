const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const css=fs.readFileSync('phase1.css','utf8');
test('v265 alerts rows gap padding reserve',()=>{
 assert.match(css,/#view-reminders \.reminder-upcoming\{display:grid;gap:10px/);
 assert.match(css,/#view-reminders \.reminder-upcoming \.reminder-row\{[^}]*padding:14px 16px!important/);
 assert.match(css,/#view-reminders:not\(\.hidden\)\{[^}]*padding-bottom:calc\(var\(--p1-nav-h/);
 assert.match(fs.readFileSync('sw.js','utf8'),/couple-pwa-v266/);
 assert.match(fs.readFileSync('js/account.js','utf8'),/APP_VERSION = 'v266'/);
});
