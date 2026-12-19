import { db, schema } from "@/lib/db";
import { emailConfig, isEmailConfigured } from "@/lib/env";

type MailInput = { to: string; subject: string; body: string; html?: string };

/**
 * Email delivery. Uses Resend when RESEND_API_KEY is configured; otherwise the
 * message is persisted to `outbox_emails` (and the console in development) so
 * password-reset flows remain testable without an SMTP provider.
 */
export async function sendTransactionalEmail(input: MailInput): Promise<{ delivered: boolean; provider: string }> {
  const config = emailConfig();

  if (isEmailConfigured() && config.resendApiKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.from,
        to: [input.to],
        subject: input.subject,
        text: input.body,
        html: input.html,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("[mailer] resend failed", res.status, detail);
    } else {
      await recordOutbox(input, "resend");
      return { delivered: true, provider: "resend" };
    }
  }

  await recordOutbox(input, "outbox");
  if (process.env.NODE_ENV !== "production") {
    console.info(`[mailer:outbox] to=${input.to} subject="${input.subject}"\n${input.body}`);
  }
  return { delivered: false, provider: "outbox" };
}

async function recordOutbox(input: MailInput, provider: string) {
  try {
    await db.insert(schema.outboxEmails).values({
      recipient: input.to,
      subject: input.subject,
      body: input.html ?? input.body,
      provider,
    });
  } catch (error) {
    console.error("[mailer] failed to persist outbox email", error);
  }
}
