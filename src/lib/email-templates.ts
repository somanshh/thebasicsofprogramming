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
