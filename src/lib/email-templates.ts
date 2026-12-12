export interface Rendered { subject: string; html: string; text: string }

export function esc(s: string | number | null | undefined): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function layout(title: string, bodyHtml: string, siteUrl: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;background:#FAFAF7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#0B0B0F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAFAF7;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E6E4DE;border-radius:14px">
<tr><td style="padding:24px 28px 0;font-family:ui-monospace,Menlo,monospace;font-size:14px;color:#57534E">the <b style="color:#0B0B0F;border-bottom:2px solid #F59E0B">basics</b> of programming</td></tr>
<tr><td style="padding:20px 28px 28px;font-size:16px;line-height:1.6">${bodyHtml}</td></tr>
</table>
<p style="font-size:12px;color:#6F6A64;margin:16px 0 0">The Basics of Programming · <a href="${esc(siteUrl)}" style="color:#B45309">${esc(siteUrl.replace(/^https?:\/\//, ""))}</a></p>
</td></tr></table></body></html>`;
}

const rows = (pairs: [string, string | number | null | undefined][]) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px">${pairs
    .map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#6F6A64;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0;white-space:pre-wrap">${esc(v ?? "—")}</td></tr>`)
    .join("")}</table>`;
const textRows = (pairs: [string, string | number | null | undefined][]) => pairs.map(([k, v]) => `${k}: ${v ?? "—"}`).join("\n");

export function contactAdminAlert(m: { name: string; email: string; subject: string; message: string; id: number }, siteUrl: string): Rendered {
  const pairs: [string, string][] = [["From", `${m.name} <${m.email}>`], ["Subject", m.subject], ["Message", m.message]];
  return {
    subject: `New message: ${m.subject} from ${m.name}`,
    html: layout("New message", `<p style="margin:0 0 16px"><b>New contact message</b> (#${m.id})</p>${rows(pairs)}<p style="margin:20px 0 0"><a href="${esc(siteUrl)}/admin/messages" style="color:#B45309">Open in admin →</a></p>`, siteUrl),
    text: `New contact message (#${m.id})\n\n${textRows(pairs)}\n\n${siteUrl}/admin/messages`,
  };
}

export function contactAutoReply(name: string, siteUrl: string): Rendered {
  const first = name.split(/\s+/)[0] || name;
  return {
    subject: "Got your message: The Basics of Programming",
    html: layout("Got your message", `<p style="margin:0 0 12px">Hi ${esc(first)},</p><p style="margin:0 0 12px">Thanks for writing in. Your message reached me, and I usually reply within a day or two.</p><p style="margin:0 0 12px">While you wait, the explainers are free: <a href="${esc(siteUrl)}/learn" style="color:#B45309">${esc(siteUrl.replace(/^https?:\/\//, ""))}/learn</a></p><p style="margin:0">Somansh<br><span style="color:#6F6A64">The Basics of Programming</span></p>`, siteUrl),
    text: `Hi ${first},\n\nThanks for writing in. Your message reached me, and I usually reply within a day or two.\n\nWhile you wait, the explainers are free: ${siteUrl}/learn\n\nSomansh\nThe Basics of Programming`,
  };
}

export interface MentorshipAlertData {
  id: number; serviceTitle: string; tierLabel: string; amountLabel: string; name: string; email: string; country: string;
  timezone: string; preferredSlots: string; goal: string; freeSeatReason?: string;
}

export function isInternational(country: string): boolean {
  return !/^(india|in|bharat)$/i.test(country.trim());
}

export function mentorshipAdminAlert(d: MentorshipAlertData, siteUrl: string): Rendered {
  const intl = isInternational(d.country);
  const pairs: [string, string | undefined][] = [
    ["Service", d.serviceTitle], ["Pricing", `${d.tierLabel} · ${d.amountLabel}`], ["Name", d.name], ["Email", d.email],
    ["Country", d.country + (intl ? " (INTERNATIONAL)" : "")], ["Timezone", d.timezone], ["Preferred times", d.preferredSlots],
    ["Goal", d.goal], ...(d.freeSeatReason ? ([["Free-seat reason", d.freeSeatReason]] as [string, string][]) : []),
  ];
  return {
    subject: `${intl ? "[INTERNATIONAL] " : ""}Mentorship request: ${d.serviceTitle} from ${d.name}`,
    html: layout("Mentorship request", `<p style="margin:0 0 16px"><b>New mentorship request</b> (#${d.id})${intl ? ' <span style="background:#FEF3C7;color:#92400E;padding:2px 6px;border-radius:4px;font-size:12px">INTERNATIONAL</span>' : ""}</p>${rows(pairs)}<p style="margin:20px 0 0">Reply with a time and payment details within 24 hours. <a href="${esc(siteUrl)}/admin/messages" style="color:#B45309">Open in admin →</a></p>`, siteUrl),
    text: `New mentorship request (#${d.id})${intl ? " INTERNATIONAL" : ""}\n\n${textRows(pairs)}\n\n${siteUrl}/admin/messages`,
  };
}

export function mentorshipAutoReply(d: { name: string; serviceTitle: string; tierLabel: string; amountLabel: string }, siteUrl: string): Rendered {
  const first = d.name.split(/\s+/)[0] || d.name;
  const body = `I've got your request for <b>${esc(d.serviceTitle)}</b> (${esc(d.tierLabel)}, ${esc(d.amountLabel)}). I'll reply within 24 hours with a time and payment details.`;
  return {
    subject: `Request received: ${d.serviceTitle}`,
    html: layout("Request received", `<p style="margin:0 0 12px">Hi ${esc(first)},</p><p style="margin:0 0 12px">${body}</p><p style="margin:0 0 12px">If anything changes before then, just reply to this email.</p><p style="margin:0">Somansh<br><span style="color:#6F6A64">The Basics of Programming</span></p>`, siteUrl),
    text: `Hi ${first},\n\nI've got your request for ${d.serviceTitle} (${d.tierLabel}, ${d.amountLabel}). I'll reply within 24 hours with a time and payment details.\n\nIf anything changes before then, just reply to this email.\n\nSomansh\nThe Basics of Programming`,
  };
}

export function reviewAdminAlert(r: { id: number; fullName: string; collegeOrCompany: string; rating: number; story: string; topics: string[] }, siteUrl: string): Rendered {
  const pairs: [string, string | number][] = [["Name", r.fullName], ["College/company", r.collegeOrCompany], ["Rating", `${r.rating}/5`], ["Topics", r.topics.join(", ")], ["Story", r.story]];
  return {
    subject: `New review pending: ${r.fullName} (${r.rating}★)`,
    html: layout("New review", `<p style="margin:0 0 16px"><b>New review waiting for moderation</b> (#${r.id})</p>${rows(pairs)}<p style="margin:20px 0 0"><a href="${esc(siteUrl)}/admin/reviews" style="color:#B45309">Moderate in admin →</a></p>`, siteUrl),
    text: `New review waiting for moderation (#${r.id})\n\n${textRows(pairs)}\n\n${siteUrl}/admin/reviews`,
  };
}

// ---------------------------------------------------------------- Bookings (§6.5, §0d.5, §0d.10)
export interface BookingEmailData {
  ref: string; serviceTitle: string; tier: string; tierLabel: string; amountInr: number; name: string; email: string;
  phone?: string | null; country: string; timezone?: string | null; preferredSlots?: string | null; notes?: string | null;
  freeSeatReason?: string | null; paymentMethod: string; status: string; scheduledFor?: string | null;
}
const firstName = (n: string) => n.split(/\s+/)[0] || n;
const money = (n: number) => (n === 0 ? "₹0" : "₹" + n.toLocaleString("en-IN"));
const sign = `<p style="margin:16px 0 0">Somansh<br><span style="color:#6F6A64">The Basics of Programming</span></p>`;
const signText = "\n\nSomansh\nThe Basics of Programming";
const para = (s: string) => `<p style="margin:0 0 12px">${s}</p>`;
const button = (href: string, label: string) =>
  `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#F59E0B;color:#0B0B0F;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:999px">${esc(label)}</a></p>`;

function nextStepsText(b: BookingEmailData): string {
  if (b.tier === "free_demo") return "I'll email you within 24 hours to confirm a time for your free 30-minute demo. There's nothing to pay.";
  if (b.tier === "free_seat") return "I'll read your note and reply within 24 hours. If the free seat is approved, I'll confirm a time with you.";
  if (b.paymentMethod === "bank_transfer") return "UPI only works with Indian bank apps, so I'll email you bank-transfer details within 24 hours. Pay when they arrive, then add the transfer reference on your booking page.";
  return "Pay with any UPI app using the QR code on your booking page, then enter the 12-digit UTR from the payment receipt. I'll confirm your time within 24 hours.";
}

export function bookingReceived(b: BookingEmailData, siteUrl: string): Rendered {
  const page = `${siteUrl}/mentorship/${b.paymentMethod === "none" ? "done" : "pay"}/${b.ref}`;
  const pairs: [string, string][] = [["Reference", b.ref], ["Service", b.serviceTitle], ["Option", b.tierLabel], ["Amount", b.tier === "free_demo" ? "Free" : money(b.amountInr)]];
  const subject = b.tier === "free_demo" ? `Free demo request received (${b.ref})` : `Booking received: ${b.serviceTitle} (${b.ref})`;
  return {
    subject,
    html: layout("Booking received", `${para(`Hi ${esc(firstName(b.name))},`)}${para("Thanks for booking. Here are your details:")}${rows(pairs)}<p style="margin:16px 0 12px"><b>What happens next:</b> ${esc(nextStepsText(b))}</p>${button(page, "View your booking")}${para("Questions? Just reply to this email.")}${sign}`, siteUrl),
    text: `Hi ${firstName(b.name)},\n\nThanks for booking. Here are your details:\n\n${textRows(pairs)}\n\nWhat happens next: ${nextStepsText(b)}\n\nYour booking: ${page}\n\nQuestions? Just reply to this email.${signText}`,
  };
}

export function bookingAdminAlert(b: BookingEmailData, siteUrl: string, headline = "New booking"): Rendered {
  const intl = b.paymentMethod === "bank_transfer";
  const pairs: [string, string | null | undefined][] = [
    ["Reference", b.ref], ["Service", b.serviceTitle], ["Option", `${b.tierLabel} · ${money(b.amountInr)}`], ["Status", b.status],
    ["Name", b.name], ["Email", b.email], ["Phone", b.phone], ["Country", b.country + (intl ? " (INTERNATIONAL: bank transfer)" : "")],
    ["Timezone", b.timezone], ["Preferred times", b.preferredSlots], ["Goal", b.notes],
    ...(b.freeSeatReason ? ([["Free-seat reason", b.freeSeatReason]] as [string, string][]) : []),
  ];
  const tag = b.tier === "free_demo" ? "[FREE DEMO] " : intl ? "[INTERNATIONAL] " : b.tier === "free_seat" ? "[FREE SEAT] " : "";
  const link = `${siteUrl}/admin/bookings/${b.ref}`;
  return {
    subject: `${tag}${headline}: ${b.serviceTitle} from ${b.name} (${b.ref})`,
    html: layout(headline, `<p style="margin:0 0 16px"><b>${esc(headline)}</b> ${tag ? `<span style="background:#FEF3C7;color:#92400E;padding:2px 6px;border-radius:4px;font-size:12px">${esc(tag.replace(/[[\]]/g, "").trim())}</span>` : ""}</p>${rows(pairs)}<p style="margin:20px 0 0"><a href="${esc(link)}" style="color:#B45309">Open in admin →</a></p>`, siteUrl),
    text: `${headline} ${tag}\n\n${textRows(pairs)}\n\n${link}`,
  };
}

export function bookingConfirmed(b: BookingEmailData, siteUrl: string): Rendered {
  const when = b.scheduledFor ? `<b>${esc(b.scheduledFor)}</b>` : "the time we agreed";
  const whenText = b.scheduledFor ?? "the time we agreed";
  const lead = b.tier === "free_demo" ? "Your free 30-minute demo is confirmed." : b.tier === "free_seat" ? "Your free seat is approved and your session is confirmed." : "Your payment is verified and your session is confirmed.";
  const steps = "I'll email the Google Meet or Zoom link before the session. Keep your question or code handy, and a laptop with a stable connection is all you need. Need to reschedule? Reply to this email before the session; the first reschedule is free.";
  return {
    subject: `Confirmed: ${b.serviceTitle} (${b.ref})`,
    html: layout("Confirmed", `${para(`Hi ${esc(firstName(b.name))},`)}${para(`${esc(lead)} We'll meet at ${when}.`)}${para(esc(steps))}${button(`${siteUrl}/mentorship/done/${b.ref}`, "View your booking")}${sign}`, siteUrl),
    text: `Hi ${firstName(b.name)},\n\n${lead} We'll meet at ${whenText}.\n\n${steps}\n\n${siteUrl}/mentorship/done/${b.ref}${signText}`,
  };
}

export function paymentRejected(b: BookingEmailData, siteUrl: string): Rendered {
  const what = b.paymentMethod === "bank_transfer" ? "transfer reference" : "UTR";
  const body = `I couldn't match the ${what} you entered for booking ${b.ref} to a payment. It's usually a typo. Please check the receipt in your ${b.paymentMethod === "bank_transfer" ? "bank app or statement" : "UPI app"} and enter it again on your booking page.`;
  return {
    subject: `Please re-check your payment reference (${b.ref})`,
    html: layout("Please re-check", `${para(`Hi ${esc(firstName(b.name))},`)}${para(esc(body))}${button(`${siteUrl}/mentorship/pay/${b.ref}`, "Open your booking")}${para("If you think this is a mistake, reply to this email with a screenshot of the payment.")}${sign}`, siteUrl),
    text: `Hi ${firstName(b.name)},\n\n${body}\n\n${siteUrl}/mentorship/pay/${b.ref}\n\nIf you think this is a mistake, reply to this email with a screenshot of the payment.${signText}`,
  };
}

export function bookingDeclined(b: BookingEmailData, siteUrl: string): Rendered {
  const body = b.tier === "free_demo"
    ? "Thank you for asking for a free demo. I'm not able to schedule it this time, and I'm sorry about that."
    : "Thank you for your request. I'm not able to offer a free seat for this booking right now, and I'm sorry about that.";
  const alt = "The sliding scale is always open: you can book from 20% of the listed price, and the explainers on the site are free.";
  return {
    subject: `About your request (${b.ref})`,
    html: layout("About your request", `${para(`Hi ${esc(firstName(b.name))},`)}${para(esc(body))}${para(esc(alt))}${button(`${siteUrl}/mentorship`, "See the options")}${para("If you'd like to talk it through, just reply.")}${sign}`, siteUrl),
    text: `Hi ${firstName(b.name)},\n\n${body}\n\n${alt}\n\n${siteUrl}/mentorship\n\nIf you'd like to talk it through, just reply.${signText}`,
  };
}

export function bookingCancelled(b: BookingEmailData, siteUrl: string): Rendered {
  const body = `Your booking ${b.ref} (${b.serviceTitle}) is cancelled.${b.amountInr > 0 && b.paymentMethod !== "none" ? " If you already paid, the refund follows the refund policy." : ""}`;
  return {
    subject: `Booking cancelled (${b.ref})`,
    html: layout("Booking cancelled", `${para(`Hi ${esc(firstName(b.name))},`)}${para(esc(body))}${para(`Questions? Reply to this email. <a href="${esc(siteUrl)}/refund-policy" style="color:#B45309">Refund policy</a>`)}${sign}`, siteUrl),
    text: `Hi ${firstName(b.name)},\n\n${body}\n\nQuestions? Reply to this email. Refund policy: ${siteUrl}/refund-policy${signText}`,
  };
}

export interface BankDetails { accountName: string; accountNumber: string; accountType: string; bankName: string; ifsc: string; swift?: string }

/** Sent only from the admin action (§0d.10). The values come from Worker secrets and are never stored. */
export function bankDetailsEmail(b: BookingEmailData, bank: BankDetails, siteUrl: string): Rendered {
  const pairs: [string, string][] = [
    ["Account holder", bank.accountName], ["Account number", bank.accountNumber], ["Account type", bank.accountType],
    ["Bank", bank.bankName], ["IFSC", bank.ifsc], ...(bank.swift ? ([["SWIFT/BIC", bank.swift]] as [string, string][]) : []),
    ["Amount", `${money(b.amountInr)} (Indian rupees)`], ["Transfer remarks", b.ref],
  ];
  const swiftNote = bank.swift
    ? "Transfers from outside India use the SWIFT/BIC code; IFSC is for transfers inside India."
    : "If your bank asks for a SWIFT/BIC code, reply to this email and I'll send it.";
  const steps = `Send exactly ${money(b.amountInr)} and put ${b.ref} in the transfer remarks. When it's done, enter the bank's transfer reference on your booking page so I can match it.`;
  return {
    subject: `Bank details for your booking (${b.ref})`,
    html: layout("Bank details", `${para(`Hi ${esc(firstName(b.name))},`)}${para("Here are the bank details for your session payment:")}${rows(pairs)}<p style="margin:16px 0 12px">${esc(steps)}</p>${para(esc(swiftNote))}${button(`${siteUrl}/mentorship/pay/${b.ref}`, "Enter the transfer reference")}${para("Your bank may charge a fee for international transfers. Please keep this email private.")}${sign}`, siteUrl),
    text: `Hi ${firstName(b.name)},\n\nHere are the bank details for your session payment:\n\n${textRows(pairs)}\n\n${steps}\n\n${swiftNote}\n\nEnter the transfer reference: ${siteUrl}/mentorship/pay/${b.ref}\n\nYour bank may charge a fee for international transfers. Please keep this email private.${signText}`,
  };
}

/** Newsletter double opt-in (§6.9). Every newsletter email carries an unsubscribe link. */
export function newsletterConfirm(token: string, siteUrl: string): Rendered {
  const confirm = `${siteUrl}/newsletter/confirm?token=${encodeURIComponent(token)}`;
  const unsub = `${siteUrl}/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
  return {
    subject: "Confirm your subscription: The Basics of Programming",
    html: layout("Confirm your subscription", `${para("Hi,")}${para("Someone (hopefully you) asked to get new explainers from The Basics of Programming by email. The next behind-the-scenes explainer, the day it goes live. No spam, and you can leave any time.")}${para("Please confirm it was you:")}${button(confirm, "Yes, subscribe me")}${para(`If you didn't ask for this, ignore this email and nothing will happen.`)}${sign}<p style="margin:20px 0 0;font-size:12px;color:#6F6A64">Changed your mind? <a href="${esc(unsub)}" style="color:#6F6A64">Unsubscribe</a>.</p>`, siteUrl),
    text: `Hi,\n\nSomeone (hopefully you) asked to get new explainers from The Basics of Programming by email. The next behind-the-scenes explainer, the day it goes live. No spam, and you can leave any time.\n\nPlease confirm it was you:\n${confirm}\n\nIf you didn't ask for this, ignore this email and nothing will happen.${signText}\n\nUnsubscribe: ${unsub}`,
  };
}

export function unsubscribeHeaders(token: string, siteUrl: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${siteUrl}/newsletter/unsubscribe?token=${encodeURIComponent(token)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}
