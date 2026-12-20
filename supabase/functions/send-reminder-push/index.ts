import webpush from "web-push";
import { createClient } from "supabase";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT");

  if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return json({ error: "Missing required server secrets. Check Supabase Edge Function secrets." }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  } catch (error) {
    return json({ error: `Invalid VAPID configuration: ${String(error)}` }, 500);
  }

  const { data: jobs, error: claimError } = await supabase.rpc("claim_due_reminder_pushes");
  if (claimError) return json({ error: "Could not claim due reminders", details: claimError.message }, 500);

  let sent = 0;
  let failed = 0;
  let expired = 0;
  const affectedReminderIds = new Set<string>();

  for (const job of (jobs ?? [])) {
    affectedReminderIds.add(job.reminder_id);
    const payload = JSON.stringify({
      title: job.title,
      body: job.description || "You have a reminder.",
      tag: `reminder-${job.reminder_id}`,
      url: "/?tab=reminders",
      reminderId: job.reminder_id,
    });

    try {
      await webpush.sendNotification({
        endpoint: job.endpoint,
        keys: { p256dh: job.p256dh, auth: job.auth },
      }, payload, { TTL: 60 * 60 * 24, urgency: "high", contentEncoding: "aes128gcm" });

      const { error: updateError } = await supabase
        .from("reminder_push_deliveries")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          locked_until: null,
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.delivery_id);

      if (updateError) throw updateError;
      sent++;
    } catch (error) {
      const statusCode = Number((error as { statusCode?: number })?.statusCode || 0);
      const message = String((error as Error)?.message || error).slice(0, 1000);

      if (statusCode === 404 || statusCode === 410) {
        await supabase.from("push_subscriptions").delete().eq("id", job.subscription_id);
        expired++;
      } else {
        await supabase.from("reminder_push_deliveries").update({
          status: "failed",
          locked_until: null,
          last_error: message,
          updated_at: new Date().toISOString(),
        }).eq("id", job.delivery_id);
        failed++;
      }
    }
  }

  // Mark a reminder's push stage complete only when every currently-created
  // device delivery is sent. Failed deliveries remain eligible for retry.
  for (const reminderId of affectedReminderIds) {
    const { count, error } = await supabase
      .from("reminder_push_deliveries")
      .select("id", { count: "exact", head: true })
      .eq("reminder_id", reminderId)
      .neq("status", "sent");

    if (!error && count === 0) {
      await supabase.from("reminders")
        .update({ push_sent_at: new Date().toISOString() })
        .eq("id", reminderId)
        .is("push_sent_at", null);
    }
  }

  return json({ claimed: jobs?.length ?? 0, sent, failed, expiredSubscriptionsRemoved: expired });
});
