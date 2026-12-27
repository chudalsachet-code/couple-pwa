'use strict';
// Bills "Add transaction" chooser: pick Installment / Regular bill /
// One-time first, then that type's form opens (back arrow returns).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const exp = read('js/expenses.js');
const themesAll = read('themes.css');
const themes = themesAll.slice(themesAll.indexOf('Add transaction chooser'));
const desktop = read('desktop.css');

test('chooser: prominent Add transaction entry + 3 large option cards', () => {
  assert.match(exp, /button:'\+ Add transaction'/, 'sheet trigger renamed');
  assert.match(exp, /title:editing\?'Edit':'Add transaction'/);
  assert.match(exp, /id="expense-chooser"[^>]*aria-label="What are you adding\?"/);
  for (const [kind, name, desc] of [
    ['installment', 'Installment', 'Split payments, next payment tracked'],
    ['regular', 'Regular bill', 'Rent, SIM, repeats'],
    ['everyday', 'One-time', 'Groceries, today'],
  ]) {
    assert.match(exp, new RegExp(`data-choose-kind="${kind}"`), kind);
    assert.ok(exp.includes(`<strong>${name}</strong><small>${desc}</small>`), `${name} + one-line desc`);
  }
  assert.match(exp, /add-option-chev/, 'chevron on options');
  assert.match(exp, /UIIcons\?\.\w+\?\.\(24\)/, 'option icons');
  // 64px+ targets, theme tokens only (contrast in every theme).
  assert.match(themes, /\.add-option \{[^}]*min-height:72px;/s);
  assert.match(themes, /\.add-option \{[^}]*background:var\(--sun-card\); color:var\(--sun-ink\);/s);
  assert.match(themes, /\.add-option-main small \{[^}]*color:var\(--sun-ink-2\);/s);
  assert.match(themes, /\.add-option-icon \{[^}]*background:var\(--sun-terra-fill\); color:var\(--on-accent\);/s);
  assert.match(themes, /#view-expenses \.sheet-open \{ min-height:56px;/, 'prominent entry button');
});

test('chooser flow: option preselects type, back returns, section + routes through', () => {
  assert.match(exp, /chooserEl\.querySelectorAll\('\[data-choose-kind\]'\)/);
  assert.match(exp, /radio\.checked = true; applyKind\(kind\)/, 'type preselected');
  assert.match(exp, /animateStep\('form', backBtn\)/);
  assert.match(exp, /backBtn\.addEventListener\('click', \(\) =>\s*animateStep\('chooser'/, 'back arrow returns to chooser');
  assert.match(exp, /aria-label', 'Back to choices'/);
  assert.match(exp, /KIND_TITLES = \{ installment: 'Add installment', regular: 'Add regular bill', everyday: 'Add one-time' \}/);
  for (const [id, kind] of [['recurring-add-toggle', 'regular'], ['installment-add-toggle', 'installment'], ['everyday-add-toggle', 'everyday']]) {
    assert.match(exp, new RegExp(`#${id}',root\\)\\?\\.addEventListener\\('click',\\(\\)=>openChooser\\('${kind}'\\)\\)`), `${id} routes through chooser`);
  }
  assert.match(exp, /is-suggested/, 'section type pre-highlighted');
  // Trigger + Home quick-add start at the chooser.
  assert.match(exp, /\[data-sheet-open="expense"\][\s\S]{0,200}addStep = 'chooser'/);
  assert.match(exp, /openAdd:\(\)=>\{[^}]*addStep='chooser'; viaChooser=true/, 'home quick-add routes to chooser');
  // Type switcher hidden when reached via chooser.
  assert.match(exp, /type-picker',root\)\.hidden = editingNow \|\| viaChooser/);
});

test('edit flows open the form directly, no chooser or back arrow', () => {
  assert.match(exp, /const onChooser = !editingNow && addStep === 'chooser'/);
  assert.match(exp, /backBtn\.hidden = editingNow \|\| onChooser \|\| !viaChooser/);
  const edits = exp.match(/addStep='form'; viaChooser=false;/g) || [];
  assert.ok(edits.length >= 2, 'both edit handlers go straight to form');
});

test('transition: 220ms slide/fade + height, reduced-motion off, no keyboard', () => {
  assert.match(themes, /\.step-enter-right \{ animation:add-step-in-right \.22s ease; \}/);
  assert.match(themes, /@keyframes add-step-in-right \{ from \{ opacity:0; transform:translateX\(24px\); \} \}/);
  assert.match(themes, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.step-enter-right, \.step-enter-left \{ animation:none !important; \}/);
  assert.match(exp, /prefers-reduced-motion: reduce/);
  assert.match(exp, /card\.style\.transition = 'height \.22s ease'/, 'sheet height animates, no jump');
  assert.doesNotMatch(exp, /autofocus/);
  // Tap-outside / Escape still come from the shared sheet.
  assert.match(read('js/ui.js'), /scrim\.addEventListener\('click', close\)/);
});

test('desktop: chooser is a centred modal row, gated, no large blur', () => {
  const at = desktop.indexOf('.add-chooser');
  assert.ok(at > desktop.indexOf('@media (min-width: 900px)'), 'desktop chooser rules gated >=900px');
  assert.match(desktop, /#view-expenses \.add-chooser \{ grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(desktop.slice(at, at + 600), /backdrop-filter|blur\(/, 'crisp fix preserved');
  assert.match(read('sw.js'), /couple-pwa-v107/);
});
