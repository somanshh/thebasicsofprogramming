import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";
import { resourceSchema } from "./lib/resource-schema";
import { glossarySchema } from "./lib/glossary-schema";

const explainers = defineCollection({
  loader: glob({ pattern: "**/*.mdx", base: "./src/content/explainers" }),
  schema: z.object({
    title: z.string(),
    slug: z.string(),
    summary: z.string(),
    tenSeconds: z.string(),
    order: z.number().int(),
    prerequisites: z.array(z.string()).default([]),
    readingMinutes: z.number().int(),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
    draft: z.boolean().default(false),
    flagship: z.boolean().default(false),
  }),
});

// Free resources (§0d.7). One YAML file per item; `draft: true` hides it. See README → "Add or remove a free resource".

const resources = defineCollection({
  loader: glob({ pattern: "**/*.yaml", base: "./src/content/resources" }),
  schema: resourceSchema,
});

const videos = defineCollection({
  loader: glob({ pattern: "**/*.yaml", base: "./src/content/videos" }),
  schema: z.object({
    title: z.string(),
    youtubeId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
    topic: z.string(),
    publishedAt: z.coerce.date(),
  }),
});

// Glossary tooltips (§0f.6). One YAML file per word; the file name is the id used by <Term t="…">.
// See OWNER_GUIDE.md → "How to add a glossary word".
const glossary = defineCollection({
  loader: glob({ pattern: "**/*.yaml", base: "./src/content/glossary" }),
  schema: glossarySchema,
});

export const collections = { explainers, resources, videos, glossary };
