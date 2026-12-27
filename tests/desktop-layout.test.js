'use strict';
// Desktop layout: every rule gated behind min-width so iPhone/mobile
// rendering cannot change. Static checks only (no browser in CI).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('desktop.css is linked last and precached, SW v105', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('./desktop.css') > html.indexOf('./themes.css'), 'desktop.css loads after themes.css');
  assert.match(read('sw.js'), /couple-pwa-v105/);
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
