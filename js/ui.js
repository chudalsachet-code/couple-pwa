// Shared iOS-style helpers: theme, confirmation sheet and add-form bottom sheets.
(() => {
  // v256 page scroll: on phones the tab view is the scroller (below the
  // fixed header, above the fixed nav) so rubber-band overscroll moves
  // content only — document/header/nav never displace. Wider screens
  // keep document scroll. All page-position code goes through here.
  window.PageScroll = (() => {
    const mq = () => matchMedia('(max-width:699px)').matches;
    const scroller = () => (mq() && !document.getElementById('app-screen')?.classList.contains('hidden'))
      ? document.querySelector('#app-screen .tab-view:not(.hidden)') : null;
    return {
      scroller,
      y: () => scroller()?.scrollTop ?? (window.scrollY || 0),
      maxY: () => { const el = scroller(); return el ? Math.max(0, el.scrollHeight - el.clientHeight)
        : Math.max(0, Math.max(document.documentElement?.scrollHeight || 0, document.body?.scrollHeight || 0) - (innerHeight || 0)); },
      to: (top, behavior = 'instant') => { const el = scroller();
        if (el) el.scrollTo({ top, left: 0, behavior }); else window.scrollTo({ top, left: 0, behavior }); },
    };
  })();
  // No pinch zoom anywhere in the app.
  ['gesturestart','gesturechange','gestureend'].forEach(t=>document.addEventListener(t,e=>e.preventDefault(),{passive:false}));
  const THEME_KEY = 'couple_pwa_theme';
  const PALETTE_KEY = 'couple_pwa_palette';
  // Palette themes (More menu > Theme). Mode (light/dark) stays separate.
  // Text ON a company/member colour: the colour itself is never altered;
  // black or white is chosen by luminance. The better of the two is always
  // >=4.58:1 (sqrt(21)), so every stored colour stays exact and readable.
  const onColor = (hex) => {
    const m = String(hex || '').trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m) return '#FFFFFF';
    let h = m[1]; if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const lin = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
      .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return (lum + 0.05) / 0.05 >= 1.05 / (lum + 0.05) ? '#000000' : '#FFFFFF';
  };

  // Expense symbols: read the name first (TV, Hoka Shoes, Car Seat),
  // then the category. Simple emoji, specific phrases before general ones.
  const EXPENSE_SYMBOLS = [
    [/car seat|booster seat|baby seat/, '💺'], [/\btv\b|television/, '📺'], [/shoe|sneaker|hoka|nike|adidas|boot|sandal|slipper/, '👟'],
    [/jug|kettle/, '🫙'], [/bulb|lamp|\blight\b/, '💡'], [/photo|camera|picture|frame/, '🖼️'], [/speaker|soundbar|headphone|earbud|airpod/, '🔊'],
    [/fridge|refrigerator|freezer/, '🧊'], [/washing machine|washer|dryer|laundry/, '🧺'], [/sofa|couch|chair|table|desk|bed|mattress|furniture/, '🛋️'],
    [/laptop|computer|macbook|ipad|tablet/, '💻'], [/watch|smartwatch/, '⌚'], [/game|playstation|xbox|nintendo|console/, '🎮'],
    [/bike|bicycle|scooter/, '🚲'], [/pram|stroller|cot|nappy|diaper|baby|toddler/, '👶'], [/toy|lego/, '🧸'],
    [/rent|lease|mortgage|house|home/, '🏠'], [/electric|power bill|energy/, '⚡'], [/internet|wifi|wi fi|broadband|nbn/, '🌐'],
    [/phone|sim|mobile|iphone|samsung/, '📱'], [/water/, '💧'], [/gas bill|heating/, '🔥'], [/fuel|petrol|diesel|gas station|servo/, '⛽'],
    [/grocer|supermarket|woolworths|coles|aldi|market/, '🛒'], [/restaurant|eating out|takeaway|dinner|lunch|burger|pizza|sushi|momo|food/, '🍽️'],
    [/coffee|cafe|\btea\b/, '☕'], [/cloth|shirt|dress|jacket|pants|jeans|fashion/, '👕'], [/health|medical|doctor|dentist|pharmacy|medicine|vitamin/, '💊'],
    [/gym|fitness|yoga|sport/, '🏋️'], [/gift|present|birthday/, '🎁'], [/travel|flight|holiday|hotel|airbnb|trip/, '✈️'],
    [/\bcar\b|vehicle|rego|registration|mechanic|tyre|tire/, '🚗'], [/transport|\bbus\b|train|tram|uber|taxi|parking|toll/, '🚌'],
    [/insurance/, '🛡️'], [/subscription|netflix|spotify|streaming|youtube|disney/, '▶️'], [/afterpay|zip pay|installment|instalment|loan|credit card/, '💳'],
    [/school|education|course|book|tuition|childcare|kindy/, '🎓'], [/pet|dog|\bcat\b|vet/, '🐾'], [/hair|salon|barber|beauty|makeup|nail/, '💇'],
    [/clean|cleaning|vacuum/, '🧹'], [/garden|plant|flower/, '🌱'], [/tool|drill|hardware|bunnings/, '🔧'],
    [/kitchen|cook|oven|microwave|toaster|blender|air fryer|\bpot\b|\bpan\b|knife|plate|\bcup\b/, '🍳'], [/bathroom|shower|toilet|towel/, '🚿'],
    [/movie|cinema|concert|ticket|event/, '🎟️'], [/music|guitar|piano/, '🎵'], [/\bart\b|paint|craft/, '🎨'],
    [/baby formula|milk|bread|egg|fruit|vegetable|meat|chicken|rice/, '🥛'], [/beer|wine|alcohol|drink/, '🍺'],
    [/bag|backpack|wallet|purse/, '🎒'], [/glasses|sunglasses/, '👓'], [/jewellery|jewelry|ring|necklace/, '💍'],
    [/perfume|skincare|shampoo|soap|toothpaste/, '🧴'], [/office|stationery|printer|paper|\bpen\b/, '🖨️'],
    [/council|rates|tax|ato|visa|passport|licence|license/, '🏛️'], [/charity|donation/, '❤️'], [/shopping|shop|retail|amazon|ebay|kmart|target|big w/, '🛍️'],
    [/utility|utilities|bill/, '🧾']
  ];
  const expenseSymbol = (name, category) => {
    for (const value of [name, category]) {
      const text = ' ' + String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
      const hit = EXPENSE_SYMBOLS.find(([pattern]) => pattern.test(text));
      if (hit) return hit[1];
    }
    return '🧾';
  };
  const companyVars = (hex) => { const c = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(hex || '').trim()) ? String(hex).trim() : '#2563EB'; return `--company:${c};--on-company:${onColor(c)}`; };
  const PALETTES = [
    { id: 'patro', name: 'Patro Crimson', sw: ['#FBF0EE', '#D92B2B', '#1A1A1F'], bg: ['#FBF0EE', '#0D0D10'] },
    { id: 'porch', name: 'Porch Light', note: 'Signature · the sky follows your day', sw: ['#F3F1FA', '#4736B0', '#FFC364'], bg: ['#F3F1FA', '#0C0D1F'] },
    { id: 'contrast', name: 'Adaptive Contrast', note: 'Bold colour blocks · text adapts', sw: ['#FFD60A', '#5B21B6', '#D81B60'], bg: ['#FFF6E0', '#12081F'] },
    { id: 'glass', name: 'Pearl Glass', sw: ['#EEF4F6', '#B9D2DA', '#0E5A6D'], bg: ['#EEF4F6', '#10161C'] },
    { id: 'sunlit', name: 'Sunlit Kitchen', sw: ['#F7F3EC', '#C0562F', '#C99A2C'], bg: ['#F7F3EC', '#241B16'] },
    { id: 'terracotta', name: 'Terracotta Courtyard', sw: ['#F6E8D8', '#B8502A', '#6B7A3F'], bg: ['#F6E8D8', '#241A12'] },
    { id: 'midnight', name: 'Midnight OLED Quiet', sw: ['#000000', '#E8B34B', '#7FE3B0'], bg: ['#000000', '#000000'] },
    { id: 'coastal', name: 'Coastal Linen', sw: ['#EEF3F1', '#2E6E8E', '#7FC4B4'], bg: ['#EEF3F1', '#10202B'] },
    { id: 'botanical', name: 'Botanical Conservatory', sw: ['#EFF2E6', '#5F7F5A', '#A85B38'], bg: ['#EFF2E6', '#16211A'] },
    { id: 'scrapbook', name: 'Tactile Scrapbook', sw: ['#FBF3DC', '#EFC65E', '#C24E2E'], bg: ['#FBF3DC', '#2A2113'] },
    { id: 'alpine', name: 'Alpine Dusk', sw: ['#E9ECF4', '#3E4A7A', '#F0A97E'], bg: ['#E9ECF4', '#171D30'] },
    { id: 'kyoto', name: 'Kyoto Tea Room', sw: ['#F4F0E6', '#C73E2C', '#33302A'], bg: ['#F4F0E6', '#201E1A'] },
    { id: 'neumorphism', name: 'Neumorphism', note: 'Material · soft extruded', sw: ['#E6E9F0', '#5B6ABF', '#FFFFFF'], bg: ['#E6E9F0', '#23262E'] },
    { id: 'glassmorphism', name: 'Glassmorphism', note: 'Material · frosted, no blur', sw: ['#EAF2F8', '#2E6E8E', '#FFFFFF'], bg: ['#EAF2F8', '#101820'] },
    { id: 'skeuomorphism', name: 'Skeuomorphism', note: 'Material · physical depth', sw: ['#E8DCC8', '#8A5A2B', '#FFF8EC'], bg: ['#E8DCC8', '#241A10'] },
    { id: 'liquid-glass', name: 'Liquid Glass', note: 'Material · refractive gloss', sw: ['#EAF6FF', '#0A6CFF', '#FFFFFF'], bg: ['#EAF6FF', '#0A1420'] },
    { id: 'spatial-ui', name: 'Spatial UI', note: 'Material · floating planes', sw: ['#EEF0F6', '#4A4AD8', '#FFFFFF'], bg: ['#EEF0F6', '#12121E'] },
    { id: 'claymorphism', name: 'Claymorphism', note: 'Material · puffy playful', sw: ['#FFF0E6', '#E85D3D', '#FFFFFF'], bg: ['#FFF0E6', '#261612'] },
    { id: 'ios', name: 'iOS Native Glass', sw: ['#F2F2F7', '#0066D6', '#30D158'], bg: ['#F2F2F7', '#000000'] }
  ];
  /* v242 Phase 1: Colour x Design x Mode, independent.
     Colour = palette, Design = morphism depth, Mode = light/dark/system
     (data-theme stays the resolved light/dark every legacy sheet keys on;
     design rides data-design + data-palette for the material layer). */
  const COLORS=[
    {id:'crimson',name:'Crimson',sw:'#B3123F',bg:['#FBF0EE','#170A10']},
    {id:'teal',name:'Teal',sw:'#0F766E',bg:['#E6F4F1','#071816']},
    {id:'indigo',name:'Indigo',sw:'#4338CA',bg:['#EEF0FF','#0D0D24']},
    {id:'amber',name:'Amber',sw:'#B45309',bg:['#FFF6E5','#1E1305']},
    {id:'rose',name:'Rose',sw:'#BE185D',bg:['#FFF0F5','#1E0A14']}];
  const DESIGNS=[
    {id:'claymorphism',name:'Clay',note:'Puffy, playful'},
    {id:'liquid-glass',name:'Liquid Glass',note:'Glossy, fluid'},
    {id:'glassmorphism',name:'Glass',note:'Frosted, calm'},
    {id:'neumorphism',name:'Neumorphism',note:'Soft pressed'},
    {id:'skeuomorphism',name:'Skeuomorphism',note:'Physical depth'},
    {id:'spatial-ui',name:'Spatial',note:'Floating planes'}];
  const LEGACY_MAP={patro:['crimson','claymorphism'],sunlit:['amber','claymorphism'],terracotta:['amber','claymorphism'],kyoto:['crimson','skeuomorphism'],scrapbook:['amber','claymorphism'],contrast:['crimson','spatial-ui'],glass:['teal','glassmorphism'],coastal:['teal','glassmorphism'],botanical:['teal','claymorphism'],porch:['indigo','spatial-ui'],alpine:['indigo','spatial-ui'],ios:['indigo','liquid-glass'],midnight:['indigo','spatial-ui'],neumorphism:['indigo','neumorphism'],glassmorphism:['teal','glassmorphism'],skeuomorphism:['amber','skeuomorphism'],'liquid-glass':['teal','liquid-glass'],'spatial-ui':['indigo','spatial-ui'],claymorphism:['crimson','claymorphism']};
  const COLOR_KEY='couple_pwa_color',DESIGN_KEY='couple_pwa_design';
  try{
    if(!localStorage.getItem(COLOR_KEY)||!localStorage.getItem(DESIGN_KEY)){
      const legacy=localStorage.getItem(PALETTE_KEY);
      const mapped=legacy&&LEGACY_MAP[legacy];
      // Existing users keep a sensible mapping; brand-new = Teal + Liquid.
      localStorage.setItem(COLOR_KEY,mapped?mapped[0]:'teal');
      localStorage.setItem(DESIGN_KEY,mapped?mapped[1]:'liquid-glass');
    }
  }catch(_){}
  const pick=(key,list,fallback)=>{try{const v=localStorage.getItem(key);return list.find(x=>x.id===v)||list.find(x=>x.id===fallback)}catch(_){return list.find(x=>x.id===fallback)}};
  const colorChoice=()=>pick(COLOR_KEY,COLORS,'teal');
  const designChoice=()=>pick(DESIGN_KEY,DESIGNS,'liquid-glass');
  const palette=()=>PALETTES.find(t=>t.id===designChoice().id)||PALETTES[0];
  function applyPalette(){
    const c=colorChoice(),d=designChoice();
    root.dataset.color=c.id;root.dataset.design=d.id;root.dataset.palette=d.id;
    const dark=root.dataset.theme==='dark';
    document.querySelectorAll('meta[name="theme-color"]').forEach(m=>m.setAttribute('content',dark?c.bg[1]:c.bg[0]));
    document.querySelectorAll('[data-theme-name]').forEach(el=>{el.textContent=`${c.name} · ${d.name}`});
    return palette();
  }
  function setPalette(id){ // legacy callers: a design id sets design only
    if(DESIGNS.some(d=>d.id===id)){try{localStorage.setItem(DESIGN_KEY,id)}catch(_){}}
    return applyPalette();
  }
  function setAppearance(patch){
    try{
      if(patch.color&&COLORS.some(c=>c.id===patch.color))localStorage.setItem(COLOR_KEY,patch.color);
      if(patch.design&&DESIGNS.some(d=>d.id===patch.design))localStorage.setItem(DESIGN_KEY,patch.design);
      if(patch.mode&&['light','dark','system'].includes(patch.mode))localStorage.setItem(THEME_KEY,patch.mode);
    }catch(_){}
    applyTheme();
    return {color:colorChoice().id,design:designChoice().id,mode:modeChoice()};
  }
  let fadeTimer=null;
  function crossFade(change){return change()}
  function openThemeSheet(){
    document.querySelector('.theme-sheet-backdrop')?.remove();
    const back=document.createElement('div');back.className='theme-sheet-backdrop';
    const section=(title,items,attr,current,render)=>`<h4 class="appearance-h">${title}</h4><div class="theme-grid appearance-grid" role="radiogroup" aria-label="${title}">`+
      items.map(t=>`<button type="button" class="theme-card" role="radio" aria-checked="${t.id===current}" ${attr}="${t.id}">${render(t)}<strong>${t.name}</strong>${t.note?`<small>${t.note}</small>`:''}<span class="theme-check" aria-hidden="true">✓</span></button>`).join('')+'</div>';
    const render=()=>{
      back.innerHTML='<div class="theme-sheet appearance-sheet" role="dialog" aria-modal="true" aria-label="Appearance"><div class="appearance-head"><h3>Appearance</h3><button type="button" class="sheet-close" data-appearance-close aria-label="Close">×</button></div>'+
      '<p class="theme-sub">Colour, design and mode mix freely.</p>'+
      `<p class="appearance-preview">${colorChoice().name} · ${designChoice().name} · ${modeChoice()[0].toUpperCase()+modeChoice().slice(1)}</p>`+
      section('Colour',COLORS,'data-color-pick',colorChoice().id,t=>`<span class="theme-swatches"><i style="background:${t.sw}"></i></span>`)+
      section('Design',DESIGNS,'data-design-pick',designChoice().id,t=>`<span class="design-tile design-tile--${t.id}" aria-hidden="true"></span>`)+
      section('Mode',[{id:'light',name:'Light'},{id:'dark',name:'Dark'},{id:'system',name:'System'}],'data-mode-pick',modeChoice(),()=>'<span class="design-tile" aria-hidden="true"></span>')+
      '</div>';
    };
    render();
    const done=()=>{document.removeEventListener('keydown',key,true);spatialClose(back,()=>back.remove())};
    const key=e=>{if(e.key==='Escape'){e.stopPropagation();done()}};
    back.addEventListener('click',e=>{
      const c=e.target.closest('[data-color-pick]'),d=e.target.closest('[data-design-pick]'),m=e.target.closest('[data-mode-pick]');
      if(c||d||m){const sel=c?'[data-color-pick="'+c.dataset.colorPick+'"]':d?'[data-design-pick="'+d.dataset.designPick+'"]':'[data-mode-pick="'+m.dataset.modePick+'"]';
        const sheet=back.querySelector('.appearance-sheet'),top=sheet?sheet.scrollTop:0;
        setAppearance({color:c?.dataset.colorPick,design:d?.dataset.designPick,mode:m?.dataset.modePick});render();
        const next=back.querySelector('.appearance-sheet');if(next)next.scrollTop=top;
        back.querySelector(sel)?.focus({preventScroll:true})}
      else if(e.target===back||e.target.closest('[data-appearance-close]'))done();
    });
    document.addEventListener('keydown',key,true);
    document.body.appendChild(back);
    back.querySelector('[aria-checked="true"]')?.focus({preventScroll:true});
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-themes]')) { const menu=e.target.closest('.header-more-menu'); if(menu)menu.open=false; openThemeSheet(); }
  });
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const modeChoice = () => { try { const v = localStorage.getItem(THEME_KEY); return ['dark','light','system'].includes(v) ? v : 'system'; } catch (_) { return 'system'; } };
  const stored = () => { const v = modeChoice(); return v === 'system' ? null : v; };

  function applyTheme() {
    const theme = stored() || (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    applyPalette();
    const toggle = document.querySelector('[data-theme-toggle]');
    if (toggle) toggle.checked = theme === 'dark';
  }
  // Sunlit Kitchen Table: subtle time-of-day + seasonal palette shifts.
  function applySunlit(now = new Date()) {
    const h = now.getHours();
    const part = h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 17 ? 'day' : h >= 17 && h < 21 ? 'evening' : 'night';
    const m = now.getMonth(); // southern-hemisphere seasons (AU household)
    const season = m === 11 || m < 2 ? 'summer' : m < 5 ? 'autumn' : m < 8 ? 'winter' : 'spring';
    root.classList.remove('sun-morning', 'sun-day', 'sun-evening', 'sun-night',
      'sun-summer', 'sun-autumn', 'sun-winter', 'sun-spring');
    root.classList.add(`sun-${part}`, `sun-${season}`);
    return part;
  }
  applyPalette(); // before first paint: ui.js loads in <head>
  applySunlit();
  setInterval(applySunlit, 15 * 60 * 1000);
  applyTheme();
  system.addEventListener?.('change', applyTheme);
  document.addEventListener('DOMContentLoaded', applyTheme);
  document.addEventListener('change', (e) => {
    if (!e.target.matches('[data-theme-toggle]')) return;
    try { localStorage.setItem(THEME_KEY, e.target.checked ? 'dark' : 'light'); } catch (_) {}
    crossFade(applyTheme);
  });

  // v265 keyboard visibility, every form. Publish the visual viewport so
  // bottom sheets ride above the iOS keyboard, and scroll the focused
  // field (plus its sticky Save footer) into the visible area.
  // Root cause of the old failure: the inset was
  // innerHeight - visualViewport.height - offsetTop, but with
  // interactive-widget=resizes-content (and in the installed PWA)
  // innerHeight itself shrinks when the keyboard opens, so the inset
  // collapsed towards 0 and the sheet stayed behind the keyboard; and
  // nothing ever scrolled the sheet body to the focused field, so a
  // last field (Note) sat under the keyboard accessory bar with Save
  // below it. Fix: measure against a remembered no-keyboard layout
  // baseline, listen to visualViewport scroll too (iOS shifts
  // offsetTop when it tries to reveal a field), and reveal on focus.
  const EDITABLE_SEL = 'input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="color"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="hidden"]), textarea, select, [contenteditable="true"]';
  const isEditable = (el) => el instanceof Element && el.matches(EDITABLE_SEL);
  let vvFrame = 0, vvLast = '', vvBaseline = 0, vvBaselineWidth = 0;
  const vvGeometry = () => {
    const viewport = window.visualViewport;
    const height = viewport?.height || window.innerHeight || root.clientHeight || 0;
    const top = viewport?.offsetTop || 0;
    const zoomed = (viewport?.scale || 1) > 1.01;
    const width = window.innerWidth || root.clientWidth || 0;
    // A width change is a rotation / window resize: the old baseline is
    // for a different layout, forget it before measuring the keyboard.
    if (width && vvBaselineWidth && Math.abs(width - vvBaselineWidth) > 2) vvBaseline = 0;
    if (width) vvBaselineWidth = width;
    const visualBottom = top + height;
    const focused = isEditable(document.activeElement);
    if (!zoomed) {
      // Baseline only grows while no field is focused (keyboard shut)
      // or when the visual viewport reaches it again (keyboard closed);
      // it never shrinks just because innerHeight shrank with the keys.
      if (!focused || visualBottom >= vvBaseline - 2) {
        vvBaseline = Math.max(vvBaseline, visualBottom, window.innerHeight || 0, root.clientHeight || 0);
      } else if (!vvBaseline) {
        vvBaseline = Math.max(visualBottom, window.innerHeight || 0);
      }
    }
    const keyboard = viewport && !zoomed ? Math.max(0, Math.round(vvBaseline - visualBottom)) : 0;
    return { height, top: zoomed ? 0 : top, keyboard, zoomed };
  };
  function syncVisualViewport() {
    if (vvFrame) return; // coalesce resize/scroll bursts into one frame
    vvFrame = requestAnimationFrame(() => {
      vvFrame = 0;
      const { height, top, keyboard } = vvGeometry();
      const next = `${Math.round(height)}|${Math.round(top)}|${keyboard}`;
      if (next === vvLast) return; // unchanged viewport writes nothing
      vvLast = next;
      const [h, t, k] = next.split('|');
      root.style.setProperty('--vv-height', `${h}px`);
      root.style.setProperty('--vv-top', `${t}px`);
      root.style.setProperty('--kb-inset', `${k}px`);
      // Same numbers under the --ai-* names phase1.css/ai.css consume,
      // so every sheet agrees even if app.js has not run yet.
      root.style.setProperty('--ai-visual-height', `${h}px`);
      root.style.setProperty('--ai-visual-top', `${t}px`);
      root.style.setProperty('--ai-keyboard-inset', `${k}px`);
      root.classList.toggle('kb-open', keyboard > 80);
      scheduleRevealFocused();
    });
  }
  // Scroll the focused field clear of the keyboard/accessory bar and
  // clear of the sheet's sticky Save footer. Walks every scrollable
  // ancestor innermost-first (sheet body, then tab scroller), so inline
  // forms and sheet forms behave the same. Instant, never smooth: iOS
  // is animating the keyboard at the same time.
  const FOOTER_SEL = '.form-actions, .expense-form-actions, .qa-btns, .ap-btns, .patro-picker-foot, .time-modal-apply, .cal-picker-foot, .roster-date-popover-foot';
  const HEAD_SEL = '.sheet-bar, .time-modal-head, .cal-picker-top, .roster-date-popover-head, .rd-sheet > h2';
  function revealFocusedField() {
    const field = document.activeElement;
    if (!isEditable(field) || !field.isConnected) return;
    const { height, top } = vvGeometry();
    const viewTop = top, viewBottom = top + height;
    const containers = [];
    for (let el = field.parentElement; el && el !== document.body; el = el.parentElement) {
      const style = getComputedStyle(el);
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          el.scrollHeight > el.clientHeight + 1) containers.push(el);
    }
    if (!containers.length && document.scrollingElement &&
        document.scrollingElement.scrollHeight > document.scrollingElement.clientHeight + 1) {
      containers.push(document.scrollingElement);
    }
    for (const box of containers) {
      const rect = field.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      // Sticky Save footer inside this container owns the bottom strip;
      // the field must end above it, not behind it.
      let limit = Math.min(viewBottom, boxRect.bottom) - 16;
      const form = field.closest('form') || box;
      const footer = form.querySelector?.(FOOTER_SEL);
      if (footer && box.contains(footer)) {
        const fRect = footer.getBoundingClientRect();
        const fStyle = getComputedStyle(footer);
        if ((fStyle.position === 'sticky' || fStyle.position === 'fixed') &&
            fRect.height > 0 && fRect.top < limit) limit = fRect.top - 12;
      }
      let headroom = Math.max(viewTop, boxRect.top) + 12;
      const head = box.querySelector?.(HEAD_SEL);
      if (head && box.contains(head)) {
        const hRect = head.getBoundingClientRect();
        if (getComputedStyle(head).position === 'sticky' && hRect.bottom > headroom) {
          headroom = hRect.bottom + 8;
        }
      }
      if (rect.bottom > limit) box.scrollTop += rect.bottom - limit;
      else if (rect.top < headroom) box.scrollTop -= headroom - rect.top;
    }
  }
  let revealTimer = 0;
  function scheduleRevealFocused() {
    if (!isEditable(document.activeElement)) return;
    clearTimeout(revealTimer);
    // Keyboard animation + sheet resize settle over ~300ms on iOS;
    // reveal now and again once settled, both instant scrolls.
    requestAnimationFrame(revealFocusedField);
    revealTimer = setTimeout(revealFocusedField, 320);
  }
  document.addEventListener('focusin', (e) => {
    if (!isEditable(e.target)) return;
    syncVisualViewport();
    scheduleRevealFocused();
    setTimeout(revealFocusedField, 120);
  }, true);
  syncVisualViewport();
  window.visualViewport?.addEventListener('resize', syncVisualViewport, { passive: true });
  window.visualViewport?.addEventListener('scroll', syncVisualViewport, { passive: true });
  window.addEventListener('resize', syncVisualViewport, { passive: true });
  window.addEventListener('orientationchange', syncVisualViewport, { passive: true });


  // ---- Spatial-origin pop-outs -------------------------------------------
  // Every pop-out menu/sheet/popover grows out of the button that was
  // tapped: capture the trigger, compute a transform-origin from its
  // centre relative to the panel, and let themes.css run the slo-mo
  // spring (scale .55 -> 1.02 -> 1). Close shrinks back to the same
  // button. One shared mechanism: a MutationObserver spots panels as
  // they appear (added node, .is-open, hidden removed, <details> open),
  // so menus created anywhere in the app get it without wiring.
  const POP_PANELS = '.form-sheet.is-open, .edit-shift-form, .ui-confirm, .theme-sheet, ' +
    '.patro-picker, .time-modal, .roster-date-popover, .roster-toast, ' +
    '.header-more-popover, .cal-menu-list, .ai-widget-panel, .rd-sheet, ' +
    '.cal-picker, .rd-undo, .life-body, .mini-actions, #loan-body, #loan-form';
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let lastTrigger = null; // { el, rect, at }
  const captureTrigger = (e) => {
    const el = e.target instanceof Element
      ? e.target.closest('button, summary, a, [role="button"], .cal-day, label')
      : null;
    if (!el || el.closest(POP_PANELS) && !el.matches('[data-sheet-open]')) {
      // Taps inside an open panel (e.g. chooser option -> form) still count
      // when they open the next step, so only skip panel-internal taps that
      // are not themselves openers.
      const opener = el?.closest('[data-choose-kind], [data-popover-add], [data-popover-edit], .roster-date-popover-add, [data-open-themes], [data-open-profile], [data-open-labels], [data-open-ai], [data-open-owner], [data-create-household-invite], [data-sheet-open]');
      if (!opener) return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width && rect.height) lastTrigger = { el, rect, at: Date.now() };
  };
  document.addEventListener('pointerdown', captureTrigger, true);
  // v228: click capture duplicated pointerdown (2nd closest walks +
  // forced-layout rect read after DOM writes). Keyboard/programmatic
  // clicks have no pointerdown, so only capture those.
  document.addEventListener('click', (e) => {
    if (lastTrigger && Date.now() - lastTrigger.at < 700) return;
    captureTrigger(e);
  }, true);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function popFrom(panel, triggerEl) { return; // v229 instant opaque, no ghost animation
    // Guard: never re-pop a panel that is already popping. popFrom mutates
    // the panel's class, which the observer below watches -- without this
    // (and the transition-only observer) a .form-sheet.is-open re-triggered
    // itself forever and froze the whole app on Add transaction.
    if (!panel || reducedMotion() || panel.classList.contains('spatial-pop')) return;
    const fresh = lastTrigger && Date.now() - lastTrigger.at < 2000 ? lastTrigger : null;
    const rect = triggerEl?.getBoundingClientRect?.() || fresh?.rect || null;
    const pr = panel.getBoundingClientRect();
    if (!pr.width || !pr.height) return;
    let ox = 50, oy = 100, dx = 0, dy = 18; // fallback: grow from bottom-centre
    if (rect) {
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      ox = clamp(((cx - pr.left) / pr.width) * 100, -25, 125);
      oy = clamp(((cy - pr.top) / pr.height) * 100, -25, 125);
      dx = clamp((cx - (pr.left + pr.width / 2)) * 0.06, -26, 26);
      dy = clamp((cy - (pr.top + pr.height / 2)) * 0.06, -26, 26);
    }
    panel.style.setProperty('--pop-ox', ox.toFixed(1) + '%');
    panel.style.setProperty('--pop-oy', oy.toFixed(1) + '%');
    panel.style.setProperty('--pop-dx', dx.toFixed(1) + 'px');
    panel.style.setProperty('--pop-dy', dy.toFixed(1) + 'px');
    panel.classList.remove('spatial-closing', 'spatial-pop');
    void panel.offsetWidth; // restart the animation on every open
    panel.classList.add('spatial-pop');
    const back = panel.closest('.ui-sheet-backdrop, .time-modal-backdrop, .theme-sheet-backdrop, .patro-picker-backdrop, .roster-toast-backdrop') || (panel.classList.contains('rd-sheet') ? panel.previousElementSibling : null);
    if (back) { back.classList.remove('spatial-closing'); back.classList.add('spatial-backdrop-in'); }
  }
  // Shrink back toward the same button, then run `done` (remove/hide).
  function spatialClose(node, done) { done?.(); return; // v229 instant close
    const panel = node?.matches?.(POP_PANELS) ? node : node?.querySelector?.(POP_PANELS);
    if (!panel || reducedMotion() || !panel.isConnected) { done?.(); return; }
    panel.classList.remove('spatial-pop');
    panel.classList.add('spatial-closing');
    if (node !== panel) node.classList?.add('spatial-closing');
    setTimeout(() => done?.(), 300);
  }
  const popIfPanel = (node, seen) => {
    if (!(node instanceof Element)) return;
    const panels = [];
    if (node.matches(POP_PANELS) && !node.hidden) panels.push(node);
    node.querySelectorAll?.(POP_PANELS).forEach(p => { if (!p.hidden) panels.push(p); });
    for (const p of panels) {
      if (seen.has(p)) continue; seen.add(p);
      // Expandable bodies re-render with their page: only grow the one whose
      // own Show/tap button was just tapped, never every open section.
      if (p.matches('.life-body')) {
        const sec = p.closest('[data-life-sec]')?.dataset.lifeSec;
        if (lastTrigger?.el?.dataset?.lifeToggle !== sec) continue;
      }
      popFrom(p);
    }
  };
  let lastWxMood = null;
  const wxWipe = (node, changed) => {
    if (!(node instanceof Element) || reducedMotion()) return;
    const wx = node.matches?.('.wx[data-weather]') ? node : node.querySelector?.('.wx[data-weather]');
    if (!wx) return;
    const mood = wx.dataset.weather;
    if (!changed && mood === lastWxMood) return; // re-render, same condition: no wipe
    lastWxMood = mood;
    wx.classList.remove('wx-wipe'); void wx.offsetWidth; wx.classList.add('wx-wipe');
    setTimeout(() => wx.classList.remove('wx-wipe'), 650);
  };
  const startPopObserver = () => {
    if (!document.body) return;
    new MutationObserver((muts) => {
      const seen = new Set(); // one pop per panel per batch, never a loop
      for (const m of muts) {
        if (m.type === 'childList') m.addedNodes.forEach(n => { popIfPanel(n, seen); wxWipe(n); });
        else if (m.attributeName === 'data-weather') wxWipe(m.target, true);
        // Transition-only: popFrom's own spatial-pop/spatial-closing class
        // writes must not retrigger. Only a closed->open edge counts.
        else if (m.attributeName === 'open' && m.target.open && m.oldValue === null) popIfPanel(m.target, seen);
        else if (m.attributeName === 'hidden' && !m.target.hidden && m.oldValue !== null) popIfPanel(m.target, seen);
        else if (m.attributeName === 'hidden' && m.target.hidden) m.target.classList?.remove('spatial-pop');
        else if (m.attributeName === 'class') {
          const wasOpen = (m.oldValue || '').split(/\s+/).includes('is-open');
          const isOpen = m.target.classList?.contains('is-open');
          if (isOpen && !wasOpen) popIfPanel(m.target, seen);
          else if (!isOpen && wasOpen) m.target.classList?.remove('spatial-pop');
        }
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'hidden', 'open', 'data-weather'] });
  };
  if (document.body) startPopObserver();
  else document.addEventListener('DOMContentLoaded', startPopObserver);
  // <details> menus (More, calendar ...): closing via the summary shrinks
  // back into it instead of vanishing.
  document.addEventListener('click', (e) => {
    const summary = e.target instanceof Element ? e.target.closest('details.header-more-menu > summary, details.cal-menu > summary') : null;
    const details = summary?.parentElement;
    if (!details?.open || reducedMotion()) return;
    e.preventDefault(); e.stopPropagation();
    const panel = details.querySelector('.header-more-popover, .cal-menu-list');
    spatialClose(panel, () => { details.open = false; panel?.classList.remove('spatial-closing'); });
  }, true);


  // ---- Input-mistake shake -------------------------------------------------
  // Every validation error shakes the field "no" (slo-mo decaying
  // translateX), rings it danger, shows the error text, scrolls/focuses
  // the first invalid field and vibrates gently. Hooked three ways so no
  // form is missed: native `invalid` events, submit capture (novalidate
  // forms included), and feedback/error text setters (MutationObserver).
  const FEEDBACK_SEL = '[id$="-feedback"], [id$="-message"], [id$="-status"], .account-error, #auth-error, .form-feedback, .expense-feedback';
  let lastShakeAt = 0;
  function shakeField(field, message) {
    if (!field) return;
    const now = Date.now();
    if (field.dataset.shakenAt && now - Number(field.dataset.shakenAt) < 800) return;
    field.dataset.shakenAt = String(now);
    field.classList.add('field-invalid');
    field.setAttribute('aria-invalid', 'true');
    if (!reducedMotion()) {
      field.classList.remove('field-shake');
      void field.offsetWidth;
      field.classList.add('field-shake');
      setTimeout(() => field.classList.remove('field-shake'), 700);
    }
    if (message) showFieldError(field, message);
    if (now - lastShakeAt > 800) { lastShakeAt = now; try { navigator.vibrate?.(30); } catch (_) {} }
  }
  function showFieldError(field, message) {
    const form = field.closest('form') || field.closest('.card, section, .form-sheet, .time-modal') || document;
    // One error only: reuse ours, drop duplicates, clear same-text status.
    form.querySelectorAll?.(FEEDBACK_SEL).forEach(x => { if (x.textContent.trim() === message) x.textContent = ''; });
    const existing = [...(form.querySelectorAll?.('.field-error') || [])];
    let el = existing[0];
    existing.slice(1).forEach(x => x.remove());
    if (!el) {
      el = document.createElement('p');
      el.className = 'field-error'; el.setAttribute('role', 'alert');
      (field.closest('form') || field.parentElement).appendChild(el);
    }
    el.textContent = message;
    el.classList.remove('hidden'); el.hidden = false;
    el.dataset.shakeError = '1';
  }
  function shakeFields(fields, message) {
    const list = [...new Set((fields || []).filter(Boolean))];
    if (!list.length) return;
    list.forEach((f, i) => shakeField(f, i === 0 ? message : ''));
    const first = list[0];
    first.scrollIntoView?.({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    setTimeout(() => { try { first.focus({ preventScroll: true }); } catch (_) {} }, reducedMotion() ? 0 : 120);
  }
  const visibleField = (f) => f && !f.disabled && f.type !== 'hidden' && f.offsetParent !== null || f?.closest('.form-sheet.is-open, .time-modal, .ui-confirm');
  const invalidIn = (form) => [...form.querySelectorAll('input, select, textarea')]
    .filter(f => visibleField(f) && !f.checkValidity());
  // Native validation (required, type=email, min/max, pattern...)
  document.addEventListener('invalid', (e) => {
    const field = e.target;
    if (!(field instanceof HTMLElement)) return;
    e.preventDefault(); // our error text + shake replaces the browser bubble
    shakeFields([field], field.validationMessage || 'Please check this field.');
  }, true);
  // Submit capture: catches novalidate forms before their handlers run.
  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    const bad = invalidIn(form);
    if (!bad.length) return;
    e.preventDefault(); e.stopPropagation();
    shakeFields(bad, bad[0].validationMessage || 'Please check the highlighted fields.');
  }, true);
  // Feedback setters: custom validation writes error text (expense/loan
  // feedback, account errors, auth, reminders, shop status...). Guess the
  // field from the message, else first invalid/empty required field.
  const guessFields = (scope, message) => {
    const fields = [...scope.querySelectorAll('input, select, textarea')].filter(visibleField);
    if (!fields.length) return [];
    const bad = fields.filter(f => !f.checkValidity());
    if (bad.length) return bad;
    const m = String(message || '').toLowerCase();
    const pick = (re) => fields.filter(f => re.test(`${f.id} ${f.name} ${f.type} ${f.placeholder || ''} ${f.getAttribute('aria-label') || ''}`.toLowerCase()));
    if (/password/.test(m)) return pick(/password/);
    if (/email/.test(m)) return pick(/email/);
    if (/amount|total|payment|paid|repayment|rate|price|cost|balance/.test(m)) return pick(/amount|total|paid|rate|price|number/);
    if (/date|day|range|future|before|after/.test(m)) return pick(/date/);
    if (/time|hour/.test(m)) return pick(/time|hour/);
    if (/name|title|description|item|company|label/.test(m)) return pick(/name|title|description|item|company|text/);
    const empty = fields.filter(f => f.required && !String(f.value || '').trim());
    return empty.length ? empty : fields.slice(0, 1);
  };
  const startShakeObserver = () => {
    if (!document.body) return;
    new MutationObserver((muts) => {
      const seen = new Set();
      for (const m of muts) {
        const el = m.target.nodeType === 3 ? m.target.parentElement : m.target;
        // Fast path: most mutations are not feedback text at all.
        let fb = el?.closest?.(FEEDBACK_SEL);
        if (!fb && m.addedNodes?.length) {
          for (const n of m.addedNodes) {
            if (n.nodeType === 1) { fb = n.matches?.(FEEDBACK_SEL) ? n : n.querySelector?.(FEEDBACK_SEL); if (fb) break; }
          }
        }
        if (!fb || fb.dataset.shakeError || seen.has(fb)) continue;
        seen.add(fb);
        const text = fb.textContent.trim();
        if (!text || /saving|adding|updating|please wait|thank|success|sent|saved/i.test(text)) continue;
        const scope = fb.closest('form') || fb.closest('.card, section, .form-sheet, .time-modal, .auth-card') || document;
        shakeFields(guessFields(scope, text), '');
      }
    }).observe(document.body, { childList: true, characterData: true, subtree: true });
  };
  if (document.body) startShakeObserver();
  else document.addEventListener('DOMContentLoaded', startShakeObserver);
  // :user-invalid timing: shake once when leaving a changed invalid field.
  const userInvalidShake = (e) => {
    const f = e.target;
    if (!(f instanceof HTMLElement) || !/^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName)) return;
    try { if (f.matches(':user-invalid')) shakeField(f, ''); } catch (_) {}
  };
  document.addEventListener('focusout', userInvalidShake, true);
  document.addEventListener('change', userInvalidShake, true);
  // Correction clears shake + ring + our error text.
  document.addEventListener('input', (e) => {
    const f = e.target;
    if (!(f instanceof HTMLElement) || !f.classList?.contains('field-invalid')) return;
    if (f.checkValidity?.() === false && !String(f.value || '').trim()) return;
    f.classList.remove('field-invalid', 'field-shake');
    f.removeAttribute('aria-invalid');
    const scope = f.closest('form') || document;
    scope.querySelectorAll?.('[data-shake-error]').forEach(el => { el.textContent = ''; delete el.dataset.shakeError; });
  }, true);

  // Bottom-sheet replacement for window.confirm. Resolves true only when the action button is tapped.
  function confirmSheet(message, action = 'Delete') {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'ui-sheet-backdrop';
      back.innerHTML = '<div class="ui-confirm" role="alertdialog" aria-modal="true"><p></p><button type="button" data-ok></button><button type="button" data-cancel>Cancel</button></div>';
      back.querySelector('p').textContent = message;
      back.querySelector('[data-ok]').textContent = action;
      const done = (answer) => { document.removeEventListener('keydown', key, true); spatialClose(back, () => back.remove()); resolve(answer); };
      const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
      back.addEventListener('click', (e) => {
        if (e.target.closest('[data-ok]')) done(true);
        else if (e.target === back || e.target.closest('[data-cancel]')) done(false);
      });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(back);
      back.querySelector('[data-cancel]').focus({ preventScroll: true });
    });
  }

  // Message pop-up that replaces the browser's alert box. With `code` it also offers a Copy button.
  function notify(message, { code = '' } = {}) {
    const back = document.createElement('div');
    back.className = 'ui-sheet-backdrop';
    back.innerHTML = '<div class="ui-confirm" role="alertdialog" aria-modal="true"><p></p><output class="ui-code"></output><button type="button" data-copy>Copy code</button><button type="button" data-close></button></div>';
    back.querySelector('p').textContent = message;
    const out = back.querySelector('output'), copy = back.querySelector('[data-copy]'), close = back.querySelector('[data-close]');
    close.textContent = code ? 'Done' : 'OK';
    out.textContent = code;
    out.hidden = copy.hidden = !code;
    const done = () => { document.removeEventListener('keydown', key, true); spatialClose(back, () => back.remove()); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(); } };
    back.addEventListener('click', async (e) => {
      if (e.target.closest('[data-copy]')) {
        // Copy from a direct tap: iPhone only allows clipboard access that way.
        try { await navigator.clipboard.writeText(code); copy.textContent = 'Copied ✓'; }
        catch (_) { getSelection().selectAllChildren(out); copy.textContent = 'Press and hold the code to copy'; }
      } else if (e.target === back || e.target.closest('[data-close]')) done();
    });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(back);
    close.focus({ preventScroll: true });
  }

  // Turns an add/edit card into a bottom sheet. `ids` remembers which sheets are open across redraws.
  const openSheets = new Set();
  const sheetStack = []; // open sheet closers, topmost last, for Escape
  const OVERLAYS = '.ui-sheet-backdrop, .time-modal-backdrop, .roster-toast-backdrop, .roster-date-popover, .label-sheet, .theme-sheet-backdrop, .patro-picker-backdrop, .rd-sheet, .cal-picker-backdrop';
  let lockedScrollY = 0;
  let scrollIsLocked = false;

  // After a sheet closes, iOS keyboard dismissal + onClose re-render can
  // drift scrollY for a few hundred ms. Pin the exact pre-open position
  // briefly; any real user scroll gesture cancels the pin instantly.
  let pinUntil = 0, pinY = 0;
  const pinScroll = (y) => {
    pinY = y; pinUntil = Date.now() + 700;
    const cancel = () => { pinUntil = 0; cleanup(); };
    const fix = () => {
      if (Date.now() > pinUntil) { cleanup(); return; }
      if (Math.abs(window.PageScroll.y() - pinY) > 0.5) window.PageScroll.to(pinY);
    };
    const cleanup = () => {
      document.removeEventListener('scroll', fix, true);
      window.visualViewport?.removeEventListener('resize', fix);
      document.removeEventListener('pointerdown', cancel, true);
      document.removeEventListener('touchstart', cancel, true);
      document.removeEventListener('wheel', cancel, true);
    };
    document.addEventListener('scroll', fix, { passive: true, capture: true });
    window.visualViewport?.addEventListener('resize', fix, { passive: true });
    document.addEventListener('pointerdown', cancel, true);
    document.addEventListener('touchstart', cancel, true);
    document.addEventListener('wheel', cancel, true);
    setTimeout(cleanup, 750);
  };
  const syncLock = (force) => {
    const shouldLock = force === true || Boolean(document.querySelector('.form-sheet.is-open, .edit-shift-form, ' + OVERLAYS));
    if (shouldLock && !scrollIsLocked) {
      lockedScrollY = window.PageScroll.y();
      scrollIsLocked = true;
      // Phone scroller is internal: body offset would displace the shell.
      document.body.style.top = window.PageScroll.scroller() ? '' : '-' + lockedScrollY + 'px';
    } else if (!shouldLock && scrollIsLocked) {
      scrollIsLocked = false;
      // Blur first: keyboard closes before unlock, so its viewport resize
      // cannot clamp/drift the restored position afterwards.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      document.body.style.top = '';
      document.body.classList.remove('has-sheet');
      window.PageScroll.to(lockedScrollY);
      pinScroll(lockedScrollY);
    }
    document.body.classList.toggle('has-sheet', shouldLock);
  };
  // Escape closes only the topmost sheet (confirm/notify handle their own, earlier in capture).
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (document.querySelector('.ui-sheet-backdrop, .theme-sheet-backdrop, .patro-picker-backdrop')) return;
    const orphan = document.querySelector('#time-picker-overlay, .roster-toast-backdrop');
    if (orphan) { e.preventDefault(); orphan.remove(); syncLock(); return; }
    // Account/label sheets and the date popover close themselves; don't also
    // close the form sheet underneath them on the same Escape.
    if (document.querySelector('.time-modal-backdrop, .roster-date-popover')) return;
    const rdScrim = document.querySelector('.rd-scrim');
    if (rdScrim && document.querySelector('.rd-sheet')) { e.preventDefault(); rdScrim.click(); return; }
    if (!sheetStack.length) {
      const cancelEdit = document.querySelector('.tab-view:not(.hidden) .edit-shift-form .cancel-edit-shift');
      if (cancelEdit) { e.preventDefault(); cancelEdit.click(); }
      return;
    }
    e.preventDefault();
    while (sheetStack.length && !sheetStack[sheetStack.length - 1].card.isConnected) sheetStack.pop();
    sheetStack[sheetStack.length - 1]?.close();
  });
  // The edit-shift sheet has no scrim element: a tap outside it dismisses it
  // (via its own Cancel, so roster state stays consistent) instead of
  // falling through to the frozen page behind it.
  document.addEventListener('click', (e) => {
    const form = document.querySelector('.tab-view:not(.hidden) .edit-shift-form');
    if (!form || form.contains(e.target)) return;
    if (document.querySelector('.ui-sheet-backdrop, .time-modal-backdrop, .theme-sheet-backdrop, .patro-picker-backdrop, .roster-toast-backdrop, .roster-date-popover')) return;
    e.preventDefault();
    e.stopPropagation();
    form.querySelector('.cancel-edit-shift')?.click();
  }, true);
  // Outside tap = Cancel: discard everything typed/chosen in the sheet
  // so reopening is a blank/new form, never a resume. Generic for every
  // form-sheet (reminder/life/holiday had no onClose reset and kept the
  // typed values in the DOM); module onClose still runs after for its
  // own state (expense editingId, roster travel, reminder re-render).
  const discardSheetForms = (scope) => {
    if (!scope) return;
    scope.querySelectorAll('form').forEach(f => { try { f.reset(); } catch (_) {} delete f.dataset.saving; });
    // Fields outside a <form> (search boxes, toggles, colour): back to
    // their rendered defaults.
    scope.querySelectorAll('input, textarea, select').forEach(el => {
      if (el.closest('form')) return;
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = el.defaultChecked;
      else if (el.type !== 'file') el.value = el.defaultValue ?? '';
    });
    scope.querySelectorAll('.field-error').forEach(el => el.remove());
    scope.querySelectorAll('[aria-invalid="true"]').forEach(el => el.removeAttribute('aria-invalid'));
    scope.querySelectorAll('form [role="status"]').forEach(el => { el.textContent = ''; });
    scope.querySelectorAll('.is-selected').forEach(el => el.classList.remove('is-selected'));
    scope.querySelectorAll('details[open]').forEach(d => { d.open = false; });
    scope.querySelectorAll('form button[type="submit"]').forEach(b => { b.disabled = false; });
    scope.scrollTop = 0;
  };
  function sheet(card, { id, title, button, onClose }) {
    if (!card) return null;
    card.classList.add('form-sheet');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    if (title) card.setAttribute('aria-label', title);
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'btn-primary sheet-open';
    trigger.dataset.sheetOpen = id;
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.textContent = button;
    const scrim = document.createElement('div');
    scrim.className = 'sheet-scrim';
    scrim.hidden = true;
    scrim.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('div');
    bar.className = 'sheet-bar';
    bar.innerHTML = '<strong></strong><button type="button" class="sheet-close" aria-label="Close">\u00d7</button>';
    bar.querySelector('strong').textContent = title;
    card.prepend(bar);
    card.before(trigger, scrim);
    let returnFocusTo = null;
    let closeTimer = null;
    let pendingClose = null;
    const show = (on, { focus = true, after = null } = {}) => {
      const wasOpen = card.classList.contains('is-open');
      if (on) openSheets.add(id); else openSheets.delete(id);
      if (on && !wasOpen) syncLock(true); // freeze the page before the sheet paints: no scroll jump
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; card.classList.remove('spatial-closing'); scrim.classList.remove('spatial-closing'); }
      if (false) { // v229 instant close
        // Shrink back into the button that opened it, then hide. onClose
        // (which may re-render the page) and focus return wait until the
        // sheet is gone and scroll is restored, so nothing shakes behind it.
        pendingClose = after;
        card.classList.remove('spatial-pop'); card.classList.add('spatial-closing');
        scrim.classList.add('spatial-closing');
        closeTimer = setTimeout(() => {
          closeTimer = null;
          if (!openSheets.has(id)) {
            card.classList.remove('is-open', 'spatial-closing'); scrim.hidden = true; scrim.classList.remove('spatial-closing');
            syncLock();
            if (returnFocusTo?.isConnected) returnFocusTo.focus({ preventScroll: true });
            returnFocusTo = null;
            const done = pendingClose; pendingClose = null; done?.();
          }
        }, 230);
      } else {
        if (!on) card.classList.remove('spatial-pop', 'spatial-closing');
        if (on) card.classList.remove('spatial-closing');
        card.classList.toggle('is-open', on);
        if (on && !wasOpen) card.scrollTop = 0; // always open at the top, never mid-form
        scrim.hidden = !on;
        if (!on) scrim.classList.remove('spatial-closing');
      }
      trigger.setAttribute('aria-expanded', String(on));
      const at = sheetStack.findIndex(entry => entry.close === close);
      if (on && at === -1) sheetStack.push({ close, card });
      if (!on && at !== -1) sheetStack.splice(at, 1);
      syncLock(on ? true : undefined);
      if (!on && after) after();
      if (!focus || on === wasOpen) return;
      if (on) {
        // Never focus a field on open: that pops the keyboard and jumps the
        // sheet before the person has chosen what to type. Focus returns to
        // the opener on close (a button, so no keyboard there either).
        returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : trigger;
      } else if (!closeTimer && returnFocusTo?.isConnected) {
        returnFocusTo.focus({ preventScroll: true });
        returnFocusTo = null;
      }
    };
    // Every dismiss (outside tap, ×, swipe-down, Escape) is a Cancel:
    // discard first, then the module's onClose resets its own state.
    const close = () => { discardSheetForms(card); show(false, { after: onClose }); };
    trigger.addEventListener('click', () => show(true));
    scrim.addEventListener('click', close);
    bar.querySelector('.sheet-close').addEventListener('click', close);
    // v255 swipe-down dismiss (head + body) is the delegated handler below.
    show(openSheets.has(id), { focus: false }); // restored across a redraw: don't steal focus
    return { open: () => show(true), close, trigger, scrim };
  }
  const setOpen = (id, on = true) => { if (on) openSheets.add(id); else openSheets.delete(id); };

  // Every pop-up attached to the page freezes the background, and releases it when removed.
  document.addEventListener('DOMContentLoaded', () => new MutationObserver(syncLock).observe(document.body, { childList: true }));

  const isOpen = (id) => openSheets.has(id);
  // Tab switch: every sheet closes and forgets it was open, so a form
  // never follows the person to another page or reopens by itself.
  const closeAllSheets = () => {
    openSheets.clear();
    document.querySelectorAll('.form-sheet.is-open').forEach(c => { discardSheetForms(c); c.classList.remove('is-open', 'spatial-pop', 'spatial-closing'); });
    if (document.querySelector('.rd-sheet [data-ap-form]')) window.ActualPay?.discard?.();
    document.querySelectorAll('.sheet-scrim').forEach(sc => { sc.hidden = true; sc.classList.remove('spatial-closing'); });
    document.querySelectorAll('details[open]').forEach(d => { d.open = false; }); document.querySelectorAll('.ui-sheet-backdrop,.time-modal-backdrop,.theme-sheet-backdrop,.patro-picker-backdrop,.roster-toast-backdrop,.rd-sheet,.rd-scrim,.roster-date-popover,.roster-date-scrim,.cal-picker-backdrop').forEach(n=>n.remove()); document.querySelectorAll('.spatial-pop,.spatial-closing').forEach(n=>n.classList.remove('spatial-pop','spatial-closing'));
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    syncLock();
  };


  document.addEventListener('click', (e) => {
    if (e.target.closest('.rd-close')) document.querySelector('.rd-scrim')?.click();
  });
  // Outside tap on any rd sheet = Cancel/discard (capture, before the
  // module's scrim handler removes the sheet): Actual Pay state must
  // not resume inline on Pay/Bills or on the next Quick Add open.
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element) || !e.target.classList.contains('rd-scrim')) return;
    if (document.querySelector('.rd-sheet [data-ap-form]')) window.ActualPay?.discard?.();
  }, true);
  // v255 swipe-down dismiss, head AND body, every sheet. Body pull only
  // engages when every scrollable ancestor up to the sheet is at the top
  // (scrollTop 0): scrolled down, the finger just scrolls the content
  // up/down normally, and only a pull that starts/continues past the top
  // drags the sheet. Head pull first scrolls content back to the top,
  // then drags. Complete pull (>90px) or flick closes; small pull snaps
  // back. Phone only (desktop sheets are centred). One delegated handler
  // covers form/rd/theme/time/date/confirm/popover sheets; close goes
  // through each sheet's own close/cancel/scrim so state stays consistent.
  const SHEET_PULL = { engage: 8, close: 90, flick: 32, flickMs: 220 };
  const sheetCanPull = (tops) => tops.every(t => t <= 0);
  const sheetPullRelease = (dy, ms) => dy > SHEET_PULL.close || (dy > SHEET_PULL.flick && ms < SHEET_PULL.flickMs);
  const SHEET_SEL = '.form-sheet.is-open,.edit-shift-form,.rd-sheet,.theme-sheet,.time-modal,.cal-picker,.ui-confirm,.roster-date-popover';
  const SHEET_HEAD_SEL = '.sheet-bar,.time-modal-head,.cal-picker-top,.roster-date-popover-head';
  function closeSheetEl(el) {
    const btn = el.querySelector('.sheet-close,.cancel-edit-shift,.time-modal-close,.cal-picker-cancel,.roster-date-popover-close,[data-cancel],[data-close]');
    if (btn) { btn.click(); return; }
    if (el.classList.contains('rd-sheet')) {
      const s = document.querySelector('.rd-scrim');
      if (s) { s.click(); return; }
      el.remove(); return;
    }
    const back = el.closest('.theme-sheet-backdrop,.cal-picker-backdrop,.patro-picker-backdrop,.time-modal-backdrop,.ui-sheet-backdrop');
    if (back) back.click(); else el.remove();
  }
  const isScroller = (n) => {
    if (!n || n.scrollHeight <= n.clientHeight + 1) return false;
    const o = getComputedStyle(n).overflowY;
    return o === 'auto' || o === 'scroll';
  };
  let pull = null;
  const pullReset = (snap) => {
    if (!pull) return;
    const el = pull.sheet;
    if (snap) el.style.setProperty('transition', 'transform .22s ease', 'important');
    el.style.removeProperty('transform');
    if (snap) setTimeout(() => el.style.removeProperty('transition'), 240);
    pull = null;
  };
  const pullStart = (target, x, y, id) => {
    if (window.matchMedia('(min-width: 760px)').matches) return false;
    if (!target.closest || target.closest('input,textarea,select,[contenteditable="true"],.cal-wheel')) return false;
    const sheet = target.closest(SHEET_SEL);
    if (!sheet) return false;
    const headEl = target.closest(SHEET_HEAD_SEL) ||
      (sheet.classList.contains('rd-sheet') && target.closest('h2') === sheet.querySelector(':scope > h2') ? target.closest('h2') : null) ||
      (sheet.classList.contains('theme-sheet') && target.closest('h3') === sheet.querySelector(':scope > h3') ? target.closest('h3') : null);
    if (headEl && target.closest('button,a')) return false; // head buttons keep taps
    const scrollers = [];
    let n = target;
    while (n) {
      if (isScroller(n)) scrollers.push(n);
      if (n === sheet) break;
      n = n.parentElement;
    }
    // Head sits outside the scrolling body in some sheets: find its scroller.
    let headScroller = scrollers[0] || null;
    if (headEl && !headScroller) {
      headScroller = isScroller(sheet) ? sheet
        : [...sheet.querySelectorAll('*')].find(isScroller) || null;
    }
    pull = { sheet, id, head: !!headEl, scrollers, headScroller,
      startX: x, startY: y, topY: y, engageY: null, engageT: 0,
      startScroll: headScroller ? headScroller.scrollTop : 0,
      dyPull: 0, maxPull: 0, dead: false };
    return true;
  };
  const pullMove = (x, y) => {
    if (!pull || pull.dead) return false;
    const dy = y - pull.startY, dx = x - pull.startX;
    if (pull.head) {
      // Scroll content to the top first; only the travel past the top
      // drags the sheet. Reversing re-scrolls, never sticks.
      const past = dy - pull.startScroll;
      if (pull.headScroller) pull.headScroller.scrollTop = Math.max(0, pull.startScroll - dy);
      pull.dyPull = Math.max(0, past);
      if (pull.dyPull > 0 && !pull.engageT) pull.engageT = Date.now();
      if (pull.dyPull === 0) pull.engageT = 0;
      pull.maxPull = Math.max(pull.maxPull, pull.dyPull);
      pull.sheet.style.setProperty('transition', 'none', 'important');
      pull.sheet.style.setProperty('transform', `translateY(${pull.dyPull}px)`, 'important');
      return true; // head owns the gesture (touch-action:none)
    }
    if (pull.engageY === null) {
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > SHEET_PULL.engage) { pull.dead = true; return false; }
      if (!sheetCanPull(pull.scrollers.map(s => s.scrollTop))) { pull.topY = y; return false; }
      // Claim the gesture on the first downward move at the top:
      // waiting for the engage threshold lets iOS take the scroll
      // gesture and fire touchcancel, killing the pull (v263).
      if (y - pull.topY <= SHEET_PULL.engage) return y > pull.topY;
      pull.engageY = pull.topY; pull.engageT = Date.now();
      pull.sheet.style.setProperty('transition', 'none', 'important');
    }
    pull.dyPull = Math.max(0, y - pull.engageY);
    pull.maxPull = Math.max(pull.maxPull, pull.dyPull);
    pull.sheet.style.setProperty('transform', `translateY(${pull.dyPull}px)`, 'important');
    return true; // engaged: caller preventDefaults so content stops scrolling
  };
  const pullEnd = () => {
    if (!pull) return;
    const { sheet, dyPull, maxPull, engageT } = pull;
    const closeIt = sheetPullRelease(dyPull, engageT ? Date.now() - engageT : Infinity);
    pullReset(!closeIt);
    if (maxPull > 10) { // a real pull must not also tap what was under the finger
      const swallow = (e) => { e.preventDefault(); e.stopPropagation(); };
      document.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', swallow, true), 400);
    }
    if (closeIt) closeSheetEl(sheet);
  };
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { if (pull) pullReset(true); return; }
    const t = e.touches[0];
    pullStart(e.target, t.clientX, t.clientY, t.identifier);
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!pull) return;
    const t = [...e.touches].find(t => t.identifier === pull.id);
    if (!t) return;
    if (pullMove(t.clientX, t.clientY) && e.cancelable) e.preventDefault();
  }, { passive: false });
  const pullTouchEnd = (e) => {
    if (!pull) return;
    if ([...e.changedTouches].some(t => t.identifier === pull.id)) pullEnd();
  };
  document.addEventListener('touchend', pullTouchEnd);
  document.addEventListener('touchcancel', () => pullReset(true));
  document.addEventListener('pointercancel', () => pullReset(true));
  // Mouse (narrow window): head drag only; body keeps native scroll/selection.
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (!e.target.closest?.(SHEET_HEAD_SEL) &&
        !(e.target.closest?.('.rd-sheet') && e.target.closest('h2'))) return;
    if (pullStart(e.target, e.clientX, e.clientY, e.pointerId) && pull && !pull.head) { pull = null; return; }
    if (!pull) return;
    const move = (ev) => { if (ev.pointerId === pull?.id) pullMove(ev.clientX, ev.clientY); };
    const up = (ev) => {
      if (ev.pointerId !== pull?.id) return;
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      pullEnd();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  });

  // ---------- Sliding pill: the highlight travels, eyes follow ----------
  // One absolute pill per control group FLIP-animates (transform/width/
  // height) to the active option with a spring overshoot and a stretch
  // proportional to travel distance, then settles. Groups are discovered
  // from known selectors and watched for class/aria/checked changes,
  // re-renders, resizes and view switches.
  const SLIDE_PILL_GROUPS = [
    ['.bottom-nav', '.nav-item.active, .nav-item[aria-current="page"]', 'nav'],
    ['.cal-segmented', 'button.is-on', 'surface'],
    ['.type-picker', 'label.type-option:has(> input:checked)', 'accent'],
    ['.cat-chips', 'button.is-selected', 'accent'],
    ['.ai-mode-switch', 'button[aria-pressed="true"]', 'surface'],
    ['.pay-person-strip', 'button.is-active', 'card'],
    ['.summary-strip', 'button.stat-card.is-active', 'card'],
    ['.admin-tabs', 'button[aria-selected="true"]', 'surface'],
    ['.theme-grid', 'button[aria-checked="true"]', 'ring'],
    ['.cal-grid', '.cal-day.is-selected .ad-num', 'circle'],
    ['.yr-year', '.yr-day.is-selected .yr-num', 'circle'],
    ['.add-chooser', '.add-option.is-suggested', 'ring'],
    ['.hx-chips', 'button[aria-pressed="true"]', 'surface'],
    ['.type-chips', 'button[aria-checked="true"]', 'accent'],
    ['.company-chips', 'button.is-active', 'ring'],
    ['.wx-days', 'button.is-on', 'card'],
    ['.color-picker-row', 'button.color-swatch.active', 'circle'],
    ['[data-slide-pill]', '[data-slide-active], .is-active, .is-on, .is-selected, [aria-pressed="true"], [aria-selected="true"], [aria-checked="true"]', 'surface'],
  ];
  const pillState = new WeakMap(); // container -> target geometry
  const pillMemory = new Map(); // last geometry per group, survives re-renders
  const pillAnim = new WeakMap(); // container -> running Animation (interruptible)
  const pillRadius = new WeakMap();
  // Nav geometry is cached (6 items, measured when idle / on resize) so a
  // tap can start the pill synchronously with zero layout reads, before
  // the heavy view render blocks the main thread.
  let navGeomCache = null; // Map tab -> {x,y,w,h,radius}
  let navPillMovingUntil = 0;
  function pillFor(container, variant) {
    let pill = container.querySelector(':scope > .slide-pill');
    if (!pill) {
      pill = document.createElement('span');
      pill.className = 'slide-pill slide-pill-' + variant;
      pill.setAttribute('aria-hidden', 'true');
      container.prepend(pill);
    }
    container.classList.add('has-slide-pill');
    return pill;
  }
  function measureGeom(container, active, variant) {
    const c = container.getBoundingClientRect();
    const a = active.getBoundingClientRect();
    if (!a.width || !c.width) return null;
    const inset = variant === 'ring' ? -3 : variant === 'circle' ? -2 : 0;
    let radius = pillRadius.get(active);
    if (radius === undefined) {
      radius = variant === 'circle' ? '50%' : getComputedStyle(active).borderTopLeftRadius;
      pillRadius.set(active, radius);
    }
    return {
      x: a.left - c.left + container.scrollLeft + inset,
      y: a.top - c.top + container.scrollTop + inset,
      w: a.width - inset * 2, h: a.height - inset * 2, radius,
    };
  }
  function cacheNavGeometry() {
    const nav = document.querySelector('.bottom-nav');
    if (!nav || !nav.isConnected) { navGeomCache = null; return; }
    const map = new Map();
    nav.querySelectorAll('.nav-item[data-tab]').forEach(item => {
      const g = measureGeom(nav, item, 'nav');
      if (g) map.set(item.dataset.tab, g);
    });
    navGeomCache = map.size ? map : null;
  }
  // Transform/opacity ONLY travel (compositor thread): final width/height
  // are set once up front, size difference rides in scale, stretch along
  // the travel axis at the midpoint, spring overshoot settles. Rapid
  // taps retarget from the pill's current visual position.
  function movePillTo(container, geom, variant, animate = true, key = '') {
    if (!geom) return;
    const pill = pillFor(container, variant);
    const { x, y, w, h } = geom;
    const placed = pillState.get(container);
    const target = placed || pillMemory.get(key);
    const running = pillAnim.get(container);
    if (placed && Math.abs(target.x - x) < 1 && Math.abs(target.y - y) < 1 &&
        Math.abs(target.w - w) < 1 && Math.abs(target.h - h) < 1) return;
    let prev = target;
    if (running && running.playState === 'running') {
      const c = container.getBoundingClientRect();
      const r = pill.getBoundingClientRect();
      if (r.width && c.width) prev = {
        x: r.left - c.left + container.scrollLeft,
        y: r.top - c.top + container.scrollTop, w: r.width, h: r.height,
      };
      running.cancel();
      pillAnim.delete(container);
    }
    pill.style.borderRadius = geom.radius || '';
    pill.style.width = w + 'px';
    pill.style.height = h + 'px';
    pill.style.opacity = '1';
    const dist = prev ? Math.hypot(x - prev.x, y - prev.y) : 0;
    pillState.set(container, { x, y, w, h });
    if (key) pillMemory.set(key, { x, y, w, h });
    if (!prev || !animate || reducedMotion() || dist < 1 || !pill.animate) {
      pill.classList.remove('slide-pill-go');
      pill.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      return;
    }
    const sx = prev.w / w, sy = prev.h / h;
    pill.classList.add('slide-pill-go');
    if (variant === 'nav') navPillMovingUntil = performance.now() + 160;
    const anim = pill.animate([
      { transform: `translate3d(${prev.x}px, ${prev.y}px, 0) scale(${sx}, ${sy})` },
      { transform: `translate3d(${x}px, ${y}px, 0) scale(1, 1)` },
    ], { duration: 160, easing: 'cubic-bezier(.25,.8,.35,1)', fill: 'forwards' });
    pillAnim.set(container, anim);
    anim.onfinish = () => {
      if (pillAnim.get(container) !== anim) return;
      pillAnim.delete(container);
      pill.classList.remove('slide-pill-go');
      pill.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      anim.cancel();
    };
  }
  function movePill(container, activeSel, variant, animate = true, key = '') {
    if (!container.isConnected || container.offsetParent === null && getComputedStyle(container).position !== 'fixed') return;
    const active = container.querySelector(activeSel);
    const pill = pillFor(container, variant);
    if (!active) { pill.style.opacity = '0'; pillState.delete(container); return; }
    let geom = null;
    if (variant === 'nav' && navGeomCache && active.dataset.tab)
      geom = navGeomCache.get(active.dataset.tab) || null;
    if (!geom) geom = measureGeom(container, active, variant);
    movePillTo(container, geom, variant, animate, key);
  }
  // Optimistic nav: start travelling on pointerdown (tap), synchronously
  // from cached geometry, before click -> switchTab -> heavy render.
  // If the press is cancelled / released off the item, glide back.
  let optimisticTab = null;
  function optimisticNav(item) {
    const nav = item.closest('.bottom-nav');
    if (!nav) return;
    if (!navGeomCache) cacheNavGeometry();
    const geom = navGeomCache?.get(item.dataset.tab) || measureGeom(nav, item, 'nav');
    optimisticTab = item.dataset.tab;
    movePillTo(nav, geom, 'nav', true, '.bottom-nav');
  }
  function revertOptimisticNav() {
    if (!optimisticTab) return;
    optimisticTab = null;
    const nav = document.querySelector('.bottom-nav');
    if (nav) movePill(nav, '.nav-item.active, .nav-item[aria-current="page"]', 'nav', true, '.bottom-nav');
  }
  document.addEventListener('pointerdown', (e) => {
    const item = e.target instanceof Element ? e.target.closest('.bottom-nav .nav-item[data-tab]') : null;
    if (item && (e.pointerType !== 'mouse' || e.button === 0)) optimisticNav(item);
  }, true);
  document.addEventListener('pointercancel', revertOptimisticNav, true);
  document.addEventListener('pointerup', (e) => {
    if (!optimisticTab) return;
    const item = e.target instanceof Element ? e.target.closest('.bottom-nav .nav-item[data-tab]') : null;
    if (!item || item.dataset.tab !== optimisticTab) revertOptimisticNav();
    else optimisticTab = null; // click will confirm the switch
  }, true);
  // Scoped refresh: only groups a mutation actually touches are rescanned.
  // A full view re-render no longer forces layout reads in all 19 groups
  // mid-animation.
  const pillGroupSel = SLIDE_PILL_GROUPS.map(([sel]) => sel).join(', ');
  let pillQueued = false;
  let pillPending = null; // Set of group selectors, or null = all
  let pillPendingAnimate = true;
  function refreshSlidePills(animate = true, only = null) {
    if (only) {
      pillPending = pillPending === null && pillQueued ? null
        : new Set([...(pillPending || []), ...only]);
    } else pillPending = null;
    pillPendingAnimate = pillPendingAnimate && animate;
    if (pillQueued) return;
    pillQueued = true;
    requestAnimationFrame(() => {
      pillQueued = false;
      const groups = pillPending
        ? SLIDE_PILL_GROUPS.filter(([sel]) => pillPending.has(sel))
        : SLIDE_PILL_GROUPS;
      const anim = pillPendingAnimate;
      pillPending = new Set(); pillPendingAnimate = true;
      for (const [sel, activeSel, variant] of groups) {
        document.querySelectorAll(sel).forEach(el => movePill(el, activeSel, variant, anim, sel));
      }
      if (!navGeomCache) cacheNavGeometry();
    });
  }
  function groupsTouchedBy(records) {
    const touched = new Set();
    const addEl = (el, deep = false) => {
      if (!(el instanceof Element)) return;
      const host = el.closest(pillGroupSel);
      if (host) for (const [sel] of SLIDE_PILL_GROUPS) if (host.matches(sel)) touched.add(sel);
      if (!deep) return;
      el.querySelectorAll?.(pillGroupSel).forEach(node => {
        for (const [sel] of SLIDE_PILL_GROUPS) if (node.matches(sel)) touched.add(sel);
      });
    };
    for (const r of records) {
      if (r.target.classList?.contains('slide-pill')) continue;
      if (r.type === 'attributes' && (r.attributeName === 'data-palette' || r.attributeName === 'data-theme')) {
        navGeomCache = null; touched.add('.bottom-nav'); continue;
      }
      // Deep-scan only where new/shown content can contain a group;
      // class/aria flips only affect their own host group (a body class
      // toggle must not rescan the whole page).
      addEl(r.target, r.type === 'childList' || r.attributeName === 'hidden');
      r.addedNodes?.forEach(node => addEl(node, true));
    }
    return touched;
  }
  const pillObserver = new MutationObserver(records => {
    const touched = groupsTouchedBy(records);
    if (touched.size) refreshSlidePills(true, touched);
  });
  document.addEventListener('DOMContentLoaded', () => {
    refreshSlidePills(false);
    cacheNavGeometry();
    document.fonts?.ready?.then(() => { navGeomCache = null; cacheNavGeometry(); });
    pillObserver.observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ['class', 'aria-pressed', 'aria-selected', 'aria-checked', 'aria-current', 'hidden'],
    });
    // Palette/mode flips can change nav padding: recache geometry.
    new MutationObserver(records => {
      if (records.some(r => r.attributeName === 'data-palette' || r.attributeName === 'data-theme')) {
        navGeomCache = null;
        requestAnimationFrame(() => { cacheNavGeometry(); refreshSlidePills(false, new Set(['.bottom-nav'])); });
      }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-palette', 'data-theme'] });
  });
  document.addEventListener('change', (e) => {
    const host = e.target instanceof Element ? e.target.closest(pillGroupSel) : null;
    if (host) {
      const touched = new Set();
      for (const [sel] of SLIDE_PILL_GROUPS) if (host.matches(sel)) touched.add(sel);
      refreshSlidePills(true, touched);
    } else refreshSlidePills(true);
  }, true);
  document.addEventListener('click', (e) => {
    // Nav taps already started on pointerdown; keyboard/programmatic
    // clicks (no pointerdown) start here, still before app.js's handler
    // because ui.js registers first.
    const item = e.target instanceof Element ? e.target.closest('.bottom-nav .nav-item[data-tab]') : null;
    if (item) { optimisticNav(item); optimisticTab = null; }
    // Other groups are covered by the scoped MutationObserver + change.
  }, true);
  let pillResizeQueued = false;
  const onPillResize = () => {
    if (pillResizeQueued) return;
    pillResizeQueued = true;
    requestAnimationFrame(() => {
      pillResizeQueued = false;
      navGeomCache = null;
      refreshSlidePills(false);
      cacheNavGeometry();
    });
  };
  window.addEventListener('resize', onPillResize);
  window.visualViewport?.addEventListener('resize', onPillResize);


  // ---------- Swipe-left-to-delete (confirmation always required) ----------
  // Rows that already expose a delete button are auto-enhanced: the row
  // is wrapped in a shell with a red Delete action behind it. Reusing the
  // existing button means existing permission guards, confirm dialogs
  // (spatial grow, item named) and delete handlers stay authoritative.
  // View-only rows have no delete button, so they never enhance.
  const SWIPE_OPEN_X = 84;
  const SWIPE_DELETE_ROWS = [
    ['#view-expenses .mini-card', '[data-stop], [data-delete-loan], [data-delete]'],
    ['#view-expenses .mini-paid-row', '[data-delete]'],
    ['.shop-row', '[data-delete-id]'],
    ['.reminder-row', '.reminder-delete'],
    ['.shift-row', '.del-shift'],
    ['.roster-date-popover-item', '[data-popover-delete]'],
    ['.pay-shift-item', '[data-pay-delete-shift]'],
    ['.hm-due-row', '[data-home-delete-recurring]'],
    ['.hm-recent-row', '[data-home-delete-expense]'],
    ['.hm-row', '[data-home-delete-shift]'],
    ['.hm-event', '[data-home-delete-upcoming]'],
  ];
  const swipeSourceSel = SWIPE_DELETE_ROWS.map(([, sel]) => sel).join(', ');
  // Left only: rightward drag from closed never moves the row (clamp
  // at 0). Past the 84px snap point extra travel is damped to 35%.
  const swipeOffset = (dx, base = 0) => {
    const raw = base + dx;
    if (raw > 0) return 0;
    if (raw < -SWIPE_OPEN_X) return -SWIPE_OPEN_X + (raw + SWIPE_OPEN_X) * 0.35;
    return raw;
  };
  // Release decision. A full swipe only opens the confirmation dialog;
  // it never deletes directly.
  const swipeRelease = (offset, width = 320, velocity = 0) => {
    const full = -Math.max(160, width * 0.45);
    if (offset <= full) return 'confirm';
    if (offset <= -SWIPE_OPEN_X / 2 || velocity < -0.45) return 'open';
    return 'close';
  };
  let openSwipeShell = null;
  let swipeDrag = null;
  let suppressSwipeClickUntil = 0;
  const swipeRowOf = (shell) => shell?.querySelector(':scope > .swipe-row');
  function setSwipeOffset(shell, x) {
    const row = swipeRowOf(shell);
    if (!row) return;
    row.style.transform = x ? `translateX(${x}px)` : '';
    shell.dataset.swipeOffset = String(Math.round(x));
    shell.classList.toggle('is-swipe-open', x <= -SWIPE_OPEN_X + 1);
    const action = shell.querySelector(':scope > .swipe-action');
    if (action) action.setAttribute('aria-hidden', x <= -8 ? 'false' : 'true');
  }
  function closeSwipe(except = null) {
    // v228: was querySelectorAll('.swipe-shell') over every view on
    // every pointerdown/scroll event. Only one shell can be open.
    if (openSwipeShell && openSwipeShell !== except) {
      if (openSwipeShell.dataset.swipeOffset !== '0') setSwipeOffset(openSwipeShell, 0);
      openSwipeShell = null;
    }
  }
  function openSwipe(shell) {
    closeSwipe(shell);
    setSwipeOffset(shell, -SWIPE_OPEN_X);
    openSwipeShell = shell;
  }
  // Collapse after the person confirms; if the delete then fails (the
  // handler re-enables its button and the row is still here), restore.
  function collapseSwipe(shell, source) {
    if (!shell?.isConnected || shell.classList.contains('is-collapsing')) return;
    shell.style.height = shell.offsetHeight + 'px';
    requestAnimationFrame(() => {
      shell.classList.add('is-collapsing');
      shell.style.height = '0px';
    });
    const started = Date.now();
    const poll = setInterval(() => {
      if (!shell.isConnected) { clearInterval(poll); return; }
      const failed = Date.now() - started > 700 && source?.isConnected &&
        !source.disabled && !document.querySelector('.ui-confirm');
      if (failed || Date.now() - started > 6000) {
        clearInterval(poll);
        shell.classList.remove('is-collapsing');
        shell.style.height = '';
        closeSwipe();
      }
    }, 200);
  }
  function requestSwipeDelete(shell) {
    if (!shell || shell.dataset.swipeBusy === '1') return;
    const source = shell.querySelector(swipeSourceSel);
    if (!source || source.disabled) { closeSwipe(); return; }
    shell.dataset.swipeBusy = '1';
    openSwipe(shell);
    // Watch for the existing confirmation dialog: cancel slides the row
    // back, confirm collapses it while the handler deletes.
    let settled = false;
    const finish = (confirmed) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      delete shell.dataset.swipeBusy;
      if (confirmed) collapseSwipe(shell, source);
      else closeSwipe();
    };
    const observer = new MutationObserver(() => {
      const dialog = document.querySelector('.ui-confirm');
      if (!dialog || dialog.dataset.swipeWatched) return;
      dialog.dataset.swipeWatched = '1';
      dialog.addEventListener('click', (e) => {
        if (e.target.closest('[data-ok]')) finish(true);
        else if (e.target.closest('[data-cancel]')) finish(false);
      }, true);
      dialog.closest('.ui-sheet-backdrop')?.addEventListener('click', (e) => {
        if (e.target.classList.contains('ui-sheet-backdrop')) finish(false);
      }, true);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const escape = (e) => { if (e.key === 'Escape') { document.removeEventListener('keydown', escape, true); finish(false); } };
    document.addEventListener('keydown', escape, true);
    setTimeout(() => { document.removeEventListener('keydown', escape, true); if (!document.querySelector('.ui-confirm')) finish(false); }, 1200);
    source.click(); // existing handler: confirm (named item) -> delete
  }
  function enhanceSwipeRows(scope = document) {
    for (const [rowSel, sourceSel] of SWIPE_DELETE_ROWS) {
      const found = [...(scope.querySelectorAll?.(rowSel) || [])];
      if (scope instanceof Element && scope.matches(rowSel)) found.unshift(scope);
      found.forEach(row => {
        if (row.dataset.swipeReady || row.closest('.swipe-shell')) return;
        if (row.dataset.swipeLocked === '1' || row.querySelector('[data-swipe-locked="1"]')) return;
        const source = row.querySelector(sourceSel);
        if (!source || source.disabled) return;
        row.dataset.swipeReady = '1';
        const shell = document.createElement('div');
        shell.className = 'swipe-shell';
        const action = document.createElement('button');
        action.type = 'button';
        action.className = 'swipe-action';
        action.tabIndex = -1;
        action.setAttribute('aria-hidden', 'true');
        const name = (row.querySelector('strong')?.textContent || '').trim();
        action.setAttribute('aria-label', name ? `Delete ${name}` : 'Delete');
        action.textContent = 'Delete';
        action.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); requestSwipeDelete(shell); });
        row.parentNode.insertBefore(shell, row);
        shell.append(action, row);
        row.classList.add('swipe-row');
        if (!row.hasAttribute('tabindex')) row.tabIndex = 0;
        if (!row.getAttribute('aria-label') && name) row.setAttribute('aria-label', `${name}. Swipe left or press Delete to delete.`);
      });
    }
  }
  let swipeEnhanceQueued = false;
  const swipePending = new Set();
  const queueSwipeEnhance = (roots) => {
    roots.forEach(r => swipePending.add(r));
    if (swipeEnhanceQueued) return;
    swipeEnhanceQueued = true;
    requestAnimationFrame(() => {
      swipeEnhanceQueued = false;
      const scopes = [...swipePending].filter(el => el.isConnected &&
        ![...swipePending].some(other => other !== el && other.contains(el)));
      swipePending.clear();
      // Only the changed subtrees, never a whole-document rescan.
      scopes.forEach(scope => enhanceSwipeRows(scope));
    });
  };
  const startSwipeObserver = () => {
    if (!document.body) return;
    enhanceSwipeRows();
    new MutationObserver(records => {
      const roots = [];
      for (const r of records) for (const n of r.addedNodes)
        if (n.nodeType === 1 && !n.classList?.contains('swipe-shell')) roots.push(n);
      if (roots.length) queueSwipeEnhance(roots);
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) startSwipeObserver();
  else document.addEventListener('DOMContentLoaded', startSwipeObserver);
  document.addEventListener('pointerdown', (e) => {
    const shell = e.target instanceof Element ? e.target.closest('.swipe-shell') : null;
    if (!shell) { closeSwipe(); return; }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.swipe-action')) return;
    const interactive = e.target.closest('button, input, select, textarea, a, label, [contenteditable]');
    const swipeableStart = interactive?.classList.contains('mini-row') || interactive?.classList.contains('shop-item-main');
    if (interactive && !swipeableStart) return;
    if (e.target.closest('input, select, textarea')) return;
    closeSwipe(shell);
    swipeDrag = {
      shell, row: swipeRowOf(shell), pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY,
      base: shell.classList.contains('is-swipe-open') ? -SWIPE_OPEN_X : 0,
      dx: 0, locked: null, lastX: e.clientX, lastT: performance.now(), velocity: 0,
    };
  });
  document.addEventListener('pointermove', (e) => {
    const drag = swipeDrag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (!drag.locked) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      // Horizontal intent lock: vertical movement keeps scrolling.
      drag.locked = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'h' : 'v';
      if (drag.locked === 'v') { swipeDrag = null; return; }
      drag.shell.classList.add('is-dragging');
      try { drag.row.setPointerCapture(e.pointerId); } catch (_) {}
    }
    e.preventDefault();
    const now = performance.now();
    if (now > drag.lastT) drag.velocity = (e.clientX - drag.lastX) / (now - drag.lastT);
    drag.lastX = e.clientX; drag.lastT = now; drag.dx = dx;
    setSwipeOffset(drag.shell, swipeOffset(dx, drag.base));
  }, { passive: false });
  const endSwipeDrag = (e) => {
    const drag = swipeDrag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    swipeDrag = null;
    drag.shell.classList.remove('is-dragging');
    if (drag.locked !== 'h') return;
    suppressSwipeClickUntil = Date.now() + 350;
    const offset = Number(drag.shell.dataset.swipeOffset || 0);
    const decision = swipeRelease(offset, drag.shell.offsetWidth || 320, drag.velocity);
    if (decision === 'confirm') requestSwipeDelete(drag.shell);
    else if (decision === 'open') openSwipe(drag.shell);
    else closeSwipe();
  };
  document.addEventListener('pointerup', endSwipeDrag);
  document.addEventListener('pointercancel', (e) => {
    const drag = swipeDrag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    swipeDrag = null;
    drag.shell.classList.remove('is-dragging');
    setSwipeOffset(drag.shell, 0);
    if (openSwipeShell === drag.shell) openSwipeShell = null;
  });
  document.addEventListener('click', (e) => {
    const shell = e.target instanceof Element ? e.target.closest('.swipe-shell') : null;
    if (!shell || e.target.closest('.swipe-action')) return;
    if (Date.now() < suppressSwipeClickUntil) { e.preventDefault(); e.stopPropagation(); return; }
    // Tapping an open row (not its Delete action) slides it back.
    if (shell.classList.contains('is-swipe-open') && (e.target.closest('.mini-row, .shift-row, .hm-event') || !e.target.closest('button, input, select, textarea, a, label'))) {
      e.preventDefault(); e.stopPropagation(); closeSwipe();
    }
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeSwipe(); return; }
    if (e.key !== 'Delete') return;
    if (e.target.closest('input, select, textarea, [contenteditable]')) return;
    const shell = e.target instanceof Element ? e.target.closest('.swipe-shell') : null;
    if (!shell) return;
    e.preventDefault();
    requestSwipeDelete(shell);
  });
  let scrollIdle, scrollTick=false; window.addEventListener('scroll', () => {
    if (!document.documentElement.classList.contains('is-scrolling')) document.documentElement.classList.add('is-scrolling');
    clearTimeout(scrollIdle); scrollIdle=setTimeout(()=>document.documentElement.classList.remove('is-scrolling'),120);
    if (scrollTick) return; scrollTick=true;
    requestAnimationFrame(()=>{ scrollTick=false;
      if (!swipeDrag && openSwipeShell && !document.querySelector('.ui-confirm')) closeSwipe(); });
  }, { passive: true, capture: true });
  window.addEventListener('resize', () => closeSwipe());

  // Amount privacy: shown by default; tap any amount to hide/show all.
  // The choice persists. No eye button. Forms, inputs and AI chat are never masked.
  let amountsHidden = (() => { try { return localStorage.getItem('couple_pwa_amounts') === 'hidden'; } catch { return false; } })();
  const AMT_RE = /((?:[~+\-]\s*)?[$£€¥₹]\s?\d[\d,]*(?:\.\d{1,2})?)/g;
  const AMT_SCOPES = '#view-home, #view-pay, #view-expenses';
  const AMT_SKIP = 'form, .form-sheet, .expense-form-card, input, select, textarea, script, style, .amt, [data-no-mask]';
  const maskOf = (real) => {
    // Always exactly $XXX.XX whatever the real amount; sign/~ kept,
    // same font size as the amount it replaces.
    const sign = real.trim().startsWith('-') ? '-' : real.trim().startsWith('~') ? '~' : '';
    return sign + '$XXX.XX';
  };
  function maskAmountsIn(scope) {
    if (!scope) return;
    // aria-label/title can leak the amount to screen readers and tooltips.
    scope.querySelectorAll('[aria-label], [title]').forEach(el => {
      if (el.closest(AMT_SKIP)) return;
      for (const attr of ['aria-label', 'title']) {
        const val = el.getAttribute(attr);
        if (!val) continue;
        const store = 'data-real-' + attr;
        if (/\d/.test(val) && /[$£€¥₹]/.test(val)) el.setAttribute(store, val);
        const real = el.getAttribute(store);
        if (real) el.setAttribute(attr, amountsHidden ? real.replace(AMT_RE, m => maskOf(m)) : real);
      }
    });
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!/[$£€¥₹]\s?\d/.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
        return node.parentElement?.closest(AMT_SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const frag = document.createDocumentFragment();
      let last = 0, m;
      AMT_RE.lastIndex = 0;
      while ((m = AMT_RE.exec(node.nodeValue))) {
        if (m.index > last) frag.append(document.createTextNode(node.nodeValue.slice(last, m.index)));
        const span = document.createElement('span');
        span.className = 'amt';
        span.dataset.real = m[1];
        span.dataset.mask = maskOf(m[1]);
        span.style.minWidth = span.dataset.mask.length + 'ch';
        span.textContent = amountsHidden ? span.dataset.mask : m[1];
        frag.append(span);
        last = m.index + m[1].length;
      }
      if (last < node.nodeValue.length) frag.append(document.createTextNode(node.nodeValue.slice(last)));
      node.replaceWith(frag);
    }
  }
  function applyAmounts(scopes) {
    root.dataset.amounts = amountsHidden ? 'hidden' : 'shown';
    // Scoped: only subtrees that actually changed get walked. A full
    // Home+Pay+Bills rescan on every mutation batch was a main-thread tax
    // on every render, tap and observer write.
    (scopes || document.querySelectorAll(AMT_SCOPES)).forEach(maskAmountsIn);
  }
  function flipAmounts() {
    // Toggle tap: everything is already wrapped, just flip text + aria.
    root.dataset.amounts = amountsHidden ? 'hidden' : 'shown';
    document.querySelectorAll('.amt').forEach(el => {
      const next = amountsHidden ? el.dataset.mask : el.dataset.real;
      if (el.textContent !== next) el.textContent = next;
    });
    document.querySelectorAll('[data-real-aria-label], [data-real-title]').forEach(el => {
      for (const attr of ['aria-label', 'title']) {
        const real = el.getAttribute('data-real-' + attr);
        if (real) el.setAttribute(attr, amountsHidden ? real.replace(AMT_RE, m => maskOf(m)) : real);
      }
    });
  }
  const setAmountsHidden = (hidden) => {
    amountsHidden = hidden;
    try { localStorage.setItem('couple_pwa_amounts', hidden ? 'hidden' : 'shown'); } catch {}
    flipAmounts();
  };
  const toggleAmounts = () => setAmountsHidden(!amountsHidden);
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    if (e.target.closest('.amt')) {
      e.preventDefault(); e.stopPropagation(); toggleAmounts();
    }
  }, true);
  let amtQueued = false;
  const amtPending = new Set();
  const queueAmounts = (roots) => {
    roots.forEach(r => amtPending.add(r));
    if (amtQueued) return;
    amtQueued = true;
    requestAnimationFrame(() => {
      amtQueued = false;
      const scopes = [...amtPending].filter(el => el.isConnected &&
        ![...amtPending].some(other => other !== el && other.contains(el)));
      amtPending.clear();
      if (scopes.length) applyAmounts(scopes);
    });
  };
  const startAmountPrivacy = () => {
    if (!document.body) return;
    applyAmounts();
    new MutationObserver(records => {
      const roots = [];
      for (const r of records) {
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1 || n.classList?.contains('amt')) continue;
          const scope = n.closest?.(AMT_SCOPES);
          if (scope) roots.push(n);
        }
      }
      if (roots.length) queueAmounts(roots);
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) startAmountPrivacy();
  else document.addEventListener('DOMContentLoaded', startAmountPrivacy);


  // Silent refresh: write markup only when it actually changed. Identical
  // HTML = no DOM write, so scroll, focus, expanded sections, typed input
  // and amount masking all stay exactly as they were (no blink, no jump).
  // When something did change, restore scroll/focus/expanded/input state.
  const stateKey = (el) => el.id ? '#' + el.id
    : [...el.attributes].find(a => a.name.startsWith('data-') && a.value)?.name + '=' + [...el.attributes].find(a => a.name.startsWith('data-') && a.value)?.value;
  // v230 no-blink morph: reconcile in place, reuse existing nodes.
  // Only changed text/attrs/rows update; scroll/focus/inputs untouched.
  const holdsListeners=n=>/^(BUTTON|INPUT|SELECT|TEXTAREA|FORM|A|SUMMARY|DETAILS|LABEL)$/.test(n.nodeName)||[...n.attributes].some(a=>a.name==='id'||a.name.startsWith('data-'));
  function morphNode(oldNode,newNode){ if(oldNode.nodeType===1&&oldNode.classList?.contains('amt'))return oldNode;
    if(oldNode.nodeType!==newNode.nodeType||oldNode.nodeName!==newNode.nodeName){oldNode.replaceWith(newNode);return newNode;}
    if(oldNode.nodeType===3||oldNode.nodeType===8){if(oldNode.nodeValue!==newNode.nodeValue)oldNode.nodeValue=newNode.nodeValue;return oldNode;}
    if(oldNode.nodeType!==1)return oldNode;
    // Views attach their listeners again after every change, so anything that can
    // hold one gets a fresh element; otherwise one tap would run several times.
    if(holdsListeners(oldNode)){oldNode.replaceWith(newNode);return newNode;}
    const focused=document.activeElement===oldNode;
    for(const a of [...oldNode.attributes])if(!newNode.hasAttribute(a.name)&&!['open','hidden','style'].includes(a.name)&&!/^data-.*bound$/.test(a.name)&&!a.name.startsWith('data-real-'))oldNode.removeAttribute(a.name);
    for(const a of [...newNode.attributes])if(oldNode.getAttribute(a.name)!==a.value)oldNode.setAttribute(a.name,a.value);
    if(!focused&&oldNode.dataset?.dirty===undefined&&'value' in oldNode&&oldNode.tagName!=='SELECT'&&oldNode.value!==newNode.value&&oldNode.type!=='checkbox'&&oldNode.type!=='radio')oldNode.value=newNode.value;
    if((oldNode.type==='checkbox'||oldNode.type==='radio')&&oldNode.checked!==newNode.checked)oldNode.checked=newNode.checked;
    morphChildren(oldNode,newNode);return oldNode;
  }
  const nodeKey=n=>n.nodeType===1?(n.id?'#'+n.id:[...n.attributes].find(a=>a.name.startsWith('data-')&&a.value)?[...n.attributes].find(a=>a.name.startsWith('data-')&&a.value).name+'='+[...n.attributes].find(a=>a.name.startsWith('data-')&&a.value).value:''):'';
  function morphChildren(oldParent,newParent){ if(oldParent.dataset?.morphKeep!==undefined&&oldParent!==document.body&&oldParent.classList?.contains('rd-home-slot'))return;
    // Swipe wrappers are added after rendering. Drop them so deleted rows can't linger;
    // the swipe observer wraps the fresh rows again.
    [...oldParent.children].forEach(c=>{if(c.classList.contains('swipe-shell'))c.remove();});
    const oldKids=[...oldParent.childNodes],newKids=[...newParent.childNodes];
    const keyed=new Map();oldKids.forEach(n=>{const k=nodeKey(n);if(k&&!keyed.has(k))keyed.set(k,n);});
    let cursor=oldParent.firstChild;
    for(const nn of newKids){
      const k=nodeKey(nn);let match=k?keyed.get(k):null;if(match)keyed.delete(k);
      if(match&&match.parentNode!==oldParent)match=null;
      while(cursor&&cursor.nodeType===1&&cursor.matches?.('[data-rd-home],.rd-hint,.slide-pill,.p1-today-toggle,.p1-dashboard,.p1-subnav,.p1-life-hub,[data-actual-pay]'))cursor=cursor.nextSibling;
      if(!match&&cursor&&cursor.nodeType===nn.nodeType&&cursor.nodeName===nn.nodeName&&!nodeKey(cursor))match=cursor;
      if(match){if(match!==cursor)oldParent.insertBefore(match,cursor);cursor=morphNode(match,nn).nextSibling;}
      else{const fresh=nn.cloneNode(true);oldParent.insertBefore(fresh,cursor);}
    }
    while(cursor){const next=cursor.nextSibling;if(!(cursor.nodeType===1&&(cursor.matches?.('[data-rd-home],.rd-hint,.slide-pill,.p1-today-toggle,.p1-dashboard,.p1-subnav,.p1-life-hub,[data-actual-pay]')||cursor.querySelector?.('[data-rd-home]'))))cursor.remove();cursor=next;}
  }
  function setHTML(el, html) {
    if (!el||el.__html===html) return false;
    const y=el.scrollTop||window.PageScroll.y();
    // v267 scroll anchor: numeric scrollTop alone jumps when content above
    // the fold changes height during the morph (expand/collapse, async
    // fills). Remember the topmost visible section and its viewport offset;
    // after the morph, put that same section back at the same offset.
    let anchorKey=null, anchorTop=0;
    if (y>0) { try {
      const viewTop=(window.PageScroll.scroller()||el).getBoundingClientRect().top;
      for (const n of el.querySelectorAll('[data-life-sec],section,article')) {
        const r=n.getBoundingClientRect();
        if (r.bottom>viewTop+1 && r.top<viewTop+innerHeight) { anchorKey=stateKey(n); anchorTop=r.top; if (anchorKey) break; }
      }
    } catch(_){} }
    const focused = el.contains(document.activeElement) ? document.activeElement : null;
    const focusKey = focused && stateKey(focused);
    const sel = focused && 'selectionStart' in focused ? [focused.selectionStart, focused.selectionEnd] : null;
    const open = new Set(), values = new Map(), scrollers = new Map();
    el.querySelectorAll('details[open], [aria-expanded="true"], .is-open').forEach(n => { const k = stateKey(n); if (k) open.add(k); });
    el.querySelectorAll('input, textarea, select').forEach(n => { const k = stateKey(n); const initial = n.tagName === 'SELECT' ? [...n.options].find(o => o.defaultSelected)?.value ?? n.options[0]?.value : n.defaultValue; if (k && n.type !== 'file' && n.value !== initial) values.set(k, n.value); });
    el.querySelectorAll('*').forEach(n => { if (n.scrollTop || n.scrollLeft) { const k = stateKey(n); if (k) scrollers.set(k, [n.scrollTop, n.scrollLeft]); } });
    const tpl=document.createElement('template');tpl.innerHTML=html;
    morphChildren(el,tpl.content);
    el.__html=html;
    const find = (k) => k?.startsWith('#') ? el.querySelector(k) : el.querySelector(`[${k.split('=')[0]}="${CSS.escape(k.slice(k.indexOf('=') + 1))}"]`);
    open.forEach(k => { const n = find(k); if (n?.tagName === 'DETAILS') n.open = true; else n?.classList.add('is-open'); });
    values.forEach((v, k) => { const n = find(k); if (n && document.activeElement !== n) n.value = v; });
    scrollers.forEach(([t, l], k) => { const n = find(k); if (n) { n.scrollTop = t; n.scrollLeft = l; } });
    if(Math.abs((el.scrollTop||window.PageScroll.y())-y)>1){ if(el.classList?.contains('tab-view'))el.scrollTop=y; else window.PageScroll.to(y); }
    if (anchorKey) { try { const n=find(anchorKey);
      if (n) { const delta=n.getBoundingClientRect().top-anchorTop;
        if (Math.abs(delta)>1) { const sc=el.classList?.contains('tab-view')?el:window.PageScroll.scroller();
          if (sc) sc.scrollTop=Math.max(0,sc.scrollTop+delta); else window.PageScroll.to(Math.max(0,window.PageScroll.y()+delta)); } }
    } catch(_){} }
    if (focusKey) { const n = find(focusKey); if (n && document.activeElement !== n) { n.focus({ preventScroll: true }); try { if (sel) n.setSelectionRange(sel[0], sel[1]); } catch (_) {} } }
    return true;
  }
  // Home Screen icon badge: bills due within 3 days (incl. overdue).
  // Feature-checked; unsupported browsers skip it. iPhone shows it once
  // notifications are allowed.
  let lastBadge = null;
  function updateAppBadge(count) {
    const n = Math.max(0, Math.floor(Number(count) || 0));
    if (n === lastBadge) return;
    lastBadge = n;
    try {
      if (n > 0 && 'setAppBadge' in navigator) navigator.setAppBadge(n)?.catch?.(() => {});
      else if (n === 0 && 'clearAppBadge' in navigator) navigator.clearAppBadge()?.catch?.(() => {});
    } catch {}
  }
  window.Appearance = { COLORS, DESIGNS, set: setAppearance, get: () => ({ color: colorChoice().id, design: designChoice().id, mode: modeChoice() }), open: openThemeSheet };
  window.UI = { expenseSymbol, updateAppBadge, setHTML, toggleAmounts, setAmountsHidden, amountsHidden: () => amountsHidden,  refreshSlidePills, pillAnimating: () => performance.now() < navPillMovingUntil, applyTheme, applyPalette, setPalette, openThemeSheet, palettes: PALETTES, onColor, companyVars, confirm: confirmSheet, notify, sheet, setOpen, isOpen, closeAllSheets, discardSheetForms, syncLock, popFrom, spatialClose, shakeField, shakeFields, swipeDelete: { OPEN_X: SWIPE_OPEN_X, swipeOffset, swipeRelease, closeAll: closeSwipe, refresh: enhanceSwipeRows }, sheetPull: { ...SHEET_PULL, canPull: sheetCanPull, release: sheetPullRelease } };
})();
