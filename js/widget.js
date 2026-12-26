// The peek robots: Pearl slides along the menu bar (hold 2s);
// Bubbles/Nova snap to any edge, Onyx slides the right edge. Pure inline
// SVG + CSS — no 3D, no GLB, no embedded photos.
// Layering (mobile.css): robot z-29 < bottom nav z-30 < hands z-31 <
// chat panel z-32, so the bar covers the body's bottom edge while the
// little hands rest on top of the bar's top border.
(() => {
  // Four different vibes, structures and colours. Ids are unchanged so a
  // previously saved choice still applies.
  const STYLES = {
    classic: { name: 'Pearl', hands: '#11161c' },
    violet: { name: 'Bubbles', hands: '#f9a8d4' },
    mint: { name: 'Nova', hands: '#a8c8f0' },
    sunny: { name: 'Onyx', hands: '#11161c' }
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




  // Robot 4 — Onyx: glossy black metallic oval dome head from the
  // user's reference, just above the menu bar in the right corner,
  // small black claw fingers curling over the bar's top edge (hands
  // layer, like Pearl). Bright red evil eyes blink every 5s.
  // Original SVG recreation; photo/watermark not embedded.
  function onyxEye(cx, s) {
    return `<g transform="translate(${cx},68)"><g class="onyx-eye">
      <circle class="onyx-eye-glow" r="18" fill="#ff1020" opacity=".5" filter="url(#onyxSoft${s})"/>
      <circle r="14.5" fill="#05070a" stroke="#3a434e" stroke-width="1.6"/>
      <path d="M-11 -9 A14.5 14.5 0 0 1 8 -12" fill="none" stroke="#e8f0f6" stroke-width="2" stroke-linecap="round" opacity=".8"/>
      <circle r="10.8" fill="url(#onyxEye${s})"/>
      <circle r="6.2" fill="#ffe9ec"/>
      <circle cx="-3" cy="-3.4" r="2" fill="#ffffff"/>
      <path d="M-8 7 A10.8 10.8 0 0 0 8 7" fill="none" stroke="#ff5a66" stroke-width="1.8" stroke-linecap="round" opacity=".9"/>
    </g></g>`;
  }
  function onyxClawHand(cx, s) {
    const finger = (dx, len, bend) => {
      const x = cx + dx, tipX = x + bend, tipY = 10 + len;
      return `<path d="M${x - 5} 8 Q${x - 5.4} ${tipY - 12} ${tipX - 2} ${tipY - 2} Q${tipX} ${tipY + 2.4} ${tipX + 2.6} ${tipY - 3.4} Q${x + 5} ${tipY - 14} ${x + 5} 8 Q${x} 3.4 ${x - 5} 8Z" fill="url(#onyxClaw${s})" stroke="#000000" stroke-width="1.1"/>
      <path d="M${x - 4.6} 19 Q${x} 21.6 ${x + 4.6} 19" fill="none" stroke="#59636e" stroke-width="1.6"/>
      <path d="M${x - 2.4} 10 Q${x - 3} ${tipY - 12} ${tipX - 1.2} ${tipY - 5}" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity=".75"/>`;
    };
    return `<g class="onyx-claw-hand">
      <path d="M${cx - 26} 16 Q${cx - 20} 3 ${cx} 2.4 Q${cx + 20} 3 ${cx + 26} 16 Q${cx + 14} 21 ${cx} 20.4 Q${cx - 14} 21 ${cx - 26} 16Z" fill="url(#onyxClaw${s})" stroke="#000000" stroke-width="1.2"/>
      <path d="M${cx - 21} 9 Q${cx} 2.6 ${cx + 21} 9" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".45"/>
      ${finger(-17.5, 17, -3.4)}${finger(-6, 23, -1.2)}${finger(6, 23, 1.2)}${finger(17.5, 17, 3.4)}
    </g>`;
  }
  function robot4Svg(suffix = '', picker = false) {
    const s = suffix;
    return `<svg class="ai-bot ai-bot-sunny" viewBox="0 0 184 ${picker ? 164 : 132}" aria-hidden="true" focusable="false">
<defs>
<radialGradient id="onyxShell${s}" cx="32%" cy="10%" r="105%">
<stop offset="0%" stop-color="#7c8794"/><stop offset="22%" stop-color="#39424d"/>
<stop offset="48%" stop-color="#141a21"/><stop offset="76%" stop-color="#05070a"/><stop offset="100%" stop-color="#232b34"/>
</radialGradient>
<linearGradient id="onyxEar${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#5b6672"/><stop offset="38%" stop-color="#161c23"/>
<stop offset="74%" stop-color="#04060a"/><stop offset="100%" stop-color="#39434e"/>
</linearGradient>
<radialGradient id="onyxEye${s}" cx="42%" cy="36%" r="75%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="30%" stop-color="#ffc2c9"/>
<stop offset="58%" stop-color="#ff2a3c"/><stop offset="84%" stop-color="#d90429"/><stop offset="100%" stop-color="#7f1d1d"/>
</radialGradient>
<linearGradient id="onyxClaw${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#66727f"/><stop offset="26%" stop-color="#232c36"/>
<stop offset="58%" stop-color="#05080c"/><stop offset="84%" stop-color="#394552"/><stop offset="100%" stop-color="#090e14"/>
</linearGradient>
<radialGradient id="onyxAO${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#000000" stop-opacity=".55"/>
<stop offset="70%" stop-color="#000000" stop-opacity=".22"/>
<stop offset="100%" stop-color="#000000" stop-opacity="0"/>
</radialGradient>
<radialGradient id="onyxGlow${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#ffffff" stop-opacity=".95"/>
<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
</radialGradient>
<filter id="onyxSoft${s}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
<clipPath id="onyxHeadClip${s}"><path d="M92 2 C128 2 158 24 160 58 C162 94 134 118 92 119 C50 118 22 94 24 58 C26 24 56 2 92 2Z"/></clipPath>
</defs>
<g class="onyx-neck">
<path d="M74 108 L110 108 L116 132 L68 132Z" fill="url(#onyxEar${s})"/>
<path d="M72 118 Q92 124 112 118" fill="none" stroke="#59636e" stroke-width="2.4"/>
<circle cx="92" cy="125" r="2.6" fill="#ff1020"/>
</g>
<g class="onyx-ears">
<ellipse cx="20" cy="66" rx="11" ry="24" fill="url(#onyxEar${s})" stroke="#000000" stroke-width="1.6"/>
<ellipse cx="19" cy="66" rx="6" ry="17" fill="#04060a"/>
<path d="M14 50 Q11 66 15 83" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>
<path d="M24 46 Q20 66 24 87" fill="none" stroke="#8b98a5" stroke-width="1.8" stroke-linecap="round" opacity=".8"/>
<ellipse cx="164" cy="66" rx="11" ry="24" fill="url(#onyxEar${s})" stroke="#000000" stroke-width="1.6"/>
<ellipse cx="165" cy="66" rx="6" ry="17" fill="#04060a"/>
<path d="M170 50 Q173 66 169 83" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>
<path d="M160 46 Q164 66 160 87" fill="none" stroke="#8b98a5" stroke-width="1.8" stroke-linecap="round" opacity=".8"/>
</g>
<path d="M92 2 C128 2 158 24 160 58 C162 94 134 118 92 119 C50 118 22 94 24 58 C26 24 56 2 92 2Z" fill="url(#onyxShell${s})"/>
<g clip-path="url(#onyxHeadClip${s})">
<ellipse cx="58" cy="18" rx="54" ry="26" fill="url(#onyxGlow${s})" opacity=".55"/>
<ellipse cx="142" cy="102" rx="52" ry="36" fill="url(#onyxAO${s})"/>
<ellipse cx="20" cy="70" rx="15" ry="44" fill="url(#onyxAO${s})" opacity=".8"/>
<ellipse cx="166" cy="70" rx="15" ry="44" fill="url(#onyxAO${s})"/>
<ellipse cx="92" cy="114" rx="56" ry="12" fill="url(#onyxAO${s})"/>
<path d="M42 32 Q58 12 88 9 Q64 18 52 38 Q43 39 42 32Z" fill="#ffffff" opacity=".35" filter="url(#onyxSoft${s})"/>
<path d="M156 34 Q168 64 154 96" fill="none" stroke="#dbe7f0" stroke-width="3" stroke-linecap="round" opacity=".55"/>
<ellipse cx="92" cy="82" rx="52" ry="30" fill="#ff1020" opacity=".07" filter="url(#onyxSoft${s})"/>
</g>
<path d="M92 2 C128 2 158 24 160 58 C162 94 134 118 92 119 C50 118 22 94 24 58 C26 24 56 2 92 2Z" fill="none" stroke="#59636e" stroke-width="1.6"/>
<path class="onyx-seam" d="M33 44 Q92 30 151 44" fill="none" stroke="#000000" stroke-width="1.8" opacity=".85"/>
<path d="M33 46.4 Q92 32.4 151 46.4" fill="none" stroke="#aebfcf" stroke-width="1.1" opacity=".55"/>
<path d="M42 92 Q92 107 142 92" fill="none" stroke="#000000" stroke-width="1.4" opacity=".4"/>
<path d="M42 94.2 Q92 109 142 94.2" fill="none" stroke="#8b98a5" stroke-width="1" opacity=".4"/>
${onyxEye(62, s)}${onyxEye(122, s)}
${picker ? `<g transform="translate(0,126)">${onyxClawHand(42, s)}${onyxClawHand(142, s)}</g>` : ''}
</svg>`;
  }

  // Robot 2 — Bubbles: chibi glossy white/pink robot facing the user,
  // built as detailed original SVG matching the reference structure:
  // huge wide oval head, black antenna spikes, blue/black ear discs,
  // huge cyan-ring eyes with shiny black pupils, smile, pink collar,
  // blue chest screen, pink arm bands, chunky pink/white legs.
  function bubblesEye(cx, s) {
    return `<g transform="translate(${cx},82)"><g class="bubbles-eye">
      <circle r="29" fill="#22d3ee" opacity=".28" filter="url(#bubblesSoft${s})"/>
      <circle r="26.5" fill="url(#bubblesEyeRim${s})"/>
      <circle r="24" fill="#062a3a"/>
      <circle r="22.5" fill="url(#bubblesIris${s})"/>
      <circle r="15.5" fill="url(#bubblesPupil${s})"/>
      <ellipse cx="-6" cy="-8" rx="8" ry="5" fill="#ffffff" opacity=".28" transform="rotate(-28 -6 -8)"/>
      <circle cx="-5" cy="-6" r="3.2" fill="#ffffff"/>
      <circle cx="7" cy="9" r="1.7" fill="#c9fbff" opacity=".9"/>
      <path d="M-20 -17 A26 26 0 0 1 15 -21" fill="none" stroke="#e0fbff" stroke-width="3" stroke-linecap="round" opacity=".9"/>
      <path d="M-18 18 A24.5 24.5 0 0 0 18 18" fill="none" stroke="#67e8f9" stroke-width="2.4" stroke-linecap="round" opacity=".65"/>
    </g></g>`;
  }
  function bubblesHand(cx, cy, flip, s) {
    const f = dx => `<path d="M${cx + dx * flip} ${cy} q${3 * flip} 7 ${1 * flip} 11 q${-4 * flip} 2 ${-6 * flip} -3 q${-2 * flip} -7 ${-1 * flip} -12Z" fill="url(#bubblesHand${s})" stroke="#111827" stroke-width="1.4"/>
      <path d="M${cx + (dx - 4) * flip} ${cy + 7} q${4 * flip} 2 ${8 * flip} 0" fill="none" stroke="#f9fafb" stroke-width="1.3" opacity=".75"/>`;
    return `<g class="bubbles-hand">
      <ellipse cx="${cx}" cy="${cy}" rx="13" ry="10" fill="url(#bubblesHand${s})" stroke="#111827" stroke-width="1.6"/>
      <ellipse cx="${cx - 4 * flip}" cy="${cy - 4}" rx="6" ry="3.4" fill="#ffffff" opacity=".55" transform="rotate(${-24 * flip} ${cx - 4 * flip} ${cy - 4})"/>
      ${f(-8)}${f(-2.5)}${f(3)}${f(8.5)}
    </g>`;
  }
  function robot2Svg(suffix = '') {
    const s = suffix;
    return `<svg class="ai-bot ai-bot-violet" viewBox="0 0 176 208" aria-hidden="true" focusable="false">
<defs>
<radialGradient id="bubblesShell${s}" cx="34%" cy="14%" r="100%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="38%" stop-color="#fdf7fa"/>
<stop offset="68%" stop-color="#f3e8ef"/><stop offset="88%" stop-color="#d9c3d2"/><stop offset="100%" stop-color="#b79db0"/>
</radialGradient>
<radialGradient id="bubblesBody${s}" cx="36%" cy="12%" r="105%">
<stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#fbf2f7"/>
<stop offset="78%" stop-color="#ecd7e4"/><stop offset="100%" stop-color="#c4a3b8"/>
</radialGradient>
<linearGradient id="bubblesPink${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#ffe4f1"/><stop offset="34%" stop-color="#f9a8d4"/>
<stop offset="68%" stop-color="#ec4899"/><stop offset="100%" stop-color="#be185d"/>
</linearGradient>
<linearGradient id="bubblesEar${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#67e8f9"/><stop offset="30%" stop-color="#0284c7"/>
<stop offset="62%" stop-color="#0c1a2e"/><stop offset="100%" stop-color="#020617"/>
</linearGradient>
<radialGradient id="bubblesEyeRim${s}" cx="36%" cy="28%" r="90%">
<stop offset="0%" stop-color="#ecfeff"/><stop offset="42%" stop-color="#22d3ee"/>
<stop offset="78%" stop-color="#0369a1"/><stop offset="100%" stop-color="#082f49"/>
</radialGradient>
<radialGradient id="bubblesIris${s}" cx="50%" cy="50%" r="55%">
<stop offset="58%" stop-color="#083344"/><stop offset="76%" stop-color="#06b6d4"/>
<stop offset="92%" stop-color="#a5f3fc"/><stop offset="100%" stop-color="#0891b2"/>
</radialGradient>
<radialGradient id="bubblesPupil${s}" cx="38%" cy="30%" r="85%">
<stop offset="0%" stop-color="#475569"/><stop offset="34%" stop-color="#111827"/>
<stop offset="72%" stop-color="#020617"/><stop offset="100%" stop-color="#000000"/>
</radialGradient>
<linearGradient id="bubblesBlack${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#64748b"/><stop offset="30%" stop-color="#1e293b"/>
<stop offset="66%" stop-color="#020617"/><stop offset="100%" stop-color="#334155"/>
</linearGradient>
<linearGradient id="bubblesHand${s}" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#f8fafc"/><stop offset="38%" stop-color="#cbd5e1"/>
<stop offset="72%" stop-color="#334155"/><stop offset="100%" stop-color="#020617"/>
</linearGradient>
<radialGradient id="bubblesScreen${s}" cx="38%" cy="28%" r="95%">
<stop offset="0%" stop-color="#a5f3fc"/><stop offset="38%" stop-color="#06b6d4"/>
<stop offset="76%" stop-color="#075985"/><stop offset="100%" stop-color="#082f49"/>
</radialGradient>
<radialGradient id="bubblesAO${s}" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="#831843" stop-opacity=".34"/><stop offset="100%" stop-color="#831843" stop-opacity="0"/>
</radialGradient>
<filter id="bubblesSoft${s}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3.2"/></filter>
<clipPath id="bubblesHeadClip${s}"><path d="M88 20 C126 20 158 43 160 76 C162 112 132 138 88 138 C44 138 14 112 16 76 C18 43 50 20 88 20Z"/></clipPath>
</defs>
<ellipse cx="88" cy="203" rx="58" ry="6" fill="#000000" opacity=".28" filter="url(#bubblesSoft${s})"/>
<g class="bubbles-antennae" stroke-linecap="round" fill="none">
<path d="M58 26 L49 3" stroke="#111827" stroke-width="5"/>
<path d="M118 26 L127 3" stroke="#111827" stroke-width="5"/>
<path d="M57 24 L50 6" stroke="#94a3b8" stroke-width="1.6"/>
<path d="M119 24 L126 6" stroke="#94a3b8" stroke-width="1.6"/>
</g>
<g class="bubbles-legs">
<path d="M50 170 Q43 188 48 202 L82 202 Q86 182 76 168 Q60 161 50 170Z" fill="url(#bubblesPink${s})" stroke="#9d174d" stroke-width="1.4"/>
<path d="M100 168 Q90 182 94 202 L128 202 Q133 188 126 170 Q116 161 100 168Z" fill="url(#bubblesPink${s})" stroke="#9d174d" stroke-width="1.4"/>
<path d="M50 176 Q58 166 74 170 Q60 176 54 192 Q48 188 50 176Z" fill="#ffffff" opacity=".55"/>
<path d="M102 170 Q118 166 126 176 Q128 188 122 192 Q116 176 102 170Z" fill="#ffffff" opacity=".45"/>
<path d="M47 200 H87 L85 206 H52 Q46 205 47 200Z" fill="#ffffff" stroke="#94a3b8" stroke-width="1.2"/>
<path d="M89 200 H129 Q130 205 124 206 H91Z" fill="#ffffff" stroke="#94a3b8" stroke-width="1.2"/>
<path d="M52 205 H84 L80 208 H56Z" fill="#111827"/><path d="M92 205 H124 L120 208 H96Z" fill="#111827"/>
</g>
<g class="bubbles-arms">
<path d="M54 146 Q34 152 27 168 L43 178 Q52 164 62 156Z" fill="url(#bubblesBlack${s})"/>
<path d="M122 146 Q142 152 149 168 L133 178 Q124 164 114 156Z" fill="url(#bubblesBlack${s})"/>
<path d="M29 164 L46 175 L40 186 L22 175Z" fill="url(#bubblesPink${s})" stroke="#be185d" stroke-width="1.2"/>
<path d="M147 164 L130 175 L136 186 L154 175Z" fill="url(#bubblesPink${s})" stroke="#be185d" stroke-width="1.2"/>
<path d="M31 166 L43 173" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".65"/>
<path d="M145 166 L133 173" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".65"/>
</g>
<g class="bubbles-torso">
<path d="M60 140 Q88 131 116 140 Q126 164 116 183 Q88 194 60 183 Q50 164 60 140Z" fill="url(#bubblesBody${s})" stroke="#c4a3b8" stroke-width="1.5"/>
<path d="M62 141 Q88 133 114 141 Q108 151 88 152 Q68 151 62 141Z" fill="url(#bubblesPink${s})"/>
<ellipse cx="66" cy="158" rx="14" ry="20" fill="#ffffff" opacity=".5" transform="rotate(-18 66 158)"/>
<circle cx="56" cy="150" r="10" fill="url(#bubblesBlack${s})"/><circle cx="120" cy="150" r="10" fill="url(#bubblesBlack${s})"/>
<path d="M45 143 A11 11 0 0 1 58 141" fill="none" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
<path d="M117 141 A11 11 0 0 1 130 143" fill="none" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
<g class="bubbles-chest-screen">
<rect x="72" y="158" width="32" height="20" rx="5" fill="url(#bubblesScreen${s})" stroke="#164e63" stroke-width="1.6"/>
<circle cx="80" cy="167" r="4.8" fill="#67e8f9" opacity=".85"/><circle cx="80" cy="167" r="2.2" fill="#ecfeff"/>
<circle cx="94" cy="164" r="3.4" fill="#22d3ee" opacity=".9"/><circle cx="98" cy="172" r="2.4" fill="#a5f3fc"/>
<path d="M76 174 Q84 169 90 174 T101 172" fill="none" stroke="#cffafe" stroke-width="1.7" stroke-linecap="round"/>
<circle cx="88" cy="154" r="2.2" fill="#f9a8d4"/>
</g>
<ellipse cx="88" cy="184" rx="34" ry="8" fill="url(#bubblesAO${s})"/>
</g>
${bubblesHand(27, 184, -1, s)}${bubblesHand(149, 184, 1, s)}
<rect x="74" y="130" width="28" height="14" rx="5" fill="url(#bubblesBlack${s})"/>
<path d="M76 136 H100" stroke="#64748b" stroke-width="2" opacity=".8"/>
<g class="bubbles-ears">
<ellipse cx="17" cy="84" rx="13" ry="24" fill="url(#bubblesEar${s})" stroke="#082f49" stroke-width="1.6"/>
<ellipse cx="159" cy="84" rx="13" ry="24" fill="url(#bubblesEar${s})" stroke="#082f49" stroke-width="1.6"/>
<ellipse cx="15" cy="84" rx="7" ry="16" fill="none" stroke="#22d3ee" stroke-width="3"/>
<ellipse cx="161" cy="84" rx="7" ry="16" fill="none" stroke="#22d3ee" stroke-width="3"/>
<path d="M10 68 Q6 84 11 100" fill="none" stroke="#e0fbff" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
<path d="M166 68 Q170 84 165 100" fill="none" stroke="#e0fbff" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
</g>
<g class="bubbles-head">
<path d="M88 20 C126 20 158 43 160 76 C162 112 132 138 88 138 C44 138 14 112 16 76 C18 43 50 20 88 20Z" fill="url(#bubblesShell${s})"/>
<g clip-path="url(#bubblesHeadClip${s})">
<ellipse cx="55" cy="38" rx="46" ry="20" fill="#ffffff" opacity=".85" transform="rotate(-14 55 38)"/>
<ellipse cx="88" cy="132" rx="66" ry="18" fill="#f9a8d4" opacity=".38" filter="url(#bubblesSoft${s})"/>
<ellipse cx="146" cy="86" rx="24" ry="52" fill="#c4a3b8" opacity=".34" filter="url(#bubblesSoft${s})"/>
<path d="M28 48 Q58 25 104 24" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity=".8"/>
<path d="M150 48 Q160 78 148 108" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".55"/>
</g>
<path d="M88 20 C126 20 158 43 160 76 C162 112 132 138 88 138 C44 138 14 112 16 76 C18 43 50 20 88 20Z" fill="none" stroke="#b79db0" stroke-width="1.6"/>
<path d="M42 29 Q88 16 134 29" fill="none" stroke="#111827" stroke-width="2" opacity=".75"/>
<ellipse cx="38" cy="108" rx="11" ry="6" fill="#f9a8d4" opacity=".55" filter="url(#bubblesSoft${s})"/>
<ellipse cx="138" cy="108" rx="11" ry="6" fill="#f9a8d4" opacity=".55" filter="url(#bubblesSoft${s})"/>
${bubblesEye(56, s)}${bubblesEye(120, s)}
<g transform="translate(88,112)"><path class="bubbles-mouth" d="M-13 -3 Q0 10 13 -3" fill="none" stroke="#374151" stroke-width="3" stroke-linecap="round"/></g>
</g>
</svg>`;
  }
  function svg(key) {
    if (key === 'violet') return robot2Svg('Picker');
    if (key === 'classic') return robot1Svg('Picker', true);
    if (key === 'mint') return robot3Svg('Picker');
    if (key === 'sunny') return robot4Svg('Picker', true);
    return robot1Svg('Picker', true);
  }

  // Two rounded hands with finger lines, resting on the bar's top edge.
  // Rendered in their own layer above the nav (see mobile.css).
  function handsSvg(key) {
    if (key === 'sunny') {
      return `<svg class="bot-hands-svg bot-hands-onyx" viewBox="0 0 184 36" aria-hidden="true" focusable="false"><defs>
<linearGradient id="onyxClawHands" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#66727f"/><stop offset="26%" stop-color="#232c36"/>
<stop offset="58%" stop-color="#05080c"/><stop offset="84%" stop-color="#394552"/><stop offset="100%" stop-color="#090e14"/>
</linearGradient></defs>${onyxClawHand(42, 'Hands')}${onyxClawHand(142, 'Hands')}</svg>`;
    }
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
  // Long-press drag positions persist as pos_<id>_v1 for all robots.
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
      h.hidden = isHidden() || (style() !== 'classic' && style() !== 'sunny'); // Pearl + Onyx grip the bar
    }
    const peek2 = document.getElementById('robot-peek-2');
    if (peek2) {
      if (!peek2.dataset.bound) {
        peek2.dataset.bound = '1';
        peek2.innerHTML = `<button type="button" class="robot-peek-2__hit" aria-label="Say hi to robot">${robot2Svg('')}</button>`;
        const hit = peek2.querySelector('.robot-peek-2__hit');
        hit.addEventListener('click', () => { if (Date.now() < suppressClickUntil) return; window.AIWidget?.open?.(); });
        bindDrag(hit, peek2);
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
      root.classList.toggle('is-robot4-onyx', style() === 'sunny');
      root.classList.toggle('bot-paused', document.hidden);
    }
    applyPos();
    const picker = document.querySelector('[data-bot-picker]');
    if (picker && !picker.children.length) picker.innerHTML = Object.entries(STYLES).map(([id, s]) =>
      `<button type="button" class="bot-card" role="radio" aria-checked="${id === style()}" aria-label="${s.name}" data-bot-style="${id}"><span class="bot-card-art">${svg(id)}</span><span class="bot-card-name">${s.name}</span><span class="bot-card-check" aria-hidden="true">✓</span></button>`).join('');
    picker?.querySelectorAll('[data-bot-style]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.botStyle === style())));
    const toggle = document.querySelector('[data-bot-toggle]');
    if (toggle) toggle.checked = !isHidden();
  }


  // ---- Long-press drag (all four robots) ----
  // Hold 2s (moving >10px first cancels) to pick the robot up, drag,
  // release to settle. Pearl slides left-right above the menu
  // bar (y locked, claws stay on the bar); Bubbles/Nova snap to any
  // screen edge; Onyx slides along the right edge only. Positions
  // persist per robot + account; default is the right corner.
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
  function clampBarX(x, w, vw) {
    return clampNum(x, 4, vw - w - 4);
  }
  /* drag-helpers:end */
  const DRAGGABLE = { classic: 'bar', violet: 'any', mint: 'any', sunny: 'right' };
  let suppressClickUntil = 0;
  const navTopPx = () => {
    const nav = document.querySelector('.bottom-nav');
    const top = nav ? nav.getBoundingClientRect().top : window.innerHeight - 64;
    return top > 0 ? top : window.innerHeight - 64;
  };
  const savedPos = id => {
    try { const p = JSON.parse(read(`pos_${id}_v1`) || 'null'); return p && isFinite(p.x) && (p.y === undefined || isFinite(p.y)) ? p : null; }
    catch (_) { return null; }
  };
  function placeHands() {
    const h = hands(); if (!h) return;
    h.style.left = h.style.top = h.style.right = h.style.bottom = '';
    if (style() === 'classic') {
      // Pearl's claws follow her left-right bar position.
      const p = savedPos('classic'); if (!p) return;
      h.style.left = `${clampBarX(p.x, h.offsetWidth || 50, window.innerWidth)}px`;
      h.style.right = 'auto';
      return;
    }
    if (style() !== 'sunny') return;
    const p = savedPos('sunny'); if (!p) return;
    const el = launcher(); const hh = el ? el.offsetHeight || 66 : 66;
    const y = clampRightY(p.y, hh, navTopPx());
    h.style.top = `${y + hh - 12}px`; h.style.bottom = 'auto';
  }
  function applyPos() {
    const el = launcher(); if (!el) return;
    const id = style();
    const peek2 = document.getElementById('robot-peek-2');
    el.style.left = el.style.top = el.style.right = el.style.bottom = '';
    if (peek2) peek2.style.left = peek2.style.top = peek2.style.right = peek2.style.bottom = '';
    if (!DRAGGABLE[id]) { placeHands(); return; }
    const p = savedPos(id); if (!p) { placeHands(); return; }
    if (id === 'violet') {
      // Bubbles moves like Nova (any edge). Old bar-mode saves were
      // {x}-only with no y — ignore those, default corner applies.
      if (peek2 && isFinite(p.y)) {
        const c = clampPos(p.x, p.y, peek2.offsetWidth || 50, peek2.offsetHeight || 64, window.innerWidth, navTopPx());
        peek2.style.left = `${c.x}px`; peek2.style.top = `${c.y}px`;
        peek2.style.right = 'auto'; peek2.style.bottom = 'auto';
      }
      placeHands(); return;
    }
    const w = el.offsetWidth || 72, h = el.offsetHeight || 92;
    if (id === 'classic') {
      el.style.left = `${clampBarX(p.x, w, window.innerWidth)}px`;
      el.style.right = 'auto'; // bottom stays from CSS (claws on bar)
    } else if (id === 'sunny') {
      el.style.top = `${clampRightY(p.y, h, navTopPx())}px`;
      el.style.bottom = 'auto'; // right stays from CSS (edge crop)
    } else {
      const c = clampPos(p.x, p.y, w, h, window.innerWidth, navTopPx());
      el.style.left = `${c.x}px`; el.style.top = `${c.y}px`;
      el.style.right = 'auto'; el.style.bottom = 'auto';
    }
    placeHands();
  }
  function bindDrag(el, moveEl = el) {
    let timer = 0, startX = 0, startY = 0, offX = 0, offY = 0, holding = false, dragging = false, pid = null;
    const cancelHold = () => { clearTimeout(timer); timer = 0; holding = false; };
    el.addEventListener('pointerdown', e => {
      const id = style();
      if (!DRAGGABLE[id] || e.button > 0) return;
      pid = e.pointerId; startX = e.clientX; startY = e.clientY; holding = true; dragging = false;
      const r = moveEl.getBoundingClientRect();
      offX = e.clientX - r.left; offY = e.clientY - r.top;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!holding) return;
        dragging = true;
        try { el.setPointerCapture(pid); } catch (_) {}
        moveEl.classList.add('is-dragging');
        document.getElementById('ai-widget-root')?.classList.add('is-bot-dragging');
        try { navigator.vibrate?.(30); } catch (_) {}
      }, HOLD_MS);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      if (holding && !dragging && Math.hypot(e.clientX - startX, e.clientY - startY) > 10) cancelHold();
      if (!dragging) return;
      e.preventDefault();
      const id = style(), w = moveEl.offsetWidth, h = moveEl.offsetHeight;
      if (DRAGGABLE[id] === 'bar') {
        // Horizontal only: y stays locked above the menu bar.
        const x = clampBarX(e.clientX - offX, w, window.innerWidth);
        moveEl.style.left = `${x}px`; moveEl.style.right = 'auto';
        if (id === 'classic') {
          const hd = hands();
          if (hd) { hd.style.left = `${x}px`; hd.style.right = 'auto'; }
        }
        return;
      }
      const y = clampRightY(e.clientY - offY, h, navTopPx());
      moveEl.style.top = `${y}px`; moveEl.style.bottom = 'auto';
      if (DRAGGABLE[id] === 'any') {
        const c = clampPos(e.clientX - offX, y, w, h, window.innerWidth, navTopPx());
        moveEl.style.left = `${c.x}px`; moveEl.style.top = `${c.y}px`; moveEl.style.right = 'auto';
      } else if (id === 'sunny') {
        const hd = hands();
        if (hd) { hd.style.top = `${y + h - 12}px`; hd.style.bottom = 'auto'; }
      }
    });
    const finish = e => {
      if (e.pointerId !== pid) return;
      cancelHold();
      if (dragging) {
        const id = style(), w = moveEl.offsetWidth, h = moveEl.offsetHeight;
        const r = moveEl.getBoundingClientRect();
        if (DRAGGABLE[id] === 'bar') {
          write(`pos_${id}_v1`, JSON.stringify({ x: clampBarX(r.left, w, window.innerWidth) }));
        } else if (DRAGGABLE[id] === 'any') {
          const s = snapEdge(r.left, r.top, w, h, window.innerWidth, navTopPx());
          write(`pos_${id}_v1`, JSON.stringify(s));
        } else if (id === 'sunny') {
          write('pos_sunny_v1', JSON.stringify({ x: r.left, y: clampRightY(r.top, h, navTopPx()) }));
        }
        suppressClickUntil = Date.now() + 400;
        moveEl.classList.remove('is-dragging');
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

  // place() re-applies any saved drag position (clamped);
  // opening chat / the keyboard never moves the robot on its own.
  window.AIBot = { init, place: applyPos, isHidden, _drag: { HOLD_MS, clampPos, snapEdge, clampRightY, clampBarX }, _art: { robot2Svg, robot3Svg, robot4Svg } };
  init();
})();
