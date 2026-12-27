'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const NAMES = ['Patro Crimson', 'Porch Light', 'Pearl Glass', 'Sunlit Kitchen', 'Terracotta Courtyard', 'Midnight OLED Quiet', 'Coastal Linen',
  'Botanical Conservatory', 'Tactile Scrapbook', 'Alpine Dusk', 'Kyoto Tea Room', 'iOS Native Glass'];
const IDS = ['patro', 'porch', 'glass', 'sunlit', 'terracotta', 'midnight', 'coastal', 'botanical', 'scrapbook', 'alpine', 'kyoto', 'ios'];

test('themes: 12 choices, Patro first/default, row above Dark mode, picker sheet, persistence', () => {
  const ui = read('js/ui.js'), html = read('index.html'), css = read('themes.css');
  for (const n of NAMES) assert.ok(ui.includes(n), `missing theme ${n}`);
  for (const id of IDS.filter(i => i !== 'sunlit')) assert.ok(css.includes(`data-palette="${id}"`), `missing palette css ${id}`);
  // Theme row sits just above the Dark mode switch in the More menu
  assert.ok(html.indexOf('data-open-themes') > -1);
  assert.ok(html.indexOf('data-open-themes') < html.indexOf('data-theme-toggle'));
  assert.match(html, /data-theme-name>Patro Crimson/);
  assert.match(ui, /couple_pwa_palette_v2/);
  assert.ok(ui.indexOf("'patro'") < ui.indexOf("'sunlit'"), 'patro first in picker');
  // themes.css loads after sunlit.css; in SW shell; current cache
  assert.ok(html.indexOf('themes.css') > html.indexOf('sunlit.css'));
  const sw = read('sw.js');
  assert.match(sw, /couple-pwa-v147/);
  assert.match(sw, /'\.\/themes\.css'/);
  // persistence + instant apply + sheet dismiss
  assert.match(ui, /couple_pwa_palette/);
  assert.match(ui, /localStorage\.setItem\(PALETTE_KEY, id\)/);
  assert.match(ui, /root\.dataset\.palette = t\.id/);
  assert.match(ui, /theme-sheet-backdrop/);
  assert.match(ui, /data-palette-pick/);
  assert.match(ui, /e\.key === 'Escape'/);
  assert.match(ui, /setTimeout\(done, 350\)/);
  // Midnight is dark in both modes; iOS glass frosts bars; scrapbook stickers tilt
  assert.match(css, /data-palette="midnight"\], :root\[data-palette="midnight"\]\[data-theme="dark"\]/);
  assert.match(css, /--sun-paper:#000000/);
  assert.match(css, /backdrop-filter: blur\(18px\)/);
  assert.match(css, /rotate\(-2deg\)/);
});

// WCAG contrast from the actual token values in sunlit.css + themes.css,
// resolved with the real cascade: sunlit light -> sunlit dark -> palette
// light -> palette dark (Midnight is dark in both modes).
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function lum(c) {
  const v = c.map(x => x / 255).map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, p, b) => a.map((v, i) => v * p / 100 + b[i] * (100 - p) / 100); // color-mix(in srgb, a p%, b)
function decls(css, selectorRe) {
  const m = css.match(selectorRe);
  assert.ok(m, `selector not found ${selectorRe}`);
  const out = {};
  for (const [, k, v] of m[1].matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) out[k] = v.trim();
  return out;
}
function themeTokens(sun, th) {
  const themes = {};
  for (const mode of ['light', 'dark']) {
    let base = decls(sun, /:root \{([\s\S]*?)\n\}/);
    if (mode === 'dark') base = { ...base, ...decls(sun, /:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/) };
    themes[`sunlit ${mode}`] = base;
    for (const id of IDS.filter(i => i !== 'sunlit')) {
      let t = { ...base, ...decls(th, new RegExp(`:root\\[data-palette="${id}"\\](?:, :root\\[data-palette="${id}"\\]\\[data-theme="dark"\\])? \\{([\\s\\S]*?)\\n\\}`)) };
      if (mode === 'dark' && id !== 'midnight')
        t = { ...t, ...decls(th, new RegExp(`data-palette="${id}"\\]\\[data-theme="dark"\\] \\{([\\s\\S]*?)\\n\\}`)) };
      themes[`${id} ${mode}`] = t;
    }
  }
  return themes;
}

