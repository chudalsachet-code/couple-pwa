// The peek robot: a cute static face gripping the top edge of the bottom
// menu bar, on the right side. Pure inline SVG + CSS — no 3D, no GLB.
// It never moves: no drag, no float, no bounce. Only the eyes blink (5s).
// Layering (mobile.css): robot z-29 < bottom nav z-30 < hands z-31 <
// chat panel z-32, so the bar covers the body's bottom edge while the
// little hands rest on top of the bar's top border.
(() => {
  // Four different vibes, structures and colours. Ids are unchanged so a
  // previously saved choice still applies.
  const STYLES = {
    classic: { name: 'Mint', hands: '#8fd8bd' },
    violet: { name: 'Peach', hands: '#ffb59d' },
    mint: { name: 'Sky', hands: '#a8c8f0' },
    sunny: { name: 'Sunny', hands: '#f2c14e' }
  };

  const blush = '<ellipse class="bot-blush" cx="27" cy="63" rx="7" ry="4.5" fill="#ff9eb0" opacity=".55"/>' +
    '<ellipse class="bot-blush" cx="73" cy="63" rx="7" ry="4.5" fill="#ff9eb0" opacity=".55"/>';
  const eyes = (pupil = '#26303a') => `<g class="bot-eyes">
      <ellipse cx="38" cy="52" rx="7.5" ry="9.5" fill="#ffffff"/>
      <ellipse cx="62" cy="52" rx="7.5" ry="9.5" fill="#ffffff"/>
      <circle cx="38" cy="53" r="4" fill="${pupil}"/><circle cx="62" cy="53" r="4" fill="${pupil}"/>
      <circle cx="39.6" cy="50.6" r="1.5" fill="#ffffff"/><circle cx="63.6" cy="50.6" r="1.5" fill="#ffffff"/>
    </g>`;
  const smile = (color = '#26303a') =>
    `<path d="M41 66q9 8 18 0" fill="none" stroke="${color}" stroke-width="3.5" stroke-linecap="round"/>`;

  const SHAPES = {
    // Robot 1 — Mint: soft round cream head, mint cap, gold antenna ball.
    classic: `<g class="bot-face">
        <path d="M50 18V9" stroke="#5bb894" stroke-width="4" stroke-linecap="round"/>
        <circle cx="50" cy="7" r="5.5" fill="#f2c14e"/>
        <circle cx="50" cy="56" r="38" fill="#fff7e8" stroke="#8fd8bd" stroke-width="4"/>
        <path d="M14 44a38 38 0 0 1 72 0q-36-13-72 0z" fill="#b9ecd4"/>
        ${eyes()}${blush}${smile()}
        <path d="M30 92q20 7 40 0l-2 8H32z" fill="#8fd8bd"/>
      </g>`,
    // Robot 2 — Peach: coral cat ears, sleepy-cute lashes, tiny fang smile.
    violet: `<g class="bot-face">
        <path d="M24 34L18 12q14 2 20 14z" fill="#ff9d85"/>
        <path d="M76 34l6-22q-14 2-20 14z" fill="#ff9d85"/>
        <path d="M25 30l-3-12q8 1 12 8z" fill="#ffd3c2"/>
        <path d="M75 30l3-12q-8 1-12 8z" fill="#ffd3c2"/>
        <circle cx="50" cy="58" r="37" fill="#ffe9dd" stroke="#ffb59d" stroke-width="4"/>
        ${eyes('#4a2c22')}
        <path d="M29 44q4-3 8-1M63 43q4-2 8 1" fill="none" stroke="#4a2c22" stroke-width="3" stroke-linecap="round"/>
        ${blush}
        <path d="M42 67q8 7 16 0" fill="none" stroke="#4a2c22" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M47 71l2.5 5 2.5-5z" fill="#ffffff"/>
        <path d="M31 93q19 6 38 0l-2 7H33z" fill="#ffb59d"/>
      </g>`,
    // Robot 3 — Sky: rounded-square lavender head, star antenna, side knobs.
    mint: `<g class="bot-face">
        <path d="M50 16V8" stroke="#8aa8e8" stroke-width="4" stroke-linecap="round"/>
        <path d="M50 0l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="#ffd93d"/>
        <rect x="6" y="48" width="9" height="18" rx="4.5" fill="#a8c8f0"/>
        <rect x="85" y="48" width="9" height="18" rx="4.5" fill="#a8c8f0"/>
        <rect x="14" y="18" width="72" height="68" rx="24" fill="#e6ecff" stroke="#a8c8f0" stroke-width="4"/>
        <rect x="22" y="30" width="56" height="48" rx="18" fill="#dbe7ff"/>
        ${eyes('#2b3a67')}${blush}${smile('#2b3a67')}
        <path d="M32 90q18 6 36 0l-2 10H34z" fill="#a8c8f0"/>
      </g>`,
    // Robot 4 — Sunny: butter-yellow bear ears, cheeky open grin.
    sunny: `<g class="bot-face">
        <circle cx="24" cy="26" r="12" fill="#f2c14e"/>
        <circle cx="76" cy="26" r="12" fill="#f2c14e"/>
        <circle cx="24" cy="26" r="6" fill="#ffe3a3"/>
        <circle cx="76" cy="26" r="6" fill="#ffe3a3"/>
        <circle cx="50" cy="58" r="37" fill="#fff3cf" stroke="#f2c14e" stroke-width="4"/>
        ${eyes('#3a2f14')}
        <path d="M30 42q5-4 10-1" fill="none" stroke="#3a2f14" stroke-width="3" stroke-linecap="round"/>
        ${blush}
        <path d="M40 65q10 10 20 0q-2 9-10 9t-10-9z" fill="#3a2f14"/>
        <path d="M45 72q5 3 10 0q-1 3-5 3t-5-3z" fill="#ff9eb0"/>
        <path d="M31 93q19 6 38 0l-2 7H33z" fill="#f2c14e"/>
      </g>`
  };

  function svg(key) {
    const id = SHAPES[key] ? key : 'classic';
    return `<svg class="ai-bot ai-bot-${id}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${SHAPES[id]}</svg>`;
  }

  // Two rounded hands with finger lines, resting on the bar's top edge.
  // Rendered in their own layer above the nav (see mobile.css).
  function handsSvg(key) {
    const fill = (STYLES[key] || STYLES.classic).hands;
    const hand = cx => `<g>
        <ellipse cx="${cx}" cy="11" rx="11" ry="9" fill="${fill}"/>
        <path d="M${cx - 5} 5v7M${cx} 4v8M${cx + 5} 5v7" stroke="rgba(38,48,58,.28)" stroke-width="2" stroke-linecap="round" fill="none"/>
      </g>`;
    return `<svg class="bot-hands-svg" viewBox="0 0 100 22" aria-hidden="true" focusable="false">${hand(20)}${hand(80)}</svg>`;
  }

  // Preferences are per account on this device (same keys as before).
  // Any old dragged position (pos_v1) is intentionally ignored: the robot
  // is static at the peek spot on the right of the bottom menu bar.
  const key = name => `couple_pwa_ai_widget_${name}_${window.DB?.currentUser?.id || 'guest'}`;
  const read = name => { try { return localStorage.getItem(key(name)); } catch (_) { return null; } };
  const write = (name, value) => { try { localStorage.setItem(key(name), value); } catch (_) {} };
  const launcher = () => document.getElementById('ai-widget-launcher');
  const hands = () => document.getElementById('ai-widget-hands');
  const isHidden = () => read('hidden_v1') === '1';
  const style = () => (STYLES[read('style')] ? read('style') : 'classic');

  function draw() {
    const el = launcher();
    if (el) el.innerHTML = `<span class="ai-widget-launcher-icon">${svg(style())}</span>`;
    const h = hands();
    if (h) {
      h.innerHTML = handsSvg(style());
      h.hidden = isHidden();
    }
    const root = document.getElementById('ai-widget-root');
    if (root) {
      root.dataset.botStyle = style();
      root.classList.toggle('is-bot-hidden', isHidden());
      root.classList.toggle('bot-paused', document.hidden);
    }
    const picker = document.querySelector('[data-bot-picker]');
    if (picker && !picker.children.length) picker.innerHTML = Object.entries(STYLES).map(([id, s]) =>
      `<button type="button" role="radio" aria-checked="${id === style()}" data-bot-style="${id}">${svg(id)}<span>${s.name}</span></button>`).join('');
    picker?.querySelectorAll('[data-bot-style]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.botStyle === style())));
    const toggle = document.querySelector('[data-bot-toggle]');
    if (toggle) toggle.checked = !isHidden();
  }

  document.addEventListener('click', e => {
    const pick = e.target.closest('[data-bot-style]');
    if (!pick) return;
    write('style', pick.dataset.botStyle);
    draw();
  });
  document.addEventListener('change', e => {
    if (!e.target.matches('[data-bot-toggle]')) return;
    write('hidden_v1', e.target.checked ? '0' : '1');
    draw();
    window.AIWidget?.sync?.();
  });
  // Pause the blink while the tab/app is in the background.
  document.addEventListener('visibilitychange', () => {
    document.getElementById('ai-widget-root')?.classList.toggle('bot-paused', document.hidden);
  });

  function init() {
    const el = launcher(); if (!el) return;
    if (!el.dataset.bound) {
      el.dataset.bound = '1';
      el.addEventListener('click', () => window.AIWidget?.open?.());
    }
    draw();
    window.AIWidget?.sync?.();
  }

  // place() stays as a no-op: app.js calls it, but the robot is static now,
  // so opening chat / the keyboard can never move it.
  window.AIBot = { init, place: () => {}, isHidden };
})();
