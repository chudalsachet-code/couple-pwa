(() => {
  'use strict';

  // Public holidays used by the roster's Australian pay estimates (2026–2027).
  const PUBLIC_HOLIDAYS = new Set([
    '2026-01-01', '2026-01-26', '2026-03-09', '2026-04-03', '2026-04-04', '2026-04-05',
    '2026-04-06', '2026-04-25', '2026-06-08', '2026-09-25', '2026-11-03', '2026-12-25',
    '2026-12-26', '2026-12-28', '2027-01-01', '2027-01-26', '2027-03-08', '2027-03-26',
    '2027-03-27', '2027-03-28', '2027-03-29', '2027-04-25', '2027-04-26', '2027-06-14',
    '2027-11-02', '2027-12-25', '2027-12-26', '2027-12-27', '2027-12-28'
  ]);

  function parseTimeMinutes(value) {
    if (!value) return null;
    const raw = String(value).trim();
    const twelve = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (twelve) {
      let hour = Number(twelve[1]) % 12;
      if (twelve[3].toUpperCase() === 'PM') hour += 12;
      const minute = Number(twelve[2]);
      return hour <= 23 && minute <= 59 ? hour * 60 + minute : null;
    }
    const twentyFour = raw.match(/^(\d{1,2}):(\d{2})$/);
    if (twentyFour) {
      const hour = Number(twentyFour[1]), minute = Number(twentyFour[2]);
      return hour <= 23 && minute <= 59 ? hour * 60 + minute : null;
    }
    return null;
  }

  function durationHours(start, end) {
    const from = parseTimeMinutes(start), to = parseTimeMinutes(end);
    if (from === null || to === null || from === to) return 0;
    return (to > from ? to - from : to + 1440 - from) / 60;
  }

  function getDayType(dateString) {
    if (PUBLIC_HOLIDAYS.has(String(dateString || '').slice(0, 10))) return 'holiday';
    const date = new Date(`${dateString}T12:00:00`);
    if (Number.isNaN(date.getTime())) return 'weekday';
    const day = date.getDay();
    return day === 0 || day === 6 ? 'weekend' : 'weekday';
  }

  function calculateGross(start, end, company, date, getRate) {
    const hours = durationHours(start, end);
    const dayType = getDayType(date);
    const rate = Number(typeof getRate === 'function' ? getRate(company, dayType) : 0) || 0;
    return { hours, dayType, rate, gross: hours > 0 && rate > 0 ? Number((hours * rate).toFixed(2)) : null };
  }

  window.PayUtils = Object.freeze({ parseTimeMinutes, durationHours, getDayType, calculateGross });
})();