test('themes: every text pair >=4.5:1 in all 12 palettes, light and dark', () => {
  const sun = read('sunlit.css'), th = read('themes.css');
  const resolve = (t, v, d = 0) => {
    const m = String(v).trim().match(/^var\((--[a-z0-9-]+)\)$/);
    return m && d < 8 ? resolve(t, t[m[1]], d + 1) : String(v).trim();
  };
  const C = (t, name) => rgb(resolve(t, t[name]));
  const stops = (t, name) => [...resolve(t, t[name]).matchAll(/#[0-9A-Fa-f]{6}/g)].map(m => rgb(m[0]));
  let checked = 0;
  const pair = (theme, label, fg, bg, min = 4.5) => {
    checked++;
    assert.ok(ratio(fg, bg) >= min, `${theme} ${label} ${ratio(fg, bg).toFixed(2)} < ${min}`);
  };
  for (const [name, t] of Object.entries(themeTokens(sun, th))) {
    const dark = name.endsWith('dark') || name.startsWith('midnight');
    const card = C(t, '--sun-card'), recess = C(t, '--sun-recess');
    const surfaces = [['paper', C(t, '--sun-paper')], ['card', card],
      ['recess', recess], ['recess-2', C(t, '--sun-recess-2')]];
    // ink, muted/legend/nav-inactive/placeholder, accent-as-text/link,
    // sage/mustard/night text, danger, warn — on every surface
    for (const [sn, s] of surfaces) {
      pair(name, `ink/${sn}`, C(t, '--sun-ink'), s);
      pair(name, `ink-2/${sn}`, C(t, '--sun-ink-2'), s);
      pair(name, `terra-text/${sn}`, C(t, '--sun-terra-text'), s);
      pair(name, `sage-text/${sn}`, C(t, '--sun-sage-text'), s);
      pair(name, `mustard-text/${sn}`, C(t, '--sun-mustard-text'), s);
      pair(name, `night-text/${sn}`, C(t, '--sun-night-text'), s);
      pair(name, `danger/${sn}`, C(t, '--danger'), s);
      pair(name, `warn/${sn}`, C(t, '--warn'), s);
    }
    assert.ok(ratio(C(t, '--sun-ink'), card) >= 7, `${name} ink/card below 7`);
    pair(name, 'placeholder ink-2/recess', C(t, '--sun-ink-2'), recess);
    pair(name, 'nav active terra-text/card', C(t, '--sun-terra-text'), card);
    pair(name, 'chip unselected ink-2/card', C(t, '--sun-ink-2'), card);
    pair(name, 'chip selected #fff/terra-fill', rgb('#FFFFFF'), C(t, '--sun-terra-fill'));
    pair(name, 'chip tint terra-text/terra14%card', C(t, '--sun-terra-text'), mix(C(t, '--sun-terra'), 14, card));
    pair(name, 'company-chip active terra-text/accent10%card', C(t, '--sun-terra-text'), mix(C(t, '--sun-terra-text'), 10, card));
    pair(name, 'badge mustard-text/mustard22%card', C(t, '--sun-mustard-text'), mix(C(t, '--sun-mustard'), 22, card));
    pair(name, 'badge paid sage-text/sage20%card', C(t, '--sun-sage-text'), mix(C(t, '--sun-sage'), 20, card));
    pair(name, 'sync sage-text/sage18%card', C(t, '--sun-sage-text'), mix(C(t, '--sun-sage'), 18, card));
    pair(name, 'sync busy mustard-text/mustard24%card', C(t, '--sun-mustard-text'), mix(C(t, '--sun-mustard'), 24, card));
    pair(name, 'sync error night-text/night16%card', C(t, '--sun-night-text'), mix(C(t, '--sun-night'), 16, card));
    pair(name, 'holiday warn/warn10%card', C(t, '--warn'), mix(C(t, '--warn'), 10, card));
    pair(name, 'danger tint danger/danger10%card', C(t, '--danger'), mix(C(t, '--danger'), 10, card));
    pair(name, 'success tint sage-text/sage13%card', C(t, '--sun-sage-text'), mix(C(t, '--sun-sage-text'), 13, card));
    for (const s of stops(t, '--accent-fill')) {
      pair(name, 'button/hero #FFF6E8/accent-fill stop', rgb('#FFF6E8'), s);
    }
    // Hero amount/headline (ink), kicker/label and sub text (ink-2) vs
    // every hero gradient stop: hero bg is card->recess in every theme
    // (Pearl Glass light frosted / Patro blush included), so these are
    // the exact pairs the Bills $ total and THIS MONTH label render in.
    for (const [sn, s] of [['hero card stop', card], ['hero recess stop', recess]]) {
      pair(name, `hero amount ink/${sn}`, C(t, '--sun-ink'), s);
      pair(name, `hero kicker ink-2/${sn}`, C(t, '--sun-ink-2'), s);
      pair(name, `hero sub ink-2/${sn}`, C(t, '--sun-ink-2'), s);
      pair(name, `hero accent amount terra-text/${sn}`, C(t, '--sun-terra-text'), s);
    }
    if (t['--hero-ink']) pair(name, 'hero ink/card', C(t, '--hero-ink'), card);
    pair(name, 'button #fff/danger-fill', rgb('#FFFFFF'), C(t, '--danger-fill'));
    pair(name, 'button #fff/warn-fill', rgb('#FFFFFF'), C(t, '--warn-fill'));
    pair(name, 'button #fff/success-fill', rgb('#FFFFFF'), C(t, '--success-fill'));
    pair(name, 'toast', dark ? C(t, '--sun-ink') : C(t, '--sun-paper'),
      dark ? C(t, '--sun-recess-2') : C(t, '--sun-ink'));
    if (name === 'patro light')
      pair(name, 'patro badge terra-text/patro-soft', C(t, '--sun-terra-text'), C(t, '--patro-soft'));
    if (name === 'patro dark')
      pair(name, 'patro badge terra-text/terra16%card', C(t, '--sun-terra-text'), mix(rgb('#FF5A52'), 16, card));
    if (name.startsWith('scrapbook'))
      pair(name, 'scrapbook badge #3A2A05/mustard-soft', rgb('#3A2A05'), C(t, '--sun-mustard-soft'));
  }
  // Company/member colours are EXACT: pill background is the stored hex,
  // text is black or white by luminance (js/ui.js onColor). The better of
  // black/white is always >=4.58:1, for presets and extremes alike.
  const company = ['#2563eb', '#db2777', '#16a34a', '#7c3aed', '#ea580c', '#0d9488',
    '#d97706', '#dc2626', '#92400e', '#FFD60A', '#FFFFFF', '#000000', '#00FFFF',
    '#808080', '#C81E1E', '#F6C453'];
  for (const c of company) {
    const best = Math.max(ratio(rgb('#000000'), rgb(c)), ratio(rgb('#FFFFFF'), rgb(c)));
    pair('all', `company exact bg ${c} auto text`, ratio(rgb('#000000'), rgb(c)) >= ratio(rgb('#FFFFFF'), rgb(c)) ? rgb('#000000') : rgb('#FFFFFF'), rgb(c));
  }
  assert.ok(checked > 1000, `only ${checked} contrast pairs checked`);
  // The rules that spend these tokens must use the text/fill variants.
  assert.match(th, /input::placeholder[^{]*\{ color: var\(--sun-ink-2\); opacity: 1; \}/);
  assert.match(th, /input, select, textarea \{ color: var\(--sun-ink\)/);
  assert.match(th, /\.company-pill \{[^}]*background: var\(--company\) !important; color: var\(--on-company\) !important;/s);
  assert.doesNotMatch(th, /rgba\(255,255,255,\.74\)|rgba\(0,0,0,\.60\)/);
  assert.match(th, /\.hm-hero h1[^}]*color: var\(--hero-ink, #FFF6E8\)/s);
  assert.match(th, /data-palette="glass"\] \.card/);
  assert.match(th, /backdrop-filter:var\(--glass-blur\)/);
  assert.match(th, /\.cat-chip\.is-selected[^}]*background: var\(--sun-terra-fill\)/);
  assert.match(sun, /--accent: var\(--sun-terra-text\);/);
  assert.match(sun, /--luxe-gold: var\(--sun-mustard-text\);/);
  assert.doesNotMatch(sun + th, /#7A5A10/);
  assert.doesNotMatch(sun + th, /(^|[^-])color: var\(--sun-(terra|sage|mustard|night)\);/m);
});

test('loans: edit mode updates existing row, validation, delete with confirm', () => {
  const db = read('js/db.js'), exp = read('js/expenses.js');
  assert.match(db, /async updateLoan\(loan, item = \{\}\)/);
  assert.match(db, /from\('household_loans'\)\s*\n?\s*\.update\(patch\)\.eq\('id', loanId\)/);
  assert.match(db, /patch\.amount < repaid/);
  assert.match(db, /already repaid/);
  assert.match(db, /async deleteLoan\(loan\)/);
  assert.match(exp, /data-edit-loan=/);
  assert.match(exp, /data-delete-loan=/);
  assert.match(exp, /editingLoanId/);
  assert.match(exp, /window\.DB\.updateLoan\(existing,fields\)/);
  assert.match(exp, /window\.UI\.confirm\(`Delete the loan to/);
  assert.match(exp, /repaid \$\{money\(editingLoan\.repaid_amount/);
});

// Porch Light's hero is a sky that changes with the time of day: check both
// hero inks against every sky stop, not only card/recess.
test('themes: Porch Light text stays readable on every time-of-day sky', () => {
  const th = read('themes.css');
  let skies = 0;
  for (const dark of [false, true]) {
    const mode = dark ? '\\[data-theme="dark"\\]' : '';
    const tokens = decls(th, new RegExp(`:root\\[data-palette="porch"\\]${mode} \\{([\\s\\S]*?)\\n\\}`));
    for (const part of ['morning', 'day', 'evening', 'night']) {
      const block = th.match(new RegExp(`:root\\[data-palette="porch"\\]${mode}\\.sun-${part} \\{([\\s\\S]*?)\\n\\}`));
      assert.ok(block, `missing ${part} sky`);
      const stops = block[1].match(/linear-gradient\(168deg,([^)]+)\)/)[1].match(/#[0-9A-F]{6}/g);
      for (const stop of stops) for (const ink of ['--hero-ink', '--hero-ink-2']) {
        assert.ok(ratio(rgb(tokens[ink]), rgb(stop)) >= 4.5, `${dark ? 'dark' : 'light'} ${part} ${ink} on ${stop}`);
      }
      skies += 1;
    }
  }
  assert.equal(skies, 8);
});
