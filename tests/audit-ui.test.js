'use strict';
// Area 4 audit: UI/UX/forms/iOS across every screen.
// Static checks only (no browser in CI): cascade order, touch targets,
// 16px fields, keyboard/safe-area handling, contrast token pairs and
// form attributes in the templates.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const CSS = ['styles.css', 'pay.css', 'ai.css', 'ui-refresh.css',
  'theme.css', 'ios.css', 'mobile.css', 'sunlit.css', 'themes.css']; // roster-refresh/home merged into ui-refresh; luxe into ios
const allCss = () => CSS.map(read).join('\n');

test('audit: cascade order preserved, Patro default, robot picker one row at end of More', () => {
  const html = read('index.html');
  const order = CSS.map(f => html.indexOf(`./${f}`));
  assert.ok(order.every(i => i > -1), 'every stylesheet linked');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'themes.css loads last');
  assert.ok(/data-theme-name>Teal · Liquid Glass/.test(html)
    && /patro:\['crimson','claymorphism'\]/.test(read('js/ui.js')),
  'Phase 1 defaults to Teal + Liquid Glass; legacy Patro maps to Crimson + Clay');
  // One systematic row of 4 robots (sunlit.css, after mobile.css) ...
  assert.match(read('sunlit.css'), /\.bot-picker \{\s*display: grid;\s*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
  // ... at the very end of the More menu, after Log out.
  assert.ok(html.indexOf('bot-settings') > html.indexOf('id="logout-btn"'));
  assert.ok(html.indexOf('data-bot-picker') > html.indexOf('id="logout-btn"'));
});

test('audit: viewport locks pinch zoom per Sachet, covers safe areas, heights use dvh not vh', () => {
  const html = read('index.html');
  assert.match(html, /name="viewport"[^>]*viewport-fit=cover/);
  assert.match(html, /maximum-scale=1\.0, user-scalable=no/, 'pinch zoom removed per Sachet');
  assert.doesNotMatch(allCss(), /(?<![a-z])100vh/, 'no 100vh (iOS toolbar jump); use 100dvh');
  assert.match(allCss(), /100dvh/);
  assert.match(allCss(), /env\(safe-area-inset-bottom/);
  assert.match(allCss(), /env\(safe-area-inset-top/);
});

test('audit: 16px fields, 44px targets, focus, validation, reduced motion (final layer)', () => {
  const th = read('themes.css');
  const layer = th.slice(th.indexOf('Area 4 audit layer'));
  assert.ok(layer.length > 500, 'audit layer present at end of themes.css');
  assert.match(layer, /input:not\(\[type="checkbox"\]\).*select, textarea \{ font-size: 16px; \}/s,
    'iOS never auto-zooms on focus');
  assert.match(layer, /button, summary \{ min-height: 44px; \}/);
  assert.match(layer, /\.color-swatch \{ width: 44px; height: 44px; \}/);
  assert.match(layer, /:focus-visible \{ outline: 3px solid var\(--sun-terra\)/);
  assert.match(layer, /input:user-invalid/, 'inline validation only after interaction');
  assert.doesNotMatch(layer, /(?<!user-):invalid/, 'never paint a fresh form red');
  assert.match(layer, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*animation-duration: \.01ms !important/);
  assert.match(layer, /-webkit-text-size-adjust: 100%/);
  assert.match(layer, /touch-action: manipulation/);
});

test('audit: sheets ride above the iOS keyboard; toast above confirm; safe-area sides', () => {
  const th = read('themes.css');
  const layer = th.slice(th.indexOf('Area 4 audit layer'));
  // app.js publishes these from visualViewport; sheets must consume them.
  assert.match(read('js/app.js'), /--ai-keyboard-inset/);
  assert.match(layer, /\.form-sheet\.is-open, \.edit-shift-form \{\s*bottom: var\(--ai-keyboard-inset, 0px\);/);
  assert.match(layer, /max-height: min\(86dvh, 760px, calc\(var\(--ai-visual-height, 100dvh\) - 12px\)\)/);
  assert.match(layer, /\.ui-sheet-backdrop[^{]*\{[^}]*padding-bottom: calc\(10px \+ var\(--ai-keyboard-inset/);
  assert.match(layer, /\.app-toast \{\s*z-index: 12001;/, 'toast above confirm sheet (12000)');
  assert.match(layer, /padding-left: max\(18px, env\(safe-area-inset-left, 0px\)\) !important/);
  assert.match(layer, /\.sync-pill \{ max-width: 38vw; overflow: hidden; text-overflow: ellipsis; \}/);
  assert.match(layer, /\.expense-form-grid \{ grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\); \}/,
    '320px: form columns shrink instead of overflowing');
});

// WCAG contrast for the pairs the older test did not cover, from tokens.
function lum(hex) {
  const c = [0, 2, 4].map(i => parseInt(hex.slice(1 + i, 3 + i), 16) / 255)
    .map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function tokens(css, selectorRe) {
  const m = css.match(selectorRe);
  assert.ok(m, `selector not found ${selectorRe}`);
  const out = {};
  for (const [, k, v] of m[1].matchAll(/--sun-([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g)) out[k] = v;
  const fill = m[1].match(/--accent-fill:\s*(?:linear-gradient\([^,]+,\s*)?(#[0-9A-Fa-f]{6})/);
  if (fill) out['accent-start'] = fill[1];
  return out;
}

test('audit: contrast — placeholder, accent text and white-on-accent in every palette', () => {
  const sun = read('sunlit.css'), th = read('themes.css');
  const blocks = [
    ['sunlit light', tokens(sun, /:root \{([\s\S]*?)\n\}/)],
    ['sunlit dark', tokens(sun, /:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/)]
  ];
  for (const id of ['terracotta', 'midnight', 'coastal', 'botanical', 'scrapbook', 'alpine', 'kyoto', 'ios', 'patro']) {
    blocks.push([`${id} light`, tokens(th, new RegExp(`:root\\[data-palette="${id}"\\](?:, :root\\[data-palette="${id}"\\]\\[data-theme="dark"\\])? \\{([\\s\\S]*?)\\n\\}`))]);
    if (id !== 'midnight')
      blocks.push([`${id} dark`, tokens(th, new RegExp(`data-palette="${id}"\\]\\[data-theme="dark"\\] \\{([\\s\\S]*?)\\n\\}`))]);
  }
  for (const [name, t] of blocks) {
    // Placeholder + muted text sit on the recessed field colour.
    assert.ok(ratio(t['ink-2'], t.recess) >= 4.5, `${name} placeholder ink-2/recess ${ratio(t['ink-2'], t.recess).toFixed(2)}`);
    assert.ok(ratio(t.ink, t.recess) >= 4.5, `${name} field text ink/recess ${ratio(t.ink, t.recess).toFixed(2)}`);
    assert.ok(ratio(t.ink, t.paper) >= 4.5, `${name} ink/paper ${ratio(t.ink, t.paper).toFixed(2)}`);
    // Accent small text (links, ghost buttons, amounts, active nav) uses
    // the contrast-corrected --sun-terra-text; bright --sun-terra is fill/dot only.
    assert.ok(ratio(t['terra-text'], t.card) >= 4.5, `${name} accent text terra-text/card ${ratio(t['terra-text'], t.card).toFixed(2)}`);
    // White label on the lightest stop of the primary-button gradient.
    if (t['accent-start'])
      assert.ok(ratio('#FFFFFF', t['accent-start']) >= 4.5,
        `${name} white/accent-start ${ratio('#FFFFFF', t['accent-start']).toFixed(2)}`);
  }
  // Patro active-nav label on its soft pill uses the text variant.
  assert.match(th, /data-palette="patro"\] \.bottom-nav \[aria-current="page"\] \{\s*background:var\(--patro-soft\); color:var\(--sun-terra-text\);/);
});

test('audit: form attributes across screens (keyboard, autofill, labels)', () => {
  const html = read('index.html');
  // Auth
  assert.match(html, /id="login-email"[^>]*inputmode="email"[^>]*autocomplete="username"[^>]*enterkeyhint="next"/);
  assert.match(html, /id="login-password"[^>]*autocomplete="current-password"[^>]*enterkeyhint="go"/);
  assert.match(html, /id="signup-email"[^>]*inputmode="email"[^>]*autocapitalize="off"/);
  assert.match(html, /id="signup-invite-code"[^>]*autocomplete="off"[^>]*spellcheck="false"/);
  assert.match(html, /data-theme-toggle aria-label="Dark mode"/);
  // Bills / settle / loans
  const exp = read('js/expenses.js');
  assert.match(exp, /data-covered=[^>]*inputmode="decimal"|inputmode="decimal" enterkeyhint="done" value="\$\{Number\(bill\.covered_amount/);
  assert.match(exp, /id="expense-description"[^>]*autocomplete="off"[^>]*enterkeyhint="next"/);
  assert.match(exp, /id="expense-amount"[^>]*inputmode="decimal" enterkeyhint="next"/);
  assert.match(exp, /id="loan-borrower"[^>]*autocapitalize="words" enterkeyhint="next"/);
  assert.match(exp, /<button type="button" class="btn-ghost" id="expense-retry">/);
  // Pay rates are labelled per company, decimal keyboard
  const pay = read('js/pay.js');
  for (const label of ['Weekday', 'Weekend', 'Holiday'])
    assert.match(pay, new RegExp(`aria-label="${label} hourly rate for`));
  assert.match(pay, /class="pay-frequency" aria-label="Pay cycle for/);
  // Shop / Alerts / AI chat / household chat
  assert.match(read('js/shopping.js'), /id="shop-input"[^>]*enterkeyhint="done" aria-label="Add a shopping item"/);
  assert.match(read('js/reminders.js'), /name="title"[^>]*enterkeyhint="next"/);
  assert.match(read('js/reminders.js'), /<button type="button" class="btn-ghost" id="reminder-retry">/);
  const ai = read('js/ai.js');
  assert.match(ai, /id="ai-prompt-input"[^>]*enterkeyhint="send"/);
  assert.match(ai, /id="household-chat-input"[^>]*enterkeyhint="send"/);
  // Roster add/edit + search fields
  const roster = read('js/roster.js');
  assert.match(roster, /id="shift-company"[^>]*autocomplete="off"[^>]*enterkeyhint="next"/);
  assert.match(roster, /class="edit-company"[^>]*aria-label="Company or label"/);
  assert.match(roster, /class="color-swatch[^>]*aria-label="\$\{c\.name\}"/);
  assert.match(roster, /id="weather-toggle"[^>]*aria-pressed="false" aria-label="Calendar weather"/);
  assert.match(read('js/home.js'), /data-filter="search" autocomplete="off" enterkeyhint="search"/);
  assert.match(read('js/history.js'), /class="hx-search" autocomplete="off" enterkeyhint="search"/);
  assert.match(read('js/admin.js'), /data-search autocomplete="off" enterkeyhint="search"/);
  // Account: tel keyboard, password rules, delete confirmation
  const account = read('js/account.js');
  assert.match(account, /inputmode="tel"[^']*autocomplete="tel"/);
  assert.match(account, /autocomplete="new-password" minlength="12" enterkeyhint="done" required/);
  assert.match(account, /id="delete-confirm"[^>]*autocapitalize="characters"[^>]*enterkeyhint="done" required/);
});

test('audit: every template button declares its type; submits disable while saving', () => {
  const files = ['index.html', ...fs.readdirSync(path.join(root, 'js'))
    .filter(f => f.endsWith('.js')).map(f => `js/${f}`)];
  for (const f of files) {
    for (const m of read(f).matchAll(/<button\b([^>]*)>/g))
      assert.match(m[1], /\btype=/, `${f}: <button${m[1].slice(0, 60)}> has no type (defaults to submit in a form)`);
  }
  // Double-submit guards already in place on the main forms.
  assert.match(read('js/expenses.js'), /btn\.disabled=true; btn\.classList\.add\('is-confirming'\); btn\.textContent='Saving…'/);
  assert.match(read('js/shopping.js'), /button\.disabled = true/);
  assert.match(read('js/ai.js'), /state\.busy \? 'disabled' : ''\}>Send/);
  assert.match(read('js/account.js'), /button\.disabled = true; button\.textContent = 'Please wait…'/);
});
