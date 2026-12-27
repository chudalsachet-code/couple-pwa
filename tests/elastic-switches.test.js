const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const css = read('themes.css');
const layer = css.slice(css.indexOf('Elastic toggle switches'));
const SWITCHES = [
  '.theme-switch input[type="checkbox"]',   // Dark mode + Show BS dates
  '.bot-switch input[type="checkbox"]',     // AI robot show/hide
  '.allday-toggle input[type="checkbox"]',  // All day (add + edit)
  '.shift-range-toggle input[type="checkbox"]', // Several days
  '.expense-repeat input[data-briefing-toggle]', // Sunday summary
  '.ios-switch',                            // push Alerts
];

test('elastic switches: every toggle covered, one 51x31 track', () => {
  assert.ok(layer.length > 500, 'elastic layer present in themes.css');
  for (const sel of SWITCHES) assert.ok(layer.includes(sel), sel);
  assert.match(layer, /width:51px !important/);
  assert.match(layer, /height:31px !important/);
  assert.match(layer, /width:27px; height:27px/); // thumb
  assert.match(layer, /background:var\(--success-fill\) !important/); // checked colour kept
});

test('elastic switches: press stretches thumb toward travel, track squashes', () => {
  assert.match(layer, /:not\(:checked\)::after[\s\S]*?transform:translateX\(0\) scaleX\(1\.35\); transform-origin:left center/);
  assert.match(layer, /:checked::after[\s\S]*?transform:translateX\(20px\) scaleX\(1\.35\); transform-origin:right center/);
  assert.match(layer, /\.push-toggle:active:not\(\.is-enabled\) \.ios-switch > span/);
  assert.match(layer, /\.push-toggle:active\.is-enabled \.ios-switch > span/);
  assert.match(layer, /transform:scaleX\(1\.03\) scaleY\(\.94\)/); // track squash
});

test('elastic switches: release slides on spring with overshoot, both directions', () => {
  assert.match(layer, /transition:transform \.38s cubic-bezier\(\.34,1\.8,\.4,1\)/);
  assert.match(layer, /transform:translateX\(20px\) scaleX\(1\); transform-origin:right center/);
  assert.match(layer, /transform:translateX\(0\) scaleX\(1\); transform-origin:left center/);
});

test('elastic switches: reduced motion is instant, no stretch, state kept', () => {
  const rm = layer.slice(layer.indexOf('prefers-reduced-motion'));
  assert.match(rm, /transition:none !important/);
  assert.match(rm, /transform:translateX\(0\) scaleX\(1\)/);
  assert.match(rm, /transform:translateX\(20px\) scaleX\(1\)/);
  assert.doesNotMatch(rm, /scaleX\(1\.35\)/);
});

test('elastic switches: converted checkboxes are real switches, SW v129', () => {
  assert.match(read('js/roster.js'), /role="switch" aria-label="All day"/);
  assert.match(read('js/roster.js'), /role="switch" aria-label="Several days"/);
  assert.match(read('js/account.js'), /role="switch" aria-label="Sunday evening summary"/);
  assert.match(read('index.html'), /data-theme-toggle/);
  assert.match(read('index.html'), /data-bs-toggle/);
  assert.match(read('index.html'), /data-bot-toggle/);
  assert.match(read('sw.js'), /couple-pwa-v129/);
});
