
import * as WebPush from "npm:@portable/web-push@0.2.0";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";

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

      if (
        readError ||
        !reminder ||
        reminder.status !== "pending"
      ) {
        await supabase
          .from("reminder_push_deliveries")
          .update({
            status: "cancelled",
            locked_until: null,
            last_error: "Reminder is no longer pending",
            updated_at: new Date().toISOString(),
          })
          .eq("id", job.delivery_id);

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
            updated_at: new Date().toISOString(),
          })
          .eq("id", job.delivery_id);

        totals.failed++;
        continue;
      }

      const payload = JSON.stringify({
        title: reminder.title,
        body: reminder.description || "You have a reminder.",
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
        // Remove expired device subscriptions.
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
          updated_at: new Date().toISOString(),
          // Exponential backoff (the claim RPC also stamps this, so retries
          // stay spaced out even if this update is lost).
          next_attempt_at: new Date(Date.now() + Math.min(2 ** Math.max(1, job.attempts || 1), 30) * 60000).toISOString(),
        })
        .eq("id", job.delivery_id);

      totals.failed++;
    }
  }

  // Mark reminders complete only when all remaining delivery
  // records have been successfully sent.
  for (const reminderId of affected) {
    try {
      const { data: remaining, error } = await supabase
        .from("reminder_push_deliveries")
        .select("id")
        .eq("reminder_id", reminderId)
        .neq("status", "sent")
        .limit(1);

      if (error) throw error;

      if (!remaining || remaining.length === 0) {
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
  const chatTotals = { claimed: chatJobs.length, sent: 0, failed: 0, expired: 0 };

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
        if (chatMessageError || !chatMessage?.household_id) {
          throw chatMessageError || new Error("Could not resolve household for chat notification.");
        }
        const payload = JSON.stringify({
          title: `New message from ${job.sender_name || "your household"}`,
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
            updated_at: new Date().toISOString(),
            next_attempt_at: new Date(Date.now() + Math.min(2 ** Math.max(1, job.attempts || 1), 30) * 60000).toISOString(),
          })
          .eq("id", job.delivery_id);
        chatTotals.failed++;
      }
    }
  }

  // Report partial failure honestly so cron monitoring does not stay green
  // while chat (or reminder) deliveries are failing.
  const partial = Boolean(chatClaim.error) || totals.failed > 0 || chatTotals.failed > 0;
  return response({
    success: !partial,
    partial,
    ...(chatClaim.error ? { chatClaimError: chatClaim.error.message } : {}),
    ...totals,
    householdChat: chatTotals,
  }, chatClaim.error ? 500 : partial ? 207 : 200);
});
