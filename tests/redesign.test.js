const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('v212 redesign plan, quick add, search, help, hints',()=>{
 assert.match(read('docs/REDESIGN.md'),/Today/);assert.match(read('docs/REDESIGN.md'),/Quick add/);
 const js=read('js/redesign.js');assert.match(js,/quickAdd/);assert.match(js,/Search/);assert.match(js,/Help/);assert.match(js,/rd_hint_/);
 assert.match(read('index.html'),/redesign\.css/);assert.match(read('index.html'),/js\/redesign\.js/);
 assert.match(read('sw.js'),/couple-pwa-v219/);assert.match(read('sw.js'),/redesign/);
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
 assert.match(read('sw.js'),/couple-pwa-v219/);
});
test('v219 scroll down hides header+nav, up/stop 1s shows, phone only, no top gap',()=>{
 const css=read('redesign.css'),js=read('js/redesign.js');
 /* Sticky in flow, no fixed header, no JS spacer: safe-area counted once. */
 assert.match(css,/@media\(max-width:699px\)\{[\s\S]*?\.app-header\{position:sticky;top:0/);
 assert.doesNotMatch(css,/\.app-header\{position:fixed/);
 assert.doesNotMatch(css,/padding-top:var\(--rd-header-h/);
 assert.match(css,/\.app-shell\{padding-top:0\}/);
 assert.match(css,/\.app-header\{[^}]*padding-top:calc\(env\(safe-area-inset-top,0px\) \+ 12px\)/);
 assert.doesNotMatch(js,/setProperty\('--rd-header-h'/);
 assert.match(css,/html\.rd-chrome-hidden \.app-header\{transform:translateY\(-100%\)/);
 assert.match(css,/html\.rd-chrome-hidden \.bottom-nav\{transform:translateY\(calc\(110%/);
 /* Slow scroll-up deltas accumulate instead of being discarded. */
 assert.doesNotMatch(js,/Math\.abs\(d\)<2/);
 /* Header title matches the Today nav label. */
 assert.match(read('js/app.js'),/home: 'Today',/);
 assert.match(read('index.html'),/<span>Today<\/span>/);
 assert.match(js,/CHROME_STOP_MS=1000/);assert.match(js,/setTimeout\(show,CHROME_STOP_MS\)/);
 assert.match(js,/acc<=-CHROME_UP_PX\)\{show\(\)/);assert.match(js,/y<=CHROME_TOP_PX/);
 assert.match(js,/chromeBlocked/);assert.match(js,/header-more-menu\[open\]/);
 assert.match(js,/matchMedia\('\(max-width:699px\)'\)/);
 assert.doesNotMatch(css,/rd-chrome-hidden[^{]*\{[^}]*rd-fab|rd-chrome-hidden[^{]*\{[^}]*ai-widget/);
 assert.match(read('sw.js'),/couple-pwa-v219/);assert.match(read('js/account.js'),/APP_VERSION = 'v219'/);
});
