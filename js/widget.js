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


  // Robot 2 — Buddy: door-peek right-edge lean-in (aside.robot-peek-2).
  // Like a person peeking around a door: tilted head, a little torso
  // below (collar, chest buttons), one hand gripping the screen edge
  // high beside the head, the other raised waving near his cheek.
  // Original detailed SVG in the spirit of the user's reference photo:
  // glossy shaded shell, yellow cap stripe, domed cyan eyes with metallic
  // rims and window reflections, blue-grey muzzle, segmented yellow hands.
  // Layered gradients + soft AO/specular shapes fake the 3D render; no
  // 3D model and the stock photo itself is not embedded. Geometry is
  // shifted left in the viewBox so the viewport edge crops the head's
  // right side and gripping hand while both eyes/mouth stay visible.
  // Animated groups use the wrapper pattern (outer positions, inner
  // animates) because CSS transforms override transform attributes.
  function robot2Svg(suffix = '') {
    const s = suffix;
    return `<svg class="robot-peek-2__svg" viewBox="0 0 150 190" width="120" height="152" role="img" aria-hidden="true">
<defs>
<radialGradient id="botShell${s}" cx="34%" cy="22%" r="95%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="38%" stop-color="#fdf6e3"/>
<stop offset="68%" stop-color="#eee0c0"/><stop offset="88%" stop-color="#cdb"/><stop offset="100%" stop-color="#b39b6e"/>
</radialGradient>
<linearGradient id="botCap${s}" x1="0%" y1="0%" x2="85%" y2="100%">
<stop offset="0%" stop-color="#ffe97a"/><stop offset="45%" stop-color="#ffd93d"/>
<stop offset="82%" stop-color="#f2b41c"/><stop offset="100%" stop-color="#d9930d"/>
</linearGradient>
<linearGradient id="eyeRim${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="30%" stop-color="#c7d3df"/>
<stop offset="58%" stop-color="#7e93a8"/><stop offset="80%" stop-color="#dbe5ee"/>
<stop offset="100%" stop-color="#667b90"/>
</linearGradient>
<radialGradient id="eyeWet${s}" cx="42%" cy="38%" r="72%">
<stop offset="0%" stop-color="#b8f4ff"/><stop offset="34%" stop-color="#2fc7f2"/>
<stop offset="68%" stop-color="#0d94cf"/><stop offset="92%" stop-color="#075d96"/>
<stop offset="100%" stop-color="#043d6b"/>
</radialGradient>
<radialGradient id="iris${s}" cx="42%" cy="38%" r="72%">
<stop offset="0%" stop-color="#b8f4ff"/><stop offset="34%" stop-color="#2fc7f2"/>
<stop offset="68%" stop-color="#0d94cf"/><stop offset="92%" stop-color="#075d96"/>
<stop offset="100%" stop-color="#043d6b"/>
</radialGradient>
<radialGradient id="pupil${s}" cx="38%" cy="32%" r="80%">
<stop offset="0%" stop-color="#33506b"/><stop offset="55%" stop-color="#0c1d2e"/>
<stop offset="100%" stop-color="#02090f"/>
</radialGradient>
<linearGradient id="visorGlass${s}" x1="0%" y1="0%" x2="20%" y2="100%">
<stop offset="0%" stop-color="#eef6fa"/><stop offset="55%" stop-color="#cfdfeb"/>
<stop offset="100%" stop-color="#a9c2d4"/>
</linearGradient>
<linearGradient id="hand${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#ffec8a"/><stop offset="50%" stop-color="#ffd93d"/>
<stop offset="100%" stop-color="#e8a812"/>
</linearGradient>
<linearGradient id="torso${s}" x1="0%" y1="0%" x2="90%" y2="100%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#f6ecd2"/>
<stop offset="80%" stop-color="#d9c69c"/><stop offset="100%" stop-color="#b39b6e"/>
</linearGradient>
<linearGradient id="collar${s}" x1="0%" y1="0%" x2="0%" y2="100%">
<stop offset="0%" stop-color="#39b6e8"/><stop offset="55%" stop-color="#1288bd"/>
<stop offset="100%" stop-color="#0a5d86"/>
</linearGradient>
<radialGradient id="ao${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#4a5a68" stop-opacity=".38"/>
<stop offset="70%" stop-color="#4a5a68" stop-opacity=".16"/>
<stop offset="100%" stop-color="#4a5a68" stop-opacity="0"/>
</radialGradient>
<radialGradient id="glow${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#ffffff" stop-opacity=".95"/>
<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
</radialGradient>
<filter id="soft${s}" x="-40%" y="-40%" width="180%" height="180%">
<feGaussianBlur stdDeviation="2.2"/>
</filter>
<clipPath id="headClip${s}"><path d="M63 9 Q112 9 118 52 Q121 88 96 105 Q63 118 30 105 Q5 88 8 52 Q14 9 63 9Z"/></clipPath>
</defs>
<g class="bot-lean">
<g class="bot-body">
<path d="M36 118 Q62 108 94 114 Q120 120 126 148 L128 190 L28 190 Q24 138 36 118Z" fill="url(#torso${s})" stroke="#bfa071" stroke-width="1.6"/>
<path d="M36 118 Q62 108 94 114 Q116 119 124 138 Q92 126 62 128 Q40 129 29 138 Q30 124 36 118Z" fill="url(#botCap${s})"/>
<path d="M34 123 Q62 113 96 119" fill="none" stroke="#fff3b0" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>
<ellipse cx="98" cy="176" rx="34" ry="26" fill="url(#ao${s})"/>
<ellipse cx="48" cy="144" rx="26" ry="18" fill="url(#glow${s})" opacity=".55"/>
<path d="M48 104 L82 104 L86 122 Q63 132 44 122Z" fill="#42566b"/><path d="M40 110 Q63 122 90 109 L94 121 Q63 135 36 122Z" fill="url(#collar${s})"/>
<path d="M42 113 Q63 124 88 112" fill="none" stroke="#aee9ff" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>
<ellipse cx="63" cy="128" rx="34" ry="7" fill="url(#ao${s})" opacity=".7"/>
<g><circle cx="48" cy="144" r="8.5" fill="url(#eyeRim${s})" stroke="#667b90" stroke-width="1.3"/>
<circle cx="48" cy="144" r="5" fill="#42566b"/><circle cx="48" cy="144" r="2.2" fill="#9fdcf5"/>
<path d="M42 138 A8.5 8.5 0 0 1 52 136.5" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/></g>
<g><circle cx="84" cy="142" r="8.5" fill="url(#eyeRim${s})" stroke="#667b90" stroke-width="1.3"/>
<circle cx="84" cy="142" r="5" fill="#dfe9f1"/><circle cx="84" cy="142" r="2.2" fill="#7e93a8"/>
<path d="M78 136 A8.5 8.5 0 0 1 88 134.5" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/></g>
<ellipse cx="31" cy="140" rx="9" ry="15" fill="url(#eyeRim${s})" stroke="#667b90" stroke-width="1.4"/>
<ellipse cx="31" cy="140" rx="4.5" ry="10" fill="#42566b"/>
<path d="M27 130 Q25 140 28 150" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".85"/>
<path d="M38 158 Q63 168 96 156 Q104 176 92 190 L44 190 Q32 174 38 158Z" fill="#ffffff" opacity=".35"/><path d="M38 158 Q63 168 96 156" fill="none" stroke="#c9b183" stroke-width="1.6" opacity=".8"/><path d="M58 184 Q63 188 68 184 L67 190 L59 190Z" fill="#1288bd"/>
</g>
<g class="bot-arm-wave">
<path d="M34 138 Q18 128 15 110 L27 104 Q32 120 42 128Z" fill="url(#eyeRim${s})" stroke="#667b90" stroke-width="1.4"/>
<path d="M22 124 Q30 120 36 126 M19 114 Q27 110 33 116" fill="none" stroke="#54687c" stroke-width="2" opacity=".8"/>
<path d="M24 132 Q16 122 15 112" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>
</g>
<g class="bot-head">
<g>
<ellipse cx="9" cy="64" rx="8" ry="17" fill="url(#eyeRim${s})" stroke="#667b90" stroke-width="1.6"/>
<ellipse cx="9" cy="64" rx="5" ry="12.5" fill="#93a9bd"/>
<ellipse cx="9" cy="64" rx="2.6" ry="7.5" fill="#42566b"/>
<ellipse cx="6.5" cy="54" rx="1.6" ry="5" fill="#ffffff" opacity=".85"/>
<ellipse cx="117" cy="64" rx="8" ry="17" fill="url(#eyeRim${s})" stroke="#667b90" stroke-width="1.6"/>
<ellipse cx="117" cy="64" rx="5" ry="12.5" fill="#93a9bd"/>
<ellipse cx="117" cy="64" rx="2.6" ry="7.5" fill="#42566b"/>
<ellipse cx="114.5" cy="54" rx="1.6" ry="5" fill="#ffffff" opacity=".85"/>
</g>
<path d="M63 9 Q112 9 118 52 Q121 88 96 105 Q63 118 30 105 Q5 88 8 52 Q14 9 63 9Z" fill="url(#botShell${s})"/>
<g clip-path="url(#headClip${s})">
<ellipse cx="104" cy="104" rx="42" ry="34" fill="url(#ao${s})"/>
<ellipse cx="34" cy="30" rx="46" ry="26" fill="url(#glow${s})" opacity=".8"/>
<path d="M9 40 Q16 10 63 9 Q110 10 117 40 Q92 22 63 22 Q34 22 9 40Z" fill="url(#botCap${s})"/>
<path d="M16 32 Q26 14 50 11" fill="none" stroke="#fff7bd" stroke-width="3" stroke-linecap="round" opacity=".95"/>
<path d="M38 12 Q36 17 38 21 M88 12 Q90 17 88 21" fill="none" stroke="#c07f0a" stroke-width="1.5" opacity=".6"/>
<ellipse cx="52" cy="14.5" rx="5" ry="2" fill="#8fa9bd" opacity=".8" transform="rotate(-7 52 18.5)"/>
<ellipse cx="76" cy="14" rx="4.2" ry="1.9" fill="#8fa9bd" opacity=".75" transform="rotate(6 76 18)"/>
<path d="M9 40 Q34 22 63 22 Q92 22 117 40" fill="none" stroke="#b97e14" stroke-width="1.8" opacity=".85"/>
<ellipse cx="63" cy="29" rx="50" ry="8" fill="url(#ao${s})" opacity=".5"/>
<ellipse cx="13" cy="66" rx="10" ry="34" fill="url(#ao${s})" opacity=".7"/>
<ellipse cx="114" cy="66" rx="10" ry="34" fill="url(#ao${s})" opacity=".85"/>
<path d="M22 82 Q36 73 48 78 Q63 83 78 78 Q90 73 104 82 Q100 104 63 108 Q26 104 22 82Z" fill="url(#visorGlass${s})"/>
<ellipse cx="40" cy="80" rx="19" ry="7" fill="url(#ao${s})"/>
<ellipse cx="86" cy="80" rx="19" ry="7" fill="url(#ao${s})"/>
<path d="M24 84 Q30 102 52 107" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity=".65"/>
<ellipse cx="63" cy="109" rx="38" ry="8" fill="url(#ao${s})"/>
<path d="M24 52 Q30 34 52 27 Q38 40 33 58 Q27 58 24 52Z" fill="#ffffff" opacity=".5" filter="url(#soft${s})"/>
<path d="M16 48 Q13 70 21 92" fill="none" stroke="#d8c49c" stroke-width="1.2" opacity=".4"/>
<path d="M42 106 Q63 112 84 106 L82 112 Q63 117 44 112Z" fill="#2e7fa8" opacity=".9"/>
<path d="M44 107.5 Q63 112.5 82 107.5" fill="none" stroke="#9fdcf5" stroke-width="1.8" opacity=".8"/>
<path d="M112 34 Q121 66 110 100" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".55"/>
</g>
<path d="M63 9 Q112 9 118 52 Q121 88 96 105 Q63 118 30 105 Q5 88 8 52 Q14 9 63 9Z" fill="none" stroke="#bfa071" stroke-width="1.6"/>
<path d="M20 30 Q34 16 58 15" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".9"/>
<ellipse cx="21" cy="84" rx="7" ry="4" fill="#ff8fab" opacity=".28"/>
<ellipse cx="105" cy="84" rx="7" ry="4" fill="#ff8fab" opacity=".28"/>
<g transform="translate(40,58)"><g class="bot-eye">
<ellipse cx="1" cy="3" rx="19" ry="18" fill="#5a6b7a" opacity=".35" filter="url(#soft${s})"/>
<circle r="19.5" fill="url(#eyeRim${s})"/>
<path d="M-17.5 -8 A19.5 19.5 0 0 1 10 -16.8" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity=".95"/>
<path d="M17.8 7 A19.5 19.5 0 0 1 -8 17.8" fill="none" stroke="#54687c" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
<circle r="16.8" fill="#22303f"/>
<circle r="16.8" fill="none" stroke="#0e1a26" stroke-width="1.6" opacity=".7"/>
<circle r="15.6" fill="url(#iris${s})"/>
<circle r="15.6" fill="none" stroke="#063a5e" stroke-width="2.2" opacity=".55"/>
<g stroke="#bdf3ff" stroke-width=".9" opacity=".14"><path d="M0 -15 V-9 M-11 -11 L-7 -6 M11 -11 L7 -6 M-11 11 L-7 7 M11 11 L7 7"/></g>
<path d="M-15.6 -3 A15.6 15.6 0 0 1 15.6 -3 L15.6 -6 A15.6 15.6 0 0 0 -15.6 -6Z" fill="#04283f" opacity=".35"/>
<path d="M-13 8.5 A15.6 15.6 0 0 0 13 8.5" fill="none" stroke="#8fe9ff" stroke-width="2.6" stroke-linecap="round" opacity=".75"/>
<circle cx="0" cy="1" r="8.2" fill="url(#pupil${s})"/>
<circle cx="0" cy="1" r="8.2" fill="none" stroke="#2fb9e8" stroke-width="1.1" opacity=".5"/>
<path d="M.5 -14 Q11.5 -13.5 13 -3.5 Q8.5 -.5 2.5 -2 Q-.5 -8 .5 -14Z" fill="#ffffff" opacity=".88" filter="url(#soft${s})"/>
<ellipse cx="-7.5" cy="-8" rx="4.6" ry="3.2" fill="#ffffff" opacity=".95" transform="rotate(-28 -7.5 -8)"/>
<circle cx="5.8" cy="6.2" r="2" fill="#eafcff" opacity=".95"/>
<path d="M-14.5 -6 A15.6 15.6 0 0 1 -3 -15.2" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".55"/>
</g></g>
<g transform="translate(86,58)"><g class="bot-eye">
<ellipse cx="1" cy="3" rx="19" ry="18" fill="#5a6b7a" opacity=".35" filter="url(#soft${s})"/>
<circle r="19.5" fill="url(#eyeRim${s})"/>
<path d="M-17.5 -8 A19.5 19.5 0 0 1 10 -16.8" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity=".95"/>
<path d="M17.8 7 A19.5 19.5 0 0 1 -8 17.8" fill="none" stroke="#54687c" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
<circle r="16.8" fill="#22303f"/>
<circle r="16.8" fill="none" stroke="#0e1a26" stroke-width="1.6" opacity=".7"/>
<circle r="15.6" fill="url(#iris${s})"/>
<circle r="15.6" fill="none" stroke="#063a5e" stroke-width="2.2" opacity=".55"/>
<g stroke="#bdf3ff" stroke-width=".9" opacity=".14"><path d="M0 -15 V-9 M-11 -11 L-7 -6 M11 -11 L7 -6 M-11 11 L-7 7 M11 11 L7 7"/></g>
<path d="M-15.6 -3 A15.6 15.6 0 0 1 15.6 -3 L15.6 -6 A15.6 15.6 0 0 0 -15.6 -6Z" fill="#04283f" opacity=".35"/>
<path d="M-13 8.5 A15.6 15.6 0 0 0 13 8.5" fill="none" stroke="#8fe9ff" stroke-width="2.6" stroke-linecap="round" opacity=".75"/>
<circle cx="0" cy="1" r="8.2" fill="url(#pupil${s})"/>
<circle cx="0" cy="1" r="8.2" fill="none" stroke="#2fb9e8" stroke-width="1.1" opacity=".5"/>
<path d="M.5 -14 Q11.5 -13.5 13 -3.5 Q8.5 -.5 2.5 -2 Q-.5 -8 .5 -14Z" fill="#ffffff" opacity=".88" filter="url(#soft${s})"/>
<ellipse cx="-7.5" cy="-8" rx="4.6" ry="3.2" fill="#ffffff" opacity=".95" transform="rotate(-28 -7.5 -8)"/>
<circle cx="5.8" cy="6.2" r="2" fill="#eafcff" opacity=".95"/>
<path d="M-14.5 -6 A15.6 15.6 0 0 1 -3 -15.2" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".55"/>
</g></g>
<path class="bot-mouth" d="M57 92 Q63 97.5 69 92" fill="none" stroke="#3d5566" stroke-width="2.8" stroke-linecap="round"/>
<path d="M57.5 94.8 Q63 99 68.5 94.8" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>
</g>
<g transform="translate(18,104)"><g class="bot-hand-right">
<g transform="rotate(-42 -11 -2)">
<rect x="-14.0" y="-14" width="6" height="12" rx="3.0" fill="url(#hand${s})" stroke="#c98f1a" stroke-width="1"/>
<path d="M-13.4 -8.600000000000001 H-8.6" stroke="#a86e0e" stroke-width="1.5" opacity=".75"/>
<path d="M-12.4 -11.5 V-5" stroke="#fff3b0" stroke-width="1.7" stroke-linecap="round" opacity=".9"/>
</g><g transform="rotate(-16 -8 -8)">
<rect x="-11.2" y="-25" width="6.4" height="17" rx="3.2" fill="url(#hand${s})" stroke="#c98f1a" stroke-width="1"/>
<path d="M-10.6 -17.35 H-5.3999999999999995" stroke="#a86e0e" stroke-width="1.5" opacity=".75"/>
<path d="M-9.4 -22.5 V-11" stroke="#fff3b0" stroke-width="1.7" stroke-linecap="round" opacity=".9"/>
</g><g transform="rotate(-4 -1.5 -10)">
<rect x="-4.7" y="-30" width="6.4" height="20" rx="3.2" fill="url(#hand${s})" stroke="#c98f1a" stroke-width="1"/>
<path d="M-4.1000000000000005 -21.0 H1.1" stroke="#a86e0e" stroke-width="1.5" opacity=".75"/>
<path d="M-2.9 -27.5 V-13" stroke="#fff3b0" stroke-width="1.7" stroke-linecap="round" opacity=".9"/>
</g><g transform="rotate(8 5 -10)">
<rect x="1.7999999999999998" y="-29" width="6.4" height="19" rx="3.2" fill="url(#hand${s})" stroke="#c98f1a" stroke-width="1"/>
<path d="M2.4 -20.450000000000003 H7.6" stroke="#a86e0e" stroke-width="1.5" opacity=".75"/>
<path d="M3.6 -26.5 V-13" stroke="#fff3b0" stroke-width="1.7" stroke-linecap="round" opacity=".9"/>
</g><g transform="rotate(24 11 -7)">
<rect x="7.8" y="-22" width="6.4" height="15" rx="3.2" fill="url(#hand${s})" stroke="#c98f1a" stroke-width="1"/>
<path d="M8.4 -15.25 H13.6" stroke="#a86e0e" stroke-width="1.5" opacity=".75"/>
<path d="M9.6 -19.5 V-10" stroke="#fff3b0" stroke-width="1.7" stroke-linecap="round" opacity=".9"/>
</g>
<path d="M-13 -12 Q-15 4 -4 8 L8 8 Q16 4 13 -10 Q6 -15 -2 -14 Q-10 -15 -13 -12Z" fill="url(#hand${s})" stroke="#b97e14" stroke-width="1.8"/>
<path d="M-9 -9 Q-10 1 -4 5" fill="none" stroke="#fff3b0" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>
<path d="M6 -13 Q15 -8 12 2 Q9 8 2 8 Q8 0 6 -13Z" fill="#d9930d" opacity=".45"/>
<path d="M-6 -3 Q1 0 8 -3" fill="none" stroke="#c07f0a" stroke-width="1.6" opacity=".7"/>
</g></g>
<g class="bot-hand-left">
<ellipse cx="132" cy="38" rx="14" ry="24" fill="url(#hand${s})" stroke="#b97e14" stroke-width="1.8"/>
<path d="M124 18 Q136 28 134 44 Q132 58 122 62 Q130 40 124 18Z" fill="#d9930d" opacity=".4"/>
<g stroke="#c98f1a" stroke-width="1.1" fill="url(#hand${s})">
<rect x="103" y="12" width="27" height="9.5" rx="4.7" transform="rotate(-8 116 17)"/>
<rect x="101" y="25" width="29" height="10" rx="5" transform="rotate(-3 115 30)"/>
<rect x="102" y="39" width="28" height="10" rx="5" transform="rotate(2 116 44)"/>
<rect x="105" y="53" width="24" height="9" rx="4.5" transform="rotate(8 117 57)"/>
</g>
<g stroke="#a86e0e" stroke-width="1.6" opacity=".8"><path d="M113 12v10M121 13v10M112 25v10M121 25v10M113 39v10M122 39v10M115 53v9"/></g>
<g stroke="#fff3b0" stroke-width="2" stroke-linecap="round" opacity=".95"><path d="M106 16h18M104 29h20M105 43h19M108 57h15"/></g>
</g>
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
