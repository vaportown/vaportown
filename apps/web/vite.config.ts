// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import { emitStaticBlogHtmlPlugin, prepareBlog } from "./blog/build.mjs";
import { prepareMusic } from "./music/build.mjs";
import { preview } from "./preview/story.mjs";

export default defineConfig(async () => {
  await Promise.all([prepareMusic(), prepareBlog()]);
  return {
    define: { __VAPOR_PREVIEW__: JSON.stringify(preview) },
    plugins: [react(), cloudflare(), emitStaticBlogHtmlPlugin()],
    resolve: {
      dedupe: ["react", "react-dom"],
    },
    // The Worker ships as one ES module. Compress it independently of browser chunks.
    environments: {
      client: {
        build: {
          rollupOptions: {
            input: {
              index: fileURLToPath(new URL("./index.html", import.meta.url)),
              spaces: fileURLToPath(new URL("./spaces/index.html", import.meta.url)),
              "not-found": fileURLToPath(new URL("./404/index.html", import.meta.url)),
            },
          },
        },
      },
      vaportown: {
        build: {
          minify: "terser",
          terserOptions: { ecma: 2022, module: true, compress: { passes: 3 }, maxWorkers: 1 },
        },
      },
    },
    // The standalone music templates have their own hashed module graph.
    optimizeDeps: { entries: ["index.html"] },
  };
});
