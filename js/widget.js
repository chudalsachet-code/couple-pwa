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
    violet: { name: 'Buddy', hands: '#f7c948' },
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


  // Robot 2 — Buddy: head-only right-edge peek (aside.robot-peek-2),
  // inspired by the user's reference: cream shell, yellow trim, big glossy
  // blue wet eyes. Geometry is shifted left inside the viewBox so that,
  // at 120px wide + translateX(30px), the viewport edge crops the head's
  // right side and the gripping hand, while both eyes/mouth stay visible.
  function robot2Svg(suffix = '') {
    const s = suffix;
    return `<svg class="robot-peek-2__svg" viewBox="0 0 150 130" width="120" height="104" role="img" aria-hidden="true">
      <defs>
        <linearGradient id="botShell${s}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fffdf5" />
          <stop offset="65%" stop-color="#fff3d6" />
          <stop offset="100%" stop-color="#ffe3a3" />
        </linearGradient>
        <radialGradient id="eyeWet${s}" cx="35%" cy="28%" r="75%">
          <stop offset="0%" stop-color="#7cc4ff" />
          <stop offset="45%" stop-color="#2f8fe8" />
          <stop offset="100%" stop-color="#155a9e" />
        </radialGradient>
        <linearGradient id="visorGlass${s}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fffaf0" />
          <stop offset="100%" stop-color="#ffeecb" />
        </linearGradient>
      </defs>
      <g class="bot-head">
        <line x1="64" y1="20" x2="64" y2="8" stroke="#d9a441" stroke-width="4" stroke-linecap="round" />
        <circle cx="64" cy="7" r="6" fill="#ffd93d" stroke="#d9a441" stroke-width="2" />
        <rect x="2" y="48" width="14" height="32" rx="7" fill="#ffd93d" stroke="#d9a441" stroke-width="2" />
        <rect x="112" y="48" width="16" height="32" rx="7" fill="#ffd93d" stroke="#d9a441" stroke-width="2" />
        <rect x="10" y="18" width="108" height="94" rx="44" fill="url(#botShell${s})" stroke="#e8c476" stroke-width="2.5" />
        <path d="M14 46a44 40 0 0 1 100 0q-50-16-100 0z" fill="#ffd93d" opacity="0.85" />
        <rect x="22" y="34" width="84" height="64" rx="30" fill="url(#visorGlass${s})" />
        <ellipse cx="38" cy="80" rx="9" ry="5" fill="#ff8fab" opacity="0.6" />
        <ellipse cx="92" cy="80" rx="9" ry="5" fill="#ff8fab" opacity="0.6" />
        <g class="bot-eyes">
          <g class="bot-eye bot-eye--left" transform="translate(48, 62)">
            <ellipse cx="0" cy="0" rx="13" ry="16" fill="url(#eyeWet${s})" />
            <ellipse cx="0" cy="3" rx="6" ry="8" fill="#10233d" />
            <path d="M-8 10 Q0 16 8 10" fill="none" stroke="#bfe3ff" stroke-width="2.4" stroke-linecap="round" opacity="0.9" />
            <circle cx="-4.5" cy="-6" r="4.8" fill="#ffffff" />
            <circle cx="4.5" cy="3.5" r="2.2" fill="#e0f2fe" />
          </g>
          <g class="bot-eye bot-eye--right" transform="translate(82, 62)">
            <ellipse cx="0" cy="0" rx="13" ry="16" fill="url(#eyeWet${s})" />
            <ellipse cx="0" cy="3" rx="6" ry="8" fill="#10233d" />
            <path d="M-8 10 Q0 16 8 10" fill="none" stroke="#bfe3ff" stroke-width="2.4" stroke-linecap="round" opacity="0.9" />
            <circle cx="-4.5" cy="-6" r="4.8" fill="#ffffff" />
            <circle cx="4.5" cy="3.5" r="2.2" fill="#e0f2fe" />
          </g>
        </g>
        <path class="bot-mouth" d="M57 82 Q65 90 73 82" fill="none" stroke="#8a5a12" stroke-width="3.4" stroke-linecap="round" />
      </g>
      <!-- Left hand gripping the screen's right edge (cropped by viewport) -->
      <g class="bot-hand-left" transform="translate(108, 82)">
        <rect x="0" y="0" width="30" height="26" rx="12" fill="#ffe9b8" stroke="#d9a441" stroke-width="2.5" />
        <path d="M6 7 H20 M6 13 H21 M7 19 H19" stroke="#c98f2d" stroke-width="2.2" stroke-linecap="round" fill="none" />
      </g>
      <!-- Right hand raised, waving clear of the face -->
      <g class="bot-hand-right" transform="translate(16, 96)">
        <rect x="-14" y="-26" width="26" height="30" rx="12" fill="#ffe9b8" stroke="#d9a441" stroke-width="2.5" />
        <path d="M-8 -20v8M-1 -22v9M6 -20v8" stroke="#c98f2d" stroke-width="2.2" stroke-linecap="round" fill="none" />
      </g>
    </svg>`;
  }

  function svg(key) {
    if (key === 'violet') return robot2Svg('Picker');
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
  // One-time migration: Buddy (Robot 2) becomes the default so the new
  // edge-peek robot is what everyone sees first. Picking another robot in
  // the More menu writes style_v2 and is respected from then on.
  const style = () => {
    const saved = read('style_v2');
    if (STYLES[saved]) return saved;
    write('style_v2', 'violet');
    return 'violet';
  };

  function draw() {
    const el = launcher();
    if (el) el.innerHTML = `<span class="ai-widget-launcher-icon">${svg(style())}</span>`;
    const h = hands();
    if (h) {
      h.innerHTML = handsSvg(style());
      h.hidden = isHidden() || style() === 'violet'; // Robot 2 has its own hands
    }
    const peek2 = document.getElementById('robot-peek-2');
    if (peek2) {
      if (!peek2.dataset.bound) {
        peek2.dataset.bound = '1';
        peek2.innerHTML = `<button type="button" class="robot-peek-2__hit" aria-label="Say hi to robot">${robot2Svg('')}</button>`;
        peek2.querySelector('.robot-peek-2__hit')
          .addEventListener('click', () => window.AIWidget?.open?.());
      }
      peek2.hidden = isHidden() || style() !== 'violet';
    }
    const root = document.getElementById('ai-widget-root');
    if (root) {
      root.dataset.botStyle = style();
      root.classList.toggle('is-bot-hidden', isHidden());
      root.classList.toggle('is-robot2-edge', style() === 'violet');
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
    write('style_v2', pick.dataset.botStyle);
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
  init();
})();
