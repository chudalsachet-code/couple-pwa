'use strict';
// Desktop layout: every rule gated behind min-width so iPhone/mobile
// rendering cannot change. Static checks only (no browser in CI).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('desktop.css is linked last and precached, SW v142', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('./desktop.css') > html.indexOf('./themes.css'), 'desktop.css loads after themes.css');
  assert.match(read('sw.js'), /couple-pwa-v214/);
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
    assert.match(prelude, /^@media \((min-width: (900|1280)px|min-width: 700px\) and \(max-width: 899px)\)$/,
      `ungated top-level rule would hit mobile: ${prelude}`);
    let depth = 0;
    for (; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) { i++; break; }
    }
    blocks++;
  }
  assert.ok(blocks >= 2, 'desktop/tablet tiers only, nothing ungated');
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

test('desktop cards align internally: stretch, pinned footers, fixed columns', () => {
  const css = read('desktop.css');
  for (const needle of [
    /#view-home \.home-page \{[^}]*align-items: stretch/,
    /#view-expenses:not\(\.hidden\) \{[^}]*align-items: start/,
    /#view-pay:not\(\.hidden\) \{[^}]*align-items: start/,
    /\.hm-card, #view-pay \.card[\s\S]*?display: flex; flex-direction: column; height: 100%;/,
    /\.hm-more, \.account-actions[\s\S]*?margin-top: auto;/,
    /\.mini-row \{\s*display: grid; grid-template-columns: 42px minmax\(0, 1fr\) auto 18px;/,
    /\.mini-row:not\(:has\(\.expense-row-icon\)\)/,
    /\.mini-end \{[^}]*min-width: 86px; text-align: right;/,
    /font-variant-numeric: tabular-nums; white-space: nowrap;/,
    /\.hm-due-row \{[\s\S]*?grid-template-columns: 40px minmax\(0, 1fr\) auto;/,
    /\.hm-event \{\s*display: grid; grid-template-columns: 44px minmax\(0, 1fr\) auto;/,
    /\.pay-comp-top \{ display: flex; align-items: center;/,
    /\.pay-comp-amt \{ margin-left: auto;/,
    /\.shift-row \{\s*display: grid; grid-template-columns: minmax\(0, 1fr\) auto;/,
    /\.shop-row \{\s*display: grid; grid-template-columns: 44px minmax\(0, 1fr\) auto;/,
    /\.account-tiles strong \{ margin-top: auto;/,
    /#view-expenses \.add-option-main \{ margin-top: auto;/,
    /\.expense-field > input[\s\S]*?margin-top: auto; min-height: 50px;/,
    /\.wx-days \{ display: grid; grid-template-columns: repeat\(7, minmax\(0, 1fr\)\);/,
    /\.bot-picker \.bot-card \{\s*display: grid; grid-template-rows: minmax\(0, 1fr\) auto;/,
  ]) assert.match(css, needle, String(needle));
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /blur\(/,
    'alignment fix must not reintroduce blur');
});

test('desktop roster screenshot fixes: header, panel, sidebar, robot', () => {
  const css = read('desktop.css');
  for (const needle of [
    /\.cal-month-title \{\s*display: inline-flex; flex-direction: row; align-items: center;/,
    /\.cal-title-chev \{\s*display: inline-grid; place-items: center; width: 20px; height: 20px;/,
    /\.cal-nav-btn,\s*\n\s*#view-roster \.roster-calendar-main \.cal-menu-btn \{\s*width: 40px; min-width: 40px; height: 40px;/,
    /\.cal-segmented \{\s*height: 44px;/,
    /\.cal-jump input \{\s*height: 44px; min-height: 44px;/,
    /#view-roster \.roster-day-panel \{\s*top: 24px; overflow-x: hidden;/,
    /#view-roster \[data-slot="add"\] \.sheet-open \{\s*width: 100%; height: 52px;/,
    /\.roster-month-insights::before \{ display: none; \}/,
    /bottom-nav-6 > button\.nav-item \{[^}]*flex: 0 0 48px; height: 48px;/,
    /right: 24px !important; bottom: 18px !important; left: auto !important;/,
    /\.cal-day \.cal-dots \{\s*height: 6px; min-height: 6px;/,
  ]) assert.match(css, needle, String(needle));
});

test('desktop home screenshot fixes: header, hero, grid, sidebar', () => {
  const css = read('desktop.css');
  for (const needle of [
    /\.app-header \{[^}]*height: auto; padding: 26px var\(--desk-pad\) 12px;/,
    /\.app-header \.header-date \{[^}]*line-height: 1\.35;/,
    /\.app-header \.header-actions \{[^}]*margin-left: auto;/,
    /#view-home \.home-page \{[^}]*max-width: none; width: 100%;/,
    /#view-home \.hm-next7-card \{ grid-column: 1; \}/,
    /#view-home \.hm-actions \{[^}]*grid-column: 2;[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/,
    /#view-home \.hm-hero \{[^}]*padding: 22px 24px;/,
    /#view-home \.hm-hero::before, #view-home \.hm-hero::after \{ display: none; \}/,
    /#view-home \.hm-hero h1 \{ font-size: 34px;/,
    /#view-home \.hm-next \{ padding: 15px 18px 15px 22px; \}/,
    /#view-home \.hm-stat \{[^}]*min-height: 64px;/,
    /bottom-nav-6 > button\.nav-item \{[^}]*flex: 0 0 48px;[^}]*margin: 0;/,
  ]) assert.match(css, needle, String(needle));
});

test('v209 desktop scroll free, Alerts button normal, tablet separate', () => {
  const css = read('desktop.css');
  assert.match(css, /@media \(min-width: 900px\) \{[^]*?html, body \{\s*overflow-y: auto; overscroll-behavior: auto; touch-action: auto;/);
  assert.match(css, /#view-reminders > \.sheet-open \{\s*align-self: start; height: 56px;/);
  assert.match(css, /@media \(min-width: 700px\) and \(max-width: 899px\)/);
  assert.match(read('sw.js'), /couple-pwa-v214/);
});
