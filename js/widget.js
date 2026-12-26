// The peek robots: Pearl/Buddy static at the menu bar / right edge;
// Nova + Atlas move only via 2s long-press edge drag. Pure inline
// SVG + CSS — no 3D, no GLB, no embedded photos.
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



  // Robot 4 — Atlas: chibi full-body peek from the user's second
  // reference: glossy white/grey helmet, black face panel, two glowing
  // red-orange eyes, tiny mouth dash, round ear disc with rings, small
  // white body with black joints, black hands gripping the right edge,
  // short legs with white/black shoes, feet just above the menu bar.
  // Original SVG recreation; photo/watermark not embedded.
  function atlasGripHand(x, y, s) {
    return `<g class="atlas-grip-hand">
      <ellipse cx="${x + 16}" cy="${y + 10}" rx="13" ry="12" fill="url(#atlasDark${s})" stroke="#5b7186" stroke-width="1.4"/>
      <g fill="url(#atlasDark${s})" stroke="#5b7186" stroke-width="1.1">
        <rect x="${x - 6}" y="${y - 4}" width="24" height="8" rx="4" transform="rotate(-14 ${x + 6} ${y})"/>
        <rect x="${x - 8}" y="${y + 4}" width="26" height="8.5" rx="4.2" transform="rotate(-4 ${x + 5} ${y + 8})"/>
        <rect x="${x - 6}" y="${y + 13}" width="24" height="8" rx="4" transform="rotate(7 ${x + 6} ${y + 17})"/>
        <rect x="${x + 2}" y="${y + 21}" width="18" height="7.5" rx="3.7" transform="rotate(20 ${x + 11} ${y + 25})"/>
      </g>
      <g stroke="#d7e5ef" stroke-width="1.7" stroke-linecap="round" opacity=".9">
        <path d="M${x - 3} ${y - 1} h13M${x - 5} ${y + 7} h14M${x - 3} ${y + 16} h13"/>
      </g>
      <circle cx="${x + 17}" cy="${y + 6}" r="2" fill="#ffffff" opacity=".85"/>
    </g>`;
  }
  function atlasRedEye(cx, cy, s) {
    return `<g transform="translate(${cx},${cy})"><g class="atlas-eye">
      <circle r="13" fill="#ff2d00" opacity=".38" filter="url(#atlasSoft${s})"/>
      <circle r="8.6" fill="url(#atlasRedEye${s})"/>
      <circle r="3.4" cy="-.5" fill="#fff3c4"/>
      <circle cx="-2.6" cy="-3.4" r="1.7" fill="#ffffff"/>
    </g></g>`;
  }
  function robot4Svg(suffix = '') {
    const s = suffix;
    return `<svg class="ai-bot ai-bot-sunny" viewBox="0 0 140 196" aria-hidden="true" focusable="false">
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
<clipPath id="atlasHeadClip${s}"><path d="M64 4 C96 4 118 26 118 56 C118 86 96 106 64 107 C34 106 13 86 13 55 C13 25 34 4 64 4Z"/></clipPath>
<clipPath id="atlasFaceClip${s}"><path d="M24 42 Q64 26 105 42 Q110 78 88 96 Q64 107 40 96 Q19 78 24 42Z"/></clipPath>
</defs>
<ellipse cx="66" cy="190" rx="42" ry="6" fill="#000000" opacity=".35" filter="url(#atlasSoft${s})"/>
<g class="atlas-legs">
<path d="M42 146 Q36 162 40 174 L58 174 Q58 158 54 146Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<path d="M76 146 Q74 160 80 174 L96 174 Q94 156 88 145Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<circle cx="49" cy="156" r="7" fill="url(#atlasDark${s})"/><circle cx="86" cy="155" r="7" fill="url(#atlasDark${s})"/>
<path d="M30 174 Q30 186 44 187 L62 187 Q66 180 58 174Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<path d="M72 174 Q72 187 88 187 L106 187 Q110 179 100 174Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<path d="M30 183 H64 M72 183 H108" stroke="#11161c" stroke-width="3.4" stroke-linecap="round"/>
<path d="M36 178 Q46 175 56 178 M78 178 Q90 175 100 178" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
</g>
<g class="atlas-body">
<path d="M38 104 Q64 96 90 104 Q100 126 92 150 Q64 160 38 150 Q29 126 38 104Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.6"/>
<ellipse cx="84" cy="140" rx="24" ry="20" fill="url(#atlasAO${s})"/>
<ellipse cx="48" cy="114" rx="20" ry="12" fill="url(#atlasGlow${s})" opacity=".7"/>
<path d="M40 108 Q64 100 88 108 L86 118 Q64 111 42 118Z" fill="url(#atlasDark${s})"/>
<circle cx="64" cy="130" r="6" fill="#0b1220" stroke="#ff6a00" stroke-width="1.8"/>
<circle cx="64" cy="130" r="2" fill="#ffb02e"/>
<path d="M42 140 Q64 148 88 140" fill="none" stroke="#7e93a8" stroke-width="1.6" opacity=".8"/>
<path d="M36 106 Q22 114 24 130 L38 132 Q38 118 44 110Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<circle cx="33" cy="120" r="6.5" fill="url(#atlasDark${s})"/>
<path d="M92 106 Q106 112 108 126 L94 130 Q92 116 86 110Z" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<circle cx="99" cy="119" r="6.5" fill="url(#atlasDark${s})"/>
<path d="M52 98 L78 98 L80 108 Q64 113 50 108Z" fill="url(#atlasDark${s})"/>
</g>
<g class="atlas-head">
<path d="M64 4 C96 4 118 26 118 56 C118 86 96 106 64 107 C34 106 13 86 13 55 C13 25 34 4 64 4Z" fill="url(#atlasShell${s})"/>
<g clip-path="url(#atlasHeadClip${s})">
<ellipse cx="106" cy="94" rx="34" ry="30" fill="url(#atlasAO${s})"/>
<ellipse cx="42" cy="16" rx="44" ry="22" fill="url(#atlasGlow${s})" opacity=".95"/>
<path d="M22 34 Q40 10 72 8" fill="none" stroke="#8ba1b4" stroke-width="1.6" opacity=".85"/>
<path d="M18 58 Q16 32 36 16" fill="none" stroke="#8ba1b4" stroke-width="1.3" opacity=".65"/>
<ellipse cx="16" cy="70" rx="9" ry="32" fill="url(#atlasAO${s})" opacity=".75"/>
<ellipse cx="114" cy="70" rx="9" ry="32" fill="url(#atlasAO${s})" opacity=".9"/>
<path d="M26 40 Q34 18 56 12 Q40 24 34 44 Q27 46 26 40Z" fill="#ffffff" opacity=".7" filter="url(#atlasSoft${s})"/>
<ellipse cx="64" cy="104" rx="40" ry="8" fill="url(#atlasAO${s})"/>
</g>
<path d="M64 4 C96 4 118 26 118 56 C118 86 96 106 64 107 C34 106 13 86 13 55 C13 25 34 4 64 4Z" fill="none" stroke="#7e93a8" stroke-width="1.6"/>
<g class="atlas-face">
<path d="M24 42 Q64 26 105 42 Q110 78 88 96 Q64 107 40 96 Q19 78 24 42Z" fill="url(#atlasFace${s})"/>
<g clip-path="url(#atlasFaceClip${s})">
<ellipse class="atlas-visor-glow" cx="64" cy="66" rx="38" ry="28" fill="#ff3d00" opacity=".13" filter="url(#atlasSoft${s})"/>
${atlasRedEye(45, 63, s)}${atlasRedEye(84, 63, s)}
<rect class="atlas-mouth" x="59" y="79" width="10" height="4.6" rx="2.3" fill="#ffd9d2"/>
<path d="M30 46 Q48 34 78 36 Q54 42 40 60 Q30 56 30 46Z" fill="#ffffff" opacity=".34" filter="url(#atlasSoft${s})"/>
<path d="M100 50 Q104 78 90 94" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>
</g>
<path d="M24 42 Q64 26 105 42 Q110 78 88 96 Q64 107 40 96 Q19 78 24 42Z" fill="none" stroke="#2c3a48" stroke-width="1.8"/>
</g>
<g class="atlas-ear">
<circle cx="117" cy="62" r="13.5" fill="url(#atlasShell${s})" stroke="#6e8699" stroke-width="1.8"/>
<circle cx="117" cy="62" r="10.5" fill="url(#atlasDark${s})"/>
<circle cx="117" cy="62" r="10.5" fill="none" stroke="#aebfcf" stroke-width="1.6"/>
<circle cx="117" cy="62" r="7" fill="#e8f0f6" stroke="#7e93a8" stroke-width="1.4"/>
<circle cx="117" cy="62" r="3.8" fill="none" stroke="#5b7186" stroke-width="1.6"/>
<circle cx="117" cy="62" r="1.5" fill="#33465a"/>
<path d="M108 52 A12 12 0 0 1 124 52" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>
</g>
</g>
<g class="atlas-grip">
${atlasGripHand(104, 92, s)}
${atlasGripHand(100, 124, s)}
</g>
</svg>`;
  }

  // Robot 2 — Buddy: photocopy-close peek from the user's first
  // reference: white glossy round head tilted, wide black visor band,
  // two HUGE glowing cyan ring eyes, curved smile below the visor,
  // small white ear disc, little white body/arm, white fingers
  // gripping the right screen edge, other hand waving. Original SVG
  // recreation; photo not embedded. Animated groups use the wrapper
  // pattern (CSS transforms override transform attributes).
  function buddyRingEye(cx, cy, s) {
    return `<g transform="translate(${cx},${cy})"><g class="bot-eye">
      <circle r="20" fill="#00e5ff" opacity=".32" filter="url(#soft${s})"/>
      <circle r="16.5" fill="#02141c"/>
      <circle r="14.6" fill="none" stroke="url(#eyeWet${s})" stroke-width="6.4"/>
      <circle r="14.6" fill="none" stroke="#bffbff" stroke-width="1.7" opacity=".85"/>
      <circle r="10.6" fill="#02141c"/>
      <ellipse cx="-4.5" cy="-6" rx="4.6" ry="3" fill="#ffffff" opacity=".28" transform="rotate(-28 -4.5 -6)"/>
      <circle cx="3.4" cy="5.2" r="1.9" fill="#d9fbff"/>
      <circle cx="-5.8" cy="-7.4" r="1.4" fill="#ffffff" opacity=".9"/>
    </g></g>`;
  }
  function buddyFinger(x, y, len, s, h = 10, rot = 0) {
    return `<g transform="rotate(${rot} ${x} ${y + h / 2})">
      <rect x="${x}" y="${y}" width="${len}" height="${h}" rx="${h / 2}" fill="url(#botShell${s})" stroke="#93a9bd" stroke-width="1.3"/>
      <path d="M${x + len * .42} ${y + .8} V${y + h - .8} M${x + len * .72} ${y + .8} V${y + h - .8}" stroke="#5b7186" stroke-width="1.6" opacity=".75"/>
      <path d="M${x + 4} ${y + 3} H${x + len - 5}" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" opacity=".95"/>
    </g>`;
  }
  function robot2Svg(suffix = '') {
    const s = suffix;
    return `<svg class="robot-peek-2__svg" viewBox="0 0 150 172" width="96" height="110" role="img" aria-hidden="true">
<defs>
<radialGradient id="botShell${s}" cx="32%" cy="16%" r="108%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="38%" stop-color="#f4f8fa"/>
<stop offset="68%" stop-color="#d3e0e9"/><stop offset="88%" stop-color="#a3b8c8"/><stop offset="100%" stop-color="#7d97ab"/>
</radialGradient>
<linearGradient id="botVisor${s}" x1="0%" y1="0%" x2="45%" y2="100%">
<stop offset="0%" stop-color="#3d4f63"/><stop offset="30%" stop-color="#0a141f"/>
<stop offset="72%" stop-color="#01040a"/><stop offset="100%" stop-color="#1d2e40"/>
</linearGradient>
<linearGradient id="eyeWet${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#c8feff"/><stop offset="38%" stop-color="#19e8f5"/>
<stop offset="72%" stop-color="#00c8dd"/><stop offset="100%" stop-color="#0090b8"/>
</linearGradient>
<linearGradient id="botDark${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#55677a"/><stop offset="45%" stop-color="#141e2a"/>
<stop offset="100%" stop-color="#04070c"/>
</linearGradient>
<radialGradient id="ao${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#33506b" stop-opacity=".42"/>
<stop offset="70%" stop-color="#33506b" stop-opacity=".16"/>
<stop offset="100%" stop-color="#33506b" stop-opacity="0"/>
</radialGradient>
<radialGradient id="glow${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#ffffff" stop-opacity=".95"/>
<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
</radialGradient>
<filter id="soft${s}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.6"/></filter>
<clipPath id="headClip${s}"><path d="M70 6 C106 6 130 30 130 62 C130 94 106 116 70 117 C36 116 13 94 13 61 C13 29 36 6 70 6Z"/></clipPath>
<clipPath id="visorClip${s}"><path d="M20 38 Q72 20 124 40 Q128 72 104 88 Q70 98 38 86 Q16 70 20 38Z"/></clipPath>
</defs>
<g class="bot-lean">
<g class="bot-body">
<path d="M46 108 Q72 100 98 108 Q112 124 112 148 L112 172 L40 172 Q38 130 46 108Z" fill="url(#botShell${s})" stroke="#93a9bd" stroke-width="1.6"/>
<ellipse cx="100" cy="156" rx="30" ry="24" fill="url(#ao${s})"/>
<ellipse cx="54" cy="122" rx="24" ry="15" fill="url(#glow${s})" opacity=".65"/>
<path d="M54 102 L88 102 L92 116 Q70 124 50 116Z" fill="url(#botDark${s})"/>
<path d="M52 108 Q70 115 90 108" fill="none" stroke="#8ba1b4" stroke-width="2" opacity=".8"/>
<path d="M44 132 Q70 140 102 130" fill="none" stroke="#93a9bd" stroke-width="1.6" opacity=".75"/>
<ellipse cx="38" cy="128" rx="10" ry="17" fill="url(#botShell${s})" stroke="#93a9bd" stroke-width="1.5" transform="rotate(14 38 128)"/>
<circle cx="104" cy="140" r="10" fill="url(#botDark${s})"/>
<circle cx="104" cy="140" r="4.6" fill="#0b1220" stroke="#19e8f5" stroke-width="1.4"/>
</g>
<g class="bot-head">
<ellipse cx="128" cy="66" rx="10" ry="19" fill="url(#botShell${s})" stroke="#93a9bd" stroke-width="1.6"/>
<ellipse cx="128" cy="66" rx="5.6" ry="13" fill="#c2d2df"/>
<path d="M123 52 Q121 66 124 80" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
<path d="M70 6 C106 6 130 30 130 62 C130 94 106 116 70 117 C36 116 13 94 13 61 C13 29 36 6 70 6Z" fill="url(#botShell${s})"/>
<g clip-path="url(#headClip${s})">
<ellipse cx="114" cy="104" rx="40" ry="32" fill="url(#ao${s})"/>
<ellipse cx="44" cy="18" rx="48" ry="24" fill="url(#glow${s})" opacity=".95"/>
<path d="M28 30 Q52 10 88 12" fill="none" stroke="#93a9bd" stroke-width="1.6" opacity=".8"/>
<path d="M20 52 Q20 28 42 15" fill="none" stroke="#93a9bd" stroke-width="1.3" opacity=".6"/>
<ellipse cx="16" cy="72" rx="10" ry="34" fill="url(#ao${s})" opacity=".7"/>
<ellipse cx="126" cy="72" rx="10" ry="34" fill="url(#ao${s})" opacity=".9"/>
<path d="M30 34 Q38 15 60 10 Q44 22 38 40 Q31 42 30 34Z" fill="#ffffff" opacity=".75" filter="url(#soft${s})"/>
<ellipse cx="70" cy="114" rx="42" ry="8" fill="url(#ao${s})"/>
<path d="M124 38 Q132 70 120 102" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".55"/>
</g>
<path d="M70 6 C106 6 130 30 130 62 C130 94 106 116 70 117 C36 116 13 94 13 61 C13 29 36 6 70 6Z" fill="none" stroke="#93a9bd" stroke-width="1.6"/>
<g class="bot-visor">
<path d="M20 38 Q72 20 124 40 Q128 72 104 88 Q70 98 38 86 Q16 70 20 38Z" fill="url(#botVisor${s})"/>
<g clip-path="url(#visorClip${s})">
<ellipse cx="70" cy="60" rx="46" ry="30" fill="#00e5ff" opacity=".1" filter="url(#soft${s})"/>
${buddyRingEye(47, 58, s)}${buddyRingEye(94, 64, s)}
<circle cx="71" cy="74" r="1.5" fill="#d9fbff" opacity=".9"/>
<path d="M28 42 Q48 30 82 32 Q54 38 38 56 Q28 52 28 42Z" fill="#ffffff" opacity=".36" filter="url(#soft${s})"/>
<path d="M116 48 Q122 72 108 86" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>
</g>
<path d="M20 38 Q72 20 124 40 Q128 72 104 88 Q70 98 38 86 Q16 70 20 38Z" fill="none" stroke="#2c3a48" stroke-width="1.8"/>
</g>
<path class="bot-mouth" d="M52 98 Q68 112 88 100" fill="none" stroke="#5c2e3e" stroke-width="4" stroke-linecap="round"/>
<path d="M54 101 Q68 112 85 102" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity=".55"/>
</g>
<g transform="translate(20,126)"><g class="bot-hand-right">
<ellipse cx="2" cy="14" rx="12" ry="13" fill="url(#botShell${s})" stroke="#93a9bd" stroke-width="1.6"/>
<g fill="url(#botShell${s})" stroke="#93a9bd" stroke-width="1.2">
<rect x="-13" y="-16" width="7" height="20" rx="3.5" transform="rotate(-24 -9 4)"/>
<rect x="-6" y="-22" width="7.4" height="24" rx="3.7" transform="rotate(-8 -2 2)"/>
<rect x="2" y="-23" width="7.4" height="24" rx="3.7" transform="rotate(5 6 1)"/>
<rect x="10" y="-18" width="7" height="20" rx="3.5" transform="rotate(20 13 2)"/>
</g>
<path d="M-6 6 Q2 10 10 6" fill="none" stroke="#93a9bd" stroke-width="1.6" opacity=".8"/>
<path d="M-7 4 Q-8 14 -2 20" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
</g></g>
<g class="bot-hand-left">
<ellipse cx="136" cy="132" rx="15" ry="24" fill="url(#botShell${s})" stroke="#93a9bd" stroke-width="1.7"/>
<path d="M128 114 Q138 128 134 146 Q130 156 122 158 Q132 136 128 114Z" fill="#93a9bd" opacity=".35"/>
${buddyFinger(110, 112, 34, s, 11, -7)}${buddyFinger(107, 126, 37, s, 11.5, -2)}${buddyFinger(109, 141, 35, s, 11, 4)}${buddyFinger(113, 155, 29, s, 10, 10)}
</g>
</g>
</svg>`;
  }
  function svg(key) {
    if (key === 'violet') return robot2Svg('Picker');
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
