const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('food photo: non-images are rejected and large photos are shrunk, not refused', () => {
  const food = read('js/food.js');
  assert.doesNotMatch(food, /!window\.AIGuard\.checkImage/);
  assert.match(food, /return status\('That file is not a photo\.'\)/);
  assert.match(food, /await shrinkPhoto\(file\)/);
});

test('food photo: camera and library pickers are both wired and can be retried', () => {
  const food = read('js/food.js');
  assert.match(food, /querySelectorAll\('\[data-food-photo\]'\)/);
  assert.match(food, /e\.target\.value = ''/);
});

test('Home column cannot grow wider than a small phone', () => {
  assert.match(read('themes.css'), /#view-home \.home-page \{ grid-template-columns: minmax\(0, 1fr\); \}/);
});

test('typed meal box gets its own row beside Add, photo buttons wrap below', () => {
  const css = read('themes.css');
  assert.match(css, /\.food-add \{ flex-wrap: wrap; \}/);
  assert.match(css, /\.food-add input\[type="text"\] \{ order: -2; flex: 1 1 60%; \}/);
});
