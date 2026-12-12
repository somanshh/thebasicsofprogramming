import { getCollection } from "astro:content";
import type { GlossaryEntry } from "./glossary-schema";
import { withTerms } from "./term-markup";

let cache: Map<string, GlossaryEntry> | undefined;
export async function glossaryMap() {
  if (!cache) cache = new Map((await getCollection("glossary")).map((e) => [e.id, e.data]));
  return cache;
}
/** Server-side: render [[id|label]] tokens in a string as tooltip markup. */
export async function termsHtml(html: string, here: string) {
  return withTerms(html, await glossaryMap(), here);
}
