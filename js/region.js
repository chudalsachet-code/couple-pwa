// Region settings: which public-holiday pack applies, the currency and the time zone.
// Holiday data lives only here. Anything region-specific asks window.Region.
(() => {
  'use strict';

  const STORAGE_KEY = 'roster_region';

  // Victoria, Australia (2026-2028). Source: Business Victoria's official annual lists. The 2028 AFL
  // Grand Final Friday is omitted until the AFL schedule is published; council substitute days vary.
  const AU_VIC = {
    '2026-01-01': "New Year's Day",
    '2026-01-26': 'Australia Day',
    '2026-03-09': 'Labour Day (VIC)',
    '2026-04-03': 'Good Friday',
    '2026-04-04': 'Easter Saturday (VIC)',
    '2026-04-05': 'Easter Sunday (VIC)',
    '2026-04-06': 'Easter Monday',
    '2026-04-25': 'ANZAC Day',
    '2026-06-08': "King's Birthday (VIC)",
    '2026-09-25': 'AFL Grand Final Friday (VIC)',
    '2026-11-03': 'Melbourne Cup Day (VIC)',
    '2026-12-25': 'Christmas Day',
    '2026-12-26': 'Boxing Day',
    '2026-12-28': 'Boxing Day (Observed)',
    '2027-01-01': "New Year's Day",
    '2027-01-26': 'Australia Day',
    '2027-03-08': 'Labour Day (VIC)',
    '2027-03-26': 'Good Friday',
    '2027-03-27': 'Easter Saturday (VIC)',
    '2027-03-28': 'Easter Sunday (VIC)',
    '2027-03-29': 'Easter Monday',
    '2027-04-25': 'ANZAC Day',
    '2027-06-14': "King's Birthday (VIC)",
    '2027-11-02': 'Melbourne Cup Day (VIC)',
    '2027-12-25': 'Christmas Day',
    '2027-12-26': 'Boxing Day',
    '2027-12-27': 'Christmas Day (Observed)',
    '2027-12-28': 'Boxing Day (Observed)',
    '2028-01-01': "New Year's Day",
    '2028-01-03': "New Year's Day (Observed)",
    '2028-01-26': 'Australia Day',
    '2028-03-13': 'Labour Day (VIC)',
    '2028-04-14': 'Good Friday',
    '2028-04-15': 'Easter Saturday (VIC)',
    '2028-04-16': 'Easter Sunday (VIC)',
    '2028-04-17': 'Easter Monday',
    '2028-04-25': 'ANZAC Day',
    '2028-06-12': "King's Birthday (VIC)",
    '2028-11-07': 'Melbourne Cup Day (VIC)',
    '2028-12-25': 'Christmas Day',
    '2028-12-26': 'Boxing Day'
  };

  const PACKS = Object.freeze({
    'AU-VIC': { label: 'Victoria, Australia', currency: 'AUD', holidays: Object.freeze(AU_VIC) },
    NONE: { label: 'No public holidays', currency: '', holidays: Object.freeze({}) }
  });
  const LANGUAGE_CURRENCY = { AU: 'AUD', NZ: 'NZD', GB: 'GBP', US: 'USD', CA: 'CAD', IN: 'INR', NP: 'NPR', IE: 'EUR', SG: 'SGD' };

  let tzCache = '';
  function timeZone() { // v228: was Intl resolvedOptions per calendar cell
    if (!tzCache) tzCache = window.APP_CONFIG?.TIME_ZONE || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    return tzCache;
  }

  function language() { return (typeof navigator !== 'undefined' && navigator.language) || 'en'; }

  // Without a saved choice, devices on Australian time keep the Victorian holidays.
  let idCache = '';
  function id() { // v228: was a localStorage read per calendar cell/money call
    if (idCache) return idCache;
    let saved = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch (_) {}
    idCache = (saved && PACKS[saved]) ? saved : (timeZone().startsWith('Australia/') ? 'AU-VIC' : 'NONE');
    return idCache;
  }

  function set(value) {
    if (!PACKS[value]) throw new Error('Unknown region.');
    try { localStorage.setItem(STORAGE_KEY, value); } catch (_) {} idCache = value; fmtCache = null;
  }

  const holidays = () => PACKS[id()].holidays;
  const holidayName = date => holidays()[String(date || '').slice(0, 10)] || '';

  function currency() {
    return PACKS[id()].currency || LANGUAGE_CURRENCY[language().split('-')[1]] || 'USD';
  }

  let fmtCache = null;
  function formatter() { // v228: was a new Intl.NumberFormat per money() call
    if (!fmtCache) { const code = currency();
      fmtCache = new Intl.NumberFormat(code === 'AUD' ? 'en-AU' : language(), { style: 'currency', currency: code }); }
    return fmtCache;
  }

  const money = value => { const n = Number(value); return formatter().format(Number.isFinite(n) ? n : 0); };
  const currencySymbol = () => formatter().formatToParts(0).find(part => part.type === 'currency')?.value || '$';

  window.Region = Object.freeze({
    options: () => Object.entries(PACKS).map(([value, pack]) => ({ value, label: pack.label })),
    id, set, holidays, holidayName, currency, currencySymbol, money, timeZone
  });
})();
