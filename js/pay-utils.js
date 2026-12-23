(() => {
  'use strict';

  // Victorian public holidays used by the roster's pay estimates (2026–2028).
  // Sources: Business Victoria's official annual lists. The 2028 AFL Grand Final Friday
  // is omitted until the AFL schedule is published; council-specific substitute days vary.
  const PUBLIC_HOLIDAYS = new Set([
    '2026-01-01', '2026-01-26', '2026-03-09', '2026-04-03', '2026-04-04', '2026-04-05',
    '2026-04-06', '2026-04-25', '2026-06-08', '2026-09-25', '2026-11-03', '2026-12-25',
    '2026-12-26', '2026-12-28', '2027-01-01', '2027-01-26', '2027-03-08', '2027-03-26',
    '2027-03-27', '2027-03-28', '2027-03-29', '2027-04-25', '2027-06-14',
    '2027-11-02', '2027-12-25', '2027-12-26', '2027-12-27', '2027-12-28',
    '2028-01-01', '2028-01-03', '2028-01-26', '2028-03-13', '2028-04-14', '2028-04-15',
    '2028-04-16', '2028-04-17', '2028-04-25', '2028-06-12', '2028-11-07',
    '2028-12-25', '2028-12-26'
  ]);

  function parseTimeMinutes(value) {
    if (!value) return null;
    const raw = String(value).trim();
    const twelve = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (twelve) {
      const twelveHour = Number(twelve[1]);
      const minute = Number(twelve[2]);
      if (twelveHour < 1 || twelveHour > 12 || minute > 59) return null;
      let hour = twelveHour % 12;
      if (twelve[3].toUpperCase() === 'PM') hour += 12;
      return hour * 60 + minute;
    }
    const twentyFour = raw.match(/^(\d{1,2}):(\d{2})$/);
    if (twentyFour) {
      const hour = Number(twentyFour[1]), minute = Number(twentyFour[2]);
      return hour <= 23 && minute <= 59 ? hour * 60 + minute : null;
    }
    return null;
  }

  // Offset-free reminder values are interpreted as Melbourne wall time.
  // Explicit ISO offsets remain absolute instants; nonexistent DST times are rejected.
  function parseMelbourneDateTime(value) {
    const raw = String(value || '').trim();
    const hasExplicitOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
    if (hasExplicitOffset) {
      const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:?\d{2})$/i);
      if (!match) throw new Error('Please provide a valid reminder date and time.');
      const [year, month, day, hour, minute, second] = match.slice(1, 7).map(value => Number(value || 0));
      const validDate = new Date(0);
      validDate.setUTCFullYear(year, month - 1, day);
      validDate.setUTCHours(hour, minute, second, 0);
      if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59 ||
          validDate.getUTCFullYear() !== year || validDate.getUTCMonth() + 1 !== month ||
          validDate.getUTCDate() !== day || validDate.getUTCHours() !== hour ||
          validDate.getUTCMinutes() !== minute || validDate.getUTCSeconds() !== second) {
        throw new Error('Please provide a valid reminder date and time.');
      }
      const zone = match[8];
      if (zone.toUpperCase() !== 'Z') {
        const offset = zone.slice(1).replace(':', '');
        if (Number(offset.slice(0, 2)) > 23 || Number(offset.slice(2, 4)) > 59) {
          throw new Error('Please provide a valid reminder date and time.');
        }
      }
      const explicit = new Date(raw);
      if (Number.isNaN(explicit.getTime())) throw new Error('Please provide a valid reminder date and time.');
      return explicit;
    }
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) throw new Error('Use a reminder date and time such as 2026-12-24 08:30, in Melbourne time.');
    const [year, month, day, hour, minute, second] = match.slice(1).map(value => Number(value || 0));
    const valid = new Date(0);
    valid.setUTCFullYear(year, month - 1, day);
    valid.setUTCHours(hour, minute, second, 0);
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59 ||
        valid.getUTCFullYear() !== year || valid.getUTCMonth() + 1 !== month ||
        valid.getUTCDate() !== day || valid.getUTCHours() !== hour ||
        valid.getUTCMinutes() !== minute || valid.getUTCSeconds() !== second) {
      throw new Error('Please provide a valid reminder date and time.');
    }
    const targetUtc = valid.getTime();
    const formatter = new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: 'h23'
    });
    const localParts = instant => {
      const parts = formatter.formatToParts(new Date(instant));
      const get = type => Number(parts.find(part => part.type === type)?.value);
      return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') };
    };
    const utcFromParts = parts => Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    let instant = targetUtc;
    for (let i = 0; i < 4; i++) {
      const difference = targetUtc - utcFromParts(localParts(instant));
      if (difference === 0) break;
      instant += difference;
    }
    const resolved = localParts(instant);
    if (resolved.year !== year || resolved.month !== month || resolved.day !== day ||
        resolved.hour !== hour || resolved.minute !== minute || resolved.second !== second) {
      throw new Error('That local time does not exist in Melbourne because of daylight saving time. Please choose another time.');
    }
    return new Date(instant);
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



  function findOverlaps(shifts) {
    const rows = (Array.isArray(shifts) ? shifts : []).filter(s => (s.entry_type || 'Shift') === 'Shift' && s.person && /^\d{4}-\d{2}-\d{2}$/.test(String(s.shift_date || '')) && parseTimeMinutes(s.start_time) !== null && parseTimeMinutes(s.end_time) !== null);
    const day = value => Math.floor(Date.parse(value + 'T00:00:00Z') / 86400000);
    const intervals = rows.map(s => { const start = day(s.shift_date) * 1440 + parseTimeMinutes(s.start_time); let end = day(s.shift_date) * 1440 + parseTimeMinutes(s.end_time); if (end <= start) end += 1440; return { shift:s, start, end }; });
    const conflicts = [];
    for (let i = 0; i < intervals.length; i++) for (let j = i + 1; j < intervals.length; j++) {
      const a = intervals[i], b = intervals[j];
      if (a.shift.person === b.shift.person && a.start < b.end && b.start < a.end) conflicts.push({ first:a.shift, second:b.shift });
    }
    return conflicts;
  }

  function downloadFile(filename, type, content) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = filename;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCSV(rows, filename = 'our-pay.csv') {
    const fields = ['Date','Person','Company','Start','End','Hours','Hourly rate','Estimated pay'];
    const cell = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
    const lines = [fields, ...(rows || []).map(s => [s.shift_date,s.person,s.company,s.start_time,s.end_time,Number(s._hours ?? durationHours(s.start_time,s.end_time)).toFixed(2),Number(s._rate || 0).toFixed(2),Number(s._gross ?? (durationHours(s.start_time,s.end_time) * Number(s._rate || 0))).toFixed(2)])];
    downloadFile(filename, 'text/csv;charset=utf-8', lines.map(row => row.map(cell).join(',')).join('\r\n'));
  }

  function exportICS(rows, filename = 'our-roster.ics') {
    const dateTime = (date, time) => {
      const minutes = parseTimeMinutes(time);
      if (minutes === null) return null;
      return String(date).replace(/-/g, '') + 'T' + String(Math.floor(minutes / 60)).padStart(2, '0') + String(minutes % 60).padStart(2, '0') + '00';
    };
    const escapeText = value => String(value ?? '').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Our Roster//Pay Export//EN'];
    (rows || []).forEach(s => {
      const start = dateTime(s.shift_date, s.start_time), end = dateTime(s.shift_date, s.end_time);
      if (!start || !end) return;
      const endMinutes = parseTimeMinutes(s.end_time), startMinutes = parseTimeMinutes(s.start_time);
      const nextDate = new Date(s.shift_date + 'T12:00:00'); nextDate.setDate(nextDate.getDate() + 1);
      const nextDateString = nextDate.getFullYear()+'-'+String(nextDate.getMonth()+1).padStart(2,'0')+'-'+String(nextDate.getDate()).padStart(2,'0');
      const endValue = endMinutes <= startMinutes ? dateTime(nextDateString, s.end_time) : end;
      const uid = String(s.id || (String(s.shift_date)+'-'+String(s.person)+'-'+String(s.company)));
      lines.push('BEGIN:VEVENT','UID:' + escapeText(uid) + '@our-roster','DTSTAMP:' + new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'') ,'DTSTART:' + start,'DTEND:' + endValue,'SUMMARY:' + escapeText(s.company || 'Shift'),'DESCRIPTION:' + escapeText(s.person || 'Unassigned'),'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    downloadFile(filename, 'text/calendar;charset=utf-8', lines.join('\r\n'));
  }

  window.PayUtils = Object.freeze({ parseTimeMinutes, parseMelbourneDateTime, durationHours, getDayType, calculateGross, findOverlaps, exportCSV, exportICS });
})();
