// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { startRelayFixture } from "../fixtures/relay-runtime.ts";

function messageWhere(socket: WebSocket, predicate: (value: Record<string, unknown>) => boolean): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.removeEventListener("message", receive); reject(new Error("Expected relay event did not arrive.")); }, 5000);
    const receive = (event: MessageEvent) => { const value = JSON.parse(String(event.data)); if (predicate(value)) { clearTimeout(timer); socket.removeEventListener("message", receive); resolve(value); } };
    socket.addEventListener("message", receive);
  });
}

it("runs authenticated relay WebSockets, targeted RPC and live revocation in workerd with real D1", async () => {
  const { mf, db } = await startRelayFixture();
  let agent: WebSocket | undefined, secondary: WebSocket | undefined, phone: WebSocket | undefined;
  try {
    const request = (path: string, token = "phone-token", init?: RequestInit) => mf.dispatchFetch(`https://vapor.town${path}`, { ...init, headers: { authorization: `Bearer ${token}`, ...(init?.headers ?? {}) } });
    const forbidden = await request("/api/relay/agent/ws?hostId=mac1", "phone-token", { headers: { upgrade: "websocket" } });
    assert.equal(forbidden.status, 403);
    const hostResponse = await request("/api/relay/agent/ws?hostId=mac1", "host-token", { headers: { upgrade: "websocket" } });
    assert.equal(hostResponse.status, 101); agent = hostResponse.webSocket as unknown as WebSocket;
    (agent as WebSocket & { accept(): void }).accept();
    const phoneResponse = await request("/api/relay/v1/events", "phone-token", { headers: { upgrade: "websocket" } });
    assert.equal(phoneResponse.status, 101); phone = phoneResponse.webSocket as unknown as WebSocket;
    (phone as WebSocket & { accept(): void }).accept();
    const snapshot = messageWhere(phone, (event) => event.type === "snapshot" && Array.isArray(event.accounts) && event.accounts.length === 1);
    agent.send(JSON.stringify({ type: "host_hello", version: "0.7.0", accounts: [{ id: "account", config_dir: "/private/auth" }], tasks: [{ id: "task" }], projects: [] }));
    const state = await snapshot;
    assert.equal(JSON.stringify(state).includes("/private/auth"), false);
    assert.equal((state.accounts as Array<Record<string, unknown>>)[0]!.host_id, "mac1");
    const account = "/api/relay/v1/accounts/account";
    assert.equal((await request(account + "?host_id=mac1&hostId=mac1&force=true", "phone-token", { method: "DELETE" })).status, 400);
    assert.equal((await request(account + "/unhold?host_id=", "phone-token", { method: "POST" })).status, 400);
    const incomingHold = messageWhere(agent, event => event.type === "rpc_request");
    const holding = request(account + "/hold?host_id=mac1", "phone-token", {
      method: "POST", body: JSON.stringify({ reason: "Review", until_secs: 1700000000 }),
    });
    const hold = await incomingHold;
    assert.equal(hold.path, "/v1/accounts/account/hold");
    assert.deepEqual(hold.body, { reason: "Review", until_secs: 1700000000 });
    agent.send(JSON.stringify({ type: "rpc_response", request_id: hold.request_id, status: 200, body: { ok: true } }));
    assert.equal((await holding).status, 200);
    const rpc = messageWhere(agent, (event) => event.type === "rpc_request");
    const focused = request("/api/relay/v1/tasks/task/focus?host_id=mac1", "phone-token", { method: "POST" });
    const command = await rpc; assert.equal(command.path, "/v1/tasks/task/focus");
    agent.send(JSON.stringify({ type: "rpc_response", request_id: command.request_id, status: 200, body: { focused: true } }));
    assert.deepEqual(await (await focused).json(), { focused: true });
    // spec[verify mission.reader.target]
    const chatPath = "/api/relay/v1/tasks/chat/focus-confirmed";
    const chat = {
      host_id: "mac1", task_id: "chat", created_at_secs: 30, provider: "codex", pid: 10,
      session_id: "original", account_id: "one", rex_session: "chat", rex_window: "view", rex_block: "left",
      prompt_sha256: "ac9bcf8e90e0a21862790d14e61969168f6a9318080775a64e792d4850b24c28",
      project_sha256: "a172cedcae47474b615c54d510a5d84a8dea3032e958587430b413538be3f333",
      cwd_sha256: "f53b52ad6d21cceb72dfa78fb67614fe14f110c58e68412b01508d6a485501c3",
    };
    const openChat = (query = "?host_id=mac1", body = JSON.stringify(chat)) =>
      request(chatPath + query, "phone-token", { method: "POST", body });
    for (const query of ["", "?host_id=mac2", "?host_id=mac1&host_id=mac1", "?host_id=mac1&hostId=mac2"]) {
      assert.equal((await openChat(query)).status, 400, query);
    }
    for (const body of [{ ...chat, prompt: "secret" }, { ...chat, task_id: "other" }, { ...chat, pid: undefined }]) {
      assert.equal((await openChat(undefined, JSON.stringify(body))).status, 400);
    }
    assert.equal((await openChat(undefined, " ".repeat(8193))).status, 413);
    assert.equal((await openChat("?host_id=offline", JSON.stringify({ ...chat, host_id: "offline" }))).status, 503);
    const success = { focused_block: true, needs_app_activate: false, rex_session: "chat", rex_window: "view", rex_block: "left" };
    for (const status of [403, 404, 409, 412, 502, 200]) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const reply = openChat();
      const rpc = await incoming;
      assert.equal(rpc.path, "/v1/tasks/chat/focus-confirmed");
      assert.deepEqual(rpc.body, chat);
      const body = status === 502 ? { ...success, rex_block: "right" } : { ...success, rex_session_label: "private" };
      agent.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: status === 502 ? 200 : status, body }));
      const result = await reply;
      assert.equal(result.status, status);
      if (status === 200) assert.deepEqual(await result.json(), success);
      else assert.ok(!(await result.text()).includes("private"));
    }
    assert.equal((await request("/api/relay/v1/forum/snapshot?host_id=another")).status, 503);
    const archivePath = "/api/relay/v1/tasks/task/archive";
    const archiveSelection = { host_id: "mac1", action: "archive", created_at_secs: 1, updated_at_secs: 2,
      rex_session: "fixture", rex_block: "block-1", pid: 4242 };
    const postArchive = (query: string, selection: object = archiveSelection) =>
      request(archivePath + query, "phone-token", { method: "POST", body: JSON.stringify(selection) });
    assert.equal((await postArchive("")).status, 400);
    assert.equal((await postArchive("?host_id=mac1&host_id=mac1")).status, 400);
    assert.equal((await postArchive("?host_id=mac1", { ...archiveSelection, host_id: "mac2" })).status, 400);
    assert.equal((await postArchive("?host_id=mac1", { ...archiveSelection, prompt: "fixture" })).status, 400);
    assert.equal((await postArchive("?host_id=offline", { ...archiveSelection, host_id: "offline" })).status, 503);
    const incomingArchive = messageWhere(agent, event => event.type === "rpc_request");
    const archiving = postArchive("?host_id=mac1");
    const close = await incomingArchive;
    assert.equal(close.path, "/v1/tasks/task/archive");
    assert.deepEqual(close.body, archiveSelection);
    agent.send(JSON.stringify({ type: "rpc_response", request_id: close.request_id, status: 200, body: { outcome: "closed" } }));
    assert.deepEqual(await (await archiving).json(), { outcome: "closed" });
    const incomingForum = messageWhere(agent, event => event.type === "rpc_request");
    const loadingForum = request("/api/relay/v1/forum/snapshot?host_id=mac1&project=Project%20A&post=hidden&offset=4");
    const forum = await incomingForum;
    assert.equal(forum.path, "/v1/forum/snapshot?project=Project+A");
    agent.send(JSON.stringify({ type:"rpc_response", request_id:forum.request_id, status:200, body:{ threads:[] } }));
    assert.deepEqual(await (await loadingForum).json(), { threads:[] });
    // spec[verify forum.view.documents]
    const thread = "/api/relay/v1/forum?host_id=mac1&project=C%2B%2B%20%26%20D&thread=t-1";
    for (const offset of ["", "&offset=0", "&offset=16384", "&offset=9007199254740993"]) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const loading = request(thread + "&post=p_2" + offset + "&ignored=1");
      const rpc = await incoming;
      const oversized = offset === "&offset=9007199254740993";
      const page = oversized ? { error: "Invalid post offset" } : {
        kind: "thread_view", thread_id: "t-1", next: { post: "p_3", offset: 0 },
        start: { post: "p_2", offset: offset === "&offset=16384" ? 16384 : 0 },
        posts: [{ id: "p_2", author: "A", body: offset === "&offset=16384" ? "🍃".repeat(31_000) : "Reply" }],
      };
      agent.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: oversized ? 400 : 200, body: page }));
      const response = await loading;
      assert.equal(response.status, oversized ? 400 : 200);
      assert.deepEqual(await response.json(), page);
      assert.equal(rpc.method, "GET");
      assert.equal(rpc.path, "/v1/forum?project=C%2B%2B+%26+D&thread=t-1&post=p_2" + offset);
    }
    for (const invalid of ["&offset=1", "&post=", "&post=p&offset=", "&post=p&offset=-1", "&post=p&offset=1&offset=2", "&post=p&post=q",
      "&post=p&thread=other", "&post=p&project=other", "&post=p&host_id=mac1", "&post=p&hostId=mac1"]) {
      assert.equal((await request(thread + invalid)).status, 400);
    }
    assert.equal((await request("/api/relay/v1/forum?host_id=mac1&project=demo&post=p")).status, 400);
    assert.equal((await request("/api/relay/v1/forum?host_id=offline&project=demo&thread=t&post=p")).status, 503);
    for (const invalid of ["&post=p&hostId=mac1", "&post=p&offset=-1", "&offset=0"]) {
      assert.equal((await request("/api/relay/v1/forum?host_id=offline&project=demo&thread=t" + invalid)).status, 400);
    }
    for (const host of ["host_id=", "hostId=%20mac1", "host_id=mac1%20"]) {
      assert.equal((await request("/api/relay/v1/forum?project=demo&thread=t&post=p&" + host)).status, 400);
    }
    // A denied continuation must never turn into a successful first page.
    for (const status of [403, 404]) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const reading = request(thread + "&post=missing&offset=0");
      const rpc = await incoming;
      assert.equal(rpc.path, "/v1/forum?project=C%2B%2B+%26+D&thread=t-1&post=missing&offset=0");
      agent.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status, body: { error: "Unavailable" } }));
      assert.equal((await reading).status, status);
    }
    for (const path of ["/threads", "/posts", "/questions/first/answer"]) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const method = path === "/threads" ? "GET" : "POST";
      const sending = request("/api/relay/v1/forum" + path + "?host_id=mac1&project=demo&post=ignored&offset=4", "phone-token",
        method === "POST" ? { method, body: JSON.stringify({ body_md: "Fixture reply" }) } : {});
      const rpc = await incoming;
      assert.equal(rpc.path, "/v1/forum" + path + "?project=demo");
      assert.equal(rpc.method, method);
      agent.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: {} }));
      assert.equal((await sending).status, 200);
    }
    const bytes = new Uint8Array([137,80,78,71,13,10,26,10]);
    const digest = Buffer.from(await crypto.subtle.digest("SHA-256",bytes)).toString("hex");
    const incomingIcon = messageWhere(agent, event => event.type === "rpc_request");
    const loadingIcon = request(`/api/relay/v1/blobs/${digest}?host_id=mac1`);
    const icon = await incomingIcon;
    assert.equal(icon.path,`/v1/blobs/${digest}`);
    agent.send(JSON.stringify({ type:"rpc_response", request_id:icon.request_id, status:200, body:{ png_base64:Buffer.from(bytes).toString("base64") } }));
    const image = await loadingIcon;
    assert.equal(image.headers.get("content-type"),"image/png");
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()), bytes);
    const pages = "/api/relay/v1/ui/pages";
    assert.equal((await request(pages)).status, 400);
    assert.equal((await request(pages + "?host_id=offline")).status, 503);
    assert.equal((await request(pages + "/example?page=other&host_id=mac1","phone-token",{ method: "POST" })).status, 405);
    assert.equal((await request(pages + "/a%2Fb?host_id=mac1")).status, 404);
    for (const suffix of ["", "/review-changes"]) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const owner = suffix ? "&plugin_id=example%2Freview" : "";
      const loading = request(pages + suffix + "?host_id=mac1" + owner);
      const rpc = await incoming;
      assert.equal(rpc.method,"GET"); assert.equal(rpc.path,"/v1/ui/pages"+suffix+(suffix ? "?plugin_id=example%2Freview" : ""));
      const body = suffix ? {kind:"badge_pill",label:"Reviewed",accent_hex:"#22aa88"} : [{id:"review-changes",title:"Review changes",plugin_id:"example/review"}];
      agent.send(JSON.stringify({type:"rpc_response",request_id:rpc.request_id,status:200,body}));
      assert.deepEqual(await (await loading).json(),body);
    }
    const history = "/api/relay/v1/history/tasks";
    assert.equal((await request(history)).status, 400);
    assert.equal((await request(history + "?host_id=mac1&limit=2&limit=4")).status, 400);
    assert.equal((await request(history + "?host_id=mac1&before_id=lonely")).status, 400);
    assert.equal((await request(history + "?host_id=offline")).status, 503);
    assert.equal((await request(history + "?host_id=mac1", "phone-token", { method: "POST" })).status, 405);
    const cursor = { updated_at_secs: "9223372036854775807", id: "task&one" };
    const historical = { tasks: [{ id: "task&one", state: "completed", title: "Local history" }], next_cursor: cursor };
    for (const [body, status] of [[historical, 200], [{ tasks: [], next_cursor: cursor }, 200],
      [{ ...historical, preview_ids: ["task&one"] }, 200], [{ tasks: [{}], next_cursor: null }, 502],
      [{ tasks: [{ id: "too-big", title: "é".repeat(262144) }], next_cursor: null }, 502]] as const) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const loading = request(history + "?host_id=mac1&limit=1&q=Gem%26ma&before_updated_at=9223372036854775807&before_id=task%26one");
      const rpc = await incoming;
      assert.equal(rpc.method, "GET");
      assert.equal(rpc.path, "/v1/history/tasks?q=Gem%26ma&limit=1&before_updated_at=9223372036854775807&before_id=task%26one");
      agent.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body }));
      const result = await loading;
      assert.equal(result.status, status);
      if (status === 200) assert.deepEqual(await result.json(), body);
    }
    const registry = "/api/relay/v1/registry";
    assert.equal((await request(registry)).status, 400);
    assert.equal((await request(registry + "?host_id=offline")).status, 503);
    const rpcBody = (value: unknown) => ({ method: "POST", body: JSON.stringify(value) });
    const postRoute = "/api/relay/v1/forum/posts/imported_7";
    const coordinates = { host_id: "mac1", thread_id: "thr-fixture", project: "Docs & Tools", cwd: "/work/docs" };
    const postQuery = "?host_id=mac1&project=Docs%20%26%20Tools";
    assert.equal((await request(postRoute + "?project=Docs")).status, 400);
    assert.equal((await request(postRoute + postQuery, "expired-device-token")).status, 401);
    assert.equal((await request(postRoute + "?host_id=unknown&project=Docs")).status, 503);
    assert.equal((await request(postRoute + postQuery + "&host_id=linux2")).status, 400);
    assert.equal((await request(postRoute + postQuery + "&project=Other")).status, 400);
    assert.equal((await request(postRoute + "/dispatch?host_id=mac1", "phone-token", rpcBody({ ...coordinates, cwd: "x".repeat(17000) }))).status, 413);
    assert.equal((await request(postRoute + "/dispatch?host_id=mac1", "phone-token", rpcBody({ ...coordinates, host_id: "linux2" }))).status, 400);
    assert.equal((await request(postRoute + "/dispatch?host_id=mac1", "phone-token", rpcBody({ ...coordinates, prompt: "extra" }))).status, 400);
    for (const [path, init] of [[postRoute + postQuery, rpcBody(coordinates)], [postRoute + "/dispatch?host_id=mac1", {}],
      [postRoute + "%2Fdetail" + postQuery, {}], [postRoute + "/extra" + postQuery, {}]] as const) {
      assert.equal((await request(path, "phone-token", init)).status, 404);
    }
    for (const [path, expected, body] of [[postRoute + postQuery, "/v1/forum/posts/imported_7?project=Docs+%26+Tools", null],
      [postRoute + "/dispatch?host_id=mac1", "/v1/forum/posts/imported_7/dispatch", coordinates]] as const) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const response = request(path, "phone-token", body ? rpcBody(body) : {});
      const frame = await incoming;
      assert.equal(frame.path, expected);
      assert.equal(frame.method, body ? "POST" : "GET");
      if (body) assert.deepEqual(frame.body, coordinates);
      agent.send(JSON.stringify({ type: "rpc_response", request_id: frame.request_id, status: 200, body: { host: "mac1" } }));
      assert.deepEqual(await (await response).json(), { host: "mac1" });
    }
    const missions = "/api/relay/v1/missions";
    const wake = { mission_id: "docs", host: "mac1", request_id: "wake-once", expected_revision: 2, action: { kind: "wake" } };
    assert.equal((await request(missions)).status, 400);
    assert.equal((await request(missions + "?host_id=mac1&host_id=other")).status, 400);
    assert.equal((await request(missions + "/commands?host_id=mac1", "phone-token", rpcBody({...wake, host: "other"}))).status, 400);
    assert.equal((await request(missions + "/checkpoint?host_id=mac1", "phone-token", rpcBody(wake))).status, 404);
    assert.equal((await request(missions + "?host_id=offline")).status, 503);
    for (const [suffix, body] of [["", null], ["/docs", null], ["/commands", wake]] as const) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const loading = request(missions + suffix + "?host_id=mac1", "phone-token", body ? rpcBody(body) : {});
      const msg = await incoming;
      assert.equal(msg.path, "/v1/missions" + suffix);
      if (body) assert.deepEqual(msg.body, body);
      agent.send(JSON.stringify({ type: "rpc_response", request_id: msg.request_id, status: 200, body: {host: "mac1"} }));
      assert.deepEqual(await (await loading).json(), {host: "mac1"});
    }
    for (const number of ["9007199254740993", "1.00000000000000001", "1e309"]) {
      const raw = JSON.stringify({...wake,action:{kind:"grant",microfuel:1}}).replace('"microfuel":1','"microfuel":'+number);
      assert.equal((await request(missions + "/commands?host_id=mac1", "phone-token", {method:"POST",body:raw})).status,400);
    }
    // The released host accepted the request but omitted two valid IDs from its result.
    const poolCommand = { host: "mac1", pool_id: "docs", request_id: "once", expected_revision: 0, daily_microfuel: 40, weights: { guides: 3, install: 1 } };
    for (const [path, init] of [["docs", {}], ["commands", rpcBody(poolCommand)]] as const) {
      const refused = await request("/api/relay/v1/fuel-pools/" + path + "?host_id=mac1", "phone-token", init);
      assert.equal(refused.status, 409);
      assert.equal((await refused.json() as {error:{code:string}}).error.code, "HOST_UPDATE_REQUIRED");
    }
    const updated = messageWhere(agent, e => e.type === "pong");
    agent.send(JSON.stringify({ type: "host_hello", version: "0.7.2" }));
    agent.send(JSON.stringify({ type: "ping" }));
    await updated;
    for (const [target, payload, value] of [[missions + "/docs", null, "9007199254740993"], [missions + "/commands", wake, "-9007199254740993"],
      ["/api/relay/v1/fuel-pools/docs", null, "9007199254740993"]] as const) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const pending = request(target + "?host_id=mac1", "phone-token", payload ? rpcBody(payload) : {});
      const rpc = await incoming;
      agent.send(JSON.stringify({type:"rpc_response",request_id:rpc.request_id,status:200,body:{balance_microfuel:1}}).replace('"balance_microfuel":1','"balance_microfuel":'+value));
      const response = await pending;
      assert.equal(response.status,502);
      assert.equal((await response.json() as {error:{code:string}}).error.code,"INEXACT_MISSION_NUMBER");
    }
    const incomingPasses = messageWhere(agent, event => event.type === "rpc_request");
    const passes = request(missions + "/docs/passes?host_id=mac1&limit=8&after=first");
    const passMessage = await incomingPasses;
    assert.equal(passMessage.path, "/v1/missions/docs/passes?after=first&limit=8");
    agent.send(JSON.stringify({type:"rpc_response", request_id:passMessage.request_id, status:200, body:{passes:[]}}));
    assert.deepEqual(await (await passes).json(), {passes:[]});
    assert.equal((await request(missions + "?host_id=mac1&limit=999")).status, 400);
    const route = { project: "docs", cwd: "/work/docs", work_class: "taste" };
    for (const [path, query, forwarded, payload] of [
      ["/v1/routing/preferences", "", "", null],
      ["/v1/fuel-pools/docs", "", "", null],
      ["/v1/fuel-pools/commands", "", "", poolCommand],
      ["/v1/routing/preview", "", "", route],
      ["/v1/forum/questions/first", "&project=Docs%26Support", "?project=Docs%26Support", null],
    ] as const) {
      assert.equal((await request("/api/relay" + path, "phone-token", payload ? rpcBody(payload) : {})).status, 400);
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const pending = request("/api/relay" + path + "?host_id=mac1" + query, "phone-token", payload ? rpcBody(payload) : {});
      const rpc = await incoming;
      assert.equal(rpc.path, path + forwarded);
      if (payload) assert.deepEqual(rpc.body, payload);
      const responseBody = path.startsWith("/v1/fuel-pools/") ? {host:"mac1",weights:{authorization:2,config_dir:1,transcript_path:3},access_token:"removed"} : {host:"mac1"};
      agent.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: responseBody }));
      const reply = await pending;
      assert.equal(reply.status,200);
      if (path.startsWith("/v1/fuel-pools/")) assert.deepEqual(await reply.json(),{host:"mac1",weights:{authorization:2,config_dir:1,transcript_path:3}});
    }
    assert.equal((await request("/api/relay/v1/routing/preview?host_id=mac1", "phone-token", rpcBody({ ...route, work_class: "cheap" }))).status, 400);
    assert.equal((await request("/api/relay/v1/forum/questions/first?host_id=mac1")).status, 400);
    const selection = { id: "@vapor/forum", version: "0.6.0", sha256: digest };
    assert.equal((await request(registry + "/preview?host_id=mac1", "phone-token", rpcBody({ ...selection, host_id: "mac2" }))).status, 400);
    assert.equal((await request(registry + "/install?host_id=mac1", "phone-token", rpcBody(selection))).status, 400);
    const approved = { ...selection, approve_permissions: true, approval_token: "reviewed-preview" };
    const stages = [["", null], ["/preview", selection], ["/preview", { ...selection, id: "example/page", version: "1.0.0-beta.1" }], ["/install", { ...approved, id: "example/page" }], ["/install", approved]] as const;
    for (const [stage, payload] of stages) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const loading = request(registry + stage + "?host_id=mac1", "phone-token", payload ? rpcBody(payload) : {});
      const rpc = await incoming;
      assert.equal(rpc.path, "/v1/registry" + stage);
      if (payload) assert.deepEqual(rpc.body, payload);
      agent.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { ok: true } }));
      assert.equal((await loading).status, 200);
    }
    const blobRoute = registry + "/blobs/" + digest + ".vpkg";
    assert.equal((await request(blobRoute)).status, 400);
    assert.equal((await request(blobRoute + "?host_id=unknown")).status, 503);
    const bundle = { sha256: digest, bytes: bytes.length, publisher: "a".repeat(64), encoding: "base64", data: Buffer.from(bytes).toString("base64") };
    for (const [candidate, expected] of [[bundle, 200], [{ ...bundle, data: "a".repeat(bundle.data.length) }, 502], [{ ...bundle, bytes: 524289 }, 502]] as const) {
      const arriving = messageWhere(agent, evt => evt.type === "rpc_request");
      const loading = request(blobRoute + "?host_id=mac1");
      const msg = await arriving;
      assert.equal(msg.path, "/v1/registry/blobs/" + digest + ".vpkg");
      agent.send(JSON.stringify({ type: "rpc_response", request_id: msg.request_id, status: 200, body: candidate }));
      const response = await loading;
      assert.equal(response.status, expected);
      if (expected === 200) assert.deepEqual(await response.json(), bundle);
    }
    for (const [route, body] of [["session-visuals", ["id"]], ["session-slots", { ids: ["id"], slots: ["session.row.title"] }]] as const) {
      const path = "/api/relay/v1/ui/" + route;
      assert.equal((await request(path, "phone-token", rpcBody(body))).status, 400);
      assert.equal((await request(path + "?host_id=offline", "phone-token", rpcBody(body))).status, 503);
      const message = messageWhere(agent, event => event.type === "rpc_request");
      const loading = request(path + "?host_id=mac1", "phone-token", rpcBody(body));
      const cmd = await message;
      assert.equal(cmd.path, "/v1/ui/" + route);
      assert.deepEqual(cmd.body, body);
      const projection = { id: { "session.row.title": { kind: "badge_pill", label: "Work", accent_hex: "#e85d2a" } } };
      agent.send(JSON.stringify({ type: "rpc_response", request_id: cmd.request_id, status: 200, body: projection }));
      assert.deepEqual(await (await loading).json(), projection);
    }
    const slotsPath = "/api/relay/v1/ui/session-slots?host_id=mac1";
    assert.equal((await request(slotsPath, "phone-token", rpcBody({ ids: [], slots: ["*"] }))).status, 400);
    assert.equal((await request(slotsPath, "phone-token", rpcBody({ ids: Array(129).fill("id"), slots: ["session.row.meta"] }))).status, 400);
    const rename = "/api/relay/v1/tasks/task/rename";
    const renameBody = rpcBody({ title: "New name" });
    assert.equal((await request(rename, "bad-token", renameBody)).status, 401);
    assert.equal((await request(rename)).status, 404);
    assert.equal((await request(rename, "phone-token", renameBody)).status, 404);
    const second = await request("/api/relay/agent/ws?hostId=linux2", "second-token", { headers: { upgrade: "websocket" } });
    assert.equal(second.status, 101);
    secondary = second.webSocket as unknown as WebSocket;
    (secondary as WebSocket & { accept(): void }).accept();
    const advertised = messageWhere(phone, event => event.type === "snapshot" && Array.isArray(event.accounts) && event.accounts.length === 2);
    secondary.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "other" }], tasks: [{ id: "task" }, { id: "a/b" }, { id: "replica", host_id: "mac1" }] }));
    await advertised;
    for (const path of [rename, rename + "?host_id=linux2", rename + "?hostId=mac1", "/api/relay/v1/tasks/a%2Fb/rename"]) {
      for (const body of [{ title: "Edit" }, { title: null }, {}]) {
        assert.equal((await request(path, "phone-token", rpcBody(body))).status, 404);
      }
    }
    let forwardedAfterDowngrade = false;
    agent.addEventListener("message", (event: MessageEvent) => {
      if (JSON.parse(String(event.data)).type === "rpc_request") forwardedAfterDowngrade = true;
    });
    await db.prepare("UPDATE subscriptions SET status='canceled' WHERE account_id='user'").run();
    const downgraded = await request(`/api/relay/v1/blobs/${digest}?host_id=mac1`);
    assert.equal(downgraded.status, 402);
    assert.equal((await downgraded.json()).error.code, "SUBSCRIPTION_REQUIRED");
    assert.equal((await request(registry + "?host_id=mac1")).status, 402);
    assert.equal((await request(history + "?host_id=mac1")).status, 402);
    assert.equal((await request(rename + "?host_id=mac1", "phone-token", renameBody)).status, 402);
    assert.equal((await request(postRoute + postQuery)).status, 402);
    assert.equal((await request(postRoute + "/dispatch?host_id=mac1", "phone-token", rpcBody(coordinates))).status, 402);
    assert.equal(forwardedAfterDowngrade, false);
    await db.prepare("UPDATE subscriptions SET status='active' WHERE account_id='user'").run();
    // The socket is still open when the database changes. Neither a moved nor a revoked
    // host device may receive a permission approval that targets its former host identity.
    await db.prepare("UPDATE devices SET host_id='other' WHERE id='host-token'").run();
    assert.equal((await request(history + "?host_id=mac1")).status, 503);
    assert.equal((await request(rename + "?host_id=mac1", "phone-token", renameBody)).status, 404);
    assert.equal((await postArchive("?host_id=mac1")).status, 503);
    assert.equal((await request(registry + "/install?host_id=mac1", "phone-token", rpcBody(approved))).status, 503);
    await db.prepare("UPDATE devices SET host_id='mac1', revoked_at_ms=2 WHERE id='host-token'").run();
    assert.equal((await request(registry + "/install?host_id=mac1", "phone-token", rpcBody(approved))).status, 503);
    assert.equal(forwardedAfterDowngrade, false);
    assert.equal((await request(postRoute + postQuery)).status, 503);
    assert.equal((await request(postRoute + "/dispatch?host_id=mac1", "phone-token", rpcBody(coordinates))).status, 503);
    const closed = new Promise<void>((resolve) => phone!.addEventListener("close", () => resolve(), { once: true }));
    assert.equal((await request("/api/device/current", "phone-token", { method: "DELETE" })).status, 200);
    await closed;
    assert.equal((await request("/api/relay/v1/health")).status, 401);
  } finally {
    try { agent?.close(); secondary?.close(); phone?.close(); } finally { await mf.dispose(); }
  }
});
