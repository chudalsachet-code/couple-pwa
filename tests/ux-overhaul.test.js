'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('mobile theme is loaded last and precached with a bumped cache', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('mobile.css') > html.indexOf('luxe.css'), 'mobile.css must load after luxe.css');
  const sw = read('sw.js');
  assert.match(sw, /couple-pwa-v92/);
  assert.match(sw, /\.\/mobile\.css/);
  assert.ok(fs.existsSync(path.join(root, 'mobile.css')));
});

test('bills terminology: Regular bills vs Everyday spending, Money lent', () => {
  const js = read('js/expenses.js');
  for (const term of ['Regular bills', 'Everyday', 'Fixed', 'Varies', 'Money lent', 'Repeats'])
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

test('widget is static so chat/keyboard can never move it', () => {
  const js = read('js/widget.js');
  assert.match(js, /place: applyPos/);
  assert.match(js, /DRAGGABLE = \{ classic: 'bar', violet: 'any', mint: 'any', sunny: 'right' \}/); // Pearl bar, Bubbles/Nova any, Onyx right
});

test('exports live in the header menu with fixed slots; undo button is a compact pill', () => {
  assert.match(read('index.html'), /data-transfer="backup"/);
  assert.match(read('ios.css'), /\.transfer-item \{[^}]*height:48px[^}]*overflow:hidden/);
  assert.match(read('luxe.css'), /\.ai-undo-btn[^}]*min-height:\s*40px/);
});

test('supabase temp files are gitignored', () => {
  assert.match(read('.gitignore'), /supabase\/\.temp\//);
});
