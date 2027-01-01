const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');

test('v255 body swipe dismisses only at scroll top, head scrolls first',()=>{
  const ui=read('js/ui.js');
  // Every sheet type covered by one delegated handler.
  assert.match(ui,/SHEET_SEL = '\.form-sheet\.is-open,\.edit-shift-form,\.rd-sheet,\.theme-sheet,\.time-modal,\.cal-picker,\.ui-confirm,\.roster-date-popover'/);
  // Body: engage only when all scrollable ancestors are at scrollTop 0;
  // while scrolled, topY tracks the finger so only travel past the top counts.
  assert.match(ui,/sheetCanPull = \(tops\) => tops\.every\(t => t <= 0\)/);
  assert.match(ui,/if \(!sheetCanPull\(pull\.scrollers\.map\(s => s\.scrollTop\)\)\) \{ pull\.topY = y; return false; \}/);
  assert.match(ui,/if \(y - pull\.topY <= SHEET_PULL\.engage\) return y > pull\.topY;/);
  // Native scroll is not preventDefaulted until the pull engages.
  assert.match(ui,/if \(pullMove\(t\.clientX, t\.clientY\) && e\.cancelable\) e\.preventDefault\(\);/);
  // Head: scroll content to top first, only travel past the top drags.
  assert.match(ui,/const past = dy - pull\.startScroll;/);
  assert.match(ui,/pull\.headScroller\.scrollTop = Math\.max\(0, pull\.startScroll - dy\);/);
  // Complete pull or flick closes; small pull snaps back; click swallowed.
  assert.match(ui,/sheetPullRelease = \(dy, ms\) => dy > SHEET_PULL\.close \|\| \(dy > SHEET_PULL\.flick && ms < SHEET_PULL\.flickMs\)/);
  assert.match(ui,/pullReset\(!closeIt\)/);
  assert.match(ui,/transition', 'transform \.22s ease'/);
  assert.match(ui,/maxPull > 10/);
  // Close through each sheet's own close/cancel/scrim.
  assert.match(ui,/\.sheet-close,\.cancel-edit-shift,\.time-modal-close,\.cal-picker-cancel,\.roster-date-popover-close,\[data-cancel\],\[data-close\]/);
  // Inputs/wheels/horizontal gestures never start a pull.
  assert.match(ui,/closest\('input,textarea,select,\[contenteditable="true"\],\.cal-wheel'\)/);
  assert.match(ui,/Math\.abs\(dx\) > Math\.abs\(dy\)/);
  // Heads own their gesture in CSS.
  const css=read('phase1.css'),layer=css.slice(css.indexOf('v255 swipe-down'));
  assert.match(layer,/\.sheet-bar,html body \.rd-sheet>h2,html body \.theme-sheet>h3,\s*html body \.time-modal-head,html body \.cal-picker-top,\s*html body \.roster-date-popover-head\{touch-action:none/);
});

function hue(hex){
  const n=parseInt(hex.slice(1),16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255;
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;
  if(!d)return 0;
  let h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;
  return ((h*60)+360)%360;
}
const FAMILY={crimson:[330,365],teal:[155,195],indigo:[225,265],amber:[25,55],rose:[320,355]};
test('v255 every colour surface family coherent light+dark, no stray blue/green',()=>{
  const css=read('phase1.css'),layer=css.slice(css.indexOf('v255 colour coherence'));
  assert.ok(layer.length>1000);
  for(const [colour,[lo,hi]] of Object.entries(FAMILY)){
    for(const dark of [false,true]){
      const sel=dark?`:root[data-theme="dark"][data-color="${colour}"]`:`:root[data-color="${colour}"]{`;
      const rule=layer.slice(layer.indexOf(sel),layer.indexOf('}',layer.indexOf(sel)));
      assert.ok(rule.includes('--sun-paper'),`${colour} dark=${dark} rule`);
      for(const tok of ['--sun-paper','--sun-card','--sun-recess','--sun-ink']){
        const hex=rule.match(new RegExp(tok+':(#[0-9A-Fa-f]{6})'))?.[1];
        assert.ok(hex,`${colour} ${tok} dark=${dark}`);
        const h=hue(hex);
        assert.ok(h>=lo&&h<=hi,`${colour} ${tok} ${hex} hue ${h.toFixed(0)} outside ${lo}-${hi} dark=${dark}`);
      }
    }
  }
  // Accent/aliases/shadows/legacy tokens follow colour; chrome from tokens.
  assert.match(layer,/:root\[data-color\]\{--sun-bg:var\(--sun-paper\)/);
  assert.match(layer,/--sun-accent:var\(--p1-accent\)/);
  assert.match(layer,/--sun-sage:var\(--p1-accent\)/);
  assert.match(layer,/color-mix\(in srgb,var\(--p1-accent\) 26%,transparent\)/);
  assert.doesNotMatch(layer,/rgba\(45,212,191|#143f3d|#214845|rgba\(30,42,48|rgba\(20,52,54|#5EC8BC|#14b8a6/);
  // phase1.css loads after material-themes.css, so colour surfaces win.
  const html=read('index.html');
  assert.ok(html.indexOf('phase1.css')>html.indexOf('material-themes.css'));
});

test('v255 active bottom icon disc/glyph only, no dot; version pins',()=>{
  const css=read('phase1.css');
  assert.match(css,/\.phase1-nav \.nav-item\.active::after,\s*\.phase1-nav \.nav-item\[aria-current="page"\]::after\{display:none!important;content:none!important\}/);
  assert.match(read('sw.js'),/couple-pwa-v264/);
  assert.match(read('js/account.js'),/APP_VERSION = 'v264'/);
});
