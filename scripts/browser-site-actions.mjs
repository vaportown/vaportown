#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Copy the built-in site action list from a Vapor Browser commit into
// apps/web/src/data/browser-site-actions.json for the /browser/<site> pages.
//
//   node scripts/browser-site-actions.mjs --repo ../vapor-browser --commit <sha> --version <x.y.z>
//   node scripts/browser-site-actions.mjs --check
//
// The first form reads catalog.json and each manifest.json with `git show`, so
// the working tree of the Browser checkout does not matter. --check runs
// offline and fails when the vendored file is malformed or out of order.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../apps/web/src/data/browser-site-actions.json", import.meta.url));
const ROOT = "Sources/VaporBrowserCore/BuiltInCapabilities";
const ID = /^([a-z]+)\.[a-z0-9_.]+@\d+$/;
const KINDS = { read: "read", write_confirmed: "write" };

function arg(name) {
  const at = process.argv.indexOf(name);
  return at < 0 ? undefined : process.argv[at + 1];
}

function param(raw) {
  const out = { name: raw.name, type: raw.type, required: raw.required === true, summary: raw.summary };
  if (raw.allowedValues) out.allowedValues = raw.allowedValues;
  if (raw.defaultValue !== undefined) out.defaultValue = raw.defaultValue;
  return out;
}

export function check(data) {
  const problems = [];
  if (!/^[0-9a-f]{40}$/.test(data?.source?.commit ?? "")) problems.push("source.commit must be a full SHA");
  if (!/^\d+\.\d+\.\d+$/.test(data?.source?.version ?? "")) problems.push("source.version must be x.y.z");
  if (!Array.isArray(data?.actions) || data.actions.length === 0) problems.push("actions must be a non-empty list");
  const seen = new Set();
  for (const action of data?.actions ?? []) {
    const match = ID.exec(action.id ?? "");
    if (!match) problems.push(`bad id ${action.id}`);
    else if (match[1] !== action.site) problems.push(`${action.id} has site ${action.site}`);
    if (seen.has(action.id)) problems.push(`duplicate ${action.id}`);
    seen.add(action.id);
    if (!Object.values(KINDS).includes(action.kind)) problems.push(`${action.id} has kind ${action.kind}`);
    if (typeof action.summary !== "string" || action.summary.length < 10) problems.push(`${action.id} needs a summary`);
    for (const p of action.params ?? []) {
      if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(p.name ?? "") || typeof p.summary !== "string") problems.push(`${action.id} has a bad parameter`);
    }
  }
  return problems;
}

function vendor(repo, commit, version) {
  const show = (file) => execFileSync("git", ["-C", repo, "show", `${commit}:${ROOT}/${file}`], { encoding: "utf8" });
  const full = execFileSync("git", ["-C", repo, "rev-parse", `${commit}^{commit}`], { encoding: "utf8" }).trim();
  const ids = JSON.parse(show("catalog.json")).capabilities;
  const actions = ids.map((id) => {
    const site = ID.exec(id)?.[1];
    if (!site) throw new Error(`Unexpected capability id ${id}`);
    const manifest = JSON.parse(show(`${site}/${id}/manifest.json`));
    const kind = KINDS[manifest.safety];
    if (!kind) throw new Error(`${id} has safety ${manifest.safety}`);
    return { id, site, kind, summary: manifest.summary, params: (manifest.parameters ?? []).map(param) };
  });
  const data = { source: { repository: "https://github.com/vaportown/vapor-browser", commit: full, version }, actions };
  const problems = check(data);
  if (problems.length) throw new Error(problems.join("\n"));
  writeFileSync(OUT, JSON.stringify(data, null, 2) + "\n");
  console.log(`Wrote ${actions.length} actions from ${full.slice(0, 12)} (${version})`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    const problems = check(JSON.parse(readFileSync(OUT, "utf8")));
    if (problems.length) {
      console.error(problems.join("\n"));
      process.exit(1);
    }
    console.log("browser-site-actions OK");
  } else {
    const repo = arg("--repo"), commit = arg("--commit"), version = arg("--version");
    if (!repo || !commit || !version) {
      console.error("Usage: node scripts/browser-site-actions.mjs --repo <dir> --commit <sha> --version <x.y.z> | --check");
      process.exit(2);
    }
    vendor(repo, commit, version);
  }
}
