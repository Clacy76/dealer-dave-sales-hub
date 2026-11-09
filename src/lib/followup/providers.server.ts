/**
 * Outbound provider adapter. Nothing is sent unless BOTH the provider credentials exist AND
 * FOLLOWUP_LIVE_SEND === "true" (an explicit owner-approved switch). Otherwise touches stay "held".
 */
import { FOLLOWUP_DISPATCH_ENABLED } from "../release-gates";
export type SendResult = { ok: true; id: string } | { ok: false; error: string; retryable: boolean };
export type Provider = { channel: "sms" | "email"; name: string; send: (to: string, body: string, subject?: string) => Promise<SendResult> };

const live = () => FOLLOWUP_DISPATCH_ENABLED && process.env["FOLLOWUP_LIVE_SEND"] === "true";

export function providerStatus() {
  const sms = !!(process.env["TWILIO_ACCOUNT_SID"] && process.env["TWILIO_AUTH_TOKEN"] && process.env["TWILIO_FROM_NUMBER"]);
  const email = !!(process.env["RESEND_API_KEY"] && process.env["FOLLOWUP_FROM_EMAIL"]);
  return { sms, email, liveSend: live() };
}

export function getProvider(channel: "sms" | "email"): Provider | null {
  const s = providerStatus();
  if (!s.liveSend) return null;
  if (channel === "sms" && s.sms) return {
    channel, name: "Twilio",
    async send(to, body) {
      const sid = process.env["TWILIO_ACCOUNT_SID"]!;
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: { Authorization: "Basic " + btoa(`${sid}:${process.env["TWILIO_AUTH_TOKEN"]}`), "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ To: to, From: process.env["TWILIO_FROM_NUMBER"]!, Body: body }),
      });
      const j = (await r.json().catch(() => ({}))) as { sid?: string; message?: string };
      return r.ok && j.sid ? { ok: true, id: j.sid } : { ok: false, error: j.message ?? `HTTP ${r.status}`, retryable: r.status >= 500 || r.status === 429 };
    },
  };
  if (channel === "email" && s.email) return {
    channel, name: "Resend",
    async send(to, body, subject) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env["RESEND_API_KEY"]}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env["FOLLOWUP_FROM_EMAIL"], to, subject: subject || "Following up", text: body }),
      });
      const j = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
      return r.ok && j.id ? { ok: true, id: j.id } : { ok: false, error: j.message ?? `HTTP ${r.status}`, retryable: r.status >= 500 || r.status === 429 };
    },
  };
  return null;
}
