import { z } from "zod";

/** Schema for one free resource (src/content/resources/*.yaml). A missing field or an unknown group fails the build. */
export const resourceSchema = z.object({
  title: z.string().min(1),
  url: z.string().url(),
  group: z.enum(["featured", "official", "reference"]),
  order: z.number().int(),
  why: z.string().min(1),
  forWho: z.string().min(1),
  draft: z.boolean(),
  links: z.array(z.object({ label: z.string().min(1), url: z.string().url() })).optional(),
}).strict();
export type Resource = z.infer<typeof resourceSchema>;
