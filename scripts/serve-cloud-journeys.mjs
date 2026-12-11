// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { createServer } from 'node:http';
import { tsImport } from 'tsx/esm/api';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(fileURLToPath(new URL('../apps/web/dist/client', import.meta.url)));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.xml': 'application/rss+xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname.startsWith('/api/')) {
      if (pathname.endsWith('.svg')) {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="24" role="img" aria-label="Vapor badge"><rect width="220" height="24" rx="4" fill="#141414"/><text x="12" y="16" fill="#f2f2f0" font-family="monospace" font-size="11">vapor.town · badge</text></svg>';
        response.writeHead(200, { 'content-type': 'image/svg+xml; charset=utf-8' }).end(svg); return;
      }
      const body = pathname === '/api/auth/session' ? { authenticated: false, authMode: 'live', user: null, session: null, passkeys: [] } : { status: 'ok', service: 'vaportown' };
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body)); return;
    }
    let file = resolve(root, `.${pathname}`);
    if (file !== root && !file.startsWith(root + sep)) { response.writeHead(403).end(); return; }
    const url = new URL(request.url, "http://localhost");
    if (pathname.startsWith("/workflows/") && url.searchParams.get("view") === "embed") {
      const {WORKFLOWS, workflowPath} = await tsImport("../apps/web/src/data/system-nav.ts", import.meta.url);
      const item = WORKFLOWS.find(entry => workflowPath(entry) === pathname);
      if (!item || (url.searchParams.has("rev") && url.searchParams.get("rev") !== item.revision)) {
        response.writeHead(404).end(); return;
      }
      const data = await readFile(resolve(file, "diagram.txt"));
      response.writeHead(200, {"content-type":"text/html; charset=utf-8"}).end(data); return;
    }
    let body;
    try { body = await readFile(file); } catch (error) {
      if (error.code === 'EISDIR') {
        try { file = resolve(file, 'index.html'); body = await readFile(file); }
        catch { file = resolve(root, 'index.html'); body = await readFile(file); }
      } else {
        file = resolve(root, 'index.html');
        body = await readFile(file);
      }
    }
    if (pathname === '/workflows') {
      const { applyWorkflowFilters } = await tsImport('../apps/web/src/data/workflow-catalog.ts', import.meta.url);
      body = applyWorkflowFilters(body.toString('utf8'), new URL(request.url, 'http://localhost').searchParams);
    }
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch { response.writeHead(500).end(); }
});
server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', () => console.log(`VAPOR_JOURNEY_URL=http://127.0.0.1:${server.address().port}`));
const stop = () => server.close(() => process.exit(0));
process.on('SIGINT', stop); process.on('SIGTERM', stop);
