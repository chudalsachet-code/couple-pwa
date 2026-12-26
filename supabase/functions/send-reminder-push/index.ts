
import * as WebPush from "npm:@portable/web-push@0.2.0";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";

// --- inlined from retry.mjs (single-file Dashboard deploy; keep in sync) ---
// Retry delays after failed delivery attempts. The fifth attempt is terminal.
function retryDelaySeconds(attempts) {
  const delays = [30, 60, 120, 240];
  if (!Number.isInteger(attempts) || attempts < 1 || attempts >= 5) return null;
  return delays[attempts - 1];
}
// --- end inlined retry.mjs ---

// --- inlined from endpoint.mjs (single-file Dashboard deploy; keep in sync) ---
// Push endpoints are stored from the browser, so treat them as untrusted:
// the worker must only ever POST to a real browser push service, never to an
// arbitrary URL a signed-in account planted in push_subscriptions.
// Keep in sync with supabase/functions/weekly-briefing/endpoint.mjs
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

const corsHeaders = {
  // Cron / server-to-server only — do not allow browser origins
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info, x-push-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// CORS is intentionally limited to server-to-server cron requests.
// The OPTIONS request is handled inside Deno.serve below.

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function secretsMatch(expected: string, supplied: string): boolean {
  const a = new TextEncoder().encode(expected);
  const b = new TextEncoder().encode(supplied);

  let difference = a.length ^ b.length;

  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }

  return difference === 0;
}

