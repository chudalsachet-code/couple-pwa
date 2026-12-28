const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('v212 redesign plan, quick add, search, help, hints',()=>{
 assert.match(read('docs/REDESIGN.md'),/Today/);assert.match(read('docs/REDESIGN.md'),/Quick add/);
 const js=read('js/redesign.js');assert.match(js,/quickAdd/);assert.match(js,/Search/);assert.match(js,/Help/);assert.match(js,/rd_hint_/);
 assert.match(read('index.html'),/redesign\.css/);assert.match(read('index.html'),/js\/redesign\.js/);
 assert.match(read('sw.js'),/couple-pwa-v225/);assert.match(read('sw.js'),/redesign/);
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
 assert.match(read('sw.js'),/couple-pwa-v225/);
});
test('v223 fixed header overlay idle 2s, nav stop 1s, down hides, up shows anywhere, phone only, no top gap',()=>{
 const css=read('redesign.css'),js=read('js/redesign.js');
 /* Fixed overlay at top:0 so scroll-up/idle can return it anywhere
    mid-page (sticky slot scrolled away). Shell padding is the exact
    measured header height; safe-area counted once, in the header. */
 assert.match(css,/@media\(max-width:699px\)\{[\s\S]*?\.app-shell>header\.app-header\{position:fixed;top:0;left:0;right:0/);
 assert.doesNotMatch(css,/\.app-header\{position:sticky/);
 assert.match(css,/#app-screen\.app-shell\{padding-top:var\(--rd-header-h,calc\(env\(safe-area-inset-top,0px\) \+ 84px\)\)\}/);
 assert.doesNotMatch(css,/#app-screen\.app-shell\{padding-top:calc\(env\(safe-area-inset-top/);
 assert.match(css,/\.app-shell>header\.app-header\{[^}]*padding-top:calc\(env\(safe-area-inset-top,0px\) \+ 12px\)/);
 assert.match(css,/\.app-shell>header\.app-header\{[^}]*background:var\(--sun-paper,var\(--bg,#faf7f2\)\)!important/);
 assert.doesNotMatch(css,/backdrop-filter|blur\(/);
 assert.match(css,/\.app-shell>header\.app-header\{[^}]*transform:none;visibility:visible/);
 assert.match(js,/const measureHeader=\(\)=>\{const h=header\.offsetHeight;if\(h>0\)document\.documentElement\.style\.setProperty\('--rd-header-h',h\+'px'\)\}/);
 assert.match(js,/new ResizeObserver\(measureHeader\)\.observe\(header\)/);
 assert.doesNotMatch(js,/removeProperty\('--rd-header-h'\)/);
 assert.match(css,/html\.rd-header-hidden \.app-shell>header\.app-header\{transform:translateY\(-100%\)/);
 assert.match(css,/html\.rd-nav-hidden \.app-shell \.bottom-nav\.bottom-nav-6\{transform:translateY\(calc\(100% \+ 32px/);
 /* Slow scroll-up deltas accumulate instead of being discarded. */
 assert.doesNotMatch(js,/Math\.abs\(d\)<2/);
 /* Header title matches the Today nav label. */
 assert.match(read('js/app.js'),/home: 'Today',/);
 assert.match(read('index.html'),/<span>Today<\/span>/);
 assert.match(js,/CHROME_STOP_MS=1000/);assert.match(js,/HEADER_IDLE_MS=2000/);
 assert.match(js,/timer=setTimeout\(\(\)=>\{acc=0;showNav\(\)\},CHROME_STOP_MS\)/);
 assert.match(js,/headerTimer=setTimeout\(\(\)=>\{acc=0;showHeader\(\)\},HEADER_IDLE_MS\)/);
 assert.match(js,/classList\.add\('rd-header-hidden','rd-nav-hidden'\)/);
 assert.doesNotMatch(js,/rd-chrome-hidden/);assert.doesNotMatch(css,/rd-chrome-hidden/);
 assert.match(js,/acc<=-CHROME_UP_PX\)\{show\(\)/);assert.match(js,/y<=CHROME_TOP_PX/);
 assert.match(js,/chromeBlocked/);assert.match(js,/header-more-menu\[open\]/);
 assert.match(js,/matchMedia\('\(max-width:699px\)'\)/);
 assert.doesNotMatch(css,/rd-(header|nav)-hidden[^{]*\{[^}]*rd-fab|rd-(header|nav)-hidden[^{]*\{[^}]*ai-widget/);
 assert.match(read('sw.js'),/couple-pwa-v225/);assert.match(read('js/account.js'),/APP_VERSION = 'v225'/);
});
test('v222 bottom menu always shows at page bottom, rubber-band cannot re-hide',()=>{
 const js=read('js/redesign.js');
 assert.match(js,/CHROME_BOTTOM_PX=96/);
 assert.match(js,/function chromeNearBottom\(y,maxY\)\{return maxY<=CHROME_TOP_PX\|\|y>=maxY-CHROME_BOTTOM_PX\}/);
 /* Overscroll past the end (y > maxY) is near-bottom, so it shows. */
 assert.match(js,/if\(atBottom\(\)\)\{acc=0;show\(\)\}/);
 assert.match(js,/chromeNearBottom\(y,chromeMaxY\(\)\)/);
 /* hide() itself refuses at the bottom, whatever path calls it. */
 assert.match(js,/const hide=\(\)=>\{if\(mq\.matches&&!chromeBlocked\(\)&&!atBottom\(\)\)/);
 /* Stop timer armed synchronously per scroll event + re-armed on scrollend. */
 assert.match(js,/const armStop=\(\)=>\{clearTimeout\(timer\);clearTimeout\(headerTimer\);/);
 assert.match(js,/addEventListener\('scrollend',armStop/);
 assert.match(read('sw.js'),/couple-pwa-v225/);assert.match(read('js/account.js'),/APP_VERSION = 'v225'/);
});
test('v222 nav opaque fully offscreen no half cut',()=>{const css=read('redesign.css');
assert.match(css,/\.app-shell \.bottom-nav\.bottom-nav-6\{[^}]*width:auto[^}]*z-index:60[^}]*background:var\(--sun-card/s);
assert.match(css,/rd-nav-hidden \.app-shell \.bottom-nav\.bottom-nav-6\{transform:translateY\(calc\(100% \+ 32px/);});

test('v224 no giant placeholder cards or red half background',()=>{const css=read('redesign.css'),th=read('themes.css');
assert.doesNotMatch(th,/content-visibility:\s*auto/);assert.doesNotMatch(th,/contain-intrinsic-size/);
assert.match(css,/body::before,body::after\{display:none!important\}/);
assert.match(css,/body\{background:linear-gradient\(180deg,color-mix\(in srgb,var\(--sun-terra/);
assert.match(css,/\.home-page\{align-content:start/);
assert.match(read('sw.js'),/couple-pwa-v225/);});

test('v225 chrome cascade: no double-count gap, More between header and nav',()=>{
 const css=read('redesign.css'),js=read('js/redesign.js'),ios=read('ios.css');
 /* Legacy rule that caused the gap still exists; redesign must
    outrank it (0,2,1 beats 0,1,1) so header is truly fixed. */
 assert.match(ios,/\.app-header:is\(header\) \{[^}]*position:sticky/);
 assert.match(css,/\.app-shell>header\.app-header\{position:fixed;top:0/);
 assert.doesNotMatch(css,/(^|\n) \.app-header\{position:fixed/);
 /* More: fixed below measured header, max-height clears nav+safe,
    internal scroll, above nav/FAB, + hidden while open. */
 assert.match(css,/\.header-more-popover\{position:fixed;\s*top:calc\(var\(--rd-header-h/);
 assert.match(css,/max-height:calc\(100dvh - var\(--rd-header-h[^}]*- 94px - env\(safe-area-inset-bottom,0px\)\)/);
 assert.match(css,/\.header-more-popover\{[^}]*overflow-y:auto[^}]*overscroll-behavior:contain/);
 assert.match(css,/header\.app-header:has\(\.header-more-menu\[open\]\)\{z-index:80\}/);
 assert.match(css,/body:has\(\.header-more-menu\[open\]\) \.rd-fab\{visibility:hidden/);
 assert.match(css,/\.header-more-popover \.app-version\{padding:12px 0 4px/);
 /* Opens at top, first rows never half-cut. */
 assert.match(js,/moreMenu\.addEventListener\('toggle',\(\)=>\{if\(moreMenu\.open\)more\.scrollTop=0\}\)/);
 assert.match(read('sw.js'),/couple-pwa-v225/);assert.match(read('js/account.js'),/APP_VERSION = 'v225'/);
});
