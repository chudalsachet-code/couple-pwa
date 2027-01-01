// Today + Date Spots pure helpers (local-first; DB tables optional).
(() => {
  'use strict';
  const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n);
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'); };
  const CADENCE_DAYS = { daily: 1, weekly: 7, biweekly: 14, monthly: 30, once: 0 };
  function completeChore(chore, names, today) {
    const days = chore.intervalDays || CADENCE_DAYS[chore.cadence] || 7;
    const list = [...new Set((names || []).filter(Boolean))];
    let who = chore.who || chore.assignee || list[0] || 'Me';
    if (chore.turn || chore.rotate) {
      const i = list.findIndex(n => n.toLowerCase() === String(who).toLowerCase());
      who = list.length ? list[(i + 1) % list.length] : who;
    }
    return { ...chore, doneOn: today, lastDoneAt: today,
      nextDueDate: days ? addDays(today, days) : null, who, assignee: who,
      streak: chore.doneOn === addDays(today, -1) ? (chore.streak || 0) + 1 : 1 };
  }
  function checkMonitor(m, status, today) {
    return { ...m, lastStatus: status, status, lastCheckedAt: today,
      nextCheckDate: addDays(today, m.checkCadenceDays || m.cadenceDays || 7) };
  }
  // Aggregation contract mirroring get_today_dashboard, from local state.
  function aggregateToday({ bills = [], reminders = [], chores = [], monitors = [] }, today, filters = {}) {
    const me = filters.me || '';
    const assigneeOk = x => !filters.assignee || filters.assignee === 'all'
      || (filters.assignee === 'me' ? String(x.who || x.assignee || '').toLowerCase() === me.toLowerCase()
        : String(x.who || x.assignee || '') === filters.assignee);
    return {
      date: today,
      bills: bills.filter(b => b.is_active !== false && b.next_due && b.next_due <= addDays(today, 7))
        .map(b => ({ id: b.id, title: b.description, amount: b.amount, dueDate: b.next_due, isOverdue: b.next_due < today, paidById: b.paid_by_id || null })),
      reminders: reminders.filter(r => r.status === 'pending' && String(r.remind_at || '').slice(0, 10) <= today
        && !(r.snoozedUntil && r.snoozedUntil > today))
        .map(r => ({ id: r.id, title: r.title, dueAt: r.remind_at, snoozedUntil: r.snoozedUntil || null })),
      cleaning: chores.filter(c => c.isActive !== false && assigneeOk(c)
        && (filters.showCompletedToday ? c.doneOn === today || (c.nextDueDate || today) <= today
          : c.doneOn !== today && (c.nextDueDate || today) <= today)),
      monitors: monitors.filter(m => (m.nextCheckDate || today) <= today || (m.lastStatus || m.status || 'ok') !== 'ok'),
    };
  }
  const normSpot = x => ({ ...x, area: x.area || x.suburb || '', costTier: x.costTier || x.budget || '$',
    status: ({ 'Want to go': 'idea', Planned: 'shortlist', Visited: 'visited' })[x.status] || x.status || 'idea' });
  function filterSpots(spots, f = {}, weather = '') {
    const q = String(f.search || '').toLowerCase();
    return (spots || []).map(normSpot).filter(x =>
      (!f.status || f.status === 'all' || (f.status === 'active' ? ['idea','shortlist'].includes(x.status) : x.status === f.status))
      && (!f.setting || f.setting === 'all' || (x.setting || 'hybrid') === f.setting)
      && (!f.costTier || f.costTier === 'all' || x.costTier === f.costTier)
      && (!f.area || x.area.toLowerCase().includes(String(f.area).toLowerCase()))
      && (!q || [x.title, x.area, x.category, x.notes].join(' ').toLowerCase().includes(q))
      && (!f.weatherAware || weatherFit(x, weather)));
  }
  function weatherFit(spot, weather) {
    const w = String(weather || '').toLowerCase(), fit = spot.weatherFit || 'any';
    if (fit === 'any' || !w) return true;
    if (/rain|storm|snow/.test(w)) return fit === 'rainy_ok' || spot.setting === 'indoor';
    if (/sun|hot|clear/.test(w)) return fit === 'sunny' || fit === 'cool';
    if (/cold|fog/.test(w)) return fit === 'cool' || spot.setting === 'indoor';
    return true;
  }
  const pickSpot = (spots, rand = Math.random) => spots?.length ? spots[Math.floor(rand() * spots.length)] : null;
  const api = { addDays, CADENCE_DAYS, completeChore, checkMonitor, aggregateToday, filterSpots, weatherFit, pickSpot, normSpot };
  if (typeof window !== 'undefined') window.TodaySpots = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
