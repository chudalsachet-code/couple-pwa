const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs');
const read = f => fs.readFileSync(f, 'utf8');
test(':user-invalid ring + reduced motion', () => {
  const css = read('themes.css'); const layer = css.slice(css.indexOf('v171: :user-invalid'));
  assert.match(layer, /input:user-invalid, select:user-invalid, textarea:user-invalid/);
  assert.match(layer, /prefers-reduced-motion: reduce/);
});
test('blur/change shake once, submit kept', () => {
  const js = read('js/ui.js');
  assert.match(js, /matches\(':user-invalid'\)/);
  assert.match(js, /addEventListener\('focusout', userInvalidShake/);
  assert.match(js, /addEventListener\('change', userInvalidShake/);
  assert.match(js, /addEventListener\('submit'/);
});
test('SW v203', () => { assert.match(read('sw.js'), /couple-pwa-v203/); assert.match(read('js/account.js'), /APP_VERSION = 'v203'/); });
