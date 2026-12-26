'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const NAMES = ['Patro Crimson', 'Sunlit Kitchen', 'Terracotta Courtyard', 'Midnight OLED Quiet', 'Coastal Linen',
  'Botanical Conservatory', 'Tactile Scrapbook', 'Alpine Dusk', 'Kyoto Tea Room', 'iOS Native Glass'];
const IDS = ['patro', 'sunlit', 'terracotta', 'midnight', 'coastal', 'botanical', 'scrapbook', 'alpine', 'kyoto', 'ios'];

test('themes: 10 choices, Patro first/default, row above Dark mode, picker sheet, persistence', () => {
  const ui = read('js/ui.js'), html = read('index.html'), css = read('themes.css');
  for (const n of NAMES) assert.ok(ui.includes(n), `missing theme ${n}`);
  for (const id of IDS.filter(i => i !== 'sunlit')) assert.ok(css.includes(`data-palette="${id}"`), `missing palette css ${id}`);
  // Theme row sits just above the Dark mode switch in the More menu
  assert.ok(html.indexOf('data-open-themes') > -1);
  assert.ok(html.indexOf('data-open-themes') < html.indexOf('data-theme-toggle'));
  assert.match(html, /data-theme-name>Patro Crimson/);
  assert.match(ui, /couple_pwa_palette_v2/);
  assert.ok(ui.indexOf("'patro'") < ui.indexOf("'sunlit'"), 'patro first in picker');
  // themes.css loads after sunlit.css; in SW shell; cache v97
  assert.ok(html.indexOf('themes.css') > html.indexOf('sunlit.css'));
  const sw = read('sw.js');
  assert.match(sw, /couple-pwa-v97/);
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

// WCAG contrast from the actual token values in sunlit.css + themes.css.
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
  return out;
}

test('themes: ink + muted readable on card in every palette, light and dark', () => {
  const sun = read('sunlit.css'), th = read('themes.css');
  const blocks = [
    ['sunlit light', tokens(sun, /:root \{([\s\S]*?)\n\}/)],
    ['sunlit dark', tokens(sun, /:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/)]
  ];
  for (const id of IDS.filter(i => i !== 'sunlit')) {
    blocks.push([`${id} light`, tokens(th, new RegExp(`data-palette="${id}"\\][^{]*\\{([\\s\\S]*?)\\n\\}`))]);
    if (id !== 'midnight')
      blocks.push([`${id} dark`, tokens(th, new RegExp(`data-palette="${id}"\\]\\[data-theme="dark"\\] \\{([\\s\\S]*?)\\n\\}`))]);
  }
  for (const [name, t] of blocks) {
    assert.ok(ratio(t.ink, t.card) >= 7, `${name} ink/card ${ratio(t.ink, t.card).toFixed(2)}`);
    assert.ok(ratio(t['ink-2'], t.card) >= 4.5, `${name} ink-2/card ${ratio(t['ink-2'], t.card).toFixed(2)}`);
    assert.ok(ratio('#FFFFFF', t['terra-deep']) >= 4.5, `${name} white/accent ${ratio('#FFFFFF', t['terra-deep']).toFixed(2)}`);
  }
  // visibility fixes present
  assert.match(th, /input::placeholder[^{]*\{ color: var\(--sun-ink-2\); opacity: 1; \}/);
  assert.match(th, /input, select, textarea \{ color: var\(--sun-ink\)/);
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
