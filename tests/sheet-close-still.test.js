const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const read = f => fs.readFileSync(f, 'utf8');
test('no smooth page scroll: restores are instant, page stays put', () => {
  assert.doesNotMatch(read('styles.css'), /scroll-behavior:\s*smooth/);
  assert.match(read('themes.css'), /html \{ scroll-behavior: auto !important; \}/);
  for (const f of ['js/ui.js','js/app.js']) {
    assert.doesNotMatch(read(f), /window\.scrollTo\(0,/);
    assert.match(read(f), /behavior = 'instant'|PageScroll\.to\(/);
  }
});
test('unlock blurs keyboard first and pins exact pre-open scroll', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /document\.activeElement\.blur\(\);[\s\S]{0,200}pinScroll\(lockedScrollY\)/);
  assert.match(ui, /pinUntil = Date\.now\(\) \+ 700/);
  assert.match(ui, /addEventListener\('touchstart', cancel/);
});
test('SW v142', () => {
  assert.match(read('sw.js'), /couple-pwa-v264/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v264'/);
});
