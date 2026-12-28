import { defineConfig } from "vite";

// base "./" so the built site works from any folder, including GitHub Pages project sites.
export default defineConfig({
  base: "./",
  build: { outDir: "dist", assetsInlineLimit: 0, chunkSizeWarningLimit: 900 }
});
