// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const pkgDir = path.join(root, "packages", "seascape");
const outDir = path.resolve(process.argv[2] ?? path.join(root, "dist-seascape"));

execFileSync("npx", ["tsc", "-p", path.join(pkgDir, "tsconfig.build.json")], {
  cwd: root,
  stdio: "inherit",
});

const stage = mkdtempSync(path.join(tmpdir(), "vaportown-seascape-"));
try {
  const pkg = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8"));
  const distExports = {};
  for (const [key, val] of Object.entries(pkg.exports)) {
    if (key === "./styles.css") {
      distExports[key] = val;
    } else {
      const srcPath = typeof val === "string" ? val : val.default;
      const base = srcPath.replace(/^\.\/src\//, "./dist/").replace(/\.ts$/, "");
      distExports[key] = { types: `${base}.d.ts`, default: `${base}.js` };
    }
  }
  const releasePkg = {
    name: pkg.name,
    version: pkg.version,
    description: pkg.description,
    license: pkg.license,
    type: "module",
    exports: distExports,
    files: ["dist", "styles", "LICENSE"],
    peerDependencies: pkg.peerDependencies,
  };
  writeFileSync(path.join(stage, "package.json"), `${JSON.stringify(releasePkg, null, 2)}\n`);
  cpSync(path.join(pkgDir, "dist"), path.join(stage, "dist"), { recursive: true });
  cpSync(path.join(pkgDir, "styles"), path.join(stage, "styles"), { recursive: true });
  cpSync(path.join(pkgDir, "LICENSE"), path.join(stage, "LICENSE"));

  mkdirSync(outDir, { recursive: true });
  const tgzName = execFileSync("npm", ["pack", "--pack-destination", outDir], {
    cwd: stage,
    encoding: "utf8",
  })
    .trim()
    .split("\n")
    .at(-1);
  console.log(`Packed ${path.join(outDir, tgzName)}`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
