import * as WebPush from "npm:@portable/web-push@0.2.0";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";

// --- inlined from briefing.mjs (single-file Dashboard deploy; keep in sync) ---
// The numbers in the Sunday briefing. No network code, so it can be tested directly.

const addDays = (date, n) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function localNow(now, timeZone) {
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
function buildBriefing(data, { weekStart, timeZone, holidays }) {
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

function briefingText(briefing, { currency = "AUD" } = {}) {
  const money = (n) => new Intl.NumberFormat("en-AU", { style: "currency", currency }).format(n);
  const weekday = (d) => new Intl.DateTimeFormat("en-AU", { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const lines = briefing.members.map((m) => `${m.name}: ${m.hours}h${m.pay ? `, about ${money(m.pay)}` : ""}${m.unpriced ? " (some rates missing)" : ""}`);
  if (briefing.members.length > 1) lines.push(briefing.bothOff.length ? `All off: ${briefing.bothOff.map(weekday).join(", ")}` : "No day with everyone off");
  lines.push(`Shopping: ${briefing.shopping} open. Reminders due: ${briefing.reminders}.`);
  if (briefing.upcoming.length) lines.push(`Coming up: ${briefing.upcoming.map((r) => `${r.description} ${money(Number.isFinite(Number(r.amount)) ? Number(r.amount) : 0)}`).join(", ")}`);
  return lines.join("\n").slice(0, 600);
}
// --- end inlined briefing.mjs ---

// --- inlined from holidays.mjs (single-file Dashboard deploy; keep in sync) ---
// Copy of the AU-VIC dates in js/region.js (a test keeps the two the same).
const holidays = ["2026-01-01","2026-01-26","2026-03-09","2026-04-03","2026-04-04","2026-04-05","2026-04-06","2026-04-25","2026-06-08","2026-09-25","2026-11-03","2026-12-25","2026-12-26","2026-12-28","2027-01-01","2027-01-26","2027-03-08","2027-03-26","2027-03-27","2027-03-28","2027-03-29","2027-04-25","2027-06-14","2027-11-02","2027-12-25","2027-12-26","2027-12-27","2027-12-28","2028-01-01","2028-01-03","2028-01-26","2028-03-13","2028-04-14","2028-04-15","2028-04-16","2028-04-17","2028-04-25","2028-06-12","2028-11-07","2028-12-25","2028-12-26"];
// --- end inlined holidays.mjs ---

// --- inlined from endpoint.mjs (single-file Dashboard deploy; keep in sync) ---
// Push endpoints are stored from the browser, so treat them as untrusted:
// the worker must only ever POST to a real browser push service, never to an
// arbitrary URL a signed-in account planted in push_subscriptions.
// Keep in sync with supabase/functions/send-reminder-push/endpoint.mjs
// (Edge Functions deploy per-folder, so this file is duplicated on purpose).
const PUSH_HOSTS = [
  "fcm.googleapis.com", // Chrome / Edge / Brave / Android
  "updates.push.services.mozilla.com", // Firefox
  "push.services.mozilla.com",
];
const PUSH_HOST_SUFFIXES = [
  ".push.apple.com", // Safari / iOS
  ".notify.windows.com", // Edge / Windows WNS
  ".push.services.mozilla.com",
];

function isAllowedPushEndpoint(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 2048) return false;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.includes(host) || PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}
// --- end inlined endpoint.mjs ---

// Called hourly at the weekend by pg_cron. It sends only on Sunday from 6pm in BRIEFING_TIME_ZONE,
// and at most once a week to each person. Uses the same push keys as send-reminder-push.

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

function secretsMatch(expected: string, supplied: string): boolean {
  const a = new TextEncoder().encode(expected);
  const b = new TextEncoder().encode(supplied);
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return response({ error: "POST required" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT");
  const cronSecret = Deno.env.get("PUSH_CRON_SECRET");
  if (!url || !serviceKey || !publicKey || !privateKey || !subject || !cronSecret) {
    return response({ error: "One or more required server secrets are missing." }, 500);
  }
  if (!secretsMatch(cronSecret, req.headers.get("x-push-cron-secret") ?? "")) return response({ error: "Unauthorized" }, 401);

  let timeZone = Deno.env.get("BRIEFING_TIME_ZONE") || "Australia/Melbourne";
  let now;
  try {
    now = localNow(new Date(), timeZone);
  } catch {
    // A typo in the secret must not 500 every hourly run forever.
    console.error("Invalid BRIEFING_TIME_ZONE, falling back to Australia/Melbourne:", timeZone);
    timeZone = "Australia/Melbourne";
    now = localNow(new Date(), timeZone);
  }
  if (now.weekday !== "Sun" || now.hour < 18) return response({ skipped: "Not Sunday evening" });
  const tomorrow = new Date(`${now.date}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const weekStart = tomorrow.toISOString().slice(0, 10);
  const weekEndDate = new Date(tomorrow);
  weekEndDate.setUTCDate(weekEndDate.getUTCDate() + 7);
  const weekEnd = weekEndDate.toISOString().slice(0, 10);

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  // Page through results: PostgREST silently caps a plain select at 1000 rows.
  const fetchAll = async (table: string, columns: string) => {
    const all: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select(columns).range(from, from + 999);
      if (error) throw new Error(`${table}: ${error.message}`);
      all.push(...(data ?? []));
      if (!data || data.length < 1000) return all;
    }
  };
  let subscriptions, optOuts;
  try {
    subscriptions = await fetchAll("push_subscriptions", "id,user_id,household_id,endpoint,p256dh,auth");
    optOuts = await fetchAll("weekly_briefing_optouts", "user_id");
  } catch (readError) {
    console.error("Briefing read failed:", readError instanceof Error ? readError.message : String(readError));
    return response({ error: "Could not read subscriptions" }, 500);
  }
  const off = new Set((optOuts ?? []).map((row) => row.user_id));

  const totals = { sent: 0, failed: 0, expired: 0 };
  const households = new Map<string, any[]>();
  for (const s of subscriptions ?? []) {
    if (!off.has(s.user_id)) households.set(s.household_id, [...(households.get(s.household_id) ?? []), s]);
  }

  for (const [householdId, devices] of households) {
    try {
      const rows = async (table: string, columns: string) => {
        const result = await supabase.from(table).select(columns).eq("household_id", householdId).limit(1000);
        if (result.error) throw new Error(`${table}: ${result.error.message}`);
        return result.data as any[];
      };
      const members = await rows("household_members", "user_id,display_name");
      // Bound every query to the briefing week; an unbounded "future shifts"
      // select hits the 1000-row cap in arbitrary order and can drop this week.
      const shifts = await supabase.from("shifts").select("owner_id,shift_date,start_time,end_time,company,entry_type")
        .eq("household_id", householdId).gte("shift_date", weekStart).lt("shift_date", weekEnd)
        .order("shift_date").limit(1000);
      if (shifts.error) throw new Error(shifts.error.message);
      const settings = await supabase.from("app_settings").select("value").eq("household_id", householdId).eq("key", "pay_rates").maybeSingle();
      if (settings.error) throw new Error(settings.error.message);
      const recurring = await supabase.from("recurring_expenses").select("description,amount,next_due")
        .eq("household_id", householdId).gte("next_due", weekStart).lt("next_due", weekEnd).limit(1000);
      if (recurring.error) console.error("Briefing recurring-expenses read failed:", recurring.error.message);
      const shopping = await supabase.from("shopping_items").select("checked")
        .eq("household_id", householdId).eq("checked", false).limit(1000);
      if (shopping.error) throw new Error(shopping.error.message);
      // Two days of slack each side for the timezone (local Monday morning is
      // still Sunday in UTC); buildBriefing filters to the exact local dates.
      const reminderFrom = new Date(`${weekStart}T00:00:00Z`);
      reminderFrom.setUTCDate(reminderFrom.getUTCDate() - 2);
      const reminderTo = new Date(`${weekEnd}T00:00:00Z`);
      reminderTo.setUTCDate(reminderTo.getUTCDate() + 2);
      const reminders = await supabase.from("reminders").select("status,remind_at")
        .eq("household_id", householdId).eq("status", "pending")
        .gte("remind_at", reminderFrom.toISOString()).lt("remind_at", reminderTo.toISOString()).limit(1000);
      if (reminders.error) throw new Error(reminders.error.message);
      const text = briefingText(buildBriefing({
        members,
        shifts: shifts.data ?? [],
        shopping: shopping.data ?? [],
        reminders: reminders.data ?? [],
        recurring: recurring.data ?? [],
        rates: settings.data?.value ?? {},
      }, { weekStart, timeZone, holidays }));

      const users = new Set(devices!.map((d) => d.user_id));
      for (const userId of users) {
        if (!members.some((m) => m.user_id === userId)) continue;
        // The primary key makes sure each person gets one briefing per week.
        const claim = await supabase.from("weekly_briefing_log").insert({ user_id: userId, week_start: weekStart });
        if (claim.error) {
          // 23505 = already claimed/sent this week. Anything else is a real
          // failure worth logging; the next hourly run will retry.
          if (claim.error.code !== "23505") {
            console.error("Briefing claim failed:", claim.error.message);
            totals.failed++;
          }
          continue;
        }
        let delivered = 0;
        let sendFailures = 0;
        for (const device of devices!.filter((d) => d.user_id === userId)) {
          if (!isAllowedPushEndpoint(device.endpoint)) { sendFailures++; continue; }
          try {
            const result = await WebPush.send({
              subscription: { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
              payload: JSON.stringify({ title: "Your week ahead", body: text, tag: `briefing-${weekStart}`, url: "/?tab=home" }),
              vapid: { subject, publicKey, privateKey },
              ttl: 43200,
            });
            if (result.kind === "gone") {
              const { error: deleteError } = await supabase.from("push_subscriptions").delete().eq("id", device.id);
              if (deleteError) console.error("Briefing subscription cleanup failed:", deleteError.message);
              totals.expired++;
              delivered++;
            } else { totals.sent++; delivered++; }
          } catch (sendError) {
            console.error("Briefing push failed:", sendError instanceof Error ? sendError.message : String(sendError));
            totals.failed++;
            sendFailures++;
          }
        }
        // If every device failed, release the claim so the next hourly run
        // retries instead of the person silently missing this week's briefing.
        if (!delivered && sendFailures) {
          const { error: releaseError } = await supabase.from("weekly_briefing_log")
            .delete().eq("user_id", userId).eq("week_start", weekStart);
          if (releaseError) console.error("Briefing claim release failed:", releaseError.message);
        }
      }
    } catch (householdError) {
      console.error("Briefing failed for a household:", householdError instanceof Error ? householdError.message : String(householdError));
      totals.failed++;
    }
  }
  return response({ success: true, weekStart, ...totals });
});
