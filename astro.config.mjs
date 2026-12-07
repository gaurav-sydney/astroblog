import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';
import rehypeImageFallback from './src/lib/rehype-image-fallback.mjs';

export default defineConfig({
  site: 'https://automationworker.io',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  // Posts (FE-129 M4): a missing inline image renders as a labelled placeholder, never a broken page (C10).
  // Code is highlighted at build (no dependency) in a theme whose text colours pass 4.5:1 on the brand's night code
  // background (C9; the content gate measures the colours actually emitted).
  markdown: { rehypePlugins: [rehypeImageFallback], shikiConfig: { theme: 'github-dark-high-contrast' } },
  // SEO capability (capabilities/experience/seo): /404 and /subscribed/ are not content, so they stay out; the M4
  // listing pages (/archive/, /tags/) are linked from every page and indexable, but the sitemap stays posts-only (M2).
  // React only for the generative hero's island (OpenUI's renderer); the rest of the site ships no framework code.
  // lucide's shared helpers in a chunk of their own: otherwise each of OpenUI's ~1,650 lazily loaded icons imports
  // them back from the hero's chunk, a cycle Rollup hashes differently on every build (the dist gate needs a
  // reproducible build).
  vite: {
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (/[\\/]lucide-react[\\/]dist[\\/]esm[\\/](createLucideIcon|Icon|defaultAttributes|shared[\\/]|context)/.test(id)) return 'lucide-base';
          },
        },
      },
    },
  },
  integrations: [react(), sitemap({ filter: (page) => !/\/(404|subscribed)\/?$|^\/(archive|tags)(\/|$)/.test(new URL(page).pathname) })],
});
