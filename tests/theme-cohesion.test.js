'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('cohesion: no stray gold/emerald/blue/pink hex outside token definitions', () => {
  const stray = /#b08a3c|#c7a76a|#bd9859|#9a753b|#0b5c46|#073f30|#176b45|#0a6cdc|#34c759|#d9bc7a|#c9a45c|#a37c2e/i;
  for (const f of ['styles.css','pay.css','ai.css','ui-refresh.css','theme.css','ios.css','mobile.css','sunlit.css','themes.css']) {
    const body = read(f).split('\n').filter(l => !/^\s*--/.test(l)).join('\n');
    assert.doesNotMatch(body, stray, `${f} has stray hardcoded colour`);
  }
});

test('cohesion: heroes derive from theme, company colour integrated not block', () => {
  const css = read('themes.css'), home = read('js/home.js');
  assert.match(css, /--hero-bg: linear-gradient\(145deg, var\(--sun-card\), var\(--sun-recess\)\)/);
  assert.match(css, /\.hm-hero, \.expense-hero, \.money-hero, \.pay-hero-card, \.wx, \.mini-hero \{[^}]*background: var\(--hero-bg\) !important;/s);
  assert.match(css, /\.mini-stats > div[^}]*background: var\(--hero-panel\) !important;/s);
  assert.match(css, /data-palette="glass"\] \{\s*--hero-bg: linear-gradient\(150deg, rgba\(255,255,255/);
  assert.doesNotMatch(css, /\.home-page \.hm-next\.has-company \{\s*background: var\(--company\)/);
  assert.match(home, /hm-next-bar/);
  assert.match(home, /company-pill hm-company-pill/);
  assert.match(css, /--luxe-gold-grad: linear-gradient\(135deg, var\(--sun-terra\)/);
  assert.match(read('sw.js'), /couple-pwa-v156/);
});
