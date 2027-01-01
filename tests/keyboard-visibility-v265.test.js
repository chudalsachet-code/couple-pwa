'use strict';
// v265: focused input in a sheet scrolls above the keyboard.
// Screenshot fault: Actual Pay "Note" field hidden under the iOS
// keyboard accessory bar, Save below it. Root: inset measured from
// innerHeight (which shrinks with the keyboard under
// interactive-widget=resizes-content) collapsed to ~0, no
// visualViewport scroll listener, and nothing scrolled the sheet
// body to the focused field.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('v265 version pins', () => {
  assert.match(read('sw.js'), /couple-pwa-v266/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v266'/);
});

test('keyboard inset uses a no-keyboard baseline, not shrinking innerHeight', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /vvBaseline/, 'ui.js remembers the no-keyboard layout height');
  assert.match(ui, /Math\.round\(vvBaseline - visualBottom\)/, 'inset = baseline - visual bottom');
  assert.doesNotMatch(ui, /window\.innerHeight - height - top/, 'old collapsed-inset maths gone');
  assert.match(ui, /visualViewport\?\.addEventListener\('scroll', syncVisualViewport/, 'offsetTop shifts re-measure');
  assert.match(ui, /setProperty\('--kb-inset'/);
  assert.match(ui, /setProperty\('--ai-keyboard-inset'/, 'phase1/ai vars agree with generic vars');
  assert.match(ui, /classList\.toggle\('kb-open'/, 'kb-open class for inline-form reserve');
  // app.js must not overwrite with the old maths.
  const app = read('js/app.js');
  assert.match(app, /aiVvBaseline/);
  assert.doesNotMatch(app, /window\.innerHeight - height - top/);
  assert.match(app, /visualViewport\?\.addEventListener\('scroll', syncAIVisualViewport/);
});

test('baseline maths: keyboard height survives innerHeight shrinking', () => {
  // Simulate the geometry rule: baseline captured keyboard-shut at
  // 852 (iPhone), keyboard opens: vv height 500, offsetTop 0,
  // innerHeight also shrinks to 500 (resizes-content).
  const baseline = 852, visualBottom = 0 + 500;
  assert.equal(Math.round(baseline - visualBottom), 352, 'real keyboard height');
  assert.equal(Math.max(0, 500 - 500 - 0), 0, 'old formula collapsed to zero (the bug)');
  // iOS scrolled the visual viewport down to reveal a field:
  assert.equal(Math.round(baseline - (120 + 500)), 232, 'offsetTop counted once');
});

test('focusin reveals the field in its scrollable ancestors, above Save', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /addEventListener\('focusin'/, 'every form, delegated');
  assert.match(ui, /function revealFocusedField\(\)/);
  assert.match(ui, /overflowY === 'auto' \|\| style\.overflowY === 'scroll'/, 'walks sheet/tab scrollers');
  assert.match(ui, /FOOTER_SEL/, 'sticky Save footer owns the bottom strip');
  assert.match(ui, /rect\.bottom > limit\) box\.scrollTop \+= rect\.bottom - limit/, 'scrolls field clear of keyboard/footer');
  assert.match(ui, /scheduleRevealFocused/, 'reveal after keyboard animation settles');
  // Checkboxes/switches never trigger keyboard geometry.
  assert.match(ui, /input:not\(\[type="checkbox"\]\)/);
});

test('sheet height/bottom follow the visual viewport (final cascade)', () => {
  const css = read('phase1.css');
  const at = css.indexOf('v265 keyboard input visibility');
  assert.ok(at > css.indexOf('v264 Alerts'), 'v265 layer is after v264 (last wins)');
  const layer = css.slice(at);
  assert.match(layer, /html body \.form-sheet\.is-open,html body \.edit-shift-form\{\s*bottom:var\(--kb-inset,0px\)!important;\s*max-height:calc\(var\(--vv-height,100dvh\) - 12px\)!important\}/s);
  assert.match(layer, /html body \.rd-sheet\{[^}]*bottom:max\(calc\(12px \+ env\(safe-area-inset-bottom,0px\)\),calc\(var\(--kb-inset,0px\) \+ 12px\)\)!important;[^}]*max-height:calc\(var\(--vv-height,100dvh\) - 24px\)!important\}/s);
  assert.match(layer, /padding-bottom:calc\(var\(--kb-inset,0px\) \+ 10px\)!important/, 'backdrop sheets lift too');
  assert.match(layer, /scroll-padding-bottom:96px/, 'native accessory reveal clears Save');
  assert.match(layer, /html\.kb-open #app-screen \.tab-view:not\(\.hidden\)\{[^}]*padding-bottom:calc\(var\(--kb-inset,0px\) \+ 32px\)!important/s,
    'inline forms reserve keyboard height');
});

test('Save footer sticks on rd/qa/actual-pay sheet forms', () => {
  const layer = read('phase1.css').slice(read('phase1.css').indexOf('v265 keyboard'));
  assert.match(layer, /\.rd-sheet \.qa-form \.qa-btns/);
  assert.match(layer, /\.rd-sheet \.ap-form \.ap-btns/);
  assert.match(layer, /position:sticky;bottom:-18px;z-index:4;align-self:start/);
  assert.doesNotMatch(layer, /\.rd-sheet \.ap-btns\{/, 'row Edit/Delete buttons are not footers');
});

test('outside tap = cancel/discard, reopen blank, all sheets', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /const discardSheetForms = \(scope\) => \{/, 'generic discard for every form-sheet');
  assert.match(ui, /scope\.querySelectorAll\('form'\)\.forEach\(f => \{ try \{ f\.reset\(\); \}/, 'typed values reset to defaults');
  assert.match(ui, /el\.checked = el\.defaultChecked/, 'non-form toggles reset');
  assert.match(ui, /const close = \(\) => \{ discardSheetForms\(card\); show\(false, \{ after: onClose \}\); \};/,
    'scrim outside tap, x, swipe and Escape all discard before module onClose');
  assert.match(ui, /scrim\.addEventListener\('click', close\)/, 'outside tap routes through discard close');
  assert.match(ui, /discardSheetForms\(c\); c\.classList\.remove\('is-open'/, 'tab switch closeAll discards too');
  // rd sheets: DOM removal discards qa/search/usuals/export; Actual Pay
  // module state must not resume inline or on next Quick Add.
  assert.match(ui, /classList\.contains\('rd-scrim'\)[\s\S]*?ActualPay\?\.discard/, 'rd outside tap discards Actual Pay state');
  assert.match(read('js/actual-pay.js'), /discard\(\)\{formOpen=false;editing=null;inject\(\)\}/);
  // Reminder had no onClose: fresh blank form + fresh date/time.
  assert.match(read('js/reminders.js'), /onClose: \(\) => render\(\)/);
  // Expense/roster module resets already run via onClose after discard.
  assert.match(read('js/expenses.js'), /onClose:\(\)=>\{[^}]*resetExpenseFormFn/);
  assert.match(read('js/roster.js'), /onClose: resetAddForm/);
  // Edit prefill happens before open: discard must not run on open.
  assert.doesNotMatch(ui, /if \(on && !wasOpen\) discardSheetForms/);
});
