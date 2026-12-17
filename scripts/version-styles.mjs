// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Public styles bypass Vite's asset hashes. Keep their URLs identical in
// static HTML, the React route, Music, and the Worker's generated pages.
import { createHash } from "node:crypto";
import { globSync, readFileSync, writeFileSync } from "node:fs";

const root = new URL("../apps/web/", import.meta.url);
const versions = new Map();
for (const file of globSync("public/styles/*.css", { cwd: root })) {
  const bytes = readFileSync(new URL(file, root));
  const path = file.slice("public".length);
  versions.set(path, createHash("sha256").update(bytes).digest("hex").slice(0, 12));
}

for (const file of globSync("**/*.{html,ts,tsx,mjs}", {
  cwd: root, exclude: ["public/**", "node_modules/**", "dist/**", ".wrangler/**"],
})) {
  const url = new URL(file, root);
  const source = readFileSync(url, "utf8");
  const updated = source.replace(/(\bhref=["'])(\/styles\/[\w-]+\.css)(?:\?v=[\da-f]+)?(?=["'])/g, (_, prefix, path) => {
    const version = versions.get(path);
    if (!version) throw new Error("Missing public stylesheet " + path + " in " + file);
    return prefix + path + "?v=" + version;
  });
  if (updated !== source) {
    writeFileSync(url, updated);
    console.log(file);
  }
}
