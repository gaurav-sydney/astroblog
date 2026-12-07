import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://automationworker.io',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  // SEO capability (capabilities/experience/seo): /404 and /subscribed/ are not content, so they stay out.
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
  integrations: [react(), sitemap({ filter: (page) => !/\/(404|subscribed)\/?$/.test(new URL(page).pathname) })],
});
