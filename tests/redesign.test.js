const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('v212 redesign plan, quick add, search, help, hints',()=>{
 assert.match(read('docs/REDESIGN.md'),/Today/);assert.match(read('docs/REDESIGN.md'),/Quick add/);
 const js=read('js/redesign.js');assert.match(js,/quickAdd/);assert.match(js,/Search/);assert.match(js,/Help/);assert.match(js,/rd_hint_/);
 assert.match(read('index.html'),/redesign\.css/);assert.match(read('index.html'),/js\/redesign\.js/);
 assert.match(read('sw.js'),/couple-pwa-v213/);assert.match(read('sw.js'),/redesign/);
 assert.doesNotMatch(read('redesign.css'),/backdrop-filter|blur\(/);
});
test('v212 no selection, fab higher, hold-drag edge snap persist',()=>{
 const css=read('redesign.css'),js=read('js/redesign.js');
 assert.match(css,/:where\(body,body \*\)\{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none\}/);
 assert.match(css,/input,textarea,select,\[contenteditable\]\{-webkit-user-select:text/);
 assert.match(css,/\.rd-fab\{[^}]*bottom:calc\(152px/);
 assert.match(css,/\.rd-fab\{touch-action:none/);
 assert.match(js,/FAB_HOLD_MS=1000/);assert.match(js,/rd_fab_pos_v1/);
 assert.match(js,/snapFab/);assert.match(js,/setPointerCapture/);
 assert.match(js,/suppress/);assert.match(js,/localStorage\.setItem\(FAB_KEY/);
 assert.match(read('sw.js'),/couple-pwa-v213/);
});
