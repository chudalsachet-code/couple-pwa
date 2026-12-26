import * as WebPush from "npm:@portable/web-push@0.2.0";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import { briefingText, buildBriefing, localNow } from "./briefing.mjs";
import holidays from "./holidays.mjs";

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

  const timeZone = Deno.env.get("BRIEFING_TIME_ZONE") || "Australia/Melbourne";
  const now = localNow(new Date(), timeZone);
  if (now.weekday !== "Sun" || now.hour < 18) return response({ skipped: "Not Sunday evening" });
  const tomorrow = new Date(`${now.date}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const weekStart = tomorrow.toISOString().slice(0, 10);

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  // Paginate: an unpaginated select silently stops at the default row cap.
  const readAll = async (table: string, columns: string) => {
    const all: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select(columns).order("id", { ascending: true }).range(from, from + 999);
      if (error) throw new Error(`${table}: ${error.message}`);
      all.push(...(data ?? []));
      if (!data || data.length < 1000) return all;
    }
  };
  let subscriptions: any[];
  let optOuts: any[];
  try {
    subscriptions = await readAll("push_subscriptions", "id,user_id,household_id,endpoint,p256dh,auth");
    // weekly_briefing_optouts is keyed by user_id and may have no id column.
    const { data, error } = await supabase.from("weekly_briefing_optouts").select("user_id").limit(10000);
    if (error) throw new Error(error.message);
    optOuts = data ?? [];
  } catch (readError) {
    console.error("Briefing read failed:", readError instanceof Error ? readError.message : String(readError));
    return response({ error: "Could not read subscriptions" }, 500);
  }
  const off = new Set((optOuts ?? []).map((row) => row.user_id));

  const totals = { sent: 0, failed: 0, expired: 0 };
  const households = new Map<string, typeof subscriptions>();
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
      const weekEndDate = new Date(`${weekStart}T12:00:00Z`);
      weekEndDate.setUTCDate(weekEndDate.getUTCDate() + 6);
      const weekEnd = weekEndDate.toISOString().slice(0, 10);
      const shifts = await supabase.from("shifts").select("owner_id,shift_date,start_time,end_time,company,entry_type")
        .eq("household_id", householdId).gte("shift_date", weekStart).lte("shift_date", weekEnd)
        .order("shift_date", { ascending: true }).limit(1000);
      if (shifts.error) throw new Error(shifts.error.message);
      const settings = await supabase.from("app_settings").select("value").eq("household_id", householdId).eq("key", "pay_rates").maybeSingle();
      // Monthly expenses are optional: the table may not exist yet.
      const recurring = await supabase.from("recurring_expenses").select("description,amount,next_due").eq("household_id", householdId);
      const text = briefingText(buildBriefing({
        members,
        shifts: shifts.data ?? [],
        shopping: await rows("shopping_items", "checked"),
        reminders: await rows("reminders", "status,remind_at"),
        recurring: recurring.data ?? [],
        rates: settings.data?.value ?? {},
      }, { weekStart, timeZone, holidays }));

      const users = new Set(devices!.map((d) => d.user_id));
      for (const userId of users) {
        if (!members.some((m) => m.user_id === userId)) continue;
        // The primary key makes sure each person gets one briefing per week.
        // A duplicate means it was already sent; any other error is a real
        // failure and must not be mistaken for "already sent".
        const claim = await supabase.from("weekly_briefing_log").insert({ user_id: userId, week_start: weekStart });
        if (claim.error) {
          if (claim.error.code !== "23505") {
            console.error("Briefing claim failed:", claim.error.message);
            totals.failed++;
          }
          continue;
        }
        let sentToUser = 0;
        for (const device of devices!.filter((d) => d.user_id === userId)) {
          try {
            const result = await WebPush.send({
              subscription: { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
              payload: JSON.stringify({ title: "Your week ahead", body: text, tag: `briefing-${weekStart}`, url: "/?tab=home" }),
              vapid: { subject, publicKey, privateKey },
              ttl: 43200,
            });
            if (result.kind === "gone") {
              await supabase.from("push_subscriptions").delete().eq("id", device.id);
              totals.expired++;
            } else { totals.sent++; sentToUser++; }
          } catch (sendError) {
            console.error("Briefing push failed:", sendError instanceof Error ? sendError.message : String(sendError));
            totals.failed++;
          }
        }
        if (sentToUser === 0) {
          // Nothing reached this person: release the claim so the next hourly
          // run can retry instead of silently skipping them for the week.
          const release = await supabase.from("weekly_briefing_log").delete()
            .eq("user_id", userId).eq("week_start", weekStart);
          if (release.error) console.error("Briefing claim release failed:", release.error.message);
        }
      }
    } catch (householdError) {
      console.error("Briefing failed for a household:", householdError instanceof Error ? householdError.message : String(householdError));
      totals.failed++;
    }
  }
  return response({ success: true, weekStart, ...totals });
});
