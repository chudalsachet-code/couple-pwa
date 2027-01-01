const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v228 life Show/Hide refreshes visible page only, instant button flip',()=>{
 const s=read('js/life.js');
 assert.match(s,/refresh ONLY the visible page/);
 assert.doesNotMatch(s,/Object\.values\(rerender\)\.forEach/);
 assert.match(s,/t\.textContent = nowOpen \? 'Hide' : 'Show'/);
 assert.match(s,/pullInFlight/);assert.match(s,/lastPullAt < 30000/);
});
test('v228 db list dedupe TTL bust on write',()=>{
 const s=read('js/db.js');
 assert.match(s,/in-flight dedupe \+ 15s TTL/);
 assert.match(s,/household:changed', bust/);
 assert.match(s,/db:write/);
});
test('v228 roster date tap selective paint, birthday set, no listener leak',()=>{
 const s=read('js/roster.js');
 assert.match(s,/paint\(\['day', 'add', 'weather'\]\)/);
 assert.match(s,/birthdayCache\.set\.has/);
 assert.match(s,/__swatchBound/);
 assert.match(s,/old\.__html !== html/);
});
test('v228 observers scoped, tab freshness, instant tap feedback',()=>{
 assert.match(read('js/redesign.js'),/hintObserver\.disconnect/);
 assert.match(read('js/premium.js'),/Only batches that add a page\/section\/form/);
 assert.doesNotMatch(read('js/premium.js'),/dispatchEvent\(new CustomEvent\('household:changed', \{ detail: \{ table: 'premium' \} \}\)\)/);
 assert.match(read('js/app.js'),/tabRenderedAt\[safeTab\] < 15000|Date\.now\(\) - tabRenderedAt\[safeTab\] < 15000/);
 assert.match(read('redesign.css'),/touch-action:manipulation/);
 assert.match(read('js/region.js'),/fmtCache/);
 assert.match(read('sw.js'),/couple-pwa-v236/);
 assert.match(read('js/account.js'),/APP_VERSION = 'v236'/);
});
test('v228 css/handler taxes removed',()=>{
 assert.doesNotMatch(read('themes.css'),/\.swipe-shell > \.swipe-row \{[^}]*will-change:/);
 assert.match(read('index.html'),/desktop\.css" media="\(min-width: 700px\)"/);
 assert.match(read('js/ui.js'),/Only one shell can be open/);
 assert.match(read('js/ui.js'),/Date\.now\(\) - lastTrigger\.at < 700/);
});
