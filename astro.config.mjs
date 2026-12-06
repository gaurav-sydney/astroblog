import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://automationworker.io',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  // SEO capability (capabilities/experience/seo): /404 and /subscribed/ are not content, so they stay out.
  // React only for the generative hero's island (OpenUI's renderer); the rest of the site ships no framework code.
  integrations: [react(), sitemap({ filter: (page) => !/\/(404|subscribed)\/?$/.test(new URL(page).pathname) })],
});
