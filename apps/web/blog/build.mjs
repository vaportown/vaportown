// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Runs after Vite and completes dist/client. Vite leaves the script and the styles of the account pages in
// shell.html. Every other page comes from apps/site as it is.
import { appendFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { build as buildSite } from "../../site/build.mjs";
import { layout, SITE } from "../../site/layout.mjs";
import { musicLlmsSection, musicSitemapPaths } from "../src/music-route.ts";

const out = join(import.meta.dirname, "../dist/client");
async function write(path, html) {
  await mkdir(dirname(join(out, path)), { recursive: true });
  await writeFile(join(out, path), html);
}

const shell = await readFile(join(out, "shell.html"), "utf8");
const assets = shell.match(/<script\b[^>]*><\/script>|<link\b[^>]*>/g);
if (!assets?.some((tag) => tag.startsWith("<script"))) throw new Error("Vite left no script in shell.html");
await rm(join(out, "shell.html"));

const { problems } = await buildSite();
if (problems.length) throw new Error(problems.join("\n"));
await cp(join(import.meta.dirname, "../../site/dist"), out, { recursive: true });

const account = (path, title, description, more = "") => write(`${path}.html`, layout({
  path: `/${path}`, title, description, listed: false, full: true, more: `${more}\n${assets.join("\n")}`,
  // Without its script, an empty page would say nothing at all.
  body: '<div id="root"></div><noscript><p class="page prose">This page needs JavaScript.</p></noscript>',
}));
await account("account", "Account", "The plan, the devices, and the sign-in that belong to earlier versions of Vapor.");
await account("auth", "Sign in", "Sign in to the account that belongs to earlier versions of Vapor.");
await account("auth/verify", "Sign in", "Sign in to the account that belongs to earlier versions of Vapor.");
// Apple allows no way to a price inside the iPhone app, and the header and the footer have one.
await account("device", "Pair a device", "Approve a computer or a phone that runs an earlier version of Vapor.",
  '<script>if (new URLSearchParams(location.search).get("client") === "ios") document.documentElement.dataset.bare = ""</script>');

const music = musicSitemapPaths().map((path) => `<url><loc>${SITE}${path}</loc></url>`).join("\n");
await writeFile(join(out, "sitemap.xml"), (await readFile(join(out, "sitemap.xml"), "utf8")).replace("</urlset>", () => `${music}\n</urlset>`));
await appendFile(join(out, "llms.txt"), `\n${musicLlmsSection(SITE)}\n`);

// vlint and Cumulus show this example to their users. As a .txt in public, no tool here reads it as a page of ours.
await write("examples/receipt/index.html", await readFile(join(import.meta.dirname, "../public/examples/receipt.html.txt"), "utf8"));
