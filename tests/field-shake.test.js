const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ui = read('js/ui.js');
const css = read('themes.css');
const layer = css.slice(css.indexOf('Input-mistake shake'));

test('field shake: slo-mo decaying no keyframes + danger ring', () => {
  assert.match(layer, /animation: field-shake-no \.65s/);
  for (const x of ['-10px','8px','-6px','4px','-2px']) assert.ok(layer.includes(`translateX(${x})`), x);
  assert.match(layer, /\.field-invalid\.field-invalid \{[^}]*border-color: var\(--danger/);
  assert.match(layer, /box-shadow: 0 0 0 3px/);
  assert.match(layer, /\.field-error \{ color: var\(--danger/);
});

test('field shake: hooked via invalid event, submit capture, feedback setters', () => {
  assert.match(ui, /addEventListener\('invalid'/);
  assert.match(ui, /addEventListener\('submit'/);
  assert.match(ui, /FEEDBACK_SEL = '\[id\$="-feedback"\]/);
  assert.match(ui, /account-error/);
  assert.match(ui, /guessFields/);
  assert.match(ui, /shakeField, shakeFields/);
});

test('field shake: error text, scroll/focus first, vibrate 30ms', () => {
  assert.match(ui, /showFieldError\(field, message\)/);
  assert.match(ui, /scrollIntoView/);
  assert.match(ui, /first\.focus\(\{ preventScroll: true \}\)/);
  assert.match(ui, /navigator\.vibrate\?\.\(30\)/);
});

test('field shake: clears on correction, reduced motion ring only', () => {
  assert.match(ui, /addEventListener\('input'/);
  assert.match(ui, /classList\.remove\('field-invalid', 'field-shake'\)/);
  const rm = layer.slice(layer.indexOf('prefers-reduced-motion'));
  assert.match(rm, /animation: none !important/);
  assert.match(ui, /if \(!reducedMotion\(\)\) \{[^}]*field-shake/);
});

test('field shake: explicit amount/rate spots wired, SW v142 total', () => {
  assert.match(read('js/expenses.js'), /shakeFields\?\.\(\[actualInput\]\.filter\(Boolean\), 'Enter amount paid\.'\)/);
  assert.match(read('js/expenses.js'), /shakeFields\?\.\(\[input\], 'Enter repayment amount\.'\)/);
  assert.match(read('js/pay.js'), /shakeFields\?\.\(\[input\]/);
  assert.match(read('sw.js'), /couple-pwa-v150/);
});
