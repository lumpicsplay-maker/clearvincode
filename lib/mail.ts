import nodemailer from "nodemailer";
import { paymentMode, siteUrl } from "./config.ts";
import { run } from "./db.ts";
import { t } from "./i18n.ts";
import type { Order } from "./orders.ts";
import { orderToken } from "./security.ts";

export const mailConfigured = () => Boolean(process.env.SMTP_URL && process.env.MAIL_FROM);
export const orderLink = (id: string) => `${siteUrl()}/api/order/open?t=${orderToken(id)}`;

async function send(orderId: string, kind: string, to: string, subject: string, text: string) {
  let status = "not_configured", error = "";
  if (mailConfigured()) {
    try {
      await nodemailer.createTransport(process.env.SMTP_URL!, { from: process.env.MAIL_FROM }).sendMail({ to, subject, text });
      status = "sent";
    } catch (e) {
      status = "failed";
      error = String((e as Error).message).slice(0, 300);
    }
  }
  run("INSERT INTO emails (order_id, kind, status, error, created_at) VALUES (?,?,?,?,?)", orderId, kind, status, error, Date.now());
}

/** Never throws: a mail outage must not undo or block an order update. */
export async function notify(o: Order, kind: string, note = "") {
  const m = t(o.locale).mail, [subject, body] = m[kind] as [string, string];
  const text = [body, note && `“${note}”`, `${m.open}: ${orderLink(o.id)}`, m.keep, `${o.ref}\nClearVINCode`].filter(Boolean).join("\n\n");
  await send(o.id, kind, o.email, `${paymentMode() === "test" ? "[TEST] " : ""}${subject} (${o.ref})`, text);
}
export async function notifyTeam(o: Order, what: string) {
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (to) await send(o.id, "team", to, `${o.ref}: ${what}`, `${what}\n\n${siteUrl()}/admin/orders/${o.id}`);
}
