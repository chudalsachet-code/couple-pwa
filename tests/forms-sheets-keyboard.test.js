'use strict';
// Area 2: forms/sheets keyboard + scroll.
// No sheet/form may auto-open the keyboard: focus lands in a field only
// when the person taps into it. Sheets scroll vertically inside, never
// sideways, ride above the keyboard, and keep tap-outside/Escape dismiss.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const jsFiles = () => fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js'));
const guard = () => {
  const th = read('themes.css');
  const at = th.indexOf('Forms/sheets: keyboard + scroll guards');
  assert.ok(at > -1, 'sheet guard layer present in themes.css (loads last)');
  return th.slice(at).replace(/\/\*[\s\S]*?\*\//g, ''); // declarations only, not comments
};

test('no autofocus attribute or setTimeout focus anywhere', () => {
  for (const f of [...jsFiles().map(f => `js/${f}`), 'index.html']) {
    assert.doesNotMatch(read(f), /\bautofocus\b/, `${f}: no autofocus attribute`);
    assert.doesNotMatch(read(f), /setTimeout\([^)]*\.focus\(/, `${f}: no delayed focus`);
  }
  assert.match(read('index.html'), /interactive-widget=resizes-content/);
});

test('bill + loan forms never focus a field on open or on validation', () => {
  const exp = read('js/expenses.js');
  // Chooser step focus lands on buttons only (back arrow / option card),
  // never a field, so the keyboard stays tap-only.
  for (const line of exp.split('\n').filter(l => l.includes('.focus('))) {
    assert.doesNotMatch(line, /input|select|textarea|description|amount|borrower/, `button-only focus: ${line.trim()}`);
  }
  assert.match(exp, /sheet\.open\(\); \/\/ no auto-focus/);
  assert.match(exp, /id="expense-description"/);
  assert.match(exp, /id="loan-borrower"/);
});

test('generic sheet open does not focus a field on any pointer type', () => {
  const ui = read('js/ui.js');
  assert.doesNotMatch(ui, /pointer: fine/, 'no fine-pointer field focus exception');
  assert.doesNotMatch(ui, /querySelector\('input[^']*'\)\s*\n?\s*\?\.focus/, 'sheet() focuses no field');
  // Remaining .focus() calls in ui.js are buttons only (confirm Cancel,
  // notify OK, theme card, return-focus to opener): none opens a keyboard.
  const focusLines = ui.split('\n').filter(l => l.includes('.focus('));
  assert.ok(focusLines.length > 0);
  for (const line of focusLines) {
    assert.doesNotMatch(line, /input|select|textarea/, `button-only focus: ${line.trim()}`);
  }
  assert.match(ui, /returnFocusTo\.focus\(\{ preventScroll: true \}\)/, 'focus returns to opener on close');
});

test('other sheets/forms do not pre-open the keyboard', () => {
  assert.doesNotMatch(read('js/admin.js'), /input\.focus\(/, 'password sheet waits for a tap');
  const home = read('js/home.js');
  assert.doesNotMatch(home, /focusBridge|focusWhenReady/, 'shopping shortcut has no focus bridge');
  assert.doesNotMatch(home, /\.focus\(/, 'home focuses nothing');
});

test('ui.js publishes visualViewport vars for sheets', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /setProperty\('--vv-height'/);
  assert.match(ui, /setProperty\('--vv-top'/);
  assert.match(ui, /setProperty\('--kb-inset'/);
  assert.match(ui, /visualViewport\?\.addEventListener\('resize', syncVisualViewport/);
  assert.match(ui, /visualViewport\?\.addEventListener\('scroll', syncVisualViewport/, 'v265: iOS offsetTop shifts must re-measure (rAF-coalesced, unchanged writes nothing)');
  assert.match(ui, /if \(next === vvLast\) return/, 'unchanged viewport writes nothing');
  assert.match(ui, /scale \|\| 1\) > 1\.01/, 'pinch-zoom is not mistaken for the keyboard');
});

test('body scroll locks for every overlay, incl. theme + date-picker sheets', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /const OVERLAYS = '[^']*\.theme-sheet-backdrop[^']*\.patro-picker-backdrop[^']*\.rd-sheet[^']*\.cal-picker-backdrop'/);
  assert.match(ui, /document\.body\.classList\.toggle\('has-sheet', shouldLock\)/);
  assert.match(guard(), /body\.has-sheet \{[^}]*position: fixed;[^}]*overflow: hidden;[^}]*overscroll-behavior: none;/s);
});

test('tap-outside and Escape dismiss preserved for all sheets', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /scrim\.addEventListener\('click', close\)/, 'form sheet scrim dismiss');
  assert.match(ui, /e\.key !== 'Escape'/);
  assert.match(ui, /#time-picker-overlay, \.roster-toast-backdrop/, 'orphan overlays get Escape');
  assert.match(ui, /edit-shift-form \.cancel-edit-shift/, 'edit-shift sheet gets Escape');
  assert.match(ui, /form\.querySelector\('\.cancel-edit-shift'\)\?\.click\(\)/, 'edit-shift tap-outside dismiss');
  // Sheets with their own handlers keep them.
  assert.match(read('js/account.js'), /e\.target === overlay/);
  assert.match(read('js/roster.js'), /e\.target===overlay/, 'time picker tap-outside');
});

test('sheet CSS: no horizontal movement, vertical scroll inside only', () => {
  const css = guard();
  assert.match(css, /\.form-sheet\.is-open, \.edit-shift-form, \.ui-confirm, \.time-modal,\s*\.theme-sheet, \.patro-picker, \.roster-date-popover, \.roster-toast \{[^}]*box-sizing: border-box; width: 100%; max-width: 100%;[^}]*overflow-x: hidden; overflow-y: auto;[^}]*overscroll-behavior: contain;[^}]*touch-action: pan-y;/s);
  assert.doesNotMatch(css, /100vw/, 'no 100vw in sheet guards (scrollbar/keyboard shift)');
  assert.match(css, /\.form-sheet input, \.form-sheet select, \.form-sheet textarea,[^}]*box-sizing: border-box; min-width: 0; max-width: 100%;/s);
  assert.match(css, /\.expense-money-input input \{ flex: 1 1 auto; min-width: 0; width: 100%; \}/);
  assert.match(css, /\.theme-grid \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /\.patro-wheels \{ grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1\.3fr\) minmax\(0, 1fr\); \}/);
});

