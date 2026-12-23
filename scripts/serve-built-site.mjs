// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Serves the built site in workerd, as Cloudflare does. Everything stays on this computer: the database and the files
// start empty, a message from the contact form ends up in the log, and stopping the server deletes all of it.
// Run: npm run build && node scripts/serve-built-site.mjs [port]
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const wrangler = join(dirname(createRequire(import.meta.url).resolve("wrangler/package.json")), "wrangler-dist/cli.js");

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  server.close();
  return port;
}

/** `log()` is what the Worker wrote so far. `messages()` reads the messages that the contact form has sent. */
export async function serveBuiltSite({ port, vars = {} } = {}) {
  port ??= await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const folder = await mkdtemp(join(tmpdir(), "vapor-built-site-"));
  const file = (name) => join(folder, name);

  const config = JSON.parse(await readFile(join(root, "apps/web/wrangler.jsonc"), "utf8"));
  await writeFile(file("wrangler.json"), JSON.stringify({
    ...config,
    main: join(root, "apps/web/src/worker.ts"),
    assets: { ...config.assets, directory: join(root, "apps/web/dist/client") },
    send_email: [{ name: "SEND_EMAIL" }],
    vars: { ...config.vars, APP_ORIGIN: origin, CONTACT_INBOX: "inbox@example.test", ...vars },
  }));
  const migrations = join(root, "packages/db/migrations");
  const names = (await readdir(migrations)).filter((name) => name.endsWith(".sql")).sort();
  await writeFile(file("schema.sql"), (await Promise.all(names.map((name) => readFile(join(migrations, name), "utf8")))).join("\n"));

  let log = "";
  const run = (...args) => {
    const child = spawn(process.execPath, ["--no-warnings", wrangler, ...args, "--config", file("wrangler.json"), "--persist-to", file("state")], {
      cwd: folder,
      stdio: ["ignore", "pipe", "pipe"],
      // Wrangler otherwise asks Cloudflare and npm for things that a local run doesn't need.
      env: {
        PATH: process.env.PATH, HOME: folder, TMPDIR: folder, CI: "true", NO_COLOR: "1", WRANGLER_SEND_METRICS: "false",
        WRANGLER_HIDE_BANNER: "true", CLOUDFLARE_CF_FETCH_ENABLED: "false",
      },
    });
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { log += chunk; });
    return { child, ended: once(child, "exit") };
  };
  let server;
  async function stop() {
    server?.child.kill("SIGTERM");
    await server?.ended;
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
  try {
    const [code] = await run("d1", "execute", "DB", "--local", "--file", file("schema.sql")).ended;
    if (code !== 0) throw new Error("The local database was not created.");
    server = run("dev", "--ip", "127.0.0.1", "--port", String(port), "--show-interactive-dev-session", "false");
    for (let tries = 0; ; tries += 1) {
      const up = await fetch(`${origin}/api/health`).then((answer) => answer.ok, () => false);
      if (up) break;
      if (tries === 300 || server.child.exitCode !== null) throw new Error("The local server did not start.");
      await sleep(200);
    }
  } catch (error) {
    await stop();
    throw new Error(`${error.message}\n${log}`, { cause: error });
  }
  const messages = async () => Promise.all([...log.matchAll(/called with MessageBuilder:\n([^]*?)\n\nText: (\S+)/g)]
    .map(async ([, headers, path]) => `${headers}\n\n${await readFile(path, "utf8")}`));
  return { origin, log: () => log, messages, stop };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const site = await serveBuiltSite({ port: process.argv[2] ? Number(process.argv[2]) : undefined });
  console.log(site.origin);
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => site.stop().then(() => process.exit(0)));
}
