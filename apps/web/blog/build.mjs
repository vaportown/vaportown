// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Runs after Vite and completes dist/client. Vite leaves the script and the styles of the pages that need an app
// in shell.html for the account pages. The public pages come from apps/site.
import { appendFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { build as buildSite } from "../../site/build.mjs";
import { layout, SITE } from "../../site/layout.mjs";
import { musicLlmsSection, musicSitemapPaths } from "../src/music-route.ts";

const source = join(import.meta.dirname, "../public");
const out = join(import.meta.dirname, "../dist/client");
const read = (path) => readFile(join(source, path), "utf8");
async function write(path, html) {
  await mkdir(dirname(join(out, path)), { recursive: true });
  await writeFile(join(out, path), html);
}

const shell = await readFile(join(out, "shell.html"), "utf8");
const assets = shell.match(/<script\b[\s\S]*?<\/script\b[^>]*>|<link\b[^>]*>/gi);
if (!assets?.some((tag) => tag.startsWith("<script"))) throw new Error("Vite left no script in shell.html");
await rm(join(out, "shell.html"));

const { problems } = await buildSite();
if (problems.length) throw new Error(problems.join("\n"));
await cp(join(import.meta.dirname, "../../site/dist"), out, { recursive: true });

// Without its script, an empty page would say nothing at all.
const NO_SCRIPT = '<noscript><p class="page prose">This page needs JavaScript.</p></noscript>';
const app = ({ more = "", ...page }) =>
  layout({ ...page, full: true, more: `${more}\n${assets.join("\n")}`, body: `<div id="root"></div>${NO_SCRIPT}` });

const account = (path, title, description, more) => write(`${path}.html`, app({ path: `/${path}`, title, description, more, listed: false }));
await account("account", "Account", "The plan, the devices, and the sign-in that belong to earlier versions of Vapor.");
await account("auth", "Sign in", "Sign in to the account that belongs to earlier versions of Vapor.");
await account("auth/verify", "Sign in", "Sign in to the account that belongs to earlier versions of Vapor.");
// Apple allows no way to a price inside the iPhone app, and the header and the footer have one.
await account("device", "Pair a device", "Approve a computer or a phone that runs an earlier version of Vapor.",
  '<script>if (new URLSearchParams(location.search).get("client") === "ios") document.documentElement.dataset.bare = ""</script>');

const more = musicSitemapPaths().map((path) => `<url><loc>${SITE}${path}</loc></url>`);
await writeFile(join(out, "sitemap.xml"), (await readFile(join(out, "sitemap.xml"), "utf8")).replace("</urlset>", () => `${more.join("\n")}\n</urlset>`));
await appendFile(join(out, "llms.txt"), `\n${musicLlmsSection(SITE)}\n`);

// vlint and Cumulus show this example to their users. As a .txt in public, no tool here reads it as a page of ours.
await write("examples/receipt/index.html", await read("examples/receipt.html.txt"));
