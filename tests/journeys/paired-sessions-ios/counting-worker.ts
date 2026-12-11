// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import worker from "../../../apps/web/src/worker";
export * from "../../../apps/web/src/worker";

/** This wrapper exists only in the ephemeral test worker. Its private D1 records route outcomes only. */
export default {
  async fetch(...args: Parameters<typeof worker.fetch>): Promise<Response> {
    const [request, env] = args;
    const path = new URL(request.url).pathname;
    const reader = !request.headers.has("x-fixture-controller");
    const socket = path === "/api/relay/v2/subscriptions";
    if (reader && socket) {
      const mode = await env.DB!.prepare("SELECT timed_only FROM fixture_control").first<{ timed_only: number }>();
      if (mode?.timed_only) return Response.json({ kind: "unavailable" }, { status: 404 });
    }
    let financial = false;
    if (reader && request.method === "POST" && path === "/api/relay/v2/queries/read") {
      try {
        const shape = await request.clone().json<{query?: string}>();
        financial = shape.query === "fuel.window";
      } catch { /* the actual handler classifies malformed input */ }
    }
    const response = await worker.fetch(...args);
    if (
      reader &&
      ((socket && response.status === 101) || (path === "/api/relay/v2/queries/read" && response.ok))
    ) {
      await env
        .DB!.prepare("INSERT INTO fixture_trace(kind) VALUES (?)")
        .bind(socket ? "socket" : financial ? "fuel" : "timed")
        .run();
    }
    return response;
  },
};
