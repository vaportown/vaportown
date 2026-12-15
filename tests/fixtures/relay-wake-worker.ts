// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// This test entrypoint recreates the actor while workerd owns the open
// WebSockets. It does not depend on a provider-specific idle timer.
import { UserPoolDO as Pool, type DurableObjectStateLike, type UserPoolEnv, type WebSocketLike } from "../../apps/web/src/server/user-pool-do.ts";
export { default } from "../../apps/web/src/worker.ts";

export class UserPoolDO {
  private pool: Pool;
  constructor(private ctx: DurableObjectStateLike, private env: UserPoolEnv) {
    this.pool = this.fresh();
  }
  private fresh() {
    return new Pool(this.ctx, {
      ...this.env, __d1Provisioner: { async provision() { throw new Error("unexpected tenant creation"); } },
    });
  }
  fetch(request: Request) {
    if (new URL(request.url).pathname === "/api/relay/rebuild-test-object") {
      this.pool = this.fresh();
      return Response.json(["agent", "events", "sync"].map(tag => this.ctx.getWebSockets!(tag).length));
    }
    return this.pool.fetch(request);
  }
  webSocketMessage(ws: WebSocketLike, data: string | ArrayBuffer) { return this.pool.webSocketMessage(ws, data); }
  webSocketClose(ws: WebSocketLike, code: number, reason: string, clean: boolean) {
    return this.pool.webSocketClose(ws, code, reason, clean);
  }
  webSocketError(ws: WebSocketLike) { return this.pool.webSocketError(ws); }
}
