// The peek robots: Pearl/Buddy static at the menu bar / right edge;
// Nova + Atlas move only via 2s long-press edge drag. Pure inline
// SVG + CSS — no 3D, no GLB. Buddy is the user's PNG cutout, embedded.
// Layering (mobile.css): robot z-29 < bottom nav z-30 < hands z-31 <
// chat panel z-32, so the bar covers the body's bottom edge while the
// little hands rest on top of the bar's top border.
(() => {
  // Four different vibes, structures and colours. Ids are unchanged so a
  // previously saved choice still applies.
  const STYLES = {
    classic: { name: 'Pearl', hands: '#11161c' },
    violet: { name: 'Buddy', hands: '#f7c948' },
    mint: { name: 'Nova', hands: '#a8c8f0' },
    sunny: { name: 'Atlas', hands: '#e8eef4' }
  };

  // Robot 1 — Pearl: glossy white egg head with huge black domed eyes,
  // cyan crescent glow, orange reflections, black ear discs, ribbed neck
  // and black segmented claw fingers gripping the menu bar's top edge.
  // Original detailed SVG recreating the user's reference photo's look;
  // the photo/watermark itself is not embedded. Animated eye/mouth groups
  // use wrapper positioning (CSS transforms override transform attributes).
  function pearlEye(cx, side, s) {
    const crescent = side < 0
      ? 'M-19 8 A21 21 0 0 1 -15 -15'
      : 'M19 8 A21 21 0 0 0 15 -15';
    return `<g transform="translate(${cx},68)"><g class="pearl-eye">
      <ellipse cx="1.5" cy="4" rx="27" ry="25" fill="#31404e" opacity=".28" filter="url(#pearlSoft${s})"/>
      <circle r="26.5" fill="url(#pearlRim${s})"/>
      <path d="M-23 -13 A26.5 26.5 0 0 1 13 -23" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".95"/>
      <path d="M24 10 A26.5 26.5 0 0 1 -10 24.5" fill="none" stroke="#46586a" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>
      <circle r="23.5" fill="#05080c"/>
      <circle r="22" fill="url(#pearlEye${s})"/>
      <ellipse cx="-6" cy="-9" rx="13" ry="9" fill="url(#pearlGlow${s})" opacity=".5"/>
      <path d="${crescent}" fill="none" stroke="#19d7f2" stroke-width="5" stroke-linecap="round" opacity=".55" filter="url(#pearlSoft${s})"/>
      <path d="${crescent}" fill="none" stroke="#63ecff" stroke-width="2" stroke-linecap="round"/>
      <path d="M-14 15 A21 21 0 0 0 14 15" fill="none" stroke="#0e7490" stroke-width="2" stroke-linecap="round" opacity=".55"/>
      <g fill="#ff9f1c" opacity=".85"><circle cx="-4" cy="4" r="1"/><circle cx="1" cy="7" r=".8"/><circle cx="6" cy="3" r=".9"/><circle cx="-8" cy="8" r=".7"/><circle cx="10" cy="8" r=".7"/><circle cx="-1" cy="10" r=".6"/></g>
      <g fill="#fff3c4"><circle cx="-1" cy="0" r=".9"/><circle cx="4" cy="9" r=".8"/><circle cx="-7" cy="10" r=".7"/></g>
      <path d="M4 -19 Q13 -17 15 -8 Q10 -5 5 -7 Q2 -13 4 -19Z" fill="#ffffff" opacity=".55" filter="url(#pearlSoft${s})"/>
      <ellipse cx="-9" cy="-13" rx="5" ry="3.4" fill="#ffffff" opacity=".95" transform="rotate(-28 -9 -13)"/>
      <circle cx="8" cy="12" r="1.8" fill="#dffaff" opacity=".9"/>
    </g></g>`;
  }
  function pearlClawHand(cx, s) {
    const finger = (dx, len, bend) => {
      const x = cx + dx, tipX = x + bend, tipY = 18 + len;
      return `<path d="M${x - 5.4} 12 Q${x - 5.6} ${tipY - 16} ${tipX - 2.2} ${tipY - 3} Q${tipX} ${tipY + 2.5} ${tipX + 2.8} ${tipY - 4} Q${x + 5.4} ${tipY - 18} ${x + 5.4} 12 Q${x} 6.5 ${x - 5.4} 12Z" fill="url(#pearlClaw${s})" stroke="#000000" stroke-width="1.1"/>
      <path d="M${x - 5} 27 Q${x} 30 ${x + 5} 27 M${x - 4.4} 39 Q${x + bend * .5} 42 ${x + 4.4} 39" fill="none" stroke="#59636e" stroke-width="1.7" opacity=".9"/>
      <path d="M${x - 2.6} 15 Q${x - 3.4} ${tipY - 16} ${tipX - 1.4} ${tipY - 7}" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity=".65"/>
      <path d="M${x + 3.2} 16 Q${x + 3.8} ${tipY - 18} ${tipX + 2.2} ${tipY - 8}" fill="none" stroke="#77828e" stroke-width="1.2" stroke-linecap="round" opacity=".65"/>`;
    };
    return `<g class="pearl-claw-hand">
      <path d="M${cx - 28} 22 Q${cx - 22} 7 ${cx} 6 Q${cx + 22} 7 ${cx + 28} 22 Q${cx + 16} 28 ${cx} 27 Q${cx - 16} 28 ${cx - 28} 22Z" fill="url(#pearlClaw${s})" stroke="#000000" stroke-width="1.2"/>
      <ellipse cx="${cx - 10}" cy="10" rx="13" ry="5" fill="url(#pearlGlow${s})" opacity=".3"/>
      <path d="M${cx - 24} 13 Q${cx} 5 ${cx + 24} 13" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".35"/>
      ${finger(-19, 24, -4)}${finger(-6.5, 31, -1.5)}${finger(6.5, 32, 1.5)}${finger(19, 25, 4)}
    </g>`;
  }
  function robot1Svg(suffix = '', picker = false) {
    const s = suffix;
    return `<svg class="ai-bot ai-bot-classic" viewBox="0 0 180 ${picker ? 176 : 158}" aria-hidden="true" focusable="false">
<defs>
<radialGradient id="pearlShell${s}" cx="34%" cy="16%" r="98%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#f7fafc"/>
<stop offset="62%" stop-color="#e8eff4"/><stop offset="84%" stop-color="#c9d6e0"/><stop offset="100%" stop-color="#97aabd"/>
</radialGradient>
<linearGradient id="pearlRim${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="28%" stop-color="#cbd6df"/>
<stop offset="55%" stop-color="#5d7184"/><stop offset="78%" stop-color="#e3ebf1"/><stop offset="100%" stop-color="#3c4d5e"/>
</linearGradient>
<radialGradient id="pearlEye${s}" cx="38%" cy="28%" r="82%">
<stop offset="0%" stop-color="#3d4b5c"/><stop offset="28%" stop-color="#101922"/>
<stop offset="68%" stop-color="#030609"/><stop offset="100%" stop-color="#000000"/>
</radialGradient>
<linearGradient id="pearlEar${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#4b5866"/><stop offset="38%" stop-color="#11161c"/>
<stop offset="72%" stop-color="#05070a"/><stop offset="100%" stop-color="#2b3642"/>
</linearGradient>
<linearGradient id="pearlNeck${s}" x1="0%" y1="0%" x2="100%" y2="0%">
<stop offset="0%" stop-color="#05070a"/><stop offset="28%" stop-color="#394552"/>
<stop offset="52%" stop-color="#0b1016"/><stop offset="80%" stop-color="#2a3541"/><stop offset="100%" stop-color="#04060a"/>
</linearGradient>
<linearGradient id="pearlClaw${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#66727f"/><stop offset="26%" stop-color="#232c36"/>
<stop offset="58%" stop-color="#05080c"/><stop offset="84%" stop-color="#394552"/><stop offset="100%" stop-color="#090e14"/>
</linearGradient>
<radialGradient id="pearlAO${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#43576a" stop-opacity=".42"/>
<stop offset="70%" stop-color="#43576a" stop-opacity=".16"/>
<stop offset="100%" stop-color="#43576a" stop-opacity="0"/>
</radialGradient>
<radialGradient id="pearlGlow${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#ffffff" stop-opacity=".96"/>
<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
</radialGradient>
<filter id="pearlSoft${s}" x="-40%" y="-40%" width="180%" height="180%">
<feGaussianBlur stdDeviation="2.1"/>
</filter>
<clipPath id="pearlHeadClip${s}"><path d="M90 5 C128 5 158 34 160 72 C162 106 132 128 90 129 C48 128 18 106 20 72 C22 34 52 5 90 5Z"/></clipPath>
</defs>
<g class="pearl-neck">
<path d="M58 112 L122 112 L134 158 L46 158Z" fill="url(#pearlNeck${s})"/>
<g fill="none" stroke="#05070a" stroke-width="5"><path d="M56 121 Q90 131 124 121"/><path d="M53 132 Q90 143 127 132"/><path d="M50 143 Q90 154 130 143"/></g>
<g fill="none" stroke="#c3d2de" stroke-width="2" opacity=".95"><path d="M58 118 Q90 128 122 118"/><path d="M55 129 Q90 140 125 129"/><path d="M52 140 Q90 151 128 140"/></g>
<path d="M36 158 Q50 136 72 130 L108 130 Q130 136 144 158Z" fill="url(#pearlEar${s})"/>
<path d="M48 143 Q68 133 90 133" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity=".65"/>
</g>
<g class="pearl-ears">
<ellipse cx="18" cy="72" rx="13" ry="26" fill="url(#pearlEar${s})" stroke="#05070a" stroke-width="1.6"/>
<ellipse cx="17" cy="72" rx="7.5" ry="19" fill="#05080c"/>
<path d="M12 55 Q9 72 13 90" fill="none" stroke="#ff9f1c" stroke-width="2.2" stroke-linecap="round"/>
<path d="M20 50 Q15 72 20 95" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".75"/>
<ellipse cx="162" cy="72" rx="13" ry="26" fill="url(#pearlEar${s})" stroke="#05070a" stroke-width="1.6"/>
<ellipse cx="163" cy="72" rx="7.5" ry="19" fill="#05080c"/>
<path d="M168 55 Q171 72 167 90" fill="none" stroke="#ff9f1c" stroke-width="2.2" stroke-linecap="round"/>
<path d="M160 50 Q165 72 160 95" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".75"/>
</g>
<path d="M90 5 C128 5 158 34 160 72 C162 106 132 128 90 129 C48 128 18 106 20 72 C22 34 52 5 90 5Z" fill="url(#pearlShell${s})"/>
<g clip-path="url(#pearlHeadClip${s})">
<ellipse cx="132" cy="112" rx="58" ry="42" fill="url(#pearlAO${s})"/>
<ellipse cx="52" cy="26" rx="62" ry="34" fill="url(#pearlGlow${s})" opacity=".9"/>
<ellipse cx="24" cy="78" rx="16" ry="48" fill="url(#pearlAO${s})" opacity=".75"/>
<ellipse cx="158" cy="78" rx="16" ry="48" fill="url(#pearlAO${s})" opacity=".9"/>
<ellipse cx="90" cy="126" rx="58" ry="13" fill="url(#pearlAO${s})"/>
<path d="M34 42 Q48 14 84 9 Q58 24 46 52 Q36 54 34 42Z" fill="#ffffff" opacity=".65" filter="url(#pearlSoft${s})"/>
<path d="M146 38 Q160 70 148 104" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" opacity=".55"/>
<path d="M30 96 Q44 118 76 124" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity=".5"/>
</g>
<path d="M90 5 C128 5 158 34 160 72 C162 106 132 128 90 129 C48 128 18 106 20 72 C22 34 52 5 90 5Z" fill="none" stroke="#8fa3b5" stroke-width="1.5"/>
<g class="pearl-seams" fill="none" stroke="#5d7184" stroke-linecap="round">
<path d="M52 30 Q90 20 128 30" stroke-width="1.3" opacity=".8"/>
<path d="M52 35 Q90 24 128 35" stroke-width="1" opacity=".65"/>
<path d="M90 17 V27" stroke-width="1.7"/>
<path d="M64 22 l4 3 M116 22 l-4 3" stroke-width="1.4"/>
</g>
<g fill="#43576a"><circle cx="58" cy="25" r="1.3"/><circle cx="122" cy="25" r="1.3"/><circle cx="86" cy="48" r="1.2"/><circle cx="90" cy="44" r="1.2"/><circle cx="94" cy="48" r="1.2"/></g>
${pearlEye(59, -1, s)}${pearlEye(121, 1, s)}
<g transform="translate(90,106)"><path class="pearl-mouth" d="M-7 0 H7" fill="none" stroke="#2b3947" stroke-width="2.4" stroke-linecap="round"/></g>
<path d="M83 110.5 H97" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity=".65"/>
${picker ? `<g transform="translate(0,112)">${pearlClawHand(32, s)}${pearlClawHand(148, s)}</g>` : ''}
</svg>`;
  }


  // Robot 3 — Nova: flying glossy robot like the user's reference —
  // wide white dome head, black visor with tall glowing cyan oval eyes,
  // two thin blue antennae, SMALL blue ear discs, separate white egg
  // body with small oval arms. Hovers above the menu bar (mobile.css).
  function robot3Svg(suffix = '') {
    const s = suffix;
    const eye = cx => `<g transform="translate(${cx},82)"><g class="nova-eye">
      <ellipse rx="13" ry="19" fill="#22d3ee" opacity=".45" filter="url(#novaSoft${s})"/>
      <ellipse rx="9" ry="15" fill="url(#novaEye${s})"/>
      <ellipse cx="-1" cy="-2" rx="5" ry="10.5" fill="#ffffff"/>
      <ellipse cx="-2.5" cy="-7" rx="2" ry="4" fill="#e0fbff"/>
    </g></g>`;
    return `<svg class="ai-bot ai-bot-mint" viewBox="0 0 160 204" aria-hidden="true" focusable="false">
<defs>
<radialGradient id="novaShell${s}" cx="34%" cy="14%" r="100%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="36%" stop-color="#f6f9fb"/>
<stop offset="66%" stop-color="#e2eaf0"/><stop offset="88%" stop-color="#bccbd8"/><stop offset="100%" stop-color="#93a8ba"/>
</radialGradient>
<radialGradient id="novaBody${s}" cx="36%" cy="10%" r="105%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="40%" stop-color="#f2f6f9"/>
<stop offset="72%" stop-color="#d7e2ea"/><stop offset="100%" stop-color="#9db2c4"/>
</radialGradient>
<linearGradient id="novaVisor${s}" x1="0%" y1="0%" x2="30%" y2="100%">
<stop offset="0%" stop-color="#2a3644"/><stop offset="34%" stop-color="#0a0f16"/>
<stop offset="78%" stop-color="#03060a"/><stop offset="100%" stop-color="#141e2a"/>
</linearGradient>
<radialGradient id="novaEye${s}" cx="50%" cy="42%" r="65%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="38%" stop-color="#a5f3fc"/>
<stop offset="72%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#0891b2"/>
</radialGradient>
<linearGradient id="novaBlue${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#7dd3fc"/><stop offset="48%" stop-color="#0ea5c9"/>
<stop offset="100%" stop-color="#0369a1"/>
</linearGradient>
<radialGradient id="novaAO${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#3d5266" stop-opacity=".4"/>
<stop offset="70%" stop-color="#3d5266" stop-opacity=".15"/>
<stop offset="100%" stop-color="#3d5266" stop-opacity="0"/>
</radialGradient>
<radialGradient id="novaGlow${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#ffffff" stop-opacity=".95"/>
<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
</radialGradient>
<filter id="novaSoft${s}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
<clipPath id="novaHeadClip${s}"><path d="M80 34 C108 34 132 54 133 82 C134 108 112 124 80 124 C48 124 26 108 27 82 C28 54 52 34 80 34Z"/></clipPath>
<clipPath id="novaBodyClip${s}"><path d="M80 128 C100 128 112 144 112 166 C112 188 98 202 80 202 C62 202 48 188 48 166 C48 144 60 128 80 128Z"/></clipPath>
</defs>
<ellipse class="nova-shadow" cx="80" cy="200" rx="34" ry="5" fill="#22d3ee" opacity=".22" filter="url(#novaSoft${s})"/>
<g class="nova-antennae">
<path d="M56 40 V16" stroke="#0ea5c9" stroke-width="3.6" stroke-linecap="round"/>
<path d="M104 40 V16" stroke="#0ea5c9" stroke-width="3.6" stroke-linecap="round"/>
<circle class="nova-ant-ball" cx="56" cy="11" r="9" fill="#22d3ee" opacity=".35" filter="url(#novaSoft${s})"/>
<circle class="nova-ant-ball" cx="104" cy="11" r="9" fill="#22d3ee" opacity=".35" filter="url(#novaSoft${s})"/>
<circle cx="56" cy="11" r="5" fill="url(#novaBlue${s})"/><circle cx="104" cy="11" r="5" fill="url(#novaBlue${s})"/>
<circle cx="54.4" cy="9.4" r="1.6" fill="#ffffff"/><circle cx="102.4" cy="9.4" r="1.6" fill="#ffffff"/>
</g>
<g class="nova-arms">
<ellipse cx="42" cy="154" rx="8" ry="18" fill="url(#novaBody${s})" stroke="#93a8ba" stroke-width="1.2" transform="rotate(10 42 154)"/>
<ellipse cx="118" cy="154" rx="8" ry="18" fill="url(#novaBody${s})" stroke="#93a8ba" stroke-width="1.2" transform="rotate(-10 118 154)"/>
<path d="M33 142 Q30 158 34 174" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
<path d="M127 142 Q130 158 126 174" fill="none" stroke="#7e97ab" stroke-width="2" stroke-linecap="round" opacity=".7"/>
</g>
<path d="M80 128 C100 128 112 144 112 166 C112 188 98 202 80 202 C62 202 48 188 48 166 C48 144 60 128 80 128Z" fill="url(#novaBody${s})"/>
<g clip-path="url(#novaBodyClip${s})">
<ellipse cx="104" cy="188" rx="36" ry="30" fill="url(#novaAO${s})"/>
<ellipse cx="58" cy="142" rx="34" ry="20" fill="url(#novaGlow${s})" opacity=".85"/>
<ellipse cx="80" cy="130" rx="38" ry="8" fill="url(#novaAO${s})"/>
<path d="M52 146 Q48 172 62 192" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".6"/>
<path d="M110 150 Q114 172 102 190" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>
</g>
<path d="M80 128 C100 128 112 144 112 166 C112 188 98 202 80 202 C62 202 48 188 48 166 C48 144 60 128 80 128Z" fill="none" stroke="#93a8ba" stroke-width="1.3"/>
<ellipse cx="80" cy="126" rx="30" ry="6" fill="#33465a" opacity=".55" filter="url(#novaSoft${s})"/>
<g class="nova-ears">
<ellipse cx="25" cy="84" rx="7" ry="14" fill="url(#novaBlue${s})" stroke="#075985" stroke-width="1.2"/>
<ellipse cx="135" cy="84" rx="7" ry="14" fill="url(#novaBlue${s})" stroke="#075985" stroke-width="1.2"/>
<path d="M22.5 76 Q20.5 84 22.5 93" fill="none" stroke="#e0fbff" stroke-width="2" stroke-linecap="round" opacity=".9"/>
<path d="M132.5 76 Q130.5 84 132.5 93" fill="none" stroke="#e0fbff" stroke-width="2" stroke-linecap="round" opacity=".7"/>
</g>
<path d="M80 34 C108 34 132 54 133 82 C134 108 112 124 80 124 C48 124 26 108 27 82 C28 54 52 34 80 34Z" fill="url(#novaShell${s})"/>
<g clip-path="url(#novaHeadClip${s})">
<ellipse cx="122" cy="112" rx="44" ry="32" fill="url(#novaAO${s})"/>
<ellipse cx="52" cy="46" rx="52" ry="26" fill="url(#novaGlow${s})" opacity=".9"/>
<ellipse cx="24" cy="86" rx="13" ry="36" fill="url(#novaAO${s})" opacity=".7"/>
<ellipse cx="138" cy="86" rx="13" ry="36" fill="url(#novaAO${s})" opacity=".9"/>
<ellipse cx="80" cy="122" rx="46" ry="10" fill="url(#novaAO${s})"/>
<path d="M36 56 Q46 38 72 35 Q54 46 45 64 Q37 64 36 56Z" fill="#ffffff" opacity=".7" filter="url(#novaSoft${s})"/>
<path d="M130 56 Q138 84 128 108" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".55"/>
</g>
<path d="M80 34 C108 34 132 54 133 82 C134 108 112 124 80 124 C48 124 26 108 27 82 C28 54 52 34 80 34Z" fill="none" stroke="#93a8ba" stroke-width="1.4"/>
<g class="nova-visor">
<rect x="42" y="60" width="76" height="44" rx="19" fill="url(#novaVisor${s})"/>
<rect x="42" y="60" width="76" height="44" rx="19" fill="none" stroke="#33465a" stroke-width="1.4"/>
<path d="M46 66 Q70 61 96 64 Q76 68 58 76 Q47 74 46 66Z" fill="#ffffff" opacity=".28" filter="url(#novaSoft${s})"/>
<path d="M48 98 Q80 106 112 98" fill="none" stroke="#22d3ee" stroke-width="1.6" stroke-linecap="round" opacity=".35"/>
${eye(62)}${eye(98)}
</g>
</svg>`;
  }



  // Robot 4 — Atlas: POSE-EXACT chibi side-on stepping peek from the
  // user's second reference, mirrored to the RIGHT edge: head turned
  // to viewer (black face, glowing red eyes, tiny mouth, ear disc),
  // body in PROFILE facing the edge, both arms reaching to grip the
  // edge at chest height, legs in walking stance (one bent back, one
  // forward), shoes pointing sideways, feet above the menu bar.
  // Original SVG recreation; photo/watermark not embedded.
  function atlasGripHand(x, y, s) {
    // Black articulated fingers pointing toward (and wrapping) the
    // right screen edge, stacked like the reference grip.
    const finger = (dy, len, rot) => `<g transform="rotate(${rot} ${x} ${y + dy + 4})">
      <rect x="${x}" y="${y + dy}" width="${len}" height="8" rx="4" fill="url(#atlasDark${s})" stroke="#5b7186" stroke-width="1.1"/>
      <path d="M${x + len * .45} ${y + dy + .8} V${y + dy + 7.2} M${x + len * .75} ${y + dy + .8} V${y + dy + 7.2}" stroke="#0a0f16" stroke-width="1.7"/>
      <path d="M${x + 3} ${y + dy + 2.6} H${x + len - 4}" stroke="#d7e5ef" stroke-width="1.8" stroke-linecap="round" opacity=".9"/>
    </g>`;
    return `<g class="atlas-grip-hand">
      <ellipse cx="${x + 2}" cy="${y + 11}" rx="9" ry="13" fill="url(#atlasDark${s})" stroke="#5b7186" stroke-width="1.4"/>
      ${finger(-6, 19, -26)}${finger(1, 22, -9)}${finger(8, 22, 7)}${finger(15, 18, 24)}
      <circle cx="${x - 2}" cy="${y + 4}" r="2" fill="#ffffff" opacity=".85"/>
    </g>`;
  }
  function atlasRedEye(cx, cy, s) {
    return `<g transform="translate(${cx},${cy})"><g class="atlas-eye">
      <circle r="12" fill="#ff2d00" opacity=".4" filter="url(#atlasSoft${s})"/>
      <circle r="7.6" fill="url(#atlasRedEye${s})"/>
      <circle r="3" cy="-.5" fill="#fff3c4"/>
      <circle cx="-2.4" cy="-3" r="1.5" fill="#ffffff"/>
    </g></g>`;
  }
  function robot4Svg(suffix = '') {
    const s = suffix;
    return `<svg class="ai-bot ai-bot-sunny" viewBox="0 0 140 188" aria-hidden="true" focusable="false">
<defs>
<radialGradient id="atlasShell${s}" cx="30%" cy="10%" r="110%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="36%" stop-color="#eef4f8"/>
<stop offset="66%" stop-color="#c9d8e4"/><stop offset="88%" stop-color="#93aabd"/><stop offset="100%" stop-color="#6e8699"/>
</radialGradient>
<linearGradient id="atlasFace${s}" x1="0%" y1="0%" x2="45%" y2="100%">
<stop offset="0%" stop-color="#3c4c5e"/><stop offset="30%" stop-color="#0c141e"/>
<stop offset="72%" stop-color="#02050a"/><stop offset="100%" stop-color="#223242"/>
</linearGradient>
<radialGradient id="atlasRedEye${s}" cx="42%" cy="36%" r="75%">
<stop offset="0%" stop-color="#fff7cc"/><stop offset="30%" stop-color="#ffb02e"/>
<stop offset="62%" stop-color="#ff5a00"/><stop offset="100%" stop-color="#c40f00"/>
</radialGradient>
<linearGradient id="atlasDark${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#55677a"/><stop offset="42%" stop-color="#141e2a"/>
<stop offset="78%" stop-color="#04070c"/><stop offset="100%" stop-color="#33465a"/>
</linearGradient>
<radialGradient id="atlasAO${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#33506b" stop-opacity=".45"/>
<stop offset="70%" stop-color="#33506b" stop-opacity=".18"/>
<stop offset="100%" stop-color="#33506b" stop-opacity="0"/>
</radialGradient>
<radialGradient id="atlasGlow${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#ffffff" stop-opacity=".95"/>
<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
</radialGradient>
<filter id="atlasSoft${s}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
<clipPath id="atlasHeadClip${s}"><path d="M62 2 C94 2 116 22 116 48 C116 76 94 94 62 95 C32 94 10 74 10 47 C10 20 32 2 62 2Z"/></clipPath>
<clipPath id="atlasFaceClip${s}"><path d="M18 36 Q62 22 102 38 Q106 68 88 84 Q60 94 36 84 Q16 68 18 36Z"/></clipPath>
</defs>
<ellipse cx="72" cy="184" rx="44" ry="5.5" fill="#000000" opacity=".35" filter="url(#atlasSoft${s})"/>
<g class="atlas-legs">
<!-- far leg bent back, shoe pointing sideways (toward edge) -->
<path d="M64 140 Q50 150 46 162 L60 168 Q66 156 74 148Z" fill="#b9c9d6" stroke="#7e93a8" stroke-width="1.5"/>
<circle cx="52" cy="158" r="6.5" fill="url(#atlasDark${s})"/>
<path d="M46 162 L60 168 L58 176 L44 172Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.4"/>
<path d="M30 172 Q28 183 40 184 L60 184 Q64 176 56 172Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<path d="M30 180 H62" stroke="#11161c" stroke-width="3.6" stroke-linecap="round"/>
<path d="M36 176 Q46 173 54 176" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
<!-- near leg stepping forward toward the edge -->
<path d="M78 142 Q94 148 100 158 L88 166 Q80 156 70 150Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<circle cx="94" cy="158" r="7" fill="url(#atlasDark${s})"/>
<circle cx="94" cy="158" r="3" fill="none" stroke="#ff6a00" stroke-width="1.3"/>
<path d="M88 162 L102 158 L106 172 L92 176Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.4"/>
<path d="M88 172 Q86 184 100 185 L124 185 Q130 176 118 171Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<path d="M88 181 H126" stroke="#11161c" stroke-width="3.6" stroke-linecap="round"/>
<path d="M96 176 Q108 173 118 176" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
</g>
<g class="atlas-body">
<!-- hips + profile torso facing the right edge -->
<path d="M54 128 Q76 120 96 130 Q100 144 90 152 Q68 156 56 146 Q50 136 54 128Z" fill="url(#atlasDark${s})"/>
<path d="M56 128 Q76 121 94 130 L92 138 Q74 131 58 137Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.3"/>
<path d="M58 94 Q84 86 98 100 Q106 120 96 138 Q72 148 56 138 Q46 114 58 94Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.6"/>
<ellipse cx="92" cy="130" rx="22" ry="20" fill="url(#atlasAO${s})"/>
<ellipse cx="64" cy="102" rx="20" ry="13" fill="url(#atlasGlow${s})" opacity=".75"/>
<path d="M56 100 Q74 92 94 100 L96 110 Q74 102 54 110Z" fill="url(#atlasDark${s})"/>
<path d="M52 116 Q50 132 60 142" fill="none" stroke="#7e93a8" stroke-width="1.6" opacity=".8"/>
<circle cx="78" cy="122" r="5.4" fill="#0b1220" stroke="#ff6a00" stroke-width="1.7"/>
<circle cx="78" cy="122" r="1.8" fill="#ffb02e"/>
<path d="M60 88 L86 88 L88 99 Q72 104 58 99Z" fill="url(#atlasDark${s})"/>
<!-- far arm reaching to the edge -->
<path d="M72 104 Q92 108 104 116 L98 126 Q84 120 68 114Z" fill="#b9c9d6" stroke="#7e93a8" stroke-width="1.4"/>
<circle cx="96" cy="118" r="6" fill="url(#atlasDark${s})"/>
<!-- shoulder pauldron + near arm reaching to the edge -->
<ellipse cx="86" cy="104" rx="15" ry="13" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5" transform="rotate(-18 86 104)"/>
<path d="M76 96 Q88 90 98 98" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
<circle cx="88" cy="108" r="6.5" fill="url(#atlasDark${s})"/>
<path d="M88 108 Q104 114 114 124 L106 134 Q94 126 82 118Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<path d="M92 112 Q104 118 110 126" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>
</g>
<g class="atlas-head">
<path d="M62 2 C94 2 116 22 116 48 C116 76 94 94 62 95 C32 94 10 74 10 47 C10 20 32 2 62 2Z" fill="url(#atlasShell${s})"/>
<g clip-path="url(#atlasHeadClip${s})">
<ellipse cx="100" cy="84" rx="32" ry="28" fill="url(#atlasAO${s})"/>
<ellipse cx="40" cy="14" rx="42" ry="20" fill="url(#atlasGlow${s})" opacity=".95"/>
<path d="M20 30 Q38 8 70 6" fill="none" stroke="#8ba1b4" stroke-width="1.6" opacity=".85"/>
<path d="M16 52 Q15 28 34 14" fill="none" stroke="#8ba1b4" stroke-width="1.3" opacity=".65"/>
<ellipse cx="13" cy="62" rx="8" ry="30" fill="url(#atlasAO${s})" opacity=".75"/>
<path d="M24 34 Q32 14 54 10 Q38 20 32 38 Q25 40 24 34Z" fill="#ffffff" opacity=".7" filter="url(#atlasSoft${s})"/>
<ellipse cx="60" cy="92" rx="38" ry="8" fill="url(#atlasAO${s})"/>
</g>
<path d="M62 2 C94 2 116 22 116 48 C116 76 94 94 62 95 C32 94 10 74 10 47 C10 20 32 2 62 2Z" fill="none" stroke="#7e93a8" stroke-width="1.6"/>
<g class="atlas-face atlas-visor">
<path d="M18 36 Q62 22 102 38 Q106 68 88 84 Q60 94 36 84 Q16 68 18 36Z" fill="url(#atlasFace${s})"/>
<g clip-path="url(#atlasFaceClip${s})">
<ellipse class="atlas-visor-glow" cx="60" cy="60" rx="36" ry="26" fill="#ff3d00" opacity=".13" filter="url(#atlasSoft${s})"/>
${atlasRedEye(42, 57, s)}${atlasRedEye(77, 57, s)}
<rect class="atlas-mouth" x="55" y="72" width="9" height="4.4" rx="2.2" fill="#ffd9d2"/>
<path d="M24 40 Q42 29 72 31 Q48 37 34 54 Q24 50 24 40Z" fill="#ffffff" opacity=".34" filter="url(#atlasSoft${s})"/>
<path d="M96 44 Q100 68 88 82" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>
</g>
<path d="M18 36 Q62 22 102 38 Q106 68 88 84 Q60 94 36 84 Q16 68 18 36Z" fill="none" stroke="#2c3a48" stroke-width="1.8"/>
</g>
<g class="atlas-ear">
<circle cx="108" cy="55" r="15" fill="url(#atlasShell${s})" stroke="#6e8699" stroke-width="1.8"/>
<circle cx="108" cy="55" r="11.6" fill="url(#atlasDark${s})"/>
<circle cx="108" cy="55" r="11.6" fill="none" stroke="#aebfcf" stroke-width="1.6"/>
<circle cx="108" cy="55" r="7.8" fill="#e8f0f6" stroke="#7e93a8" stroke-width="1.4"/>
<circle cx="108" cy="55" r="4.2" fill="none" stroke="#5b7186" stroke-width="1.6"/>
<circle cx="108" cy="55" r="1.6" fill="#33465a"/>
<path d="M98 44 A13 13 0 0 1 117 44" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>
</g>
</g>
<g class="atlas-grip">
${atlasGripHand(112, 100, s)}
${atlasGripHand(114, 120, s)}
</g>
</svg>`;
  }

  // Robot 2 — Buddy: transparent PNG cutout from the user's photo,
  // flipped to peek from the RIGHT edge, hand gripping the edge,
  // placed right above the bottom menu bar. Embedded as a data URI
  // (push tooling rejects binary files; widget.js is precached).
  const ROBOT2_IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAATgAAAGLCAMAAABk/36DAAADAFBMVEUjJigfHSrY5eiTmpyQ3Ns0VlRjZmckJyueoKKpqKyurt7a4+LY290sLzJdXGVsXFZzc7CeoaMLC1s+QkRsfYFlmJplyLurequq2NglYiUoRj4afoQA//9/f/9Z7N///wA+P0I9Q0Y+QkMA/wA9w7tVPVV/fwBZXGF///++wcH/AAD/tP/f3eI+P0JMPz99foN+gIB8oZ+qVVW7vcC8v8KCv8P/f//Gqqr//3///6oAAAAHCAuUl5mkp6mdoqSGiYt0dnjr6+4PFRf4+PlTVlhmaWtHSUu0tbeanaFV/PfGx8kQJik0NjgnKCoSHCJr+vV9gYPV1tf+/v4NNTZ7foFdYWMQR0oNVlZbXmA6QkQPZ2c7PUG8vcAsGSMTd3S9wcJ+fn4ud3YRO0Ish4dq6ucrFhUvlpNUVVUrZ2lLt7L29/jd3uD29vdW1tEJIh329/j19fZRycepqarq6O719vc0qKb19fYWhoRJh4hNl5ZQqKcmV1jr6+1m2dTe4OLr6u4PY1sNXGJo5Nrq6uzr6+1HOTYIQjtDPUInDBJY6+ehnaK8vbzr6+3r6+0xo5pst7dFIxY9PT1wyMiXtbR3lZQ4tbBpqqmlp6tPw7pRVldSVVdSVlijpqujpqtFGxSBfYKkp6tDKClLdnWYmZmXoJ5SVVekpqojXGRiXWItg3tkZ2ukp6sWgnpGSUtTV1llZ2my+vpGSUta49pIS05IopxlaGrAvsPLy8w5IhNTVlgblZJJQTxIS07V1tZJSEtISkxmaGqIeHU0foFoWFhnZ2lpa210dng0QT5HSU58gH6TlpaSlJaD+/jg3uKGh4nFxsjX2NgAAP8YGBkTFxo2NmxUVnFcYF6Eh4mI19fX2dqVmJq9wL7U1tjV19gRGBgsnaE8x8JHgnxOnKFNvcFlZ2pwdHVwcnSLgX2FhoiRlpmWmJuSlJbGyMnExcfW1vsWFxkoYlxZXWBQZWVdYGJzc3ZwvcKGh4i0trfIys3GyMrExcbV19kTFxlwc3WCa2ucnaSVR3e6AAABAHRSTlOdFg0X/xSaYa3eD/dXyx31BFgEpN0N/wUOFef/AQL/Ac1I2wH/DAJMAqkBA5m5FKuB/wNaqP8CCQIDAP7+/v7+/v7+/v7+/v7+//7+/v7+//7+BP/+/v///v7//v7///4D////////Bv//L/7Q//+vTv8IEW7/jv//////zf/+Lv///29N////////BZCx////BP//////Lv8xzI9xz///r///Cf9Sj//+/ypP/9Ktkf9w/5H/cf8G/3P//ystE6/L////CFe1/k3/MtH//o7OCQEu0AQL/8r/jG7/sNUR//////+sUM7/clGOq2uMB3P/cQ9wMP9PTytOtmxKaf8wHF+9yAAAVCNJREFUeNrtvQlgG9d54E/buY826d3ubrvnf3f/u//7BgeYATgzgIEZEABxgwIJgaJISZREUQcPnZYsRYelWLZk+Uhsy3diJ/GROHHiuLHT2rmPbs4mzZ2maZMmTZqj3bb/73vvzcybE4ODpJzmWZIlgqI4P3z3+973hiK/XD2toV8i+CW4X4KzrUKh8KrCkwW6/lXhl+A68poEUASYAyOF+EtwbgFjy/zQwsKWnTt3Htu55dDC1c5P+yU4N6/CQmHLli07d+/eu2PHtm0j27Zt27F37+6d8DHus9YN4NAVAGzS/uQLIGEAbOfuvXsRmHMxfseA38KCk/s/A3CuBy2AhBUCgLkA7thB5I/8PcfX/WehquTBkRhRyZFuF+EHAOFrfPKfkcQViIT1AswDIOG38IsoceYTfdIE1j8xJ7+9e3fuPFQonHb8ky9acOAD8JctO4+FtGH98duGBhAE8DSR7RcvOHCckcLOMzf0Biwe753f7i2RyP93uvDiBIdv+cKxvft7e/54z9wovL07FyKDN3xDa4OtsHNvz8rZHzcDXaQwWLEbWiNp692m5fPx/k3e3p1bBuwpVhlcYRdg23JmW3fyBcoZP7gVf43n0+l83Fq9s9sBnmKQjmJo1aXt0O5toewYwQTr1XmyAFg6fzCdTObjeWO9+tUf64Mg+ImFwYndKoLDb7AjNo4Yv9L4YyKfjiYRISznJ7y6FyHcthulbjDohlYZ2/4O2Oy46Mob/0sKafOD5rID3NodPPQTV7zEXR0kbQ5Bc8JJJ9P5ZFRM4m8n0p6rV3p7d17hErclCNtWL1z2lUwJyeR4ciLwk5ha5/PdKO6O3YUrExy+o1v8AhB8uq1BzJJJ8jMpRtMTyST8SL8r3WkZokfZxcP4iX497NBaYmPQArAlKbZ8WhBA1pLj40nX6kQvnORt2wt+Ylcf6IYGTS0IWz5AQZNpjk1UEIi8eXAz13gHdJ3ggZ/oJ7AbGjy23Tu8hc3FbGLCJUz460QyivKW7LTGx8cncPmj61iC6gPdAMGRZNATG/OfPDN4am9xSqcZtmgy5AJ+nr42jMbu6DkVGxqkafPD5lTQCR8VjCIsgXCLhuYG5CYmAnxFB3o7dh+C77z7je6hQWLbucODGucNxsffBSvtiw1gRUURLRv5bVhwE06N5aXu1SHQbVlYJ4kjhaOCGxtR0TSL/olu+mqoKW6iQTBK/x96/SnHzpZckAglEB+62ML6SNzVXtgIMEva/J85GqWMooIosD+ZK9kNuyCFDZS7HVsihfWQuAUXNiprxgqSM4tQDLGxjzjweSxvqQsKT4LI7S6sPbhCYfcOD8tmUQsSEotDVBRMXMlQ6LwBBpHzZ7etW5Eb6tu6FXYGYnuXL7KkDY8ghEbVSfTSvtFJALq9hbUDVyj8Dm4meCbwLO4IIWrUFQC3flZQVmYrofiS27ZzzcARaXNmV7YEfjyAmuE3qZaK0egAwdGoeMIhdR3IdSlyvYMDbK49mPjBMNh4jwA/Un1j8+U3YZe6rQcPBpDbGenGzA31zm2LL7bkeDgVxZWCTEGIDnJ5Kq1d6rxDkq6y1qGeuS3scHgEU9rGk6G5pRi12KqhM+F1rhZ3JXJDPevp3q6wecZmMcAWGxS2GCxPeqa1Y+gO+pHbsVBYdXCR7+92Zgl57/Q94FFTXepojF/8h82XvOXOLJ8Yls4hdOafdl8dXuR6Bbdzm13c6Hf2p51tGntYErl1paWxkCsV81JZm607aFbY43mIArZu3Yof6i4K7hHcFs7AvdoI2yY8Q1wvBsQjxCyBicZiPWBLeYNDcjEzQHT4V17mANVBThDhz7sLockN9WbgdrgDtz8NraNo2kxu5CFjgQLlejFFl5Dy5JaKeboKm76a2pqPgjBOsA/H9x8KXdQc6s8xmD5hIrRli9moMVmLdbEEIUUkFhdisj5ufNDHTUy4hA4eIB2lVXryQvxMaJEb6iFhWNjN+4R8d+KWsmHrznwZgDhIfssBz+YlbM41HuW0Of/l14QVuaHuuRVMx2D60j8NqaMpIi6xfrCFgGaxs1yPbWvM5lzTQswAl0znv3TI6B4eODjTMRglN4dDCKOkljSExhXtEpvFzsvU8YYuKpIYk+hrPv/3qyRxHDcmbuPhdJR60pRh7NcGHGq1FeBxpo7X1rQRThJyX3o6cnoVwJmOwRC38ZDGzUxJY0KsryX0tGxSZ5e5rfGkaL2eTv99uJR1qFsDt9vwptZG33gnbswJxnowaDZivYMTbArr0Na8IFovpz8RTuS6BUcdgxG8jXcUuBT/nceEVKxHdikSe/QOLhXzJkfMXFS0tHUi/b1P7hq8qlIDFw8bvNEHNjxpHwqasq2e0AWQSwsisSBM5H4emRy4xDFuXoVxNzbyRqc8Y/8egAl9Lh+ZO8h0lYGDV8e/9+SgJY44hri3vHmmVUKst2At5VpC/8ubHNbn8qirZuiSHP/5QMGBQ90dkGTx6GI2bH1r5oDA+WgriFw+KRKRM179P68eIDiWMRjc7G7BQ9a46kf/4DoiEWF5fNRD7Cx0Bjk8TCFIKSFmSF0y+VeDA1coTIJjMJrczHol265yetFUp4LHaoDzXY6I2AluKzxUVOK8fzL5iZ8VBgYOHYPBbdzbsNkjpsE50X7B2enF3CJ3EHRVMuQzRkSuY5VkqJuMgfkFD27CAPSzHwsniuHRpWzkKLi0oJiaDa8nIQoeiMSBgTsaJ2Vm3iuwujcGaylH/dCxKdAHNoEvv/UFTvSWOfQP+XRUMUWOkPurJzsEc0PhHUPekDVHSSiV6lD47hdciCX2RQ7AJUVFMD8hFk3+3Sc76OpQ+JJIfCsBx0lUarDbLL1hE8MvR0THyVw6LZS4z4DXfj4AG8dKSW7PkHyRgXMaOqPui88Fumq9DiL3vasjm/sEZzkGe+Q7WGI9gcMn7Q2cYEQl4xN4vhPEQVRsIvfKn0V29QsOMwaT27tCYlsDw2bEvd2Rs6SKidwEPXUXlSUObLRTRBJGVcExWPKWvHLAib0uu8wRcmCAFIV/Ofqfn+4X3JZtI9a5tfEXDbgcWc6POckZaSvYH0m2gU3+tD9wBeJQ491yWx9wQKqIS6LLA1yOZ2OQw72vZFRQbS8m7/8PQe5hqKOB4x0Dl9oP1ieweko3VRD2hPRRKSiFrmq1hIv8nr5QzJlL9CIH6pqMpkBXwczlqCUUop/7ceSDvYIr2B3DRChufYDrnhisIkFWkmVVrWmwdGPB7xs1Va5SfMjMCc4ih6d5crJUlFCdiznC7h8ik4XewBUKpCvJq4dr3cBhyZHhg6csEmSqirgSsIb5BX/O6BldU1VZLgG8nJiTcj4eghxPqYLISajsEoqe+M33/bvX9QSuwDKG7uRttcHR0K3IpKym6RknMIMbQQcL4WkqQccbPSe5qKBUmWYDuJwoKfdF/lsv4ApWxmDnNrBOtlT34EDdiGaCYjY03Uks4fw9JYf/B8FjYsfMmOiIhOFXSVaYX8kRk3n730z2BM7cY1gl+yYI3YEjgqYQ3QRmwyFWgl+otLLCHAUncowc/CLKzJkwV3PbrZHf7EnidnLHZCbC6elqgSOuE6AhMz0RipoDHdpAvWYYO07orNqOoKB7MMGV5Pf0As5QVHcRbq3BiUQ/UTtROQ0VHB7ulp6eyGZ1EDpI54tumcNqrMSLHIB7299EegHHbc5MrEbCYHbhBMuaBc3TjHUrd7pMxIonx8pM8G/ZwVXl/+hbzgwCt9tqw08OEFwX+QFEBwo8QFiTFgJcFmQWhC4n2Z0rQydKakkyomalKssv+0zX4MCn7jUFbjxUvtAXOJvc4WskHSBGLdsfNbuTyOp6RpNlEGMbOtpwIEqyzNIPBcFVf/XWrlXV3NYK6xgscB1Ez1fiYinOrOF7DqKW6c6ahQCXwZwC1NWZuCI9IWeBUxBc9Yc9gMOqiN2jdlDSEOBYw3OgqlJoCucKBgoO7JyegHiYRMO5nL28KZZUmQMnV33dw1DAKXsj9g3hGUI2agk2cC50KZNa/2bNGRlz7DCe0VQFY+GigxwYOdXgBnmJXJLv617idhuKOghwNgNmHFPg0WFftWCatYFSc8mdjjIHDjSXM5Mw9l3kcrLGcZOr8u3v7xbcwt6R8KHvIFJRQk2WVweaIyhBmSPkcrbaJqhu1dBVAk6Wb7v1D7oCR8LfvB1cdPXAkZJa1aSWWGVwgC2BoTDWPW2Jf05UUFdJPU+mIvfDQpfgdu6Ph8+1+gNHclDI2vWuc4KewSUgc1MxhSg6CuySqlUVmVtv+0yX4I7G46EFLtohbPNv9qMaCtj01QPmgY1oq44lX6y0m+QgtpNk8Bs8OB/34A/uTNy+zRAdALiU4VtTrI2OJO6KqiUGAiOQPb6asP4KBMIocnSDopgzwOXwuynZwN2+2Svv8gM3WbihC4HrRuJifMAG8Xkf3iDhuXw/mdpOXuSs1JS6iSKWrWTdxg3cQ1dedcv+g13sawVmCb65u1QFWSPPkxgkuYQvOHtQkhjWlCJXgJOKpK4Mulq1kfuhl8j5gjuW70Lgov4HJFNeZo3moZhQ9WWysplsBtfYGP66fft2/MWo+Qb+zWGa7+uy5FyQMDQcIve2zR77hEO+vsFxwq1bcP7OAKCJRXhfMz1nAZSaAW1s7PjxMXMhv072LsFUNptQ3eBKVRUiFdu6tQuJK3ypm7pvaHDUBPeVGpjJOqV2/PjxcqVShnUc+R0n6MKQI1KnKU55U6pVGYsAPLv/2AW4hS87zrj1BI6cT3XWv8Eb9BtVZE1sAO3w4SZdhw9XKggPFLYjOWMDjKuVm8k9fIOqqtoCkvDgnv6yvZ7UJTguAjGKbaQArvSVUVHbxIRt48Zypdmc3jM7O3uJrNnZs9MP1ytlYvGynQJpJriq4gQHKUMt25B5cvd5dJH4gfv70AVMNzjTlUbt23pKn3moURYCcEDtSGt6ee66qVFzTU09Njc/+/W2wS4R5supimQHhw5VhRBPrVno3rO5cziChzXxgpcv4Iz7iWSf4NixB7J9LPcc5tqFBFV0Y7neXp6n0K41Fv52aurA/Ox0E9GNdaqBEuequcBVGThOW9/zGbeu+kjcJ7/UwcI5+qU9waVIDZxuUakD2DUgPQ3ArVyp75tFateevNaxiOABuocqSC7TOY3TSh7gZC2rceCqt4cAh5ezLSw8+fQnOrjUWMwbm7NGKebEvlXUFA8ibuVyZd+/n+IkzUludPS6udnpVhihGx62IjmFA6d2CQ7Pue3Ytm3/DX//hU5JQyzmxmY7mxAzt95Vfbj/ZapppdLc44vNZPcYoKsjuu2d9NUBrkSTBl1vYKNTQLY65DGoIP6xzhVzE5z/0VLUUVnVB7drAGparh9+eC4Qm7Gumz/bOlwm5LoBRwQO40wbuL8JBFdgk6aMvtXxfsCRiA2pDW67JUus2/R1Dm6mV3XI3dTcbBuELhOsrp7gVLWha2ElrmBwGwlVhwsCR+sespYYXDXX4Naa5QGRIGSOrMemnOxGR1Fdj3dwET7gVBu4t73fnawOcT1d27wHY4QIRVLs2D0rt0FS1cgOrC5p5FhjK5XmvAUHncDs7PJ0u9l8uNlsT5+dnaPoRi2Zm5+tE+fq/+65bVyVgMNuTgvcrZEbfcGZE7qMva3x8G02eAIuhZ1mKaKi1UHv7SWGs2DgIFGY5bldNzs9A0kWLshUK/Xm9IVLdj0+OTd3Cb1rxr9aYoIz0gYKjvTEqlxFzg8cOzfOjXjoIkvlDRtiG/A2leEXKnWTG6roLKYI3AJ+wO6STZVPzs/PzhByieHuwZm66g8Oo7dttnlwXQic6Ucx0pUH1LTgaOUFA1epQxhicJs6P12vMG4byxshA6PwDttjldHH9kyfa1Ft7QKcrNYavK4GgLNGwsWdjfmducVSxk6Vuhp7ojRdqNenp0ZPMuN1HqStQvOqDKvDAcCx8spMvdI+MMXp83x79uLhAJHzAUe6sc1sNQjclm0+4DokqFRLSbdkVVuVfSrkls1AlnWdKW/fePYI1t9o4ZetsTGQkbHaCgTINB1jnzvbXL74A3/X6g8uk1HlTuAKkYW91nUCoQSOz0pJwcjMDxLDA1dUDHzrFxiM0dHl+gMPrGCExoPLZDT8yMbyTL15wYpMRj/ars8uAWMfcJk+wbkELjj4tSXzKG6NhFGQHvxmKFaRHgDHYAQZs/UHaqCXGZpPkZ0GsrJ09wG8hOVFAPOBZutiCz7bm5xe8gbXAHA12UhY7/OO4wqk+dIziAvgZnhSEuqynYDV2ERGHpVW05S32UplpUasG24vkJXYzmnsGJJbNv3IyY/O1qeXK2M+LsssKzFu3YGzpqwacx7G/asi/Aw8En2sctMCcmtD5Mu4na+Xy+DzxjLZ7HZjXyZrLlqsq1Ra3+Bkbl/lCSCX8QzJ7eC6lThzHLJD4LwnH3M7yjSJ77SH3l/FFxR1pv3UFKNwoFWulMHloWZazYIcOCZz7QOWf5hvNpdb3v4hUZMcElcKD86cpucA5+8VeGyJVWuTsSpJrX1zTOA+ulyurIADpUYNFk8ta+7hADkzngNHcfbw9MWyZ0hi7Q8a3GhdCSJgOzivJN+ebeXN4+O+gRttwVPkhr6qfTKMGwrcHgoBLH0bFFUbM7llTZmjgmfaubKV1oLI1esXZzxFLiEbh1sDwb3gI3FbtoUDZ238gbTpicTqcyMWrtVmEEanpg+v0J0YGzZOYxm5cuXI9AErP5suL9680QtcturUVANcA8Cpxs6Dn8SF1VSCjW4pk3341W3MMjR1prVvigncpTp6VJNb1tk0YpGzxyTzlfq5FS9d1RU8SWHtDDLngOB0Dtx73h/xlLi93HV3aY95NvxMWkytMCEdTqyyxBkutdZqLxuaehbyrONjln3zAMccBLjWaUtXD7QrS62NGXc1uOHYUvUA51PJHHIXlN7l6xpof3MVkwSj/WL1wc20DA85euDhSuW4qakJf3AZYuXmrIjkiXL75pq7GJyQcz7g1BrJVS1wmz3AmRXMTuAEsx7ey4GqXpItsPOt1tnRk6M09j18mG77+QhcgotJypX6HgvcpcMzF1c8wFWLAeAaJrjHvcHttF2xyGrmXtN8xZyiOltOE6spciQWaV9iccXUUqViugaf1jhT5CAimbaM3HXNynLL7R00R/nXcg4qyCcFh+h8wO22X+DmA04gPmHVLZsT3OHmtBHEgaUql41QJAAcTSDKlX1TFjgwcosu72CP4pzg9E7gzCHc8bw/OLBuUrVBzr+vJbix46ipDNylVgWT+7DgbEZuT6W1VHGCyyoB4HQTnOoJzvQNpsB5OFWsgRAtTaw9uIcscDOVcq0LcPV5C9xsBWJgJzhNCgnuGXddaci5uzVhz1OTJjdNN+YCrCW4crt91ogqZuvhwWFl7sieUaO5ZPRAvYLJg+2bN3yqJzhVz2gmuEfe55oHMcRvp/oURlJCTpINbm5vYAvpEgP2qpUlAxyoWz28qhIjx4NrVrAqZwOnK2HB3XarF7jdtl0aJzi8Zreo1DIJH/vWRcN8D6XfscNL0xd6ATdGJY53qxcd3iGhFosDAWffbLCCXrrjZzJJ2HpBE12dNegeXP2JXsGV7eAeriwt2WtyiZK7GbMrcCzh+phn7ReDt6pGW0Npq5Wt9dtcWIY1mpYHg46CaznAmeFI1vdNY6rqBndz2QZOIzNt/MCBc+gAznCqNnBc8Jar6h7fpYWNla1Z6d/s+E4kBgNuuW2CA+dQqXElJR94NnCjlqouLZX57dVs1dU27QdOfSQI3FZXZYTcWg9RSDZAJ/n9ObZdhwQHIHhOcBCONDFz4MH5kWM511fs4BbHOHCJmrOJlXLzBveCayLaUOH7O9zbW6bA5azozUPmTGDw9pKDGuyMRoZD11+KbwM35waXtfHiJI4lq7xzQHBZW0GpI7iaQe4+jziuYAPHc8MdrIauZ3xNCbZejbHeA1wV1gJD228HD+7hw/WysZeadbGzwBlZ/gWzSxjDkScuw18yv77KDwPqCO5Rr5RrGwfOqP3iTxz8oml+ispy6Y3w/T18dnb+AFmXZs+2m7Q3wWTXXxUTwO0xy2oX6kYrPrdMdub/jSKwlXIB9HplmY/juKbpcOBcEmcmDrYaJgqdUER58zUj2OgHqz594DH+sMF1c/N7HqpXjrOzBr2i48BNW4XcZt0oZLrYWQJobtjsO2mBmz9cf2LGKo8kHHO7elDVyJYRD3AYiIglX27kXS1XsGPtAOsjNYq0pOv7t86i3KFaZXskZ9bNz7X3WRZ+mgQkY2NB5BIZVz0O0zWS5Jvg7OctvcFlLHCP3BoWHOYLSk3XdV9spG1+9rpRj05m+NjvXzc7fRjJZbO9gmPluN+abp40dXW5WafgPPQ1QyNfGhaNjVUOO8C1F619LshSuwEnP/M+Dxu3xdZsY0ocnurXdN84ibTNz40GHDe4brZJ6tzZ3sGBNTh8bpqrDs21mzMV64glWFjsjRuzHIbJDcDtm+O+nenK0uUxs0hRYzMJvcI4L3CP/wePzZotrmgEBU5Ex6D5xW5j5Xp9ej7wuAGgmwOFLW/MZHtWVWwnXD7b/KpVHbrQnFmhoQ8JglZmcOE/YvTdEHDEwh2+wAncda3K4krGCMy5nIE/NegLTn0h4g9uKwcO0ElSTQduGU+/ANya+6ZGnQ3grg88dqkND6n3YuYMcOXl2aalcqMH2nVm5oi4rbSeXVxszZgpLI2+iYWrPDzHgZtvzlzGXlHCDasiotQFuEfe57Uh7QJHMgZU1IwXNyJvrWb7gMGJ86gOeqNkX85wEb2BG1s8b3mHa0enwMqRZmkSP1bqDy0tLVFyth7DjSSI403c4YcuGy5el4ti0UPg3OBqDJxHAdhLVVFTJUVraJmsN7dKq43HNKzjjgcOzM/P7tmzZ3Z+bmrKQe4JGuz3RA7AZWbOL3Px2NSBaUaOtEu3ls6dP39u6aGZlTLnLZBbeXqK19Szh7+2QuSAnt4Scx7ne+3gGhy4R2/02sk/ZNvDH6fjSaWGVtMT2UTWkxtuA4wyWZu6bnmphc9SqeNq75n/qP0swrJxvKUHdUXpvjjbvPBRy8rNA7kjlNuRmcXlz7/jHS+52G6B4dvId8jV6/+e/y7mm62vjRHDgxs0Ig4bMWXOCY5VlXhwL3iOz7jaCQ5DEVlXNcxhsl562mpTt4DcDpxtme8/pddscz24eBzh7OHj9LR39+DQfS+db+7jIaCZI+Qq9ZnFc+949TvecX6RgBuz9PRIfY95IhNDzLP1h35A37tETcIDjZxT7QzOy8QBuJ/F3eBIKJJ1+YYstW9kv3KUKOI0BLqVmu20weF6cxo11tKT5crxsR6UlYLLzPztNHegZhRlrlU/cuQIvEegqe+Adb7dqhjgaF9hc/ox3kvNP9xsHceKF+EmFrsE9/j7PcHdsp8DR7ZqUqKi4yRsQJdxyttYq2k8BnZ0H7aFVWO0NY2g42VuGsn1MJWF/JPl5WWuIkk4tNEoVOrN1vQT51/yks8/0aLgSGCMfqH+Fc7AnRz96J76dGU7ees0SUAlFcOoalar0X2uR72G7A8V7nk1f5E2AVdUdc2rKALf2Q/a7Xl0n9eOfvTA2eZh9G+kP5LZlwytMVUgyrNp6+8dH+shDqbvVft8uz5nC3TQzjWbIHHt6eXlpaV2i6jqRvZvQ2R+wBYYzaGFI1VCDeWtmJM4p8qBUzjfQMA1KLj3eY4IKkx+yQEOXIMGSaq7SoiJzEPNC8wvHFgi2MbwGgA++9F1Qq49P8WRe+j4WCbRm5UbqyzN1s9O2VFc2EcnZrSnpwFba+aBFXrGBsWtbuf2+2DhWhUIjHHKCL1XpChJHcFpJrhH3u85lKpwz985dqMFSc54ChwWK9oQwJ1E+3Zd+3DFAxuSy+ADVNq8zP3WYZq29lYFPmcXOYznQOhg7WtPt9stzB4eMD0U8U3858493PoBKa1mJMatO3AQxRW8wJ3mwE1gIVNQapmGR3qfyRyvtB6ep3EuckNwlBvr5zMXkjvS5ppJr3uikunNPwC4laVz9bN2GBAGXZgGqdsH6180UW3rR4hTdyXQkKaiZxgbS2gldolIALgqBy7BwD36Um9VjbwiboIbT6OmKrquZXQPTQWP+tQUCNwo9mJUjKbSjK11mRk7ePeP8J3fB9rlTJipDF66Wp4590Rl1n6gElPhC0899RSSY9wO19vTs3Ou476Xmq0VDIfAvuWKbm48OONEPuKCvIk6h0fe5z14bzJyf94FrqElXOTAv5WnQeDIunQYN5zG3GXELBe9H5nmOr8v1ce6N3Nm6Phb9foB95Hyk3NfvXBhz1lCb9++6T3zUy5so/MPtWaOwz/8fE7ISbkO4KoOcBiOPPPSiI/E3cGBAxMXE9WECvrn1NVMGUKR6cdGqbGvrNQMcA5yrAsXJ/jUZz9qHZRsk4b57siZNZLFZa5py1ZIuPbkycfm5k6enJryOJiPhajWDP7DtRyZuepyDU5wVRNcloF7/IN+4F6ftpJ8YuIaCTXr3EslhfKl5oWTrDVypvz88TGvyrUt0+aVFUSuSyuXsI46rFx8qLLHp/o3alv2135/ut5CGwHcxJynifMBVzPBvTDpB+6fXmkVMhFcVdMbCQ9wG1vTtIo/+tjDh1dWnvcROEtZN9o6v6emy+WuRC5hdQtkyq3lFpo5/wqg12ujU1+pt1fgW5GFezF46wWcj4nDrvPf+chWoqtpeoGqIOtaI+voziAn0ZZYsgUZQwWPaYx57NNx6CDqO8JvNF2q4Gy3RE8xCZi5i63yniByHiynpuvtmbHtY5djaN8YuKIvOD4aIeAaQO6ZX/MDN1n4y7x5cQMYORHHvDh3yYlvW953ge7F4J6Jcb7FCxzXwDw7xZmbck/gWDS3eLFemUbVD4fu5MnRuX31NkQixy+DuIFrMDU1DDhwjwhOrT3qO+t8V+S7yThpZE2b4DTXJjkY6PbyvjkCbq5Z9+DGbVObDczlI9NcLQ2P8G3vuRpcXlyqV/A7OBmGHHij+YfrrYfGMiu52M10kL7BrStwLwSAe310K4LbSguZouoJbmNreZqEF0xTx0KAw03hS5aunq/3Dg63IxcX65XmhalQ2jo6tadeX1osZ35wM3LjXUNYcJA5kHzLD1wh8tOPpKmRw538KIDTNJemZja2z7WJX0NNXXGC8zlTBe5h+qTVv4G1nd7BZTbOLLXKdJNotIO4jc7vq7S+vlgG80blTbRuHwwEZ5o4nYCr/fqNAeCe/lwSL1nBgISB092aWl46h/UkADcH4GqNjD84S+Q2Vo7giUnznEJ5bPv2XpyDsQXeWny2XqkHbEua+2v1SvvrrY21r8ViQq4HcA0D3KNBN4hc/ZfRvOEdPCWOHLZdXm4+RpzqXPsBCH7DgStX9lmt31Oz1Mh1C44bKFpBda3s2zM3FRDUzU03K63lpQc2zsRuiuXIjXtSTuwJ3L99IQDcrsj9YpIlDxMILqM5RA4rv62/fYKeix+dbz5QazjAZT0bmDMgcfyu6PkZUkPvZXcas1b8Psqt9rOQzje/Mj/lYkd3juan6+X6188tlsu5m8jp9y7AVZ2q+uvvDwB3T+T/EGNG1sUkzg3u2fPT+0ZZ1/wRBGfv2/ADV2le4DL9VtC0nkChw1/QYmQyK7+x2DpSLuO20JQ9acDhonua8E9+ffnizFgNuOVydPofOAepM7iqcSAfB93gVRkALuherl1g5MQ0O+VLvKrmKMeheVk633zKAFfBL2yWkxzg+PwBwB15iuvum+4RnP2Ifu3y4uUHKjjs4eyF2fkD1x04cIAMFT37MJa66kvnIFYeu3zxptjNNwu2e5E9AzmuNFI1wDXIPX1azaMvjgM3GVn4eC7KjBxkDi5wZI9m+Xxz2gRX3ugLzn46HkLgp6a4rOt4H+AsUze2Urp8GSd5kQ2OerPZamIDGNbj2hfP3Xy5fPz4zTf9b/cCt27BWSZOz+pa7V//m8Cb4CYjd0hinJbPk8kYpFxYHbGDqwC4PQHgsl4ZKwG3z8odRp/oCxwxdFnaI7Jx5muLi1g0N2dTVeqtpeVzFxext2QlhuLWHzgQn8bQSwPvHjwdedVviNSvpicmogxcxp6oztrBjekZX2b+4JbH+gNHRxeyIPE4tty0SOG8BQwXlxYXL89gaxnkCuAVbrYUNTQ4oxqHI6lwENpQ5MZIoMQVPl6MxtnJ8qii6VjG020SN3POBHfJdtygM7g5C9wsHWLBmq97RMf2W9mmGh2AtrKyUivTvrmxUuym1M12cHza4O9UuSomkKvJqvZCMDgg9xdFIW9EcpKGRs4J7tL55lkjHHE3f4cBN2oH10+rJjlegftWCav+R+92GMOKJf7g7vCxCVsYcDh2T5cV9bW3+l/4TsCBrv4vuTSAO4jgcjXd3lKI4I7MHmhS/wgBsA84OheKLwOTMapWQyUDx67X7fV6H5+ZGfjvbR8r3RxDbtwlCGEljtNUMq9QkdShTte9g67+g5SM0wpJUgRwNQe4jRUT3LWPTXMnvF0FzKwbnF3ishRbozEgcvR9wJgpAdbt3piAato/OFUU1ZcXNne4mHZz5JpvE/eAflWQdV3ltweJVwVwD7Opp2cPV8rujZqMe2HK1dzDRfaYc2UIOFVKSVpfusrpO6EGcddlAbDdjKoq8ldthQUny6ZT1RqyAOD8TRwDB6HcP0g0Bk6PRyX0DhDHZIf5cOTAviZrUrpUr5it3zZNaTQytrZmbChtXuDALZvgasmRpJYYxPVI5qXuci4mkJvwREF0rjDgZA5cTVWi4jNXRTpJHKz3/zFm+sQ7YO6g6ht0XlXLTxxo1mknDR7vWeHIcdsztVpt49hG2hSOzaYbeaeKcZwBLquLaaEfVR3mrnLHfp5MTRIE0aGhvYIDRa1KUeH2SOTXOoErFG781kfytIMEcwfU1eyfWDd2bCxPH2izrReyG+0+bcB6mVcoVNakW68/9Ri/B1ChziELYVJD6+fUjTEthqHTJCFmXlnZEzhOU1VQVEWciP5DpBDpKHGTkau+k84TcOM0ktP/+tNDHLj2+emKMVRr3uOcBnCbaX2NBPPwEukcQoGrnz3JdZS2y2P0WCb6VD2b6O92KSOiSWglJmyUXf/g8FbC/Cd+EnlVZ3DI7v488atg5BoQkAxdFfn0n3A1xHOzlX1s5MzUWUh0NtrIoby1IFE8t4zkILMgo3lRU/lW3IeOG/fwJPq8azDBzkIM43zQnBCMzXe/wdM3gE9VJTE68qVrIE4Ldd37P31pKw1IBFnTh94X+YOr/trMqzfWZ89XmmyyGD1UBWzGbALXXv78S17y+YvYBE5nGoPA7eHrZfPN44M7RM2SD72aM40bK771Ao7dCkqDkZpcjKZH/utVvhm+8yKMn32BBiTRogryBuvPhiy3uvT5unHIB6xcs24700LmyBqNpTMr+BqAe6DenOfvlLlw2JK4fgdG0MMeulxMxax419OjmuSKQeAs16CCSxWT+ZFjQSbOcfXK1Uf357cCuY88ehX9AFVWsufQ/nzb7N8YnWob5zSshoeZpfME3OLMCpW4lRlbTylOMTs+MG7ksG4p57w5rUtwHgIH67PFWDq+bUt4cIXIwtOv+cIXvvfTDxsV4z/7a+P0Vrn1t7P1utn+O0fIbcxw4Ortcy9BVV1EVS1vrGCLnK0F9cBDlbGBgDNcQs52XRrlFmTjcv7gONegyhIK3I5CFxKHn3n11d/nPvLpIQZu4wPL5+umX712dLZZr5ctXcXmpNb07Llz9KALtscdqe/7hk3gZlvlTB8WLmFBA48A6hRwS19IcM58iwqcIgnp+MjehS7ARQqn8ZP/3aRlFf+7KXLt88+SQ8dsXOUeHNQO2tpgHTYby0eabdpYSu5XqBw5sjxla9ydnhkbxInzYXI6RvS9XrkHcFyeagjctp14RVlocGS4re0vUP9AS3LnKmXjagDM2FHm6ImWjcQZVCrYjPvAA1iTxTL2v5i3XTd26SEy/7k3cPygFXSkMfN6vkGA47mFEzj/+1UtZf0T1gNRWfx8swJp10mjOWN2H9CpEA9KvWi58sADR0jtH8QNrxGwX/jRKo/1WYnDcSGaIpJ5AaIwMFW1CxxxqTu2dMDSGVzkr8mNf1lwm3+7XC9/ZdR2rqpZp+jK7C4K3EA5cqRyhFxbYTucMDd9uF9NhVRNLQqpLojZwLm8qoemwq9SFFxqB0UNBY4oK6nJLZ1vV+rzHx3lOlv2Ne0XoBAlPVInaspfcIcCZ/rUXpwo8aPgEPAahAGBc5XiyBWXCirq7k7cwoCL/Pc/YWlX/TyIXHvKdi5vel/d3GiiZ/pAf/e5LmubusQJXE/S1pBFvF+OV9FUOHC2alyHGqasSNF4fHehI5Qw4FBZiV9FkStX+CPboxRdxVqgpu3ZOSe30bmzrTIXxHVLTVclwbgIsmuJ8wGneIJDz3BDZ27hwEEwl6Wx3Ndf8mzFnkbhidXZ6YfJWQNYzX17Zucc13deOzU6Nd1uWeNvuvOj5CiREGb1ZuGsfAtWSRjHnGFA4EBZaXW89sDFc83KvrlRZ9P3ybm5+fn5r371q3OuG9muPTk6dWB5eqbcm2vQVaUo+jqE3sHZeqYtbqCo6BgGBe7Phig49KyQeO2bG3X3y3sMNDBfXm63y5kQ4KyJkbTNJtGoSqIQjQrCaoLjBE4S8iEcQ3hwkU+/lu7I1FZa52crlafmuuj+hlC53aa3inUlcbqG1LpZAeCKvp7BJnDiRHxvcI7aHbirIi8nd04kxmrlxfNLpD45Gp5bszUzlgmZprIXs5qMsiYMEpzU0cKBou7YEopbSHC/FrmKJvvDY7Wx1kuW60f2fQMM28lQ3M42H5rh5S1IVen/MoRaahDQ+JJScEVJxhAuv21npDBAcLBeTitzeNq3dW65Xql/42TH0xonybny+kOXa/ajYR00FCxNKtodtk7ggkpxJreqmB7ZvRCOW3hwV72c7BQMI7mZi0v1I5XpMN3fj01XWpfLGdeYTR9pyzaAmjMVTa0qOMvCSUnLwH2qMChwVFmH8RjD2NgD58616kfoXXVBJ9Ou29NstlvEodp2kX2iXPShhFq3ahoGXKeaOShqfEchpLx1Aw6COau3r7z4fy21KuXm7HWe1xDT9dieZqW1hLewZbzEjZ//nSAKKqTCAXOkq+JAwFXBwG2JGJ6hUPjUwMBdNWT1B42tzLzkIpA73Jw+4CJ38iS5ongPJBPtpRmyL7HdRo3DR+jpNUgNYtEu7JroKJd3BtdR4IoTIzuposLPws7dW/qtx3HkXpvJGrMoM2Mri6CvZFLG8gGr/ZucO//o6IFvQO5fby0u4qHHTCKz3QZt2CZqSg6ppWJdxh7W5swgwEEkkofUHlT1dAQvvR8Z2d3NnkPw2vVy0lNNe6VBXWcWsb+7XK4323vm5+cYvam52eXpJplDszizQu5JSWS3e830zupqCUPcmIC34aS6AZfifxNKVTsJnJA+A6SeBFZbdpM5tXsHBy5y4+044itrjT5dWbyIoQluzTT3tdvt6Wm8DBuLJSBt5Ew36SXOuAwcJO6ygg+cAgVNkcdPdR+A4G0JpaLvNjS/E+2zf2+6VDH55acR1MJrzuyPk/lmO7YMDlzkw78ha8bAUTrxcQUnuLVbXDWzUjkCKrpoTSZLmKOtTO8pKxjg4nVVRqkoZV6o3A04UdUTqhhArgM4U97E5CdeA8/39Gu+8GXsA4E1sm2Q4Ap3CDmlikM5MtnhBDvNiw3fS0uLz2K/zUzrWfIHNnLJmuduHNjV5JKUw7yduQILWJfgAFZKlLPDw1oxBLjgEE5Voum/uudVT//V3+XpOojkjg0QXOSeV5B5+5JSrZK7OlnrdwWAtZ9dZKu1QpDRw6mJYXoIS9dUuapIBjNTyhi4VLcih4pawvdDE4VOquq3t2VyE5L/+ac//d7fpfPm2now/vdXhWnzCukeIn/xSuOmcgG+ocuXZ1ZmymxmJWjpygq52pnMpmL3E5Nb00uKhLvusagt5OgLHCyFDOBWQfI6bDf4bG1RLcUUNZm86xWvTKaNRdCNfO9/Dt1001lVd52+n11CiGO9k8nxifGbYhdvvvnm3OXLl0v2dbkkoVamUtY93Twtr9VVsiDRW6uVwG0aRFf0t29kl0GIGhc/42ipCYYu/oq3DA4ciNwtdyX5u7djseSEsW5yLjZTmCBLhVndKGpRJ+mtLnXg5gPO4katB72HgeIDcOl8/JU/jtwzMHBA7g7bBdzWuukm8stN5P/mgtA2FpIaAxcGoJiKSsgNyMlCR3Be3IzdGcItJZjkGLz0RDof/VbYxsJQyhrZdb/7Iu5k8qaY9zK1dKDgIH7TaUWlk8B5WzizqQu5IThT6Bi4ieREPvrOwTkHcgrnlje5b37vsFClU12sDvUjnJvFkja1o556KWrV2kUVzbz3lJ1dOvr2SICR6xpcIXLNHT4XwK8JOJIvqEZhRVd6sW8lQ94elMhnWV89ZsFLR1/26Y4HRLr1D/73cvuB624Fu1NR3cC4ZTsJnOgV+RqKSrhJEvtMB7loUrjt5QMFVygU3hoNWqsJDp8PjzKxQ5sae+ZwjkFxcFPI+Ok7JR4cJ3OCPFhw6B/ueJMnr9A2zw9osHMQSZr1ILiFDZvYtHeabQmhNNWZ11eNS0SKok3oUgKJPKMILjJIcKiub72rKxs3KHCCcKe6YRMsInFZJbgQJ7o3oPlmB/yz8eqdd4oOaycAuMevGTA48DW3WEIXi60JOHiqU4KibYC16Q3kJjq5g2PIFf2xQaKl8ORMuTOryzFR/p9+xd+t9iZxk6+LTJpCtzbgqLjpGzbom0BRh+GHeqe1S+MleDnnnYwKz60EqqrY4ZkqS9ClRPm193U4Id2Lsu4yLd2aSdyD1wO2DZs2bHjDG4DbiaL/ESQHOA95s7SVkzq7sRPlxns6nMnvTeoKkVvuH4ChczpSD3BEsBQVZA31dBhs3BuGNa6vxAMa7xg85M3ahHbAs76EIMnq46sBDk3d6dfftRbgTp0CbHfriG3DG4iJw8g3YDPaXkuyczPvcKfgqi6NlbCoQ8Hd/tLJ1QCH7PjIZPUkDrChllLH8AZQ1bttrYYhuFV5bBw4RPeg4mJXpODedmtklcCBsbPyiB6g+YCz/phKRcUHT1BmTOI2Db9BvfNUQPuDo3bJmzfz/kqbvnqQyxFwj7wQOCKoX3R33NVl6oqhMgRKMbIriCET2R08deqUQ0FBRe9U1BMWNfQMEP7Kd4bXU4m3bsCr4YVOcZOTRACnvidoKFV/qxCJXGNzEmElLyXkuMwwlTrFx55C6tSpV4r/+KB64u4NmyxsaOCG9QdFoZOe2hxDlaJTbSJno1flG1sNeAp88u2rBw6z/h4yCSGaknWthvkiabFJnUKJO8WkTixKyoMnTtzNqShqKZE3cAuxVEj7xjXAqSriA1Re4OQHH3zQxQ7AyW/73V9bPXDgIWyZRBhwuM2l0S1DdnMufPfPPffcgw8+Rx5I0+3MqLxtwvDN0d4aVLnkN2VUKT2haDXVW+Rsho6RQ3C3bf7UKoIDiXtV5Jq33t+VxAmCoif85jtsQmvG0BkIwZ2CeXtODOyLs+2isjAEBU4tCfmRkaimqQ52vHtVHIveur2q4CKR05/yrpn4UIwScpq7US7BWbRNm3hxgxc3nFDEU0EdhTb7Zsa9VVBT4BYfiYsg3ZrmRw4ik1LJDk6+b7XBRbDLx+EkAsClsFdVlFTdezAGFkA2MXpo2UBFhzfpJx6kdW7fk0ge9o16BTzXFh85GM8ruNHbUH3RYSpR4sHdvurgcNM18jtvvasrmcM7g7M+vcCQkIJNM7ANb8Aj0a9MBfWw8nrKRb0lWUynk/l0PJ+PJ2sJJFfzB0cFD5BTcG9bA3AkNrnFQ1894ziQOeyslBS8HcYPHddQrdxJcm93VuGvp1WjoSafj0bT4xO4zSzow51kjsqdTMHdtnlNwGHq7yl0UW99JU8Ogaa/3JHWQ1XBiDcV3DNtYVOkkoJOUcbwTYwal7GD1OUPbhVxQJHT0HnTw+XrHQYNDo3dW98UdiOHoSsCuxOavmGTQ/TAs54gW3iiTzeTq2wJ8R8VtyraN3AK0fzWNO0nSE4ksbUhreBboWvuyMSb3X1rBQ4yiXtuuf9NYcGlSG8hiXgxUj+hkQWx3fUnTpB9zzuxkY58Wgdu5r6MQkSOPHUuOTKSNy53Jvvz6a1JdThBRoeGA3f7mkkcpsW7XPoaWBk5RaVJFO+kDy6RANSsKPqeFvHZsCdDpIG5KkchBEmDqJGEOIXqCkIXhcg7o7sMnQ+4t31wzcCRxoFb/IM6O0WKjr56ylYXOQV/xJ++Xa6e3Ig/rEK6kExqmhgfGcHRxrTyHqXg0EGQfKVxIoTQ+XmH1QBH0tf/55a7gsCx35oNJj57tAE7rT5RCDiFEskW8hMJXRwBcCTwYf3GpIkrX8RZjJ4y50Hv1rUEhzGdXyZhMYxa4DruZQdzK1rRWwlzBa2kqdHisJZEbin03BIJnRm5cTlByalqZ3T3rSk4sHQkk3hT8J5/NBYL1QQQoKf8wUCkBr5Uy+qyrir6sJqP56MiYitKoiFz4+Pj6ajM4hx/cCa/92xeW3Agdfd4OIlumycouSDrZqu9gYpiAqxpiYY+nJHy41GRuJsc2UYgx3eSyfF0Gh1EYgPKXKOhBiz0DmsODttMOulrmCg5OAwp2vtTNWOUIfzUBMSGZo946RzKHCGHdwggOTrQXGsEkrttHcChl3jVLW996/333/WmN/XILlDeLG6kftbIJMwjnAnsnbOIGjsw2EGYJPd9EHKa3lADTB27l3YdwDHJmzx9Gvjdcf9dd72pG3LefsHJzdhudua8iaokK3KJR2fYOQCXFLEyo5MyasMrMFHp8ELfa0Ija7YKp+85fc0tt3Ti59rmD7JvJjfVNRw3oaGvwOsEWaWIxtQocynScilBUKKTqOTECW9tbTSer9X+7UvXEdynbM0TsJDfHUyBk97gUr7y9rnP8S1cxJF6FFgyGM/JitXtIJnkYuBb4V/Ffn/UVt3LztVqDbR/z9d+76WbbevGGyc/+N8m11TiCgVuoF/kGsrvrXfYDKAj/zeyCLI985GP/OXHP/6dn/zkO5/jsUH44VWWSpCjH+aOatVGLkrTV3JSIkEuC9FOnMDk2OZkKbrf+93f9XiYzWsIzuQ3+Z92cSe4d522yR/jR/tvyLYOIfbdL37xLz784WuuuSfym995hdUXoqh+xTyV9JQrrnY4vKcrRjvzo1HsXU8wciB1uE6QgbYN43ICvEZk6Ncff/x2ul72srfDeucffTCy9uBMhzG5a9fkLlME77nmmn+65fXA7xWveOUrmZICMEbsnmv+dxZX/+QVOaNBVZF9a6AJTaXcVHt3jSVzROjIqSYER8lplNuJhkZC4AYjh/es2svqf/jNd64bOAvgrl2n75k0JfB37rnlmtd/8Yvf/e53v/gXKGO/bUrmbxcim3/y8d/IicZ2seZb/aTcJEnm22tKhmsVSCBMZE4gMmeRY8aO7ngBOyp1z2vGlymZOxLrDs7kVwB+9/z2LncoCB8+vWsSwtDJfyLWLYcRrRw0Yt6SNz7tLPFBicC8EiVHElfKDv4GaQ6me9KKSmkykZPJIbUrCpxlAf8Tkrpn1/+963X33PO6Xf/K1OXTH/7O53K0WGf4g4TfyBfQtRKeq2U5J0dO4sI5XIJY1YYtQ4cTCxVWEiSfjf8W5Um+xGevOIlzrX/pLBp8649JhbJRk0WVHrr236NAeSv5tIjYyUF8U9JIhqZnCTbbyXNqEnR6dvRFAs65vvVteAohWRweltOi7j+7mlaL2MkZZ5XIrq2Yt0ZjQk5RE2wnzRQ0ftiXjEr8PPsiLzpwkx8Xoul8fiQvJxJFFDkf85YB4WiobE6oT1eSjRxkrTmlkSAD/pwjNkiBQFJquqWrpnd4sYB7+ss4myGezo+I8JBZb2GjhsoA5d/PZZEjFUFBVOhxEQW74uxncZzgPvuiAleIFHYDtXx8JCqNjCRV3ynBhl9UXY1wqq2H0CSXQrFLiYYXlVxjXa5McOFHQBV2jJChFklZyY8cjMquLCthBWPBxfCSZefoOZBYTJT81pWnqoX/UuBWZ4HbOULuVc9vjaoqNpk6UobEJoRmKmoQuSrnIOj+o42bc9AG/CxpHLjqeoJzsurEDsDtBWp4uUk+LeLIGMvIYW/TBl03xK1DGdzmWoukKd9x8lxyg5MZONVsyFkfcBTSwqFjO4/COrbz0IL1UT9wW7axC4fHwQsWSRqpMxmjzCg4D9PmQ44pLOYhpqy5R6XRDSBVz1wJ4BDQwpajZ/azEUbbtu3YfWzh/w1ABwL3GuJSyb250WQqihNjSEMvtkwwYTtBn0wNQ06uUi/BdJOMM7xT9CanyKYJWE9wOJptYSed+0TB4W/237D7UCHiNzoAwJ3Jg0dFocOShsg6TSAZOsF6TQwLpKphwJXMDouiRO4SpVeKeoJT5IZ+JYADadtJhozh8CJKjc3O2lkI1FScPYN3XyWjxJqTghEIHK0+ymGoqSSTwKE7bL9L4M6V00q86L7wTDYk2gC/XhK3Ze+2kRE2L8u24mcOFXyDOEKM1tCEKAPnsdTOElclGmqwKeZy9pNzdnDwr+hZBq7mELmhNdXTT1JxG/EAB9bOe0YgfPC/vgsjLnMDVfZbncFVlZJ1BiTneVSTa+rEhkfdDa60xuBo/O8LDj7yhSfdR6cKk5Fj+ahIpKxaxR5TuQ9wXP5AHGnOeRadAyerOt3LsYHD84alNQVXiCzsHfFdcbxHLXr/h11HgHZFCl9IY6+wzE3s7YUcm2xjnDgCz+x1zDVHDB/EKIqGd/NmdV7i1PUAdzqyxZ+bafZf8WOnzD0Z+dknkqJU7UytYzCCebxIToqJOc/JETlJNOvyDYyysyy4toGjWdfQmsnblhuCsCE3/Ka/6ZgfANHdsaQkKmZs2yO4GuOGM1xIlddn/gFYPgxB8BZTegH5OoPDWCwYWwqeCI3uy+y6Ohn5s48noyTarfUDTmYqSsruuqzk3MyQqUhTBdDSYU2l49nXFVzhUxBSjMQ9sW0l+QDJGcnRhNtt5G6MXPXIh5KCSvbu2BZUT9xYczGeqkjUFFsAR6ERcSNbDCBteNlcVbcyYSMNttzqGoEz/akXt/EoyFuONj1jJ9+v2CTuUU2T8T5wtg3lr7CeGloje6IKK4pXyf61rtjB5cj0B4nkIjodvTuclSXStpnYZFi5hgVuzcKRQmTntkBu1L4xcLfd9z9wf/eqZ8C9yTkFtMf+zocSN7x/XDZ3EWR6dkzFKpu968mQtQybH6spgiiTa4c3rCc4rEMGypsgitwpotveZwYlN0ZeeG0NO9hoUIVP0AgPjuzIlxQzcqbcEsTgmW41RzopajV4f4z2uoyMc7BlYuNc4OS1lLi9I04DFze5JUl3Mw9OfvylhmvdvHkIHr4G3zkxTrY9hc7gasZ+HykPldhZxQTerW2qKuZVNY0EbeZ2thTNY3sE3Ta0ApLa2oIDh3ps/4gjVYhz/vQUcitScOyC2Psihra+9F+rDaOHg0RWZpU3iFuNLMuXSsRja8YGoiwpRcGghqmBdVNCVm+URPaaTE5q63wMbGWrayFxCzfEvcERbjgbnuqLdcL0tlvpiJnNkUetVjV0d8OEXMPDQ9ixNWoNmiaQzAqyUpKwGzv9Sg5HAUi0IJpg1eQMCKJC8leu/Eu6Bhzk1ghcIfL9o3FncmpxQ4EjhTE7OaNH/v3PmM2RSC47TMkxdH7gGlSrzJ5phFGi284EnNHZgFPb6QV9MqvQ5Yo5U4uN0jn4Yo0v+61NOFKIRA7tNwpJJjti4bYSbuR+GtE5URBEjli59z1iNUg2auRoK+sVrznI8T6Bw2ZggFRXNy/NlFDYdDrkHwfW50RqLfiTE0WRHqczuhcb9MShuVG26uAKC2dMbDahi9MdBOIZ+C5oSu72zZuxxPQo35BLzFzCaKE0yxWeCb1h3HJsFiTIjTncX1dwpIFOnETRq7REDuuItqEvRGOZrq6RxB3a7w2O7iAwcHSvyZrertxGRrdtfsYWXJANBnaaSPM8ccqwlWzYUJ5AOU1wGfAI8EkSX8EU7X/gDiMaVkTVjAL6WoDbFbmaFzheW6nAmeCKtvspqtWXfQZ09T6bGmomuSyXP3qUj1yFSh4ckFMkGW+C9CqQCJy62rcJIQrU1xIcb+E4cMwzmOCcQ6RQ5CI33m7XxROmb/XdRrUazPkiJTn7P2ypqujIHLxLwfbtadK1VFsjcIXCJ4+OeIibBS7GwIn2sRcPKsrbPxj5ldscRgy0taYxbUV0NFqz1dxMLeW5CTknuMBhriK/32p9W+ragTuNVTgvcMhtPBnlwInFov3agD98y2d+ZN3t7JQ5OlvI7Ntl8W7J8AnWLgzt9y8qdnCscST8zGoicrpOwK1BHHe6sNNLTzmBi1nfvnMW6Nvf8s1SyRlr0HjOiIQJNQpO5dIrTkvZQYmcDVwpBDix6LU1ra0NuEJk4cyIj2ewBE4Qvcn94du9JubRRvBsghc5I3Bz7fmZJ0wgVeDAyUIP4CCo0zJrBu7Yfl9wpsAJ/vNnrTs8nWFJgvlWcoqtoaG0UbPkVFJ2kEmSaia4TE/gJNLvtSbgCoXI0bhfLDJBLyKxnWzjzjoHkSMyR8xchjlXvHqJVFgkL2oEnGKBS6jGZZpd3GdAJE7X1iQA3gXpvWcQZ8YiUTs40eNa8ZLLQUBAp7K5QkaTEk2actw+qePaOFs4kqj1Ag53DLW1AVco7NzfHbicJznZvCeFlzriWgm3kiTiKblczuUTzPu+QBgtcFnNvL61S+egGYHiKoOL7I57gbO4OcE5ZM5IwJjQWe1vDa1GyIGDqJHLvmKkiix6yhu5og/yevP8iK5bnxL2qhvsaq2uGbiCU1Nd4IwZNt4T8S1trTrm+BrKqtPJS1w46DZw5EBdTqp2Cc7tG1SqqasObjKyZb8XuPjHeHAp59FnD3AlC5zMBXR6QiOZeirKyZvguiGegAMjZ+SqWT0hhZE4ekuGuaqqcfRktW3crsjReA/gct7gXOTAt6q00y3KinouX2qTOEW34hElBDjyBppvo8I6gddC4gqRM97gttrAWej8bv1wgZPVBoicqmAxzbiXT/S7reVeBk7SzM2YjCyKHW/txtiG68vUjENy7JDJaoJzBSMMXD4YXK4YCM6c8y5h6UzgXYznijFVtdyqllFF637v4Pu80OQqpCdi7cB5mDgeXNIFzl4nsWJgj04lMo6vmBPoMTbfdS/8R4eni7xbzejmiNIAA3cnGctGjmGbjRBrAa7gYeLMTRobuJTNtbq4ee6hUjWlByf9rku+997YvQQc/iha3gHdqtDRxpGtXpzKkUisNbgzIcBFuYkPnG9gGuqSM+5mKO5222BwRF8FUZFM76Btl/jLu33COOPIP72/mHURmBPlh1YziovHw4KzyBVtM1WdmzHGGUCGLfCC+JSJDUeNADjLOySUYHB0/9DCtiHLgSutPriREODoPbc2btgeY0zEtzU00I0tTLGYmvpxM5T/Xu5jkmTuOmjbUVej93IXu1gXBkl0W4ZWYMhwK3pj9pqBs29vBYJjw1ktblUOWk1r4A4zzgSpNchYAYkd0vXkxu5ydb8AurfdAKdbImfclEb+V1Tkmk7n39BqqbWyG9YM3LG4H7i8E5yD24OmimrupRZFfz0NuIlPlETNnHaQ0D6EAhm7l3u5Ckk861fSNfV584CigY7sq5pXK60iuKNdgeP11MBmddsYxV54IklImdzsdFKB4Lg8P6Hqic+axHLYmU+2gLj5G887JQ6Lf1pNXgtwZ7oFx/ZWHyTYCK2s7lyaYgy+MK5XDg/O9KsJVRsGKydhqKMyY+aaiKDRVka6shRcQ70SwJnkYjZuiM32KCSGyuC3n8nqqmCMcO360kzRcg+arA8r9yqGZpIRJnQeR4JtZdh2HUn/nJ7JoKqu/lmuwt4gcBMcOCZwRaanIGwecwoy9K2XooLpUZwr1gHch8xEX5e1hBzN6Ybhp5rIjD87CazwITiaDXjz1LVQ1YKHU/UFZxo4WW7oPiMeQBYyqmCFMOTOdGs+n8eVfK6NByNfTagyfKkPac/XakaPTomw4nYt+CoNunlQg4x2RYGjApdj3LRh/5FJCRA4NqfPuGC5G3DgHhSjm1XWZAjZch+SchI7rmpVQdlvPvShDznqmPqagFvwAhc3ykpc6sCKt+yY43DQ0oQkBecxgtTzGkgnOaP1JqEqipgSYkHXBrl2QWoAzrhxTxpa0/iXgnN4B9YhR5sMArkNq9Gk9/DWkOBEqaQZIidLgdcGeYAraZp1yeOqgSvsjPuAs9wqRZcyBa6kBXMbViY6XMTU6TJq0XhvtoNdE8OQ4/dAEJyyuuCw1dwf3EHSAcHAxVI0FgHDrCaCueliutMNVp3A4T9C7+1W5S7A5cgANgBXWk9wROQmKLgklbicVFSKpQ7chjVrgmtP2GieQN8ecKxS0Ehr+30uBJyCU+mM89XrAo5tEDJw1MIVre4OM/5wm7hov+CwUYIaBF1VAu+IcF9YJddUZd3AWTurE4au0iCuKMkZ96VwDhOX9HMObm6+ZTocMETJlcSO5Gzg2MmJ9QVnWDnmG/Cb05zcXBmk5AXOPXM5kBsmEIycJsXCiBw1cuCQVf7S6TUHR4+tGu7B2BLFdCvj5OYCl0t6qGq34AQBUi9KThXDSlxOzCn227rXHhyN5UxwKZGCE+WEbRScrnuGv7GOd410Bgeu9bOUXC3X6Soc7IDCJZXkdQdn6CpV1ZRxO1LNMQzO7WJVIRnikpbO4EjuRX2rLglBlxkSdvi2yrYBmesocURXiXcwwCk6Xw7z4paQY8kONz+EgcZcKzu8CuqKtzILHnd5E0nLkWOEbCZryRrW+u31AmdsPHiBIwU4d21RVzpemREWHD1qQ8ceZmrFWNRP4CSpJLPx1SWFzhGGX779sm9Nrl6uusUXnJnpj4+b4O7kweH5e1dhRNUGCU6gZ1XZQXLsTDQ2YGkHJ+6rIrNnHn8U1ntg/fBHP3onXd/68QdX81oC7+oIl+lz4CCMUzZYjDRXTQ5rjIMER0c8KqVSjbLT5aIQNbSYjDUgGx61R/7Nje+ffN2v0CsdJun6DHm8dQFniBwncUUlaymq6rywlhyiAnDJwUkcG46plOimQ0IzZqObZ8awG8773hW8lmL9wMUd4BKWgVNV+9x8vaGegOepDhQcEzq2iwv5u6ptZ9s0bFsNXMIzm2+cdK3Vlrgb4v7g4mbaxermRcPG4ahyWeU2UeiwfPwhR5PR2AAlzpzISq5jVUjZJMHv4KrqMy+d9Hm8Nd7lisetGWg0ezDASeaoAVCamg2czjRIFpIhbo3rUl3ZpBjpues3DQ9vAnDXm5u54EyfmbwCwVGRM3Zqig0TnMKlrQnGDVVVXQVw+I9/AMg9p296A14ov0k3wWFP19v+xysSHAbBJjjZAKcqZq8C3uk2rJFTg3hwUFwNiQNuH/jH5+7eBNg8wP3LdQB3LAhc3A4OMulSxgAnCSoHDizcCTp9VZcGDg65feADv3r9Gwm2Fwk4WgiOmrvRmhscVkh0jA9OkHHJEMglY4MER7KDP//H6zdtYgLnAvcH6wDOb5vLBi7NwImgqwlDVQWZ01SdTJnGegkkqwOWOJA38QPPgbxtevOmN78Z4AE4zquuj40rXH1DEDiDnAGuKNKAJLEBwJlBHYLTNmxgjQrmPv6AwBFFfe76d29697vfSMDB0uzgIpvXHhx4h6BlB1cEmWvQnhcAJyWGE8a2g06G+OALCU1ICoMF9+f/+Kt3vxGwvXsTW+/mwEFc/LJ1AXfUP823sgfzUIwoVmlDmiqL4FYThsQl9KxOJrnpCZt36BccMW+/ev3db8RlguNbGGVF/tG6gDsWCI6NCYoanaRk+wnBYe+g0amQpaMyNpBGuUxCSQ7MOQC1Pwd3+u43vtEkBz9N14DOAcC9Z13AHdrfEVw8n7ROv6GVQ6FTq6Kk23SVkUuo3P3m/YEDbsQt0PVmZuDerTnA/XAdwHkeSXLXM5Mp7rSySnq8NRKQWOA046oLNHKDAUe7y6/XTW5vZtyut6lq9UfrAs4nd7B52K3pGHeQT6GjdzVZVKw9wg2avsG480JK9m/jqEGlJ7TuptQouHdff70DXOmd6wPuWEdwI3gfe4pVeeB5ZNJti3dkqebhUhA5MpIVrZxMRyCE2K7pAA64nThx/d2wMIJ785vf+Ma7777++ve+98oA18HIUXBJusmUokO36LxZTaUiR0YPYK+zUSQjeX5/4FgdjhUtryfwcKG4XSHgCk+eCQZHyI0zcPhDFCQ8dpbRNUVkNTkkp50wyGmSWZLrA5wofdY67vTe69l6LyyHqirrAi7ypGvsiFdBM80OJMViAjlXSrQVEtaiZpz1Gx7GmhIlJyeNGLhHcCLpy1TlkmNgn/ZehOiQOOWP1gVcZ13FhUYuyp0iIpduoWcVdWNTH5SVnbFBXfXtu0mFbLpxnuTk+XHkarLyh38UmVwXcAuddBUda1KMRoVT0VOnUsaDkbGKqkTvxh5ONFDmjItOlf7AoTutBo0QrjV4cG9ZF3CR0x11Fa1cWoimoqeQxSn6xCKdSKliJZjkXCporUaOQDT0Rso37UqlQjQWktZ2x0lYO7iGmeOvG7gQfhV+5KOnEJ25BDq8GL5zumOMW3cy3q9ATippUrR3cORCL3qImD9GfOWBK3TWVViQr1KJ4849FMmuMMTuOpuyrZuz9kR0rLGYb/u5f8+5yB+X4aeZXGngSAwcD+EenItOP1ckRcgnIcLPorMwdsESMj2JHxqceeTfdk+vfVaY7GHk1hPc6U75qiFyrkUj/FQeI70kOF0I9vUEuQE5oYu4MX1vcPe5SdEE58GNn5TgBU5aN3CRwqc6ixwkrFHBS+iiQnKEmzmn6GyX3VYIDkZHj474clO8DN2VAa7QMZQb8RY58LFCkpae4nnyI6qyw6MJxWPvwY8gDjUwxtC70ZVsIlezidz6gossHA1h5T6G5E65tDUf56sEI2mxqpJkX7PtTHsKn/lnCk50zpD0mGriFDm1JH3zLX43Sa42ODJBOYx/8CKRzjsHbMbzEPSh/Yt6k7Pomb+NRm139iohyNUYOEX55t/4CVxk9WedfzKMyKFnTTpgJLc6qlJbt9I9sjy9wtGfncNYis473H3MnEPkANzbfVPVyBrc5xDUtmQtN4Z0fMRvbyyfZqdygleMnQawDx50il3JR+TWHVzHWI7w2ZrmOUAEkuTPRYzEeXMnCOmtyVASxwbyOcZIO6Su5CVyjfUGR1L9EBI3wrtWFCeD1/79N9xw5szRo0dvMNCBlxDH0+kw4AT+HkvJz9SVnHkrToa5AsAF+wcaqsEPdBBJJm/R6Je33QDAjh49duzQoYXCgq2lAtLbKIBLpzupquB1b6oHOpeHqF0B4DpvTZsOwgBx1/13/ByvM+fu48Yr4Y9yli5vm1wSdbsWa/4jf3yys8xZIzjXH1ykEKysJlRm5+66hceFaxf+Ejlkpm8fi6N8CiJxEdxyJ22exwADZY4DJ603uAj3zJ3juTfdEpnc9eSTBi4L//eP2uUz6b2c0sbf0eArdU5wtSsDnHtavN/amv/EzwuTm32qexx+1iWW9sIX9Tkn7p5fbi1nNMdUdXKdJS48ufhrftsnzZmMFOyx9EECjq6JCTs376PiTn3lldXlHlTc5PrguoMLlbPCOlPwTQ8LTo3PE5mbYOzME9cBh+wdd/gEiRyq6h+tu8ThqbhQ5M4sdPU1KDqy2IHrDoeec74BXal6RYKjijYSQt4CN39cTsYAN86NMQki5wro3P7hCgOH2nqsQ6Fk/9FChy/xKpfYUnLjFjgPcs7D4t4OwpF5XTngyH2hgdyOXR0pdBBbVxLysa15h8hFg8/ZuwI6l5W7wsDR5Mu382skfuZYAZSxw1d48qg7dmbkxo2KSawTuWKwyDG3Kl8x4FDoFjBX9xjIB2q6EOkgb2yn1tWcyJNLsuvl7JuDgXdu+enqFQQOyYHQ7Y/b2OGz7z9ziL7a8Quc9nDOH6PkJnhywUMxPMmV7PussvTtKwYcgfP9Q0dv2M/dbRaP33D02CcjhV3hohrPUgt1ERy5DgNFfMjZZA7AveXKAReJ7AK5KhwDdgTA/v1ALZy0MXKTXlHNVqfMxQYB7o/fsu5Jvv3hkR2IzqFjx44dWvgUrYKE/9s+1T2SRIyPc1GJa7poJ3Ie4CavJHCGtXP+LuzyCaTJIf80Ry4Vi3ULrnrFg+urRrU/7itzTFu5bVXfQLhY9FDWX2hwk74il7dHwjE2Rr0zOOmfBTj/rjvqI6xhiGyyt3fSmst5kON0Vc798a2/WOB2eZcLRqywhKsFg7bGugDHVYJl8RdN4go+lXgr/5rgdiBi/OQk/wzCva8PqvrjXzBV3fVfvK3cCCkL5w1yth5Pv7S16EsOwE3+goErBG/+5C1ltV8N6ZV7edyFa1wRKb3sN3/BwEUKweVkNtSPM3Q9govcGPkFAxcscgetsMRdFvbN9x01dLUk/a/+AvciBTdZuPpoh11Gbt+QiJy/nbNq6abIkTFVqvTxXzhwkSc7naAg4MY5kUsFCF3OddchgNO1QHD/P1kRGM+yuBOdAAAAAElFTkSuQmCC';
  function robot2Img() {
    return `<img class="robot-peek-2__img" src="${ROBOT2_IMG}" alt="" width="104" height="132" draggable="false">`;
  }
  function svg(key) {
    if (key === 'violet') return robot2Img();
    if (key === 'classic') return robot1Svg('Picker', true);
    if (key === 'mint') return robot3Svg('Picker');
    if (key === 'sunny') return robot4Svg('Picker');
    return robot1Svg('Picker', true);
  }

  // Two rounded hands with finger lines, resting on the bar's top edge.
  // Rendered in their own layer above the nav (see mobile.css).
  function handsSvg(key) {
    if (key === 'classic') {
      return `<svg class="bot-hands-svg bot-hands-pearl" viewBox="0 0 180 62" aria-hidden="true" focusable="false"><defs>
<linearGradient id="pearlClawHands" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#66727f"/><stop offset="26%" stop-color="#232c36"/>
<stop offset="58%" stop-color="#05080c"/><stop offset="84%" stop-color="#394552"/><stop offset="100%" stop-color="#090e14"/>
</linearGradient>
<radialGradient id="pearlGlowHands" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#ffffff" stop-opacity=".96"/><stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
</radialGradient></defs>${pearlClawHand(32, 'Hands')}${pearlClawHand(148, 'Hands')}</svg>`;
    }
    const fill = (STYLES[key] || STYLES.classic).hands;
    const hand = cx => `<g>
        <ellipse cx="${cx}" cy="11" rx="11" ry="9" fill="${fill}"/>
        <path d="M${cx - 5} 5v7M${cx} 4v8M${cx + 5} 5v7" stroke="rgba(38,48,58,.28)" stroke-width="2" stroke-linecap="round" fill="none"/>
      </g>`;
    return `<svg class="bot-hands-svg" viewBox="0 0 100 22" aria-hidden="true" focusable="false">${hand(20)}${hand(80)}</svg>`;
  }

  // Preferences are per account on this device (same keys as before).
  // Nova/Atlas long-press drag positions persist as pos_<id>_v1.
  const key = name => `couple_pwa_ai_widget_${name}_${window.DB?.currentUser?.id || 'guest'}`;
  const read = name => { try { return localStorage.getItem(key(name)); } catch (_) { return null; } };
  const write = (name, value) => { try { localStorage.setItem(key(name), value); } catch (_) {} };
  const launcher = () => document.getElementById('ai-widget-launcher');
  const hands = () => document.getElementById('ai-widget-hands');
  const isHidden = () => read('hidden_v1') === '1';
  // One-time migration: Pearl (Robot 1) becomes the default so the new
  // glossy claw robot is what everyone sees first. Picking another robot
  // in the More menu writes style_v3 and is respected from then on.
  const style = () => {
    const saved = read('style_v3');
    if (STYLES[saved]) return saved;
    write('style_v3', 'classic');
    write('style_v2', 'classic');
    return 'classic';
  };

  function draw() {
    const el = launcher();
    if (el) el.innerHTML = `<span class="ai-widget-launcher-icon">${style() === 'classic' ? robot1Svg('') : style() === 'mint' ? robot3Svg('') : style() === 'sunny' ? robot4Svg('') : svg(style())}</span>`;
    const h = hands();
    if (h) {
      h.innerHTML = handsSvg(style());
      h.hidden = isHidden() || style() !== 'classic'; // only Pearl uses the hands layer
    }
    const peek2 = document.getElementById('robot-peek-2');
    if (peek2) {
      if (!peek2.dataset.bound) {
        peek2.dataset.bound = '1';
        peek2.innerHTML = `<button type="button" class="robot-peek-2__hit" aria-label="Say hi to robot">${robot2Img()}</button>`;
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
      root.classList.toggle('is-robot1-pearl', style() === 'classic');
      root.classList.toggle('is-robot3-nova', style() === 'mint');
      root.classList.toggle('is-robot4-atlas', style() === 'sunny');
      root.classList.toggle('bot-paused', document.hidden);
    }
    applyPos();
    const picker = document.querySelector('[data-bot-picker]');
    if (picker && !picker.children.length) picker.innerHTML = Object.entries(STYLES).map(([id, s]) =>
      `<button type="button" role="radio" aria-checked="${id === style()}" data-bot-style="${id}">${svg(id)}<span>${s.name}</span></button>`).join('');
    picker?.querySelectorAll('[data-bot-style]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.botStyle === style())));
    const toggle = document.querySelector('[data-bot-toggle]');
    if (toggle) toggle.checked = !isHidden();
  }


  // ---- Long-press drag (Nova + Atlas only; Pearl/Buddy stay put) ----
  // Hold 2s (moving >10px first cancels) to pick the robot up, drag,
  // release to snap. Nova snaps to any screen edge; Atlas slides along
  // the right edge only. Positions persist per robot + account.
  /* drag-helpers:start */
  const HOLD_MS = 2000;
  const clampNum = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  function clampPos(x, y, w, h, vw, navTop) {
    return {
      x: clampNum(x, 4, vw - w - 4),
      y: clampNum(y, 8, navTop - h - 4)
    };
  }
  function snapEdge(x, y, w, h, vw, navTop) {
    const c = clampPos(x, y, w, h, vw, navTop);
    const d = {
      left: c.x - 4,
      right: (vw - w - 4) - c.x,
      top: c.y - 8,
      bottom: (navTop - h - 4) - c.y
    };
    const edge = Object.keys(d).reduce((a, b) => (d[b] < d[a] ? b : a), 'left');
    if (edge === 'left') c.x = 4;
    if (edge === 'right') c.x = vw - w - 4;
    if (edge === 'top') c.y = 8;
    if (edge === 'bottom') c.y = navTop - h - 4;
    return { edge, x: c.x, y: c.y };
  }
  function clampRightY(y, h, navTop) {
    return clampNum(y, 8, navTop - h - 4);
  }
  /* drag-helpers:end */
  const DRAGGABLE = { mint: 'any', sunny: 'right' };
  let suppressClickUntil = 0;
  const navTopPx = () => {
    const nav = document.querySelector('.bottom-nav');
    const top = nav ? nav.getBoundingClientRect().top : window.innerHeight - 64;
    return top > 0 ? top : window.innerHeight - 64;
  };
  const savedPos = id => {
    try { const p = JSON.parse(read(`pos_${id}_v1`) || 'null'); return p && isFinite(p.x) && isFinite(p.y) ? p : null; }
    catch (_) { return null; }
  };
  function applyPos() {
    const el = launcher(); if (!el) return;
    const id = style();
    el.style.left = el.style.top = el.style.right = el.style.bottom = '';
    if (!DRAGGABLE[id]) return;
    const p = savedPos(id); if (!p) return;
    const w = el.offsetWidth || 72, h = el.offsetHeight || 92;
    if (id === 'sunny') {
      el.style.top = `${clampRightY(p.y, h, navTopPx())}px`;
      el.style.bottom = 'auto'; // right stays from CSS (edge crop)
    } else {
      const c = clampPos(p.x, p.y, w, h, window.innerWidth, navTopPx());
      el.style.left = `${c.x}px`; el.style.top = `${c.y}px`;
      el.style.right = 'auto'; el.style.bottom = 'auto';
    }
  }
  function bindDrag(el) {
    let timer = 0, startX = 0, startY = 0, offX = 0, offY = 0, holding = false, dragging = false, pid = null;
    const cancelHold = () => { clearTimeout(timer); timer = 0; holding = false; };
    el.addEventListener('pointerdown', e => {
      const id = style();
      if (!DRAGGABLE[id] || e.button > 0) return;
      pid = e.pointerId; startX = e.clientX; startY = e.clientY; holding = true; dragging = false;
      const r = el.getBoundingClientRect();
      offX = e.clientX - r.left; offY = e.clientY - r.top;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!holding) return;
        dragging = true;
        try { el.setPointerCapture(pid); } catch (_) {}
        el.classList.add('is-dragging');
        document.getElementById('ai-widget-root')?.classList.add('is-bot-dragging');
        try { navigator.vibrate?.(30); } catch (_) {}
      }, HOLD_MS);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      if (holding && !dragging && Math.hypot(e.clientX - startX, e.clientY - startY) > 10) cancelHold();
      if (!dragging) return;
      e.preventDefault();
      const id = style(), w = el.offsetWidth, h = el.offsetHeight;
      const y = clampRightY(e.clientY - offY, h, navTopPx());
      el.style.top = `${y}px`; el.style.bottom = 'auto';
      if (id === 'mint') {
        const c = clampPos(e.clientX - offX, y, w, h, window.innerWidth, navTopPx());
        el.style.left = `${c.x}px`; el.style.top = `${c.y}px`; el.style.right = 'auto';
      }
    });
    const finish = e => {
      if (e.pointerId !== pid) return;
      cancelHold();
      if (dragging) {
        const id = style(), w = el.offsetWidth, h = el.offsetHeight;
        const r = el.getBoundingClientRect();
        if (id === 'mint') {
          const s = snapEdge(r.left, r.top, w, h, window.innerWidth, navTopPx());
          write('pos_mint_v1', JSON.stringify(s));
        } else if (id === 'sunny') {
          write('pos_sunny_v1', JSON.stringify({ x: r.left, y: clampRightY(r.top, h, navTopPx()) }));
        }
        suppressClickUntil = Date.now() + 400;
        el.classList.remove('is-dragging');
        document.getElementById('ai-widget-root')?.classList.remove('is-bot-dragging');
        applyPos();
      }
      dragging = false; pid = null;
    };
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', finish);
    el.addEventListener('contextmenu', e => { if (DRAGGABLE[style()]) e.preventDefault(); });
  }

  document.addEventListener('click', e => {
    const pick = e.target.closest('[data-bot-style]');
    if (!pick) return;
    write('style_v3', pick.dataset.botStyle);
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
  window.addEventListener('resize', applyPos);
  // Pause the blink while the tab/app is in the background.
  document.addEventListener('visibilitychange', () => {
    document.getElementById('ai-widget-root')?.classList.toggle('bot-paused', document.hidden);
  });

  function init() {
    const el = launcher(); if (!el) return;
    if (!el.dataset.bound) {
      el.dataset.bound = '1';
      el.addEventListener('click', () => { if (Date.now() < suppressClickUntil) return; window.AIWidget?.open?.(); });
      bindDrag(el);
    }
    draw();
    window.AIWidget?.sync?.();
  }

  // place() re-applies any saved Nova/Atlas drag position (clamped);
  // opening chat / the keyboard never moves the robot on its own.
  window.AIBot = { init, place: applyPos, isHidden, _drag: { HOLD_MS, clampPos, snapEdge, clampRightY }, _art: { robot3Svg, robot4Svg } };
  init();
})();