// Mark a delivery finished so it is never reclaimed. Used for expired
// subscriptions and deleted messages: leaving the row "processing" would
// burn all five attempts and block reminder finalization forever.
async function finishDelivery(
  supabase: any,
  table: string,
  deliveryId: string,
  status: string,
  lastError: string,
) {
  const { error } = await supabase.from(table).update({
    status,
    locked_until: null,
    last_error: lastError,
    next_attempt_at: null,
    updated_at: new Date().toISOString(),
  }).eq("id", deliveryId);
  if (error) console.error("Could not finish delivery:", deliveryId, error.message);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return response({ error: "POST required" }, 405);
  }

  // Read all server secrets.
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT");
  const cronSecret = Deno.env.get("PUSH_CRON_SECRET");

  if (
    !url ||
    !serviceKey ||
    !publicKey ||
    !privateKey ||
    !subject ||
    !cronSecret
  ) {
    return response({
      error: "One or more required server secrets are missing.",
    }, 500);
  }

  // Authenticate the scheduled sender.
  const suppliedSecret =
    req.headers.get("x-push-cron-secret") ?? "";

  if (!secretsMatch(cronSecret, suppliedSecret)) {
    return response({ error: "Unauthorized" }, 401);
  }

  const supabase = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const vapid = {
    subject,
    publicKey,
    privateKey,
  };

  let jobs;

  try {
    const result = await supabase.rpc(
      "claim_due_reminder_pushes",
    );

    if (result.error) {
      console.error("Claim error:", result.error.message);

      return response({
        error: "Could not claim reminder deliveries",
      }, 500);
    }

    jobs = result.data ?? [];
  } catch (error) {
    console.error("Claim exception:", error);

    return response({
      error: "Could not retrieve reminder deliveries",
    }, 500);
  }

  const totals = {
    claimed: jobs.length,
    sent: 0,
    failed: 0,
    expired: 0,
    skipped: 0,
  };

  const affected = new Set<string>();

  for (const job of jobs) {
    affected.add(job.reminder_id);

    try {
      // Check reminder status again before sending.
      const { data: reminder, error: readError } =
        await supabase
          .from("reminders")
          .select("id,title,description,status,remind_at")
          .eq("id", job.reminder_id)
          .maybeSingle();

      // A transient read failure must retry, not permanently cancel.
      if (readError) throw readError;
      if (!reminder || reminder.status !== "pending") {
        await finishDelivery(supabase, "reminder_push_deliveries", job.delivery_id,
          "cancelled", "Reminder is no longer pending");
        totals.skipped++;
        continue;
      }
      if (!isAllowedPushEndpoint(job.endpoint)) {
        await finishDelivery(supabase, "reminder_push_deliveries", job.delivery_id,
          "cancelled", "Push endpoint is not a known push service");
        totals.skipped++;
        continue;
      }

      // Five attempts maximum.
      if (job.attempts > 5) {
        await supabase
          .from("reminder_push_deliveries")
          .update({
            status: "failed",
            locked_until: null,
            last_error: "Maximum attempts reached",
            next_attempt_at: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", job.delivery_id);

        totals.failed++;
        continue;
      }

      // Push services reject oversized payloads; truncate instead of
      // failing (and retrying) a long reminder five times.
      const payload = JSON.stringify({
        title: String(reminder.title || "Reminder").slice(0, 120),
        body: String(reminder.description || "You have a reminder.").slice(0, 500),
        reminderId: reminder.id,
        remindAt: reminder.remind_at,
        url: "/?tab=reminders",
      });

      const result = await WebPush.send({
        subscription: {
          endpoint: job.endpoint,
          keys: {
            p256dh: job.p256dh,
            auth: job.auth,
          },
        },
        payload,
        vapid,
        ttl: 86400,
        urgency: "high",
      });

      if (result.kind === "gone") {
        // Remove expired device subscriptions and finish this delivery,
        // otherwise it stays "processing" and is reclaimed until attempts run out.
        await finishDelivery(supabase, "reminder_push_deliveries", job.delivery_id,
          "cancelled", "Push subscription expired");
        const { error: deleteError } = await supabase
          .from("push_subscriptions")
          .delete()
          .eq("id", job.subscription_id);

        if (deleteError) throw deleteError;

        totals.expired++;
        continue;
      }

      // Record successful acceptance by the push service.
      const { error: sentError } = await supabase
        .from("reminder_push_deliveries")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          locked_until: null,
          last_error: null,
          next_attempt_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.delivery_id);

      if (sentError) throw sentError;

      totals.sent++;

    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);

      console.error(
        "Push delivery failed:",
        job.delivery_id,
        message,
      );

      await supabase
        .from("reminder_push_deliveries")
        .update({
          status: "failed",
          locked_until: null,
          last_error: message.slice(0, 1000),
          next_attempt_at: job.attempts < 5
            ? new Date(Date.now() + (retryDelaySeconds(job.attempts) ?? 0) * 1000).toISOString()
            : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.delivery_id);

      totals.failed++;
    }
  }

  // Mark reminders complete only when all remaining delivery
  // records have been successfully sent.
  for (const reminderId of affected) {
    try {
      const { data: deliveries, error } = await supabase
        .from("reminder_push_deliveries")
        .select("status,attempts")
        .eq("reminder_id", reminderId);

      if (error) throw error;

      // Done when nothing can still be delivered: sent/cancelled rows and
      // failures that have used all five attempts are terminal. (Previously
      // any cancelled/expired device blocked push_sent_at forever.)
      const stillDeliverable = (deliveries ?? []).some((d: { status: string; attempts: number }) =>
        d.status === "pending" || d.status === "processing" ||
        (d.status === "failed" && d.attempts < 5));
      if (!stillDeliverable && (deliveries ?? []).length > 0) {
        await supabase
          .from("reminders")
          .update({
            push_sent_at: new Date().toISOString(),
          })
          .eq("id", reminderId)
          .is("push_sent_at", null);
      }
    } catch (error) {
      console.error(
        "Could not finalize reminder:",
        reminderId,
        error,
      );
    }
  }

  // Deliver household chat notifications using the same VAPID subscriptions and
  // the existing one-minute push worker schedule. The sender is excluded by SQL.
  const chatClaim = await supabase.rpc("claim_due_household_chat_pushes");
  const chatJobs = chatClaim.data ?? [];
  const chatTotals = { claimed: chatJobs.length, sent: 0, failed: 0, expired: 0, skipped: 0 };

  if (chatClaim.error) {
    console.error("Household chat push claim failed:", chatClaim.error.message);
  } else {
    for (const job of chatJobs) {
      try {
        const { data: chatMessage, error: chatMessageError } = await supabase
          .from("household_chat_messages")
          .select("household_id")
          .eq("id", job.message_id)
          .maybeSingle();
        if (chatMessageError) throw chatMessageError;
        if (!chatMessage?.household_id) {
          // Message already deleted (two-day retention): retrying cannot help.
          await finishDelivery(supabase, "household_chat_push_deliveries", job.delivery_id,
            "cancelled", "Chat message no longer exists");
          chatTotals.skipped++;
          continue;
        }
        if (!isAllowedPushEndpoint(job.endpoint)) {
          await finishDelivery(supabase, "household_chat_push_deliveries", job.delivery_id,
            "cancelled", "Push endpoint is not a known push service");
          chatTotals.skipped++;
          continue;
        }
        const payload = JSON.stringify({
          title: `New message from ${String(job.sender_name || "your household").slice(0, 60)}`,
          body: "Open Our Roster to read the message.",
          tag: `household-chat-${job.message_id}`,
          // Deep-link metadata is repeated in the URL for cold-start PWA launches.
          url: `/?tab=ai&chat=household&target=household&messageId=${encodeURIComponent(job.message_id)}&threadId=${encodeURIComponent(chatMessage.household_id)}`,
          targetTab: "household",
          threadId: chatMessage.household_id,
          messageId: job.message_id,
          notificationType: "household_chat",
        });

        const result = await WebPush.send({
          subscription: {
            endpoint: job.endpoint,
            keys: { p256dh: job.p256dh, auth: job.auth },
          },
          payload,
          vapid,
          ttl: 86400,
          urgency: "high",
        });

        if (result.kind === "gone") {
          await finishDelivery(supabase, "household_chat_push_deliveries", job.delivery_id,
            "cancelled", "Push subscription expired");
          const { error: deleteError } = await supabase
            .from("push_subscriptions")
            .delete()
            .eq("id", job.subscription_id);
          if (deleteError) throw deleteError;
          chatTotals.expired++;
          continue;
        }

        const { error: sentError } = await supabase
          .from("household_chat_push_deliveries")
          .update({
            status: "sent",
            sent_at: new Date().toISOString(),
            locked_until: null,
            last_error: null,
            next_attempt_at: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", job.delivery_id);

        if (sentError) throw sentError;
        chatTotals.sent++;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error("Household chat push delivery failed:", job.delivery_id, message);
        await supabase
          .from("household_chat_push_deliveries")
          .update({
            status: "failed",
            locked_until: null,
            last_error: message.slice(0, 1000),
            next_attempt_at: job.attempts < 5
              ? new Date(Date.now() + (retryDelaySeconds(job.attempts) ?? 0) * 1000).toISOString()
              : null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", job.delivery_id);
        chatTotals.failed++;
      }
    }
  }

  return response({
    success: true,
    ...totals,
    householdChat: chatTotals,
  });
});
