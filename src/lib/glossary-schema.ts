import { z } from "zod";

/** Glossary entry (§0f.6): a plain-language definition of 25 words or fewer, optional link to the explainer that covers it. */
export const glossarySchema = z.object({
  term: z.string().min(1),
  aliases: z.array(z.string()).default([]),
  short: z
    .string()
    .min(10)
    .refine((s) => s.trim().split(/\s+/).length <= 25, { message: "short must be 25 words or fewer" }),
  learnMore: z.string().regex(/^\/learn\//, "learnMore must be a /learn/… path").optional(),
});
export type GlossaryEntry = z.infer<typeof glossarySchema>;
