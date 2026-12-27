'use strict';
// Desktop layout: every rule gated behind min-width so iPhone/mobile
// rendering cannot change. Static checks only (no browser in CI).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('desktop.css is linked last and precached, SW v107', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('./desktop.css') > html.indexOf('./themes.css'), 'desktop.css loads after themes.css');
  assert.match(read('sw.js'), /couple-pwa-v107/);
  assert.match(read('sw.js'), /'\.\/desktop\.css'/, 'desktop.css in APP_SHELL');
});

test('every desktop rule lives inside a min-width media query', () => {
  const css = read('desktop.css').replace(/\/\*[\s\S]*?\*\//g, '');
  // Walk top-level blocks: each must be @media (min-width: ...).
  let i = 0, blocks = 0;
  while (i < css.length) {
    while (i < css.length && /\s/.test(css[i])) i++;
    if (i >= css.length) break;
    const open = css.indexOf('{', i);
    assert.ok(open > -1, 'unterminated top-level rule');
    const prelude = css.slice(i, open).trim();
    assert.match(prelude, /^@media \(min-width: (900|1280)px\)$/,
      `ungated top-level rule would hit mobile: ${prelude}`);
    let depth = 0;
    for (; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) { i++; break; }
    }
    blocks++;
  }
  assert.equal(blocks, 2, '900px tier + 1280px tier only');
  assert.doesNotMatch(css, /max-width:\s*\d+px\)\s*\{[^}]*\.bottom-nav/, 'no mobile nav overrides');
});

test('desktop sidebar, grids, sheets and chat dock are present', () => {
  const css = read('desktop.css');
  for (const needle of [
    /--desk-side: 232px/, /--desk-max: 1180px/,
    /\.bottom-nav[\s\S]*?flex-direction: column/,
    /\.bottom-nav \.nav-item\.active/,
    /#view-home \.home-page \{[^}]*grid-template-columns/,
    /#view-roster \.roster-calendar-layout \{[^}]*1\.5fr/,
    /#view-roster \.roster-day-panel \{[^}]*position: sticky/,
    /repeat\(3, minmax\(0, 1fr\)\)/, /repeat\(4, minmax\(0, 1fr\)\)/,
    /#view-expenses:not\(\.hidden\) \{[^}]*grid-template-columns: repeat\(2/,
    /#view-pay:not\(\.hidden\) \{[^}]*grid-template-columns: repeat\(2/,
    /\.form-sheet\.is-open[\s\S]*?max-width: 560px/,
    /\.ai-widget-panel \{[^}]*width: 420px/,
    /:focus-visible/, /::-webkit-scrollbar/,
  ]) assert.match(css, needle, String(needle));
  // Theme tokens only: no hardcoded hex colours that would break a theme.
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b/,
    'desktop.css must spend theme tokens, not hex');
});

test('desktop is crisp: no backdrop blur on large surfaces', () => {
  const css = read('desktop.css').replace(/\/\*[\s\S]*?\*\//g, '');
  // No blur() anywhere in desktop.css (modal scrims keep theirs from
  // the mobile sheets; desktop adds none and removes the rest).
  assert.doesNotMatch(css, /blur\(/, 'desktop.css must not blur anything');
  assert.match(css, /--glass-blur: none;/, 'Pearl Glass blur token neutralised on desktop');
  // Cards/main/header/sidebar explicitly opt out of backdrop-filter.
  const crisp = css.match(/\.app-shell, \.tab-view, main,[\s\S]*?backdrop-filter: none !important;/);
  assert.ok(crisp, 'crisp block present');
  for (const sel of ['.card', '.mini-card', '.roster-calendar-main',
    '.roster-day-panel', '.expense-hero', '.app-header', '.bottom-nav',
    '.ai-widget-panel', '.form-sheet'])
    assert.ok(crisp[0].includes(sel), `crisp block covers ${sel}`);
  // Fixed grain/sheen overlays and entrance scale animation off.
  assert.match(css, /body::before, body::after \{ display: none; \}/);
  assert.match(css, /\.tab-view:not\(\.hidden\) > \.card,[\s\S]*?animation: none;[\s\S]*?transform: none;/);
  // Hidden backdrops can never cover/blur the screen.
  assert.match(css, /\.sheet-scrim\[hidden\][\s\S]*?display: none !important;/);
  // Sidebar/header surfaces are near-opaque, not translucent-frosted.
  assert.match(css, /\.app-header \{\s*background: color-mix\(in srgb, var\(--sun-paper\) 97%/);
});
