const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('v212 redesign plan, quick add, search, help, hints',()=>{
 assert.match(read('docs/REDESIGN.md'),/Today/);assert.match(read('docs/REDESIGN.md'),/Quick add/);
 const js=read('js/redesign.js');assert.match(js,/quickAdd/);assert.match(js,/Search/);assert.match(js,/Help/);assert.match(js,/rd_hint_/);
 assert.match(read('index.html'),/redesign\.css/);assert.match(read('index.html'),/js\/redesign\.js/);
 assert.match(read('sw.js'),/couple-pwa-v222/);assert.match(read('sw.js'),/redesign/);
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
 assert.match(read('sw.js'),/couple-pwa-v222/);
});
test('v222 header idle 2s, nav stop 1s, down hides, up shows, phone only, no top gap',()=>{
 const css=read('redesign.css'),js=read('js/redesign.js');
 /* Sticky in flow, no fixed header, no JS spacer: safe-area counted once. */
 assert.match(css,/@media\(max-width:699px\)\{[\s\S]*?\.app-header\{position:sticky;top:0/);
 assert.doesNotMatch(css,/\.app-header\{position:fixed/);
 assert.doesNotMatch(css,/padding-top:var\(--rd-header-h/);
 assert.match(css,/\.app-shell\{padding-top:0\}/);
 assert.match(css,/\.app-header\{[^}]*padding-top:calc\(env\(safe-area-inset-top,0px\) \+ 12px\)/);
 assert.doesNotMatch(js,/setProperty\('--rd-header-h'/);
 assert.match(css,/html\.rd-header-hidden \.app-header\{transform:translateY\(-100%\)/);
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
 assert.match(read('sw.js'),/couple-pwa-v222/);assert.match(read('js/account.js'),/APP_VERSION = 'v222'/);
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
 assert.match(read('sw.js'),/couple-pwa-v222/);assert.match(read('js/account.js'),/APP_VERSION = 'v222'/);
});
test('v222 nav opaque fully offscreen no half cut',()=>{const css=read('redesign.css');
assert.match(css,/\.app-shell \.bottom-nav\.bottom-nav-6\{[^}]*width:auto[^}]*z-index:60[^}]*background:var\(--sun-card/s);
assert.match(css,/rd-nav-hidden \.app-shell \.bottom-nav\.bottom-nav-6\{transform:translateY\(calc\(100% \+ 32px/);});
