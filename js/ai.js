(() => {
  'use strict';

  const KEY_STORAGE = 'couple_pwa_gemini_key';
  const MSG_STORAGE = 'couple_pwa_ai_messages';
  const MODEL_STORAGE = 'couple_pwa_gemini_model';
  const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
  const MAX_HISTORY = 18;
  const MAX_TOOL_ROUNDS = 5;

  const QUICK_PROMPTS = [
    'What shifts do I have this week?',
    'How much will I earn this week?',
    'When are we both free next?',
    'Add milk, eggs and bread to shopping',
    'Give us our weekly household report',
    'Help us plan next week'
  ];

  const state = {
    showKeyBox: false,
    busy: false,
    messages: loadMessages(),
    voiceReplies: false,
    recognition: null,
    reminderTimer: null,
    notifiedReminderIds: new Set(),
    pendingConfirmation: null,
    pendingImage: null
  };

  function loadMessages() {
    try {
      const parsed = JSON.parse(localStorage.getItem(MSG_STORAGE) || 'null');
      if (Array.isArray(parsed) && parsed.length) {
        return parsed.filter(m => m && ['user', 'assistant', 'action', 'error'].includes(m.role) && typeof m.text === 'string').slice(-30);
      }
    } catch (_) {}
    return [{
      role: 'assistant',
      text: 'Hi! I’m your household assistant. I can manage your roster and shopping list, calculate estimated gross earnings, prepare reports, plan work hours and help with reminders. What would you like to do?'
    }];
  }

  function saveMessages() {
    const trimmed = state.messages.slice(-30);
    try { localStorage.setItem(MSG_STORAGE, JSON.stringify(trimmed)); } catch (_) {}
    // Keep chat history local to this device; do not sync private conversation text by default.
  }

  function getApiKey() {
    try { return localStorage.getItem(KEY_STORAGE) || ''; } catch (_) { return ''; }
  }

  function setApiKey(key) {
    try {
      if (key) localStorage.setItem(KEY_STORAGE, key.trim());
      else localStorage.removeItem(KEY_STORAGE);
    } catch (_) {}
  }

  // Google has retired the Gemini 1.x and 2.x families for new keys; any saved value from those families is replaced.
  function isRetiredModel(name) {
    return /^gemini-(1|2)(\.|-)/i.test(String(name || '').trim().replace(/^models\//i, ''));
  }

  function getModel() {
    try {
      const saved = (localStorage.getItem(MODEL_STORAGE) || '').trim().replace(/^models\//i, '');
      if (!saved || isRetiredModel(saved)) {
        localStorage.setItem(MODEL_STORAGE, DEFAULT_MODEL);
        return DEFAULT_MODEL;
      }
      return saved;
    } catch (_) { return DEFAULT_MODEL; }
  }

  function setModel(model) {
    const clean = String(model || '').trim().replace(/^models\//i, '');
    try {
      if (clean) localStorage.setItem(MODEL_STORAGE, clean);
      else localStorage.removeItem(MODEL_STORAGE);
    } catch (_) {}
  }

  function formatDateTimeAU(value) { const d=new Date(value); if(Number.isNaN(d.getTime())) return ''; return `${String(d.getDate()).padStart(2,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${d.getFullYear()} ${d.toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit'})}`; }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function localDateString(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateOnly(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return null;
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) || localDateString(date) !== value ? null : date;
  }

  function addDays(date, count) {
    const result = new Date(date);
    result.setDate(result.getDate() + count);
    return result;
  }

  function startOfWeek(date = new Date()) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }

  function getRange(period, startDate, endDate) {
    const today = new Date();
    const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    let start;
    let end;
    switch (period) {
      case 'last_week':
        start = addDays(startOfWeek(todayOnly), -7);
        end = addDays(start, 6);
        break;
      case 'next_week':
        start = addDays(startOfWeek(todayOnly), 7);
        end = addDays(start, 6);
        break;
      case 'this_month':
        start = new Date(today.getFullYear(), today.getMonth(), 1);
        end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        break;
      case 'next_7_days':
        start = todayOnly;
        end = addDays(start, 6);
        break;
      case 'custom':
        start = parseDateOnly(startDate);
        end = parseDateOnly(endDate);
        if (!start || !end || end < start) throw new Error('Please provide a valid start and end date.');
        break;
      case 'this_week':
      default:
        start = startOfWeek(todayOnly);
        end = addDays(start, 6);
    }
    return { start: localDateString(start), end: localDateString(end) };
  }

  function parseTimeMinutes(value) {
    if (!value) return null;
    const raw = String(value).trim();
    const twelve = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (twelve) {
      let hour = Number(twelve[1]) % 12;
      if (Number(twelve[3].toUpperCase() === 'PM')) hour += 12;
      const minute = Number(twelve[2]);
      if (hour > 23 || minute > 59) return null;
      return hour * 60 + minute;
    }
    const twentyFour = raw.match(/^(\d{1,2}):(\d{2})$/);
    if (twentyFour) {
      const hour = Number(twentyFour[1]);
      const minute = Number(twentyFour[2]);
      if (hour > 23 || minute > 59) return null;
      return hour * 60 + minute;
    }
    return null;
  }

  function durationHours(start, end) {
    const a = parseTimeMinutes(start);
    const b = parseTimeMinutes(end);
    if (a === null || b === null) return null;
    let minutes = b - a;
    if (minutes <= 0) minutes += 1440;
    return minutes / 60;
  }

  function formatMoney(value) {
    return new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(Number(value) || 0);
  }

  function refreshViews() {
    try { window.RosterView?.render(); } catch (_) {}
    try { window.PayView?.render(); } catch (_) {}
    try { window.ShoppingView?.render(); } catch (_) {}
    try { window.HistoryView?.render(); } catch (_) {}
  }

  function requireDB() {
    if (!window.DB) throw new Error('The app database is unavailable. Please refresh and try again.');
    return window.DB;
  }

  async function getRoster(args = {}) {
    const db = requireDB();
    const shifts = await db.listShifts();
    const today = localDateString();
    const start = args.start_date || today;
    const end = args.end_date || localDateString(addDays(new Date(), 30));
    if (!parseDateOnly(start) || !parseDateOnly(end) || end < start) {
      throw new Error('Roster date range is invalid.');
    }
    return shifts
      .filter(s => s.shift_date >= start && s.shift_date <= end)
      .filter(s => !args.person || args.person === 'both' || s.person === (args.person === 'me' ? db.currentPersonName : args.person))
      .sort((a, b) => (a.shift_date || '').localeCompare(b.shift_date || '') || (a.start_time || '').localeCompare(b.start_time || ''))
      .map(s => ({
        id: s.id, date: s.shift_date, person: s.person,
        company: s.company || '', label: s.label || '',
        start_time: s.start_time || '', end_time: s.end_time || '',
        entry_type: s.entry_type || 'Shift'
      }));
  }

  function getRate(company, date) {
    const db = requireDB();
    const day = new Date(`${date}T12:00:00`).getDay();
    const type = day === 0 || day === 6 ? 'weekend' : 'weekday';
    return Number(db.getRateForCompany?.(company, type)) || 0;
  }

  async function calculateEarnings(args = {}) {
    const db = requireDB();
    const range = args.period === 'custom'
      ? getRange('custom', args.start_date, args.end_date)
      : getRange(args.period || 'this_week');
    const shifts = await db.listShifts();
    const relevant = shifts.filter(s =>
      s.shift_date >= range.start && s.shift_date <= range.end &&
      (s.entry_type || 'Shift').toLowerCase() === 'shift' &&
      (!args.person || args.person === 'both' || s.person === (args.person === 'me' ? db.currentPersonName : args.person))
    );
    const rows = relevant.map(s => {
      const hours = durationHours(s.start_time, s.end_time);
      const rate = getRate(s.company, s.shift_date);
      return {
        date: s.shift_date, person: s.person, company: s.company || '',
        hours, hourly_rate: rate,
        gross: hours === null || !rate ? null : Number((hours * rate).toFixed(2)),
        note: hours === null ? 'Shift times missing or invalid' : (!rate ? 'Hourly rate not set' : '')
      };
    });
    const totalHours = rows.reduce((sum, r) => sum + (r.hours || 0), 0);
    const knownGross = rows.reduce((sum, r) => sum + (r.gross || 0), 0);
    const missing = rows.filter(r => r.gross === null).length;
    return {
      period: range, person: args.person || 'both',
      shift_count: rows.length, total_hours: Number(totalHours.toFixed(2)),
      known_gross_estimate: Number(knownGross.toFixed(2)),
      incomplete_shift_count: missing,
      disclaimer: 'Gross earnings estimate only. Uses saved weekday/weekend hourly rates; public-holiday rates, unpaid breaks, overtime, award penalties, allowances, superannuation and tax withholding are not included.',
      shifts: rows
    };
  }

  async function getShoppingList() {
    return (await requireDB().listShopping()).map(i => ({
      id: i.id, name: i.name, checked: Boolean(i.checked)
    }));
  }

  async function executeTool(name, args) {
    const db = requireDB();
    switch (name) {
      case 'get_roster':
        return { shifts: await getRoster(args) };

      case 'add_shift': {
        const date = String(args.shift_date || '');
        if (!parseDateOnly(date)) throw new Error('Please provide a valid shift date.');
        const start = String(args.start_time || '').trim();
        const end = String(args.end_time || '').trim();
        if (parseTimeMinutes(start) === null || parseTimeMinutes(end) === null) {
          throw new Error('Please provide valid start and end times, such as 6:00 AM and 2:00 PM.');
        }
        const company = String(args.company || '').trim().slice(0, 80);
        if (!company) throw new Error('Please provide the workplace or company name.');
        const existing = await db.listShifts();
        const duplicate = existing.find(s =>
          s.person === db.currentPersonName && s.shift_date === date &&
          (s.company || '').toLowerCase() === company.toLowerCase() &&
          s.start_time === start && s.end_time === end
        );
        if (duplicate) return { success: true, message: 'That shift already exists.', shift_id: duplicate.id, duplicate: true };
        const color = db.getSavedColorForCompany?.(company, existing) || (db.currentPersonName === 'Sandhya' ? '#db2777' : '#2563eb');
        const created = await db.addShift({
          shift_date: date, company, start_time: start, end_time: end,
          entry_type: 'Shift', label: '', color
        });
        refreshViews();
        return { success: true, message: 'Shift added.', shift_id: created?.id, person: db.currentPersonName, date, company, start_time: start, end_time: end };
      }

      case 'update_shift': {
        const id = String(args.shift_id || '');
        const shifts = await db.listShifts();
        const target = shifts.find(s => String(s.id) === id);
        if (!target) throw new Error('I could not find that shift. Please ask me to show your roster first.');
        if (target.person !== db.currentPersonName) throw new Error('You can only edit shifts belonging to the currently signed-in person.');
        const patch = {};
        if (args.shift_date) {
          if (!parseDateOnly(args.shift_date)) throw new Error('The new shift date is invalid.');
          patch.shift_date = args.shift_date;
        }
        if (args.company) patch.company = String(args.company).trim().slice(0, 80);
        if (args.start_time) {
          if (parseTimeMinutes(args.start_time) === null) throw new Error('The new start time is invalid.');
          patch.start_time = args.start_time;
        }
        if (args.end_time) {
          if (parseTimeMinutes(args.end_time) === null) throw new Error('The new end time is invalid.');
          patch.end_time = args.end_time;
        }
        if (!Object.keys(patch).length) throw new Error('There are no valid shift changes to save.');
        const updated = await db.updateShift(id, patch);
        if (!updated) throw new Error('The shift could not be updated.');
        refreshViews();
        return { success: true, message: 'Shift updated.', date: updated.shift_date, company: updated.company, start_time: updated.start_time, end_time: updated.end_time };
      }

      case 'delete_shift': {
        const id = String(args.shift_id || '');
        const shifts = await db.listShifts();
        const target = shifts.find(s => String(s.id) === id);
        if (!target) throw new Error('I could not find that shift.');
        if (target.person !== db.currentPersonName) throw new Error('You can only delete shifts belonging to the currently signed-in person.');
        state.pendingConfirmation = {
          type: 'delete_shift', id: target.id,
          title: `${target.company || target.label} — ${target.shift_date}`,
          detail: `${target.start_time || ''} – ${target.end_time || ''}`
        };
        return { success: false, requires_confirmation: true, message: 'Please confirm the shift deletion using the confirmation buttons.' };
      }

      case 'get_earnings':
        return await calculateEarnings(args);

      case 'get_shopping_list':
        return { items: await getShoppingList() };

      case 'add_shopping_items': {
        const items = Array.isArray(args.items) ? args.items : [];
        if (!items.length || items.length > 20) throw new Error('Please add between 1 and 20 items at a time.');
        const existing = await db.listShopping();
        const added = [];
        for (const raw of items) {
          const name = String(raw || '').trim().slice(0, 100);
          if (!name) continue;
          if (existing.some(i => String(i.name).toLowerCase() === name.toLowerCase() && !i.checked)) continue;
          await db.addShopping(name);
          added.push(name);
        }
        refreshViews();
        return { success: true, added, skipped_duplicates: items.length - added.length };
      }

      case 'remove_shopping_item': {
        const name = String(args.item_name || '').trim();
        if (!name) throw new Error('Please provide the shopping item name.');
        const items = await db.listShopping();
        const matches = items.filter(i => String(i.name).toLowerCase() === name.toLowerCase());
        if (matches.length !== 1) {
          if (matches.length > 1) throw new Error('There are multiple matching items. Please specify which one.');
          throw new Error('That item is not on your shopping list.');
        }
        await db.removeShopping(matches[0].id);
        refreshViews();
        return { success: true, removed: matches[0].name };
      }

      case 'mark_shopping_item': {
        const name = String(args.item_name || '').trim();
        const items = await db.listShopping();
        const matches = items.filter(i => String(i.name).toLowerCase() === name.toLowerCase());
        if (matches.length !== 1) throw new Error(matches.length ? 'There are multiple matching items.' : 'I could not find that shopping item.');
        await db.toggleShopping(matches[0].id, Boolean(args.checked));
        refreshViews();
        return { success: true, item: matches[0].name, checked: Boolean(args.checked) };
      }

      case 'get_household_report': {
        const [earnings, shifts, shopping] = await Promise.all([
          calculateEarnings(args), getRoster({ ...args, person: 'both' }), getShoppingList()
        ]);
        const people = [...new Set([db.currentPersonName, ...earnings.shifts.map(s => s.person).filter(Boolean)])];
        return {
          period: earnings.period,
          combined_hours: earnings.total_hours,
          combined_known_gross_estimate: earnings.known_gross_estimate,
          people: people.map(name => { const rows=earnings.shifts.filter(s=>s.person===name); return { name, hours:Number(rows.reduce((n,s)=>n+(s.hours||0),0).toFixed(2)), known_gross_estimate:Number(rows.reduce((n,s)=>n+(s.gross||0),0).toFixed(2)) }; }),
          shift_count: earnings.shift_count,
          shopping_items_remaining: shopping.filter(i => !i.checked).length,
          incomplete_shift_count: earnings.incomplete_shift_count,
          note: earnings.disclaimer
        };
      }

      case 'find_shared_days_off': {
        const range = args.period === 'custom'
          ? getRange('custom', args.start_date, args.end_date)
          : getRange(args.period || 'next_7_days');
        const shifts = await db.listShifts();
        const people = [...new Set([db.currentPersonName, ...shifts.map(s=>s.person).filter(Boolean)])];
        const dates = [];
        for (let d = parseDateOnly(range.start); d <= parseDateOnly(range.end); d = addDays(d, 1)) {
          const key = localDateString(d);
          const anyoneBusy = people.some(person => shifts.some(s => s.person === person && s.shift_date === key && (s.entry_type || 'Shift') === 'Shift'));
          if (!anyoneBusy) dates.push(key);
        }
        return { period: range, shared_days_off: dates, caveat: 'Based on shifts currently saved in the roster. A missing shift is treated as free time.' };
      }

      case 'plan_income_goal': {
        const target = Number(args.target_gross);
        if (!Number.isFinite(target) || target <= 0 || target > 1000000) throw new Error('Please provide a valid gross income target in AUD.');
        const company = String(args.company || '').trim();
        if (!company) throw new Error('Please specify which workplace hourly rate to use for this estimate.');
        const range = args.period === 'custom'
          ? getRange('custom', args.start_date, args.end_date)
          : getRange(args.period || 'next_week');
        const existing = await calculateEarnings({ period: 'custom', start_date: range.start, end_date: range.end, person: 'me' });
        const dayType = args.day_type === 'weekend' ? 'weekend' : 'weekday';
        const rate = Number(db.getRateForCompany?.(company, dayType)) || 0;
        if (!rate) throw new Error(`There is no saved ${dayType} hourly rate for ${company}. Add the rate in the Pay tab first.`);
        const remaining = Math.max(0, target - existing.known_gross_estimate);
        return {
          period: range, target_gross: target, current_known_gross_estimate: existing.known_gross_estimate,
          hourly_rate_used: rate, rate_day_type: dayType, company,
          additional_hours_needed: Number((remaining / rate).toFixed(2)),
          note: `Planning estimate only. Assumes all additional hours are paid at the saved ${dayType} rate. It does not include overtime, public-holiday rates or allowances.`
        };
      }

      case 'list_reminders':
        return { reminders: await db.listReminders() };

      case 'create_reminder': {
        const title = String(args.title || '').trim().slice(0, 120);
        const when = new Date(args.remind_at);
        if (!title || !args.remind_at || Number.isNaN(when.getTime()) || when <= new Date()) {
          throw new Error('Please provide a reminder title and a future date/time.');
        }
        const reminder = {
          title,
          remind_at: when.toISOString(),
          person: args.person === 'both' ? 'both' : (args.person && args.person !== 'me' ? args.person : db.currentPersonName),
          description: '',
          notified: false
        };
        await db.saveReminder(reminder);
        startReminderChecks();
        return { success: true, reminder, delivery_note: 'This browser can notify while the app is open. Background delivery while it is closed requires a push-notification backend.' };
      }

      case 'delete_reminder': {
        const id = String(args.reminder_id || '');
        const reminders = await db.listReminders();
        const target = reminders.find(r => String(r.id) === id);
        if (!target) throw new Error('I could not find that reminder.');
        state.pendingConfirmation = {
          type: 'delete_reminder', id: target.id,
          title: target.title,
          detail: formatDateTimeAU(target.remind_at)
        };
        return { success: false, requires_confirmation: true, message: 'Please confirm the reminder deletion using the confirmation buttons.' };
      }

      default:
        throw new Error(`Unsupported assistant action: ${name}`);
    }
  }

  const FUNCTION_DECLARATIONS = [
    {
      name: 'get_roster',
      description: 'Read saved shifts for a date range. Use before editing or deleting a shift so you can obtain its exact ID.',
      parameters: { type: 'OBJECT', properties: {
        start_date: { type: 'STRING', description: 'Start date inclusive, YYYY-MM-DD. Defaults to today.' },
        end_date: { type: 'STRING', description: 'End date inclusive, YYYY-MM-DD. Defaults to 30 days from today.' },
        person: { type: 'STRING', description: 'Optional household person filter. Use me for the signed-in user, both for everyone, or the exact person name shown in the roster.' }
      }}
    },
    {
      name: 'add_shift',
      description: 'Add a shift for the currently signed-in person. Ask for missing date, workplace, start or end time instead of guessing.',
      parameters: { type: 'OBJECT', properties: {
        shift_date: { type: 'STRING', description: 'Shift date YYYY-MM-DD' },
        company: { type: 'STRING', description: 'Workplace or company name' },
        start_time: { type: 'STRING', description: 'Start time such as 6:00 AM' },
        end_time: { type: 'STRING', description: 'End time such as 2:00 PM' }
      }, required: ['shift_date', 'company', 'start_time', 'end_time'] }
    },
    {
      name: 'update_shift',
      description: 'Update an existing shift belonging to the currently signed-in person. Call get_roster first to find the exact shift_id.',
      parameters: { type: 'OBJECT', properties: {
        shift_id: { type: 'STRING' },
        shift_date: { type: 'STRING' },
        company: { type: 'STRING' },
        start_time: { type: 'STRING' },
        end_time: { type: 'STRING' }
      }, required: ['shift_id'] }
    },
    {
      name: 'delete_shift',
      description: 'Delete an existing shift belonging to the currently signed-in person. Call get_roster first to find the exact shift_id. User confirmation is required.',
      parameters: { type: 'OBJECT', properties: { shift_id: { type: 'STRING' } }, required: ['shift_id'] }
    },
    {
      name: 'get_earnings',
      description: 'Calculate gross earnings from saved shifts and saved weekday/weekend rates. Never estimate tax or net pay.',
      parameters: { type: 'OBJECT', properties: {
        period: { type: 'STRING', enum: ['this_week', 'last_week', 'next_week', 'this_month', 'next_7_days', 'custom'] },
        start_date: { type: 'STRING', description: 'Required for custom period, YYYY-MM-DD' },
        end_date: { type: 'STRING', description: 'Required for custom period, YYYY-MM-DD' },
        person: { type: 'STRING', description: 'Use me, both, or an exact person name shown in the roster.' }
      }}
    },
    {
      name: 'get_shopping_list',
      description: 'Read the current shared shopping list.',
      parameters: { type: 'OBJECT', properties: {} }
    },
    {
      name: 'add_shopping_items',
      description: 'Add one or more items to the shared shopping list. Avoid duplicates.',
      parameters: { type: 'OBJECT', properties: {
        items: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Shopping item names' }
      }, required: ['items'] }
    },
    {
      name: 'remove_shopping_item',
      description: 'Remove one exact item from the shared shopping list.',
      parameters: { type: 'OBJECT', properties: { item_name: { type: 'STRING' } }, required: ['item_name'] }
    },
    {
      name: 'mark_shopping_item',
      description: 'Mark one shopping item as completed or not completed.',
      parameters: { type: 'OBJECT', properties: {
        item_name: { type: 'STRING' }, checked: { type: 'BOOLEAN' }
      }, required: ['item_name', 'checked'] }
    },
    {
      name: 'get_household_report',
      description: 'Create a household report for the requested period using saved shifts, hourly rates and shopping items.',
      parameters: { type: 'OBJECT', properties: {
        period: { type: 'STRING', enum: ['this_week', 'last_week', 'next_week', 'this_month', 'next_7_days', 'custom'] },
        start_date: { type: 'STRING' }, end_date: { type: 'STRING' }
      }}
    },
    {
      name: 'find_shared_days_off',
      description: 'Find dates when no listed household member has a shift in the saved roster.',
      parameters: { type: 'OBJECT', properties: {
        period: { type: 'STRING', enum: ['this_week', 'last_week', 'next_week', 'this_month', 'next_7_days', 'custom'] },
        start_date: { type: 'STRING' }, end_date: { type: 'STRING' }
      }}
    },
    {
      name: 'plan_income_goal',
      description: 'Estimate additional hours needed to reach a gross income target for the signed-in person, using a saved workplace rate.',
      parameters: { type: 'OBJECT', properties: {
        target_gross: { type: 'NUMBER', description: 'Gross earnings target in AUD' },
        company: { type: 'STRING', description: 'Workplace whose saved hourly rate should be used' },
        day_type: { type: 'STRING', enum: ['weekday', 'weekend'], description: 'Rate to use for the additional hours; defaults to weekday' },
        period: { type: 'STRING', enum: ['this_week', 'last_week', 'next_week', 'this_month', 'next_7_days', 'custom'] },
        start_date: { type: 'STRING' }, end_date: { type: 'STRING' }
      }, required: ['target_gross', 'company'] }
    },
    {
      name: 'list_reminders',
      description: 'List saved household reminders.',
      parameters: { type: 'OBJECT', properties: {} }
    },
    {
      name: 'create_reminder',
      description: 'Create a future reminder. Use an unambiguous local date and time; ask if unclear.',
      parameters: { type: 'OBJECT', properties: {
        title: { type: 'STRING' },
        remind_at: { type: 'STRING', description: 'ISO 8601 date-time with local offset if known' },
        person: { type: 'STRING', description: 'Use me, both, or an exact person name shown in the roster.' }
      }, required: ['title', 'remind_at'] }
    },
    {
      name: 'delete_reminder',
      description: 'Delete a saved reminder by its exact ID. User confirmation is required.',
      parameters: { type: 'OBJECT', properties: { reminder_id: { type: 'STRING' } }, required: ['reminder_id'] }
    }
  ];

  function getConversationContents(currentPrompt) {
    const history = state.messages
      .slice(0, -1)
      .filter(m => ['user', 'assistant'].includes(m.role) && m.text && m.text.trim())
      .slice(-MAX_HISTORY)
      .map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }]
      }));
    history.push({ role: 'user', parts: [{ text: currentPrompt }] });
    return history;
  }

  function getSystemInstruction() {
    const db = requireDB();
    const today = new Date();
    const localNow = today.toLocaleString('en-AU', { timeZone: 'Australia/Melbourne' });
    return `You are the household assistant inside the Our Home Roster app.
The signed-in person is ${db.currentPersonName || 'the current user'}. Use the actual people and shifts in this household; do not assume fixed names.
Current Melbourne date/time: ${localNow}. Use Australian date formats and Australia/Melbourne time.
You can read and manage the saved roster and shared shopping list, calculate gross earnings, prepare household reports, find shared days off, plan gross income goals and manage reminders.

Rules:
- Use the supplied app functions whenever the user asks about saved roster, shopping, earnings, reminders or household data. Never invent database contents, shift IDs, pay rates or completed actions.
- For date questions, resolve relative dates from the current Melbourne date. If a date/time is ambiguous, ask a concise clarification before making a change.
- add_shift creates a shift only for the currently signed-in person. Do not pretend you can add a partner's shift while signed in as the other person.
- If the user attaches a roster photo, read the dates, company names, start/end times and any notes carefully. First extract every visible shift into a numbered table with date, company, start time, end time, person and notes. Check for unreadable/ambiguous cells and ask the user to correct them. Then ask for one explicit confirmation to import the complete batch. Do not call add_shift or save any item until the user replies with a clear confirmation. After confirmation, add each approved shift and report any individual failures.
- Before update_shift or delete_shift, call get_roster to find the exact shift. Never update or delete another person's shift. Deletion requires user confirmation in the app.
- Ask before destructive changes if there is any uncertainty. Never call a destructive function without the exact record.
- Earnings functions calculate gross estimates from saved shift times and saved weekday/weekend rates. Do not calculate tax, take-home pay, overtime, allowances or award penalties. Explain when a rate or time is missing.
- Income goal planning uses gross income, not net pay. Ask which workplace rate to use if not supplied.
- Background push is configured for this project. A device still needs notification permission and a valid saved push subscription; never promise delivery to an unregistered device.
- Keep responses friendly, concise and practical.`;
  }

  function extractParts(data) {
    return data?.candidates?.[0]?.content?.parts || [];
  }

  async function requestGemini(apiKey, model, contents) {
    const proxyEnabled=Boolean(window.APP_CONFIG?.AI_PROXY_ENABLED);
    if(proxyEnabled) {
      try {
        const sessionResult=await window.supabaseClient?.auth?.getSession?.();
        const accessToken=sessionResult?.data?.session?.access_token;
        if(!accessToken) throw new Error('Sign in again to use the shared AI service.');
        const proxyResponse=await fetch(`${window.APP_CONFIG.SUPABASE_URL}/functions/v1/gemini-proxy`,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${accessToken}`,'apikey':window.APP_CONFIG.SUPABASE_ANON_KEY},body:JSON.stringify({model,contents,systemInstruction:{parts:[{text:getSystemInstruction()}]},tools:[{functionDeclarations:FUNCTION_DECLARATIONS}],toolConfig:{functionCallingConfig:{mode:'AUTO'}},generationConfig:{temperature:0.25,maxOutputTokens:2048}})});
        const proxyData=await proxyResponse.json().catch(()=>({}));
        if(!proxyResponse.ok) throw new Error(proxyData?.error||`Shared AI service error (${proxyResponse.status}).`);
        return proxyData;
      } catch(proxyError) { if(!apiKey) throw new Error(`${proxyError?.message||'Shared AI service unavailable.'} The administrator must deploy the Gemini proxy and set its GEMINI_API_KEY secret.`); console.warn('AI proxy unavailable; using this device key as fallback.',proxyError); }
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const body = {
      systemInstruction: { parts: [{ text: getSystemInstruction() }] },
      contents,
      tools: [{ functionDeclarations: FUNCTION_DECLARATIONS }],
      toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
      generationConfig: { temperature: 0.25, maxOutputTokens: 2048 }
    };
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body)
      });
    } catch (_) {
      throw new Error('Could not connect to Gemini. Check your internet connection and try again.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = data?.error?.message || `Gemini API error (${response.status}). Check the API key and model name.`;
      const error = new Error(message);
      error.status = response.status;
      error.modelUnavailable = /no longer available|not found|is not supported|deprecated|retired|decommission/i.test(message) && (response.status === 404 || response.status === 400 || response.status === 410);
      throw error;
    }
    return data;
  }

  // If the saved model has been retired, switch this device to the current default once and retry.
  async function requestGeminiWithFallback(apiKey, contents) {
    const model = getModel();
    try {
      return await requestGemini(apiKey, model, contents);
    } catch (error) {
      if (error?.modelUnavailable && model !== DEFAULT_MODEL) {
        setModel(DEFAULT_MODEL);
        return await requestGemini(apiKey, DEFAULT_MODEL, contents);
      }
      if (error?.modelUnavailable) throw new Error(`Google reports that the model “${model}” is unavailable. Open API Key settings and choose a current Gemini model. (${error.message})`);
      throw error;
    }
  }

  async function callGemini(userText, imagePart = null) {
    const apiKey = getApiKey();
    if (!apiKey && !window.APP_CONFIG?.AI_PROXY_ENABLED) throw new Error('Please open API Key settings and add your Gemini API key.');
    let contents = getConversationContents(userText);
    if (imagePart && contents.length) contents[contents.length - 1].parts.push(imagePart);
    let finalText = '';
    const completedActions = [];

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const data = await requestGeminiWithFallback(apiKey, contents);
      const candidate = data?.candidates?.[0];
      const parts = candidate?.content?.parts || [];
      const calls = parts.filter(p => p?.functionCall?.name);

      if (!calls.length) {
        finalText = parts.filter(p => typeof p.text === 'string').map(p => p.text).join('\n').trim();
        if (!finalText) {
          const reason = candidate?.finishReason || data?.promptFeedback?.blockReason;
          throw new Error(reason ? `Gemini returned no text (${reason}).` : 'Gemini returned an empty response. Check the model selected in API Key settings.');
        }
        break;
      }

      // Preserve Gemini's function-call message exactly as returned before sending function results.
      contents = [...contents, candidate.content];
      const functionResponses = [];
      for (const part of calls) {
        const call = part.functionCall;
        let result;
        try {
          result = await executeTool(call.name, call.args || {});
          completedActions.push({ name: call.name, result });
        } catch (error) {
          result = { success: false, error: error?.message || 'Action failed.' };
        }
        functionResponses.push({
          functionResponse: {
            name: call.name,
            response: { result }
          }
        });
      }
      contents.push({ role: 'user', parts: functionResponses });
    }

    if (!finalText) throw new Error('The assistant reached its action limit. Please try a simpler request.');
    return { text: finalText, actions: completedActions };
  }

  async function confirmPendingAction(confirmed) {
    const pending = state.pendingConfirmation;
    if (!pending) return;
    state.pendingConfirmation = null;
    if (!confirmed) {
      state.messages.push({ role: 'action', text: 'Cancelled. Nothing was deleted.' });
      saveMessages();
      render();
      return;
    }
    try {
      if (pending.type === 'delete_shift') {
        const db = requireDB();
        const shifts = await db.listShifts();
        const target = shifts.find(s => String(s.id) === String(pending.id));
        if (!target || target.person !== db.currentPersonName) {
          throw new Error('The shift could not be found or is no longer available to this account.');
        }
        const ok = await db.deleteShift(target);
        if (!ok) throw new Error('The database did not allow the shift to be deleted.');
        state.messages.push({ role: 'action', text: `Deleted shift: ${pending.title}` });
        refreshViews();
      } else if (pending.type === 'delete_reminder') {
        await requireDB().deleteReminder(pending.id);
        state.messages.push({ role: 'action', text: `Deleted reminder: ${pending.title}` });
      }
    } catch (error) {
      state.messages.push({ role: 'error', text: error?.message || 'The item could not be deleted.' });
    }
    saveMessages();
    render();
  }

  // Reminder delivery is handled by server-side Web Push.
  // Do not poll overdue reminders in the foreground: doing so replays
  // old reminders as a burst when the app is reopened.
  function startReminderChecks() {
    return;
  }

  async function checkDueReminders() {
    return;
  }

  function requestNotificationPermission() {
    alert('Use the Enable notifications control in the app header to register this device for background push notifications.');
  }

  function startVoiceRecognition(container) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Voice input is not supported in this browser. Try the latest Chrome or Edge.');
      return;
    }
    const recognition = new SpeechRecognition();
    state.recognition = recognition;
    recognition.lang = 'en-AU';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    const mic = container.querySelector('#ai-mic-btn');
    if (mic) { mic.disabled = true; mic.textContent = 'Listening…'; }
    recognition.onresult = event => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      const input = container.querySelector('#ai-prompt-input');
      if (input) input.value = transcript;
      if (transcript) handleSend(transcript);
    };
    recognition.onerror = event => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        state.messages.push({ role: 'error', text: `Voice input error: ${event.error}` });
        saveMessages();
      }
    };
    recognition.onend = () => {
      state.recognition = null;
      const button = container.querySelector('#ai-mic-btn');
      if (button) { button.disabled = false; button.textContent = 'Mic'; }
      if (state.messages.some(m => m.role === 'error')) render();
    };
    recognition.start();
  }

  function speak(text) {
    if (!state.voiceReplies || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(String(text || '').slice(0, 1200));
    utterance.lang = 'en-AU';
    window.speechSynthesis.speak(utterance);
  }

  async function handleSend(text, imagePart = null) {
    const prompt = String(text || '').trim() || (imagePart ? 'Please read every shift in this roster photo. Extract all rows into a numbered table (date, company, start time, end time, notes), flag uncertain text, and ask me to confirm the whole batch. Do not save any shift until I explicitly confirm the complete draft.' : '');
    if ((!prompt && !imagePart) || state.busy) return;
    state.messages.push({ role: 'user', text: prompt });
    state.busy = true;
    saveMessages();
    render();
    try {
      const { text: reply, actions } = await callGemini(prompt, imagePart);
      state.messages.push({ role: 'assistant', text: reply });
      for (const action of actions) {
        const result = action.result || {};
        if (result.success && result.message) {
          state.messages.push({ role: 'action', text: result.message });
        } else if (result.success && result.added) {
          state.messages.push({ role: 'action', text: result.added.length ? `Added: ${result.added.join(', ')}` : 'Those items were already on the list.' });
        } else if (result.success && result.deleted) {
          state.messages.push({ role: 'action', text: `Deleted reminder: ${result.deleted}` });
        } else if (result.success && result.reminder) {
          state.messages.push({ role: 'action', text: `Reminder saved for ${formatDateTimeAU(result.reminder.remind_at)}.` });
        } else if (result.requires_confirmation) {
          state.messages.push({ role: 'action', text: result.message });
        } else if (result.cancelled) {
          state.messages.push({ role: 'action', text: result.message });
        } else if (result.error) {
          state.messages.push({ role: 'error', text: result.error });
        }
      }
      speak(reply);
      refreshViews();
    } catch (err) {
      console.error('AI chat error:', err);
      state.messages.push({ role: 'error', text: err?.message || 'Something went wrong. Please try again.' });
    } finally {
      state.busy = false;
      saveMessages();
      render();
    }
  }

  async function render() {
    const container = document.getElementById('view-ai');
    if (!container) return;
    const hasKey = Boolean(window.APP_CONFIG?.AI_PROXY_ENABLED || getApiKey());
    if (!hasKey) state.showKeyBox = true;

    container.innerHTML = `
      <div class="ai-hero">
        <div>
          <h3>Household AI Assistant</h3>
          <p>Roster, earnings, shopping, reports, reminders and planning.</p>
        </div>
        <div class="ai-hero-actions">
          <button type="button" id="ai-new-chat" class="ai-key-btn">New chat</button>
          <button type="button" id="ai-toggle-key" class="ai-key-btn">${hasKey?'AI settings':'Set API key'}</button>
        </div>
      </div>

      ${state.showKeyBox ? `
        <div class="ai-setup-card">
          <p>Enter your Gemini API key. It is stored only on this device. The shared proxy is currently disabled until its deployment is verified.</p>
          <div class="ai-key-row">
            <input id="ai-api-key-input" type="password" autocomplete="off" value="${escapeHtml(getApiKey())}" placeholder="Gemini API key" />
            <button type="button" id="ai-save-key" class="btn-primary">Save</button>
          </div>
          <div class="ai-key-row" style="margin-top:8px;">
            <input id="ai-model-input" type="text" value="${escapeHtml(getModel())}" placeholder="${DEFAULT_MODEL}" />
            <button type="button" id="ai-reset-model" class="btn-ghost">Default</button>
          </div>
          <small>Default model: ${DEFAULT_MODEL}. You can change this if your Google AI Studio account uses another supported model.</small>
        </div>
      ` : ''}

      <div class="ai-tools-row">
        <button type="button" class="ai-tool-btn" id="ai-notification-btn">Enable reminders</button>
        <label class="ai-voice-toggle"><input type="checkbox" id="ai-voice-replies" ${state.voiceReplies ? 'checked' : ''}/> Speak replies</label>
      </div>

      <div class="ai-chips">
        ${QUICK_PROMPTS.map(q => `<button type="button" class="ai-chip" data-prompt="${escapeHtml(q)}">${escapeHtml(q)}</button>`).join('')}
      </div>

      <div class="ai-chat-box" id="ai-chat-box" aria-live="polite">
        ${state.messages.map(m => `<div class="ai-msg ${escapeHtml(m.role)}">${escapeHtml(m.text)}</div>`).join('')}
        ${state.busy ? '<div class="ai-msg assistant">Thinking…</div>' : ''}
        ${state.pendingConfirmation ? `
          <div class="ai-confirm-card">
            <strong>Confirm deletion</strong>
            <span>${escapeHtml(state.pendingConfirmation.title)}</span>
            <small>${escapeHtml(state.pendingConfirmation.detail || '')}</small>
            <div class="ai-confirm-actions">
              <button type="button" id="ai-confirm-delete" class="btn-primary">Confirm delete</button>
              <button type="button" id="ai-cancel-delete" class="btn-ghost">Cancel</button>
            </div>
          </div>
        ` : ''}
      </div>

      <form id="ai-form" class="ai-input-bar">
        <label class="ai-photo-btn" for="ai-roster-photo" title="Attach a roster photo">＋ Photo</label>
        <input id="ai-roster-photo" type="file" accept="image/png,image/jpeg,image/webp" hidden ${state.busy ? 'disabled' : ''}/>
        <input id="ai-prompt-input" type="text" placeholder="Ask or attach a roster photo…" autocomplete="off" ${state.busy ? 'disabled' : ''}/>
        <button type="button" id="ai-mic-btn" class="ai-mic-btn" ${state.busy ? 'disabled' : ''} aria-label="Speak">Mic</button>
        <button type="submit" class="btn-primary" ${state.busy ? 'disabled' : ''}>Send</button>
      </form>
      <p class="ai-footnote">Earnings are estimates based on saved rates. Background reminders use the secure push service. Attach a roster photo to extract shifts; you will confirm the draft before anything is saved.</p>
    `;

    const chatBox = container.querySelector('#ai-chat-box');
    if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;

    container.querySelector('#ai-new-chat')?.addEventListener('click', () => {
      state.messages = [{ role: 'assistant', text: 'New conversation started. What would you like help with?' }];
      saveMessages();
      render();
    });

    container.querySelector('#ai-toggle-key')?.addEventListener('click', () => {
      state.showKeyBox = !state.showKeyBox;
      render();
    });

    container.querySelector('#ai-save-key')?.addEventListener('click', () => {
      setApiKey(container.querySelector('#ai-api-key-input')?.value || '');
      setModel(container.querySelector('#ai-model-input')?.value || DEFAULT_MODEL);
      state.showKeyBox = false;
      render();
    });

    container.querySelector('#ai-reset-model')?.addEventListener('click', () => {
      setModel(DEFAULT_MODEL);
      render();
    });

    container.querySelector('#ai-notification-btn')?.addEventListener('click', requestNotificationPermission);
    container.querySelector('#ai-confirm-delete')?.addEventListener('click', () => confirmPendingAction(true));
    container.querySelector('#ai-cancel-delete')?.addEventListener('click', () => confirmPendingAction(false));
    container.querySelector('#ai-voice-replies')?.addEventListener('change', e => {
      state.voiceReplies = Boolean(e.target.checked);
      if (!state.voiceReplies && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    });
    container.querySelector('#ai-roster-photo')?.addEventListener('change', async e => {
      const file=e.target.files?.[0]; if(!file) return;
      if(file.size>8*1024*1024){ alert('Please choose an image smaller than 8 MB.'); e.target.value=''; return; }
      if(!/^image\/(png|jpeg|webp)$/.test(file.type)){ alert('Please choose a JPG, PNG or WebP image.'); e.target.value=''; return; }
      try {
        const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=reject;reader.readAsDataURL(file);});
        const base64=dataUrl.split(',')[1];
        state.pendingImage={inlineData:{mimeType:file.type,data:base64}};
        const input=container.querySelector('#ai-prompt-input'); if(input) input.placeholder=`${file.name} attached — ask me to read it`;
      } catch(err){ alert('Could not read that image. Please try another photo.'); }
    });
    container.querySelector('#ai-mic-btn')?.addEventListener('click', () => startVoiceRecognition(container));

    container.querySelectorAll('.ai-chip').forEach(chip => {
      chip.addEventListener('click', () => handleSend(chip.dataset.prompt));
    });

    container.querySelector('#ai-form')?.addEventListener('submit', event => {
      event.preventDefault();
      const input = container.querySelector('#ai-prompt-input');
      const value = input?.value || '';
      if (input) input.value = '';
      const image=state.pendingImage; state.pendingImage=null;
      handleSend(value,image);
    });

    if (window.DB?.listReminders) startReminderChecks();
  }

  window.AIView = { render, handleSend, startReminderChecks };
})();
