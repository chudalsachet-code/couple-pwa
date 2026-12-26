// The numbers in the Sunday briefing. No network code, so it can be tested directly.

const addDays = (date, n) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function localNow(now, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), weekday: p.weekday };
}

function minutes(value) {
  const m = String(value ?? "").trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  if (m[3]) hour = (hour % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0);
  return hour < 24 && Number(m[2]) < 60 ? hour * 60 + Number(m[2]) : null;
}

function hoursOf(shift) {
  const from = minutes(shift.start_time), to = minutes(shift.end_time);
  if (from === null || to === null || from === to) return 0;
  return (to > from ? to - from : to + 1440 - from) / 60;
}

function rateFor(rates, company, date, holidays) {
  const entry = rates?.[String(company || "").trim().toLowerCase()];
  if (!entry) return 0;
  if (typeof entry === "number") return entry;
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const type = holidays.includes(date) ? "holiday" : day === 0 || day === 6 ? "weekend" : "weekday";
  return Number(entry[type] ?? entry.weekday ?? 0) || 0;
}

// data: { members, shifts, shopping, reminders, recurring, rates } for one household.
export function buildBriefing(data, { weekStart, timeZone, holidays }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const inWeek = (date) => days.includes(date);
  const worked = data.shifts.filter((s) => (s.entry_type || "Shift") === "Shift" && inWeek(s.shift_date));
  const members = data.members.map((member) => {
    const mine = worked.filter((s) => s.owner_id === member.user_id);
    let hours = 0, pay = 0, unpriced = 0;
    for (const shift of mine) {
      const h = hoursOf(shift), rate = rateFor(data.rates, shift.company, shift.shift_date, holidays);
      hours += h;
      if (h && rate > 0) pay += h * rate; else if (h) unpriced += 1;
    }
    return { name: member.display_name || "Member", hours: Math.round(hours * 100) / 100, pay: Math.round(pay * 100) / 100, unpriced };
  });
  const bothOff = data.members.length > 1 ? days.filter((day) => !worked.some((s) => s.shift_date === day)) : [];
  return {
    members,
    bothOff,
    shopping: data.shopping.filter((i) => !i.checked).length,
    // One malformed remind_at must not sink the whole household briefing.
    reminders: data.reminders.filter((r) => {
      if (r.status !== "pending") return false;
      const at = new Date(r.remind_at);
      return Number.isFinite(at.getTime()) && inWeek(localNow(at, timeZone).date);
    }).length,
    upcoming: data.recurring.filter((r) => inWeek(r.next_due)),
  };
}

export function briefingText(briefing, { currency = "AUD" } = {}) {
  const money = (n) => new Intl.NumberFormat("en-AU", { style: "currency", currency }).format(n);
  const weekday = (d) => new Intl.DateTimeFormat("en-AU", { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const lines = briefing.members.map((m) => `${m.name}: ${m.hours}h${m.pay ? `, about ${money(m.pay)}` : ""}${m.unpriced ? " (some rates missing)" : ""}`);
  if (briefing.members.length > 1) lines.push(briefing.bothOff.length ? `All off: ${briefing.bothOff.map(weekday).join(", ")}` : "No day with everyone off");
  lines.push(`Shopping: ${briefing.shopping} open. Reminders due: ${briefing.reminders}.`);
  if (briefing.upcoming.length) lines.push(`Coming up: ${briefing.upcoming.map((r) => `${r.description} ${money(Number.isFinite(Number(r.amount)) ? Number(r.amount) : 0)}`).join(", ")}`);
  return lines.join("\n").slice(0, 600);
}
