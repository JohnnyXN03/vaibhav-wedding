// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  // Fixed port so this project never shares 4321/4322 with other local dev servers.
  server: { port: 4380 },
});
