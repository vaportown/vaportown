// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import { emitStaticBlogHtmlPlugin, prepareBlog } from "./blog/build.mjs";
import { prepareMusic } from "./music/build.mjs";
import { previewHtml } from "./preview/story.mjs";

/**
 * Strips comments (whole-line and trailing) and leading indentation inside @vaportown/mockups
 * GLSL shader template strings while preserving preprocessor directives intact.
 */
function compactGlslShaders(): Plugin {
  const cleanGlslBody = (glsl: string): string =>
    glsl
      .replace(/^[ \t]*\/\/.*$/gm, "")
      .replace(/[ \t]+\/\/ .*$/gm, "")
      .replace(/^[ \t]+/gm, "")
      .replace(/[ \t]+$/gm, "")
      .replace(/\n{2,}/g, "\n");

  return {
    name: "vaportown:compact-glsl",
    apply: "build",
    transform(code, id) {
      if ((id.includes("/packages/mockups/src/webgl/") || id.includes("/packages/seascape/src/")) && code.includes("/* glsl */")) {
        const next = code.replace(
          /\/\* glsl \*\/\s*`([\s\S]*?)`/g,
          (_match, body: string) => `\`${cleanGlslBody(body)}\``,
        );
        return next === code ? null : { code: next, map: null };
      }
      return null;
    },
  };
}

export default defineConfig(async () => {
  await Promise.all([prepareMusic(), prepareBlog()]);
  return {
    define: { __VAPOR_PREVIEW_HTML__: JSON.stringify(previewHtml) },
    plugins: [compactGlslShaders(), react(), cloudflare(), emitStaticBlogHtmlPlugin()],
    resolve: {
      dedupe: ["three", "react", "react-dom"],
    },
    // The Worker ships as one ES module. Compress it independently of browser chunks.
    environments: {
      client: {
        build: {
          rollupOptions: {
            input: {
              index: fileURLToPath(new URL("./index.html", import.meta.url)),
              spaces: fileURLToPath(new URL("./spaces/index.html", import.meta.url)),
              npc: fileURLToPath(new URL("./npc/index.html", import.meta.url)),
              atlas: fileURLToPath(new URL("./npc/atlas/index.html", import.meta.url)),
              fitness: fileURLToPath(new URL("./npc/fitness/index.html", import.meta.url)),
              world: fileURLToPath(new URL("./world/index.html", import.meta.url)),
              characters: fileURLToPath(new URL("./world/characters/index.html", import.meta.url)),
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
