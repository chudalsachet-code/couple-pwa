'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('home next-shift main/meta grid cannot overlap countdown', () => {
  const home = read('js/home.js');
  const css = read('themes.css');
  assert.match(home, /class="hm-next-main"/);
  assert.match(home, /class="hm-next-meta"/);
  assert.match(home, /class="hm-next-countdown"/);
  assert.match(css, /\.home-page \.hm-next \{[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(0, auto\);/);
  assert.match(css, /\.home-page \.hm-next-main, \.home-page \.hm-next-meta \{[^}]*min-width: 0;/);
  assert.match(css, /\.home-page \.hm-next-when \{[^}]*position: static;[^}]*min-width: 0;[^}]*white-space: normal;/);
  assert.match(css, /\.home-page \.hm-next \.hm-next-countdown \{[^}]*position: static;[^}]*justify-self: end;[^}]*margin: 0;/);
  assert.match(css, /@media \(max-width: 620px\) \{[\s\S]*?\.home-page \.hm-next \{ grid-template-columns: minmax\(0, 1fr\);/);
});

test('home quick actions are compact horizontal rows', () => {
  const css = read('themes.css');
  const desktop = read('desktop.css');
  assert.match(css, /\.home-page \.hm-actions \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[^}]*grid-auto-rows: 56px;/);
  assert.match(css, /\.home-page \.hm-actions button \{[^}]*flex-direction: row;[^}]*height: 56px; min-height: 56px;/);
  assert.match(desktop, /#view-home \.hm-actions \{[^}]*align-self: start; height: auto; grid-auto-rows: 64px;/);
  assert.match(desktop, /#view-home \.hm-actions button \{[^}]*height: 64px; min-height: 64px;/);
});

test('desktop sidebar rows are fixed and cannot stretch', () => {
  const css = read('desktop.css');
  assert.match(css, /nav\.bottom-nav\.bottom-nav-6\.has-slide-pill \{[^}]*display: flex; flex-direction: column;[^}]*justify-content: flex-start;[^}]*gap: 4px;/);
  assert.match(css, /has-slide-pill > button\.nav-item \{[^}]*flex: 0 0 48px; height: 48px; min-height: 48px; max-height: 48px;[^}]*margin: 0;/);
});

test('home hierarchy compact and SW v116', () => {
  const css = read('themes.css');
  assert.match(css, /\.home-page \.hm-hero \{ padding: 18px; border-radius: 24px; \}/);
  assert.match(css, /\.home-page \.hm-stat \{[^}]*min-height: 64px;/);
  assert.match(css, /\.home-page \.hm-card \{ padding: 16px; border-radius: 22px;/);
  assert.match(read('sw.js'), /couple-pwa-v116/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v116'/);
});
