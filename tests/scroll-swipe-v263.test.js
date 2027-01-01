const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
test('v265 scroll: no blur repaint, light shadow, throttled listeners',()=>{
 const css=read('phase1.css'),layer=css.slice(css.indexOf('/* v263 scroll smoothness'));
 assert.match(layer,/backdrop-filter:none!important/);
 assert.match(layer,/box-shadow:0 2px 10px/);
 assert.match(layer,/will-change:transform;transform:translateZ\(0\)/);
 assert.match(layer,/is-scrolling[\s\S]*animation-play-state:paused/);
 assert.doesNotMatch(layer,/content-visibility:\s*auto/,'WebKit placeholder bug stays out');
 const ui=read('js/ui.js');
 assert.match(ui,/scrollTick=true;[\s\S]*requestAnimationFrame/,'swipe-close check rAF-throttled');
 assert.match(read('js/redesign.js'),/ticking=true;requestAnimationFrame\(\(\)=>\{ticking=false;armStop\(\);/,'idle timer armed in rAF, not per event');});
test('v265 swipe dismiss: body claims gesture at top, head+edit sheet covered',()=>{
 const ui=read('js/ui.js'),css=read('phase1.css');
 assert.match(ui,/if \(y - pull\.topY <= SHEET_PULL\.engage\) return y > pull\.topY;/,'first downward move claimed before iOS scroll cancels');
 assert.match(ui,/SHEET_SEL = '[^']*\.edit-shift-form/);
 assert.match(ui,/\.sheet-close,\.cancel-edit-shift/);
 assert.match(ui,/pointercancel/);
 assert.match(css,/body\.has-sheet #app-screen \.tab-view:not\(\.hidden\)\{overflow:hidden!important\}/,'page scroller locked while sheet open');
 assert.match(css,/overscroll-behavior:contain/);
 assert.match(read('sw.js'),/couple-pwa-v265/);});
