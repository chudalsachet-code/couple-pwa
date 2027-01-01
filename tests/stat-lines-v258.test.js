const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const read=p=>fs.readFileSync(p,'utf8');
test('v258 shift stat accent inside card bottom inset rounded member colour',()=>{
 const css=read('phase1.css');
 assert.match(css,/summary-strip \.stat-card\{position:relative;overflow:hidden;padding-bottom:20px!important/);
 assert.match(css,/summary-strip \.stat-card::after\{content:""!important;display:block!important;position:absolute;left:14px;right:14px;bottom:8px;height:3px;border-radius:999px;background:var\(--member,var\(--accent\)\)/);
 assert.doesNotMatch(css,/summary-strip \.stat-card::after\{display:none/);
 assert.match(read('sw.js'),/couple-pwa-v258/);assert.match(read('js/account.js'),/APP_VERSION = 'v258'/);
});
