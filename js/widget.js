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
  // at 112px wide + translateX(30px), the viewport edge crops the head's
  // right side and the gripping hand, while both eyes/mouth stay visible.
  function robot2Svg(suffix = '') {
    const s = suffix;
    const eye = cx => `<g transform="translate(${cx}, 58)"><g class="bot-eye">
            <circle cx="0" cy="0" r="19" fill="url(#eyeRim${s})" />
            <circle cx="0" cy="0" r="16.5" fill="#5b6b7c" />
            <circle cx="0" cy="0" r="15" fill="url(#eyeWet${s})" />
            <circle cx="0" cy="1" r="7.5" fill="#0b1c2c" />
            <path d="M-10 9 Q0 15 10 9" fill="none" stroke="#c9f2ff" stroke-width="2.6" stroke-linecap="round" opacity="0.85" />
            <ellipse cx="-6" cy="-7" rx="5.5" ry="4.2" fill="#ffffff" transform="rotate(-24 -6 -7)" />
            <circle cx="5.5" cy="4.5" r="2.3" fill="#e8fbff" />
          </g></g>`;
    return `<svg class="robot-peek-2__svg" viewBox="0 0 150 130" width="112" height="97" role="img" aria-hidden="true">
      <defs>
        <linearGradient id="botShell${s}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fffef9" />
          <stop offset="60%" stop-color="#fdf3dd" />
          <stop offset="100%" stop-color="#f3dfae" />
        </linearGradient>
        <linearGradient id="botCap${s}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ffe066" />
          <stop offset="100%" stop-color="#f5b921" />
        </linearGradient>
        <linearGradient id="eyeRim${s}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f4f7fa" />
          <stop offset="55%" stop-color="#aebccb" />
          <stop offset="100%" stop-color="#e6edf3" />
        </linearGradient>
        <radialGradient id="eyeWet${s}" cx="38%" cy="30%" r="78%">
          <stop offset="0%" stop-color="#a5ecff" />
          <stop offset="42%" stop-color="#22b8e6" />
          <stop offset="100%" stop-color="#0b6fa8" />
        </radialGradient>
        <linearGradient id="visorGlass${s}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#e3eef4" />
          <stop offset="100%" stop-color="#c3d6e2" />
        </linearGradient>
      </defs>
      <g class="bot-head">
        <!-- Silver ear discs -->
        <ellipse cx="8" cy="64" rx="7" ry="16" fill="url(#eyeRim${s})" stroke="#8fa1b3" stroke-width="1.8" />
        <ellipse cx="8" cy="64" rx="3.2" ry="9" fill="#7e93a8" />
        <ellipse cx="116" cy="64" rx="7" ry="16" fill="url(#eyeRim${s})" stroke="#8fa1b3" stroke-width="1.8" />
        <ellipse cx="116" cy="64" rx="3.2" ry="9" fill="#7e93a8" />
        <!-- Wide cream head -->
        <rect x="6" y="16" width="112" height="96" rx="46" fill="url(#botShell${s})" stroke="#e0c184" stroke-width="2.5" />
        <!-- Yellow cap band across the top -->
        <path d="M8 47 Q13 17 62 16 Q111 17 116 47 Q88 28 62 28 Q36 28 8 47 Z" fill="url(#botCap${s})" />
        <path d="M8 47 Q36 28 62 28 Q88 28 116 47" fill="none" stroke="#d9a441" stroke-width="2" opacity="0.7" />
        <!-- Light blue-grey muzzle / lower face -->
        <path d="M21 79 Q62 65 103 79 Q101 105 62 109 Q23 105 21 79 Z" fill="url(#visorGlass${s})" opacity="0.95" />
        <ellipse cx="20" cy="82" rx="7.5" ry="4.2" fill="#ff8fab" opacity="0.55" />
        <ellipse cx="104" cy="82" rx="7.5" ry="4.2" fill="#ff8fab" opacity="0.55" />
        <!-- HUGE glossy cyan eyes (wrapper positions, inner blinks) -->
        ${eye(40)}
        ${eye(84)}
        <path class="bot-mouth" d="M55 90 Q62 96 69 90" fill="none" stroke="#46606f" stroke-width="3" stroke-linecap="round" />
      </g>
      <!-- Right hand raised, waving clear of the face (wrapper positions,
           inner group animates: CSS transforms override transform="") -->
      <g transform="translate(12, 102)"><g class="bot-hand-right">
        <rect x="-10" y="-24" width="5.5" height="15" rx="2.75" fill="#ffd93d" stroke="#d9a441" stroke-width="1.8" transform="rotate(-14 -7 -16)" />
        <rect x="-3.5" y="-28" width="5.5" height="17" rx="2.75" fill="#ffd93d" stroke="#d9a441" stroke-width="1.8" />
        <rect x="3" y="-27" width="5.5" height="16" rx="2.75" fill="#ffd93d" stroke="#d9a441" stroke-width="1.8" transform="rotate(10 6 -18)" />
        <rect x="9" y="-21" width="5" height="13" rx="2.5" fill="#ffd93d" stroke="#d9a441" stroke-width="1.8" transform="rotate(28 11 -14)" />
        <rect x="-11" y="-14" width="24" height="20" rx="9" fill="#ffe066" stroke="#d9a441" stroke-width="2" />
      </g></g>
      <!-- Left hand gripping the screen's right edge (cropped by viewport) -->
      <g class="bot-hand-left" transform="translate(102, 82)">
        <rect x="0" y="4" width="34" height="24" rx="11" fill="#ffe066" stroke="#d9a441" stroke-width="2.2" />
        <rect x="4" y="0" width="7" height="20" rx="3.5" fill="#ffd93d" stroke="#d9a441" stroke-width="1.8" />
        <rect x="13" y="-2" width="7" height="22" rx="3.5" fill="#ffd93d" stroke="#d9a441" stroke-width="1.8" />
        <rect x="22" y="0" width="7" height="20" rx="3.5" fill="#ffd93d" stroke="#d9a441" stroke-width="1.8" />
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
