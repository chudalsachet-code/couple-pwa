'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('luxe theme is loaded last and precached with a bumped cache', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('luxe.css') > html.indexOf('ios.css'), 'luxe.css must load after ios.css');
  const sw = read('sw.js');
  assert.match(sw, /couple-pwa-v67/);
  assert.match(sw, /\.\/luxe\.css/);
  assert.ok(fs.existsSync(path.join(root, 'luxe.css')));
});

test('bills terminology: Regular bills vs Everyday spending, Money lent', () => {
  const js = read('js/expenses.js');
  for (const term of ['Regular bills', 'Everyday spending', 'Fixed amount', 'Varies each time', 'Money lent', 'Who owes whom', 'How often'])
    assert.ok(js.includes(term), `missing term: ${term}`);
  assert.doesNotMatch(js, />Cadence</);
  assert.match(read('index.html'), /<span>Bills<\/span>/);
});

test('loan section toggle flips both ways with aria-expanded', () => {
  const js = read('js/expenses.js');
  assert.match(js, /loan-toggle/);
  assert.match(js, /aria-expanded/);
  assert.match(js, /Hide/);
  assert.match(js, /Show/);
});

test('sheet dismiss: Escape, scrim, dialog semantics, scrollable sheet CSS', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /Escape/);
  assert.match(ui, /aria-modal/);
  assert.match(ui, /scrim\.addEventListener\('click'/);
  const css = read('luxe.css');
  assert.match(css, /\.form-sheet\.is-open[^}]*overflow-y:\s*auto/);
  assert.match(css, /touch-action:\s*pan-y/);
  assert.match(css, /overscroll-behavior:\s*contain/);
});

test('widget does not re-place while chat open or keyboard up', () => {
  const js = read('js/widget.js');
  assert.match(js, /visualViewport/);
  assert.match(js, /is-open|panel.*hidden|keyboard/i);
});

test('export panel is contained and undo button is a compact pill', () => {
  const css = read('luxe.css');
  assert.match(css, /\.hm-export\s*>\s*div[^}]*position:\s*absolute/);
  assert.match(css, /\.ai-undo-btn[^}]*min-height:\s*40px/);
  assert.match(read('js/home.js'), /hm-export/);
});

test('supabase temp files are gitignored', () => {
  assert.match(read('.gitignore'), /supabase\/\.temp\//);
});
