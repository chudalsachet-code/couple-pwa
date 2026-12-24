// Text shared into the app (manifest share_target). Text with a clock time looks like a shift;
// anything else goes to the shopping list.
(() => {
  'use strict';
  const CLOCK = /\b([01]?\d|2[0-3])[:.][0-5]\d\b|\b(1[0-2]|0?[1-9])\s?(am|pm)\b/i;

  function parse(params) {
    const text = ['share', 'share_title', 'share_url'].map(key => String(params.get(key) || '').trim()).find(Boolean);
    if (!text) return null;
    return { target: CLOCK.test(text) ? 'roster' : 'shopping', text: text.replace(/\s+/g, ' ') };
  }

  window.ShareRoute = Object.freeze({ parse });
})();
