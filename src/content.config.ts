import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    excerpt: z.string(),
    date: z.coerce.date(),
    issue: z.number().int().positive(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    // Optional share image, a path under public/ (e.g. /og/my-post.png). Default: the brand card /og/default.png.
    image: z.string().startsWith('/').optional(),
    // M4 (all optional): curated related posts (slugs; else the shared-tag top 3), labelled external links for the
    // References block, and the last substantive update (feeds dateModified).
    related: z.array(z.string()).optional(),
    references: z.array(z.object({ label: z.string(), url: z.string().url() })).optional(),
    updated: z.coerce.date().optional(),
    // AW-DIR-001: an experiment post names the Agentic Software Directory projects it tested (watchlist ids).
    tools: z.array(z.string()).optional(),
  }),
});

export const collections = { posts };
