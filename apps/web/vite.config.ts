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
      dedupe: ["three", "react", "react-dom"],
    },
    // The Worker ships as one ES module. Compress it independently of browser chunks.
    environments: {
      client: {
        build: {
          rollupOptions: {
            input: {
              index: page("./shell.html"),
              spaces: page("./spaces/index.html"),
              npc: page("./npc/index.html"),
              atlas: page("./npc/atlas/index.html"),
              fitness: page("./npc/fitness/index.html"),
              world: page("./world/index.html"),
              characters: page("./world/characters/index.html"),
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
