// Glossary tooltip markup (§0f.6, §0g.2), shared by <Term> and by plain-string content (diagram steps, "You've
// already met it" items), where a term is written as [[id]] or [[id|label]], e.g. "a [[packet|packet]] of data".
import type { GlossaryEntry } from "./glossary-schema";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
let seq = 0;

/** HTML for one tooltip term. `labelHtml` is trusted (already-escaped) inline HTML. */
export function termMarkup(id: string, labelHtml: string, entry: GlossaryEntry, here: string): string {
  const uid = `gl-${id}-${(++seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const page = here.replace(/\/$/, "");
  const more = entry.learnMore && entry.learnMore !== page
    ? `<a class="term-more" href="${esc(entry.learnMore)}">Learn more <span aria-hidden="true">→</span></a>`
    : "";
  return `<span class="term" data-term="${esc(id)}"><button type="button" class="term-btn" data-term-btn aria-expanded="false" aria-controls="${uid}" aria-describedby="${uid}-d">${labelHtml}</button><span class="term-card" id="${uid}" data-term-card hidden><span class="term-name">${esc(entry.term)}</span><span class="term-def" id="${uid}-d">${esc(entry.short)}</span>${more}</span></span>`;
}

export const TERM_TOKEN = /\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g;

/** Replace [[id]] / [[id|label]] tokens in an HTML string with tooltip markup. Unknown ids fail the build. */
export function withTerms(html: string, glossary: Map<string, GlossaryEntry>, here: string): string {
  return html.replace(TERM_TOKEN, (_, id: string, label?: string) => {
    const e = glossary.get(id);
    if (!e) throw new Error(`[[${id}]]: no src/content/glossary/${id}.yaml`);
    return termMarkup(id, label ?? esc(e.term), e, here);
  });
}

/** Remove the tokens, keeping the visible label (for plain-text uses such as aria labels and feeds). */
export const stripTerms = (s: string) => s.replace(TERM_TOKEN, (_, id: string, label?: string) => label ?? id);
