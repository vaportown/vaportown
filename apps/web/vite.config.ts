// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { prepareMusic } from "./music/build.mjs";

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// blog/build.mjs runs after this and adds every page that needs no app.
export default defineConfig(async () => {
  await prepareMusic();
  return {
    plugins: [react(), cloudflare()],
    resolve: {
      dedupe: ["react", "react-dom"],
    },
    // The Worker ships as one ES module. Compress it independently of browser chunks.
    environments: {
      client: {
        build: {
          rollupOptions: {
            input: {
              index: page("./shell.html"),
              spaces: page("./spaces/index.html"),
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
    optimizeDeps: { entries: ["shell.html"] },
  };
});
