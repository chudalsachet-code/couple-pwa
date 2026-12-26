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



  // Robot 4 — Atlas: HEAD-ONLY peek from the user's humanoid reference.
  // Cropped below the neck: elongated glossy white helmet, two dark
  // crown vents, chevron + rivets, huge black wraparound visor with
  // big glossy cyan expecting eyes + soft smile, layered black/cyan
  // ear module, sculpted jaw guards + chin vent, hint of black neck
  // cables, left hand gripping the right screen edge, right hand
  // waving. Original SVG; photo/watermark not embedded. Launcher
  // right:-16px crops helmet/grip palm behind the edge.
  function atlasFinger(x, y, len, s, h = 10) {
    return `<g class="atlas-finger">
      <rect x="${x}" y="${y}" width="${len}" height="${h}" rx="${h / 2}" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.2"/>
      <path d="M${x + len * .38} ${y + .6} V${y + h - .6} M${x + len * .68} ${y + .6} V${y + h - .6}" stroke="#11161c" stroke-width="3.2"/>
      <path d="M${x + 4} ${y + 3} H${x + len - 5}" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".9"/>
      <circle cx="${x + len * .53}" cy="${y + h / 2}" r="2.2" fill="#0b1220" stroke="#22d3ee" stroke-width="1.2"/>
    </g>`;
  }
  function atlasEye(cx, s) {
    return `<g transform="translate(${cx},72)"><g class="atlas-eye">
      <ellipse rx="14.5" ry="17" fill="#22d3ee" opacity=".35" filter="url(#atlasSoft${s})"/>
      <ellipse rx="11.5" ry="14.5" fill="url(#atlasEye${s})"/>
      <ellipse cy="3" rx="6.4" ry="8.6" fill="#062a3a"/>
      <circle cx="-4" cy="-6" r="4.4" fill="#ffffff"/>
      <circle cx="4.4" cy="4.6" r="2" fill="#cffafe"/>
      <path d="M-7 10 Q0 15 7 10" fill="none" stroke="#a5f3fc" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>
    </g></g>`;
  }
  function robot4Svg(suffix = '') {
    const s = suffix;
    return `<svg class="ai-bot ai-bot-sunny" viewBox="0 0 160 174" aria-hidden="true" focusable="false">
<defs>
<radialGradient id="atlasShell${s}" cx="30%" cy="12%" r="108%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#f2f7fa"/>
<stop offset="64%" stop-color="#d9e4ec"/><stop offset="87%" stop-color="#aec2d2"/><stop offset="100%" stop-color="#8299ae"/>
</radialGradient>
<linearGradient id="atlasVisor${s}" x1="0%" y1="0%" x2="55%" y2="100%">
<stop offset="0%" stop-color="#42556a"/><stop offset="28%" stop-color="#0d1620"/>
<stop offset="70%" stop-color="#02050a"/><stop offset="100%" stop-color="#1d2c3d"/>
</linearGradient>
<radialGradient id="atlasEye${s}" cx="38%" cy="30%" r="78%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#a5f3fc"/>
<stop offset="68%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#0369a1"/>
</radialGradient>
<linearGradient id="atlasDark${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#4b5a6a"/><stop offset="42%" stop-color="#121a24"/>
<stop offset="78%" stop-color="#04070c"/><stop offset="100%" stop-color="#2c3a48"/>
</linearGradient>
<radialGradient id="atlasAO${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#3d5266" stop-opacity=".42"/>
<stop offset="70%" stop-color="#3d5266" stop-opacity=".16"/>
<stop offset="100%" stop-color="#3d5266" stop-opacity="0"/>
</radialGradient>
<radialGradient id="atlasGlow${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#ffffff" stop-opacity=".95"/>
<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
</radialGradient>
<filter id="atlasSoft${s}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>
<clipPath id="atlasHeadClip${s}"><path d="M92 4 C124 4 148 30 148 66 C148 100 128 128 94 130 C62 128 44 102 44 66 C44 30 62 4 92 4Z"/></clipPath>
<clipPath id="atlasVisorClip${s}"><path d="M54 42 Q94 28 136 42 Q142 84 116 108 Q94 122 72 108 Q48 84 54 42Z"/></clipPath>
</defs>
<g class="atlas-neck">
<path d="M76 116 L112 116 L118 150 L70 150Z" fill="url(#atlasDark${s})"/>
<g fill="none" stroke="#04070c" stroke-width="5"><path d="M68 128 Q94 136 120 128"/><path d="M66 140 Q94 148 122 140"/></g>
<g fill="none" stroke="#b9cbd9" stroke-width="1.8" opacity=".9"><path d="M70 124 Q94 132 118 124"/><path d="M68 136 Q94 144 120 136"/></g>
<path d="M80 118 Q76 134 78 148 M108 118 Q112 134 110 148" fill="none" stroke="#22d3ee" stroke-width="1.4" opacity=".55"/>
<path d="M68 150 Q94 143 120 150 L122 158 Q94 151 66 158Z" fill="url(#atlasDark${s})" stroke="#43576a" stroke-width="1.2"/>
</g>
<g class="atlas-head">
<ellipse cx="40" cy="68" rx="14" ry="22" fill="url(#atlasDark${s})" stroke="#04070c" stroke-width="1.5"/>
<ellipse cx="40" cy="68" rx="10" ry="16" fill="#05090f"/>
<ellipse cx="40" cy="68" rx="10" ry="16" fill="none" stroke="#22d3ee" stroke-width="2.2"/>
<ellipse cx="40" cy="68" rx="5.5" ry="10" fill="none" stroke="#22d3ee" stroke-width="1.5" opacity=".85"/>
<circle cx="40" cy="68" r="2.6" fill="#22d3ee"/>
<path d="M31 52 Q28 68 31 84" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>
<path d="M92 4 C124 4 148 30 148 66 C148 100 128 128 94 130 C62 128 44 102 44 66 C44 30 62 4 92 4Z" fill="url(#atlasShell${s})"/>
<g clip-path="url(#atlasHeadClip${s})">
<ellipse cx="140" cy="112" rx="42" ry="38" fill="url(#atlasAO${s})"/>
<ellipse cx="66" cy="20" rx="56" ry="28" fill="url(#atlasGlow${s})" opacity=".92"/>
<path d="M72 6 Q92 1 108 9 Q94 16 76 14 Q68 10 72 6Z" fill="#11161c"/>
<path d="M110 11 Q130 16 140 30 Q126 31 114 21 Q108 15 110 11Z" fill="#11161c"/>
<path d="M78 8 Q94 5 104 10" fill="none" stroke="#5b7186" stroke-width="2" stroke-linecap="round"/>
<path d="M50 36 Q76 14 118 16 Q142 20 148 44" fill="none" stroke="#7e93a8" stroke-width="1.5" opacity=".85"/>
<path d="M46 58 Q50 30 78 16" fill="none" stroke="#7e93a8" stroke-width="1.3" opacity=".7"/>
<ellipse cx="46" cy="82" rx="11" ry="40" fill="url(#atlasAO${s})" opacity=".7"/>
<ellipse cx="146" cy="82" rx="11" ry="40" fill="url(#atlasAO${s})" opacity=".9"/>
<path d="M54 38 Q66 16 92 12 Q72 26 62 48 Q54 48 54 38Z" fill="#ffffff" opacity=".65" filter="url(#atlasSoft${s})"/>
<path d="M144 40 Q152 76 138 110" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".55"/>
<path d="M52 92 Q58 118 80 128 L66 128 Q50 112 52 92Z" fill="url(#atlasShell${s})" opacity=".95"/>
<path d="M136 92 Q132 118 112 128 L126 128 Q140 112 136 92Z" fill="url(#atlasShell${s})" opacity=".9"/>
<ellipse cx="94" cy="128" rx="44" ry="9" fill="url(#atlasAO${s})"/>
</g>
<path d="M92 4 C124 4 148 30 148 66 C148 100 128 128 94 130 C62 128 44 102 44 66 C44 30 62 4 92 4Z" fill="none" stroke="#8ba1b4" stroke-width="1.5"/>
<path d="M88 33 L94 27 L100 33" fill="none" stroke="#43576a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
<g fill="#43576a"><circle cx="62" cy="34" r="1.7"/><circle cx="68" cy="31" r="1.3"/><circle cx="124" cy="34" r="1.7"/><circle cx="118" cy="31" r="1.3"/><circle cx="54" cy="104" r="1.6"/></g>
<g class="atlas-visor">
<path d="M54 42 Q94 28 136 42 Q142 84 116 108 Q94 122 72 108 Q48 84 54 42Z" fill="url(#atlasVisor${s})"/>
<g clip-path="url(#atlasVisorClip${s})">
<ellipse class="atlas-visor-glow" cx="94" cy="76" rx="40" ry="30" fill="#22d3ee" opacity=".14" filter="url(#atlasSoft${s})"/>
${atlasEye(76, s)}${atlasEye(110, s)}
<path class="atlas-mouth" d="M84 102 Q93 109 102 102" fill="none" stroke="#a5f3fc" stroke-width="3.4" stroke-linecap="round"/>
<ellipse cx="64" cy="94" rx="7" ry="4" fill="#22d3ee" opacity=".28" filter="url(#atlasSoft${s})"/>
<ellipse cx="122" cy="94" rx="7" ry="4" fill="#22d3ee" opacity=".28" filter="url(#atlasSoft${s})"/>
<path d="M60 48 Q80 36 112 38 Q86 46 68 66 Q58 60 60 48Z" fill="#ffffff" opacity=".38" filter="url(#atlasSoft${s})"/>
<path d="M128 54 Q134 84 120 104" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity=".5"/>
<path d="M62 104 Q94 120 126 104" fill="none" stroke="#22d3ee" stroke-width="1.8" stroke-linecap="round" opacity=".45"/>
</g>
<path d="M54 42 Q94 28 136 42 Q142 84 116 108 Q94 122 72 108 Q48 84 54 42Z" fill="none" stroke="#2c3a48" stroke-width="1.9"/>
</g>
<g class="atlas-chin">
<rect x="82" y="120" width="24" height="6.5" rx="3.2" fill="#11161c" transform="rotate(-3 94 123)"/>
<path d="M86 123.2 H102" stroke="#5b7186" stroke-width="1.5" stroke-linecap="round"/>
</g>
</g>
<g class="atlas-grip">
<ellipse cx="156" cy="102" rx="14" ry="27" fill="url(#atlasDark${s})" stroke="#7e93a8" stroke-width="1.5"/>
<path d="M144 82 Q152 102 148 124" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>
${atlasFinger(119, 84, 41, s)}${atlasFinger(116, 97, 44, s)}${atlasFinger(118, 110, 42, s)}${atlasFinger(122, 123, 38, s)}
</g>
<g transform="translate(26,128)"><g class="atlas-wave">
<ellipse cx="4" cy="22" rx="11" ry="12" fill="url(#atlasShell${s})" stroke="#7e93a8" stroke-width="1.5"/>
<ellipse cx="4" cy="22" rx="6" ry="7" fill="url(#atlasDark${s})"/>
<circle cx="4" cy="22" r="2.4" fill="#0b1220" stroke="#22d3ee" stroke-width="1.2"/>
<path d="M-4 14 Q-7 22 -3 30" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>
<g transform="rotate(-72 -4 12)">${atlasFinger(-4, 7, 26, s, 10)}</g>
<g transform="rotate(-46 4 9)">${atlasFinger(2, 4, 29, s, 10)}</g>
<g transform="rotate(-20 12 11)">${atlasFinger(10, 6, 28, s, 10)}</g>
<g transform="rotate(8 17 17)">${atlasFinger(15, 12, 23, s, 10)}</g>
</g></g>
</svg>`;
  }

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