test('sheet CSS: rides above keyboard, sticky header + Save footer, 16px, safe-area', () => {
  const css = guard();
  assert.match(css, /\.form-sheet\.is-open, \.edit-shift-form \{\s*bottom: var\(--kb-inset, var\(--ai-keyboard-inset, 0px\)\);/);
  assert.match(css, /max-height: min\(92dvh, 780px, calc\(var\(--vv-height, var\(--ai-visual-height, 100dvh\)\) - env\(safe-area-inset-top, 0px\) - 12px\)\)/);
  assert.match(css, /\.theme-sheet, \.patro-picker \{\s*max-height: min\(92dvh, calc\(var\(--vv-height/);
  assert.match(css, /\.roster-date-popover \{[^}]*bottom: var\(--kb-inset/s);
  assert.match(css, /\.sheet-bar \{ position: sticky; top: -10px; z-index: 5;/);
  assert.match(css, /\.time-sheet \.time-modal-head \{\s*position: sticky; top: 0;/);
  // Flex column so the sticky Save footer can actually travel (grid row cannot).
  assert.match(css, /\.form-sheet\.is-open \.expense-form, \.form-sheet\.is-open \.reminder-form,\s*#loan-form \{ display: flex; flex-direction: column; \}/);
  assert.match(css, /\.form-sheet\.is-open \.expense-form-actions[^{]*\{[^}]*position: sticky;/s);
  assert.match(css, /#loan-form \.expense-form-actions \{[^}]*position: sticky;[^}]*bottom: calc\(var\(--kb-inset/s,
    'loan Save sticks above the keyboard');
  assert.match(css, /#reminder-create-form > button\[type="submit"\] \{\s*position: sticky;/);
  assert.match(css, /\.time-sheet \.time-modal-apply \{\s*position: sticky;/);
  assert.match(css, /font-size: 16px;/, 'fields stay 16px (no iOS auto-zoom)');
  assert.match(css, /env\(safe-area-inset-bottom, 0px\)/);
  assert.match(css, /env\(safe-area-inset-left, 0px\)/);
  assert.match(css, /env\(safe-area-inset-right, 0px\)/);
  assert.match(css, /\.form-sheet \[hidden\][^}]*display: none !important;/s,
    'hidden fields stay hidden inside flex/grid sheets');
});
