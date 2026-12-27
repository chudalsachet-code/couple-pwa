'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function onColorFromSource() {
  const ui = read('js/ui.js');
  const m = ui.match(/const onColor = (\([\s\S]*?\n  \});/);
  assert.ok(m, 'onColor helper present');
  return eval(m[1]);
}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function lum(c) {
  const v = c.map(x => x / 255).map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test('company colours: exact background, auto black/white text >=4.5:1', () => {
  const onColor = onColorFromSource();
  for (const c of ['#C81E1E', '#DC2626', '#2563EB', '#FFD60A', '#FFFFFF', '#000000',
    '#00FFFF', '#808080', '#16A34A', '#F6C453', '#7C3AED']) {
    const fg = onColor(c);
    assert.ok(fg === '#000000' || fg === '#FFFFFF');
    assert.ok(ratio(rgb(fg), rgb(c)) >= 4.5, `${fg} on ${c} = ${ratio(rgb(fg), rgb(c)).toFixed(2)}`);
  }
  assert.equal(onColor('#C81E1E'), '#FFFFFF'); // Rose Lodge red card, white name
  assert.equal(onColor('#FFD60A'), '#000000');
  assert.equal(onColor('not-a-colour'), '#FFFFFF');
  const ui = read('js/ui.js');
  assert.match(ui, /companyVars/);
  assert.match(read('js/home.js'), /hm-next\$\{next \? ' has-company'/);
  assert.match(read('js/home.js'), /companyVars\(companyColor\)/);
  assert.match(read('js/roster.js'), /legend-item"><i class="legend-dot"/); // exact-colour dot + ink name
  assert.match(read('js/roster.js'), /tag-pill company-pill/);
  assert.match(read('js/roster.js'), /company-chip company-pill/);
  assert.match(read('js/pay.js'), /pay-comp-name company-pill/);
  const css = read('themes.css');
  assert.match(css, /\.hm-next\.has-company \{[\s\S]*?background: var\(--hero-panel\) !important;/);
  assert.match(css, /\.hm-next-bar \{[\s\S]*?background: var\(--company/);
  assert.match(css, /\.hm-company-pill \{[\s\S]*?background: var\(--company\) !important; color: var\(--on-company\) !important;/);
  assert.match(read('js/home.js'), /hm-next-bar/);
  assert.match(read('js/home.js'), /company-pill hm-company-pill/);
  assert.doesNotMatch(css, /rgba\(255,255,255,\.74\)|rgba\(0,0,0,\.60\)/);
});

test('hero greeting: dark ink on light art, near-white on dark gradients', () => {
  const css = read('themes.css');
  assert.match(css, /--hero-ink:#2B1A17/); // Patro light
  assert.match(css, /--hero-ink:#173A44/); // Pearl Glass light
  assert.match(css, /--hero-bg: linear-gradient\(145deg, var\(--sun-card\), var\(--sun-recess\)\)/);
  assert.match(css, /\.expense-hero, \.money-hero[\s\S]*?background: var\(--hero-bg\) !important;/);
  assert.match(css, /\.hm-hero h1[^}]*color: var\(--hero-ink, #FFF6E8\)/s);
  // Patro light greeting on its lightest art stop is easily readable
  assert.ok(ratio(rgb('#2B1A17'), rgb('#FFF9F7')) >= 7);
  assert.ok(ratio(rgb('#173A44'), rgb('#FFFFFF')) >= 7);
});

test('Pearl Glass theme: picker entry, frosted metallic surfaces, smoked dark', () => {
  const ui = read('js/ui.js'), css = read('themes.css');
  assert.match(ui, /id: 'glass', name: 'Pearl Glass'/);
  assert.ok(ui.indexOf("'patro'") < ui.indexOf("'glass'"), 'Patro stays default/first');
  assert.match(css, /data-palette="glass"\] \{/);
  assert.match(css, /data-palette="glass"\]\[data-theme="dark"\] \{/);
  assert.match(css, /--glass-edge:linear-gradient\(135deg,#FFFFFF,#9FB6C0/);
  assert.match(css, /backdrop-filter:var\(--glass-blur\)/);
  assert.match(css, /data-palette="glass"\] \.btn-primary::after/);
  assert.match(css, /data-palette="glass"\] \.bottom-nav/);
  assert.match(css, /data-palette="glass"\] \.hm-hero/);
  assert.match(read('sw.js'), /couple-pwa-v196/);
});
