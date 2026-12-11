import "server-only"

/**
 * Sends email through Resend's REST API (https://resend.com/docs/api-reference/emails/send-email).
 *
 * Needs RESEND_API_KEY and EMAIL_FROM (e.g. "Formly <hello@yourdomain.com>",
 * a domain verified in Resend). Without a key, the email is printed to the
 * server console instead, so development works offline.
 */
export async function sendEmail({
  to,
  subject,
  text,
  html,
}: {
  to: string
  subject: string
  text: string
  html: string
}) {
  const key = process.env.RESEND_API_KEY
  if (!key) {
    console.info(`[email] RESEND_API_KEY not set. To: ${to}\nSubject: ${subject}\n${text}`)
    return
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      // Resend's test sender only delivers to your own Resend account email.
      from: process.env.EMAIL_FROM ?? "Formly <onboarding@resend.dev>",
      to,
      subject,
      text,
      html,
    }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    // Log and throw: better-auth reports the failure without revealing it to the visitor.
    console.error(`[email] Resend failed (${res.status}): ${detail}`)
    throw new Error("Email could not be sent")
  }
}

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

/** The password reset email. */
export function resetPasswordEmail(name: string, url: string) {
  const greeting = name ? `Hi ${name},` : "Hi,"
  return {
    subject: "Reset your Formly password",
    text: `${greeting}\n\nUse this link to choose a new password. It works for 1 hour and only once:\n${url}\n\nIf you didn't ask for this, you can ignore this email; your password stays the same.\n\nFormly`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:22px;color:#171717;max-width:480px">
  <p>${escape(greeting)}</p>
  <p>Use this link to choose a new password. It works for 1 hour and only once.</p>
  <p><a href="${escape(url)}" style="display:inline-block;background:#171717;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Choose a new password</a></p>
  <p style="color:#737373;font-size:13px">If you didn't ask for this, you can ignore this email; your password stays the same.</p>
</div>`,
  }
}
