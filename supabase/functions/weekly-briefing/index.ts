import * as WebPush from "npm:@portable/web-push@0.2.0";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import { briefingText, buildBriefing, localNow } from "./briefing.mjs";
import holidays from "./holidays.mjs";
import { isAllowedPushEndpoint } from "./endpoint.mjs";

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
