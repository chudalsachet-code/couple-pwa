const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = p => fs.readFileSync(p, 'utf8');
const ui = read('js/ui.js'), css = read('themes.css'), desk = read('desktop.css');

// Mirror of the pure gesture math in js/ui.js (kept in sync by regex below).
const OPEN = 84;
const swipeOffset = (dx, base = 0) => {
  const raw = base + dx;
  if (raw > 0) return 0;
  if (raw < -OPEN) return -OPEN + (raw + OPEN) * 0.35;
  return raw;
};
const swipeRelease = (offset, width = 320, velocity = 0) => {
  const full = -Math.max(160, width * 0.45);
  if (offset <= full) return 'confirm';
  if (offset <= -OPEN / 2 || velocity < -0.45) return 'open';
  return 'close';
};

test('gesture thresholds: resistance, 84px snap, full swipe only confirms', () => {
  assert.equal(swipeOffset(40), 0);             // right drag never moves row
  assert.equal(swipeOffset(200), 0);
  assert.equal(swipeOffset(120, -84), 0);       // open row dragged right clamps closed
  assert.equal(swipeOffset(-84), -84);          // snap point
  assert.equal(swipeOffset(-184), -119);        // damped past snap
  assert.equal(swipeOffset(84, -84), 0);        // drag back closed
  assert.equal(swipeRelease(-30), 'close');
  assert.equal(swipeRelease(-42), 'open');
  assert.equal(swipeRelease(-84), 'open');
  assert.equal(swipeRelease(-159), 'open');
  assert.equal(swipeRelease(-160), 'confirm');  // full swipe -> confirmation
  assert.equal(swipeRelease(-200, 600), 'open');// wide row needs 45%
  assert.equal(swipeRelease(-270, 600), 'confirm');
  assert.equal(swipeRelease(-20, 320, -0.6), 'open'); // flick
  assert.match(ui, /const SWIPE_OPEN_X = 84;/);
  assert.match(ui, /if \(raw > 0\) return 0;/);
  assert.match(ui, /\(raw \+ SWIPE_OPEN_X\) \* 0\.35/);
  assert.match(ui, /Math\.max\(160, width \* 0\.45\)/);
  assert.match(ui, /velocity < -0\.45/);
  // Full swipe routes to the same confirmation path, never direct delete.
  assert.match(ui, /decision === 'confirm'\) requestSwipeDelete/);
  assert.match(ui, /source\.click\(\); \/\/ existing handler: confirm/);
});

test('coverage: every deletable row type enhances from its delete button', () => {
  for (const sel of ['#view-expenses .mini-card', '#view-expenses .mini-paid-row',
    '.shop-row', '.reminder-row', '.shift-row', '.roster-date-popover-item',
    '.pay-shift-item', '.hm-due-row', '.hm-recent-row', '.hm-row', '.hm-event'])
    assert.ok(ui.includes(`'${sel}'`), sel);
  for (const src of ['[data-stop]', '[data-delete-loan]', '[data-delete]',
    '[data-delete-id]', '.reminder-delete', '.del-shift',
    '[data-popover-delete]', '[data-pay-delete-shift]',
    '[data-home-delete-recurring]', '[data-home-delete-expense]',
    '[data-home-delete-shift]', '[data-home-delete-upcoming]'])
    assert.ok(ui.includes(src), src);
});

test('confirmation required, cancel slides back, confirm collapses', () => {
  assert.match(ui, /data-cancel/);
  assert.match(ui, /if \(confirmed\) collapseSwipe\(shell, source\);/);
  assert.match(ui, /else closeSwipe\(\);/);
  assert.match(css, /\.swipe-shell\.is-collapsing/);
  // Item named in confirms (installment/regular/reminder/pay/home).
  assert.match(read('js/expenses.js'), /Delete “\$\{target\?\.description/);
  assert.match(read('js/reminders.js'), /Delete “\$\{item\?\.title/);
  assert.match(read('js/pay.js'), /Delete “\$\{target\.company/);
  assert.match(read('js/home.js'), /Delete “\$\{item\.description\}” installment/);
});

test('permission guards: view-only and settled rows never swipe', () => {
  // Roster only renders .del-shift when canDelete; view-only has none.
  assert.match(read('js/roster.js'), /canDelete[\s\S]{0,900}del-shift/);
  assert.match(read('js/roster.js'), /View only/);
  // Pay/home own-shift gate.
  assert.match(read('js/pay.js'), /canDeleteShift = s\.person === currentPerson/);
  assert.match(read('js/home.js'), /isMine\(s\) \? `<button[^>]*data-home-delete-shift/);
  // Settled everyday rows locked.
  assert.match(read('js/expenses.js'), /r\.settled_at \? 'data-swipe-locked="1"'/);
  assert.match(ui, /row\.dataset\.swipeLocked === '1'/);
  assert.match(ui, /if \(!source \|\| source\.disabled\) return;/);
});

test('one open, intent lock, scroll/tab close, keyboard, hover, reduced motion', () => {
  assert.match(ui, /Horizontal intent lock: vertical movement keeps scrolling/);
  assert.match(ui, /closeSwipe\(shell\)/);
  assert.match(ui, /addEventListener\('scroll'.*closeSwipe/);
  assert.match(ui, /e\.key !== 'Delete'/);
  assert.match(ui, /requestSwipeDelete\(shell\)/);
  assert.match(desk, /@media \(hover: hover\) and \(pointer: fine\) \{\n    \.swipe-shell:hover > \.swipe-row/);
  assert.match(desk, /translateX\(-84px\)/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\n  \.swipe-shell > \.swipe-row/);
  assert.match(css, /background: var\(--danger-fill/);
  assert.match(css, /color: var\(--on-accent/);
  assert.match(css, /touch-action: pan-y/);
});

test('SW v142', () => {
  assert.match(read('sw.js'), /couple-pwa-v225/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v225'/);
});

test('v209 right drag clamped, cancel resets, close resets any offset', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /if \(raw > 0\) return 0;/);
  assert.doesNotMatch(ui, /raw \* 0\.25/);
  assert.match(ui, /querySelectorAll\('\.swipe-shell'\)\.forEach/);
  assert.match(ui, /addEventListener\('pointercancel', \(e\) => \{[\s\S]*?setSwipeOffset\(drag\.shell, 0\)/);
  assert.match(read('sw.js'), /couple-pwa-v225/);
});

test('v209 no pinch zoom', () => {
  assert.match(read('index.html'), /maximum-scale=1\.0, user-scalable=no/);
  assert.match(read('js/ui.js'), /gesturestart/);
  assert.match(read('themes.css'), /v201: no pinch zoom[\s\S]*?touch-action: pan-x pan-y/);
});
