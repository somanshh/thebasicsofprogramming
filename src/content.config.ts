import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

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

const resources = defineCollection({
  loader: glob({ pattern: "**/*.yaml", base: "./src/content/resources" }),
  schema: z.object({
    title: z.string(),
    url: z.string().url(),
    provider: z.string(),
    group: z.enum(["Start from zero", "Python", "Web development", "Go deeper", "Practice"]),
    free: z.boolean().default(true),
    why: z.string(),
    forWhom: z.string(),
    order: z.number().int().default(100),
  }),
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

export const collections = { explainers, resources, videos };
