// Calendar file (RFC 5545) export and import for the roster.
(() => {
  'use strict';

  const pad = n => String(n).padStart(2, '0');
  const addDays = (date, n) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const compact = date => date.replace(/-/g, '');
  const stamp = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const escapeText = v => String(v ?? '').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const unescapeText = v => String(v ?? '').replace(/\\([\\;,nN])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));

  function zoneFormatter(timeZone) {
    return new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function wall(ms, formatter) {
    const p = Object.fromEntries(formatter.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, asUtc: Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) };
  }
  const offsetAt = (ms, f) => Math.round((wall(ms, f).asUtc - ms) / 60000);
  const offsetText = m => (m < 0 ? '-' : '+') + pad(Math.floor(Math.abs(m) / 60)) + pad(Math.abs(m) % 60);

  // VTIMEZONE listing each clock change that falls in the exported years.
  function timeZoneBlock(timeZone, fromYear, toYear) {
    const f = zoneFormatter(timeZone);
    const HOUR = 3600000;
    const part = (type, at, from, to) => [`BEGIN:${type}`, `DTSTART:${stamp(at + from * 60000).slice(0, 15)}`, `TZOFFSETFROM:${offsetText(from)}`, `TZOFFSETTO:${offsetText(to)}`, `END:${type}`];
    const start = Date.UTC(fromYear - 1, 0, 1), end = Date.UTC(toYear + 1, 0, 2);
    const first = offsetAt(start, f);
    const lines = ['BEGIN:VTIMEZONE', `TZID:${timeZone}`, ...part('STANDARD', start, first, first)];
    let previous = first;
    for (let at = start + 24 * HOUR; at <= end; at += 24 * HOUR) {
      const offset = offsetAt(at, f);
      if (offset === previous) continue;
      let hour = at - 24 * HOUR;
      while (offsetAt(hour, f) === previous) hour += HOUR / 2;
      lines.push(...part(offset > previous ? 'DAYLIGHT' : 'STANDARD', hour, previous, offset));
      previous = offset;
    }
    lines.push('END:VTIMEZONE');
    return lines;
  }

  // Lines longer than 75 bytes continue on the next line after a space.
  function fold(line) {
    const bytes = new TextEncoder();
    let out = '', size = 0;
    for (const ch of line) {
      const n = bytes.encode(ch).length;
      if (size + n > 75) { out += '\r\n '; size = 1; }
      out += ch; size += n;
    }
    return out;
  }

  function build(rows, { timeZone, now = Date.now() }) {
    // With several people in one file, each title says whose entry it is.
    const several = new Set(rows.map(r => r.person).filter(Boolean)).size > 1;
    const minutes = v => window.PayUtils.parseTimeMinutes(v);
    const local = (date, m) => `${compact(date)}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`;
    const events = [];
    const years = [];
    for (const row of rows) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.shift_date || '')) continue;
      { const [y, mo, d] = row.shift_date.split('-').map(Number); const c = new Date(Date.UTC(y, mo - 1, d)); if (c.getUTCFullYear() !== y || c.getUTCMonth() + 1 !== mo || c.getUTCDate() !== d) continue; }
      const start = minutes(row.start_time), end = minutes(row.end_time);
      const lines = ['BEGIN:VEVENT', `UID:${escapeText(row.id)}@our-roster`, `DTSTAMP:${stamp(now)}`];
      if (start === null) lines.push(`DTSTART;VALUE=DATE:${compact(row.shift_date)}`, `DTEND;VALUE=DATE:${compact(addDays(row.shift_date, 1))}`);
      else {
        lines.push(`DTSTART;TZID=${timeZone}:${local(row.shift_date, start)}`);
        if (end !== null) lines.push(`DTEND;TZID=${timeZone}:${local(end <= start ? addDays(row.shift_date, 1) : row.shift_date, end)}`);
        years.push(Number(row.shift_date.slice(0, 4)));
      }
      const title = row.company || row.entry_type || 'Shift';
      lines.push(`SUMMARY:${escapeText(several && row.person ? `${title} (${row.person})` : title)}`);
      lines.push(`X-ROSTER-COMPANY:${escapeText(title)}`);
      if (row.label) lines.push(`DESCRIPTION:${escapeText(row.label)}`);
      lines.push('END:VEVENT');
      events.push(...lines);
    }
    const zone = years.length ? timeZoneBlock(timeZone, Math.min(...years), Math.max(...years)) : [];
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Our Roster//Roster//EN', 'CALSCALE:GREGORIAN', ...zone, ...events, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  }

  // Turns a DTSTART/DTEND value into the device's wall-clock date and time.
  function readDate(prop, timeZone) {
    if (!prop) return null;
    const m = prop.value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?$/);
    if (!m) return null;
    const [, y, mo, d, h, mi, z] = m;
    const check = new Date(Date.UTC(+y, +mo - 1, +d));
    if (check.getUTCFullYear() !== +y || check.getUTCMonth() + 1 !== +mo || check.getUTCDate() !== +d) return null;
    if (h !== undefined && (+h > 23 || +mi > 59)) return null;
    const date = `${y}-${mo}-${d}`;
    if (h === undefined) return { date, time: '' };
    let from = z ? 'UTC' : prop.params.TZID;
    if (from && from !== timeZone) {
      try {
        const f = zoneFormatter(from);
        const target = Date.UTC(+y, mo - 1, +d, +h, +mi);
        let instant = target - offsetAt(target, f) * 60000;
        instant = target - offsetAt(instant, f) * 60000;
        const w = wall(instant, zoneFormatter(timeZone));
        return { date: w.date, time: w.time };
      } catch (_) { /* unknown zone name: keep the written time */ }
    }
    return { date, time: `${h}:${mi}` };
  }

  // Returns { entries, repeating }. Repeating events keep only their first date.
  function parse(text, { timeZone }) {
    const lines = String(text || '').slice(0, 2000000).replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
    const entries = [], seen = new Set();
    let event = null, depth = 0, repeating = 0;
    for (const line of lines) {
      if (entries.length >= 1000) break;
      if (line === 'BEGIN:VEVENT') { event = {}; depth = 0; continue; }
      if (!event) continue;
      if (line.startsWith('BEGIN:')) { depth += 1; continue; }   // e.g. an alarm inside the event
      if (line === 'END:VEVENT') {
        const uid = event.UID?.value, start = readDate(event.DTSTART, timeZone), end = readDate(event.DTEND, timeZone);
        if (event.RRULE) repeating += 1;
        const summary = (event['X-ROSTER-COMPANY'] || event.SUMMARY)?.value, description = event.DESCRIPTION?.value;
        event = null;
        if (!uid || !start || seen.has(uid)) continue;
        seen.add(uid);
        const title = unescapeText(summary).trim().slice(0, 80) || 'Calendar entry';
        const label = unescapeText(description).trim().slice(0, 200);
        const base = { company: title, label };
        const days = end ? Math.round((Date.parse(end.date) - Date.parse(start.date)) / 86400000) : 0;
        if (start.time && end?.time && days * 1440 + window.PayUtils.parseTimeMinutes(end.time) - window.PayUtils.parseTimeMinutes(start.time) < 1440) {
          entries.push({ ...base, uid, shift_date: start.date, start_time: start.time, end_time: end.time, entry_type: 'Shift' });
        } else {
          // All-day and multi-day events become one all-day entry per date (DTEND is exclusive for dates).
          const count = Math.min(31, Math.max(1, end?.time ? days + 1 : days));
          for (let i = 0; i < count; i++) entries.push({ ...base, uid: i ? `${uid}#${i}` : uid, shift_date: addDays(start.date, i), start_time: '', end_time: '', entry_type: 'Event' });
        }
        continue;
      }
      if (line.startsWith('END:')) { depth -= 1; continue; }
      const colon = line.indexOf(':');
      if (depth || colon < 0) continue;
      const [name, ...params] = line.slice(0, colon).split(';');
      event[name.toUpperCase()] = { value: line.slice(colon + 1), params: Object.fromEntries(params.map(p => { const [k, v = ''] = p.split('='); return [k.toUpperCase(), v.replace(/^"|"$/g, '')]; })) };
    }
    return { entries, repeating };
  }

  // The same calendar event always maps to the same row id within a household, so re-imports are skipped.
  async function rowId(uid, householdId) {
    const own = String(uid).match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})@our-roster$/i);
    if (own) return own[1];
    const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${householdId}|${uid}`)))].map(b => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  }

  window.ICS = Object.freeze({ build, parse, rowId });
})();
