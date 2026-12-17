// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import { PairedNotifications, type MailboxHost } from "../../apps/web/src/server/paired-notifications";
import {
  admits,
  reply,
  decisionFeature,
  notificationAudience,
  notificationFeature,
  notificationIssuer,
} from "../../apps/web/src/server/paired-notification-wire";
import type { WebSocketLike } from "../../apps/web/src/server/user-pool-do";

const locator = {
  version: 1 as const,
  issuer: notificationIssuer,
  audience: notificationAudience,
  host_id: "fixture",
  device_id: "phone",
  grant_id: "n-" + "a".repeat(32),
  notification_id: "ntf_fixture",
  seen_updated: "2026-12-01T10:00:00.000Z",
};
const request_id = "a".repeat(32);
const submit = {
  locator,
  submission: {
    host_id: locator.host_id,
    seen_updated: locator.seen_updated,
    request_id,
    action: "reply",
    text: "synthetic",
  },
};
const receipt = { request_id, disposition: "applied" };
const form = {
  id: locator.notification_id,
  title: "Synthetic question",
  mission_id: null,
  session_id: "task-1800000000-7",
  body: null,
  detail: null,
  updated: locator.seen_updated,
  state: "open",
  snoozed_until: null,
  request: {
    answer: { kind: "text" },
    actions: [{ id: "reply", label: "Reply", surfaces: ["ios"] }],
    answer_path: "mailbox",
    expires: null,
  },
};
function fixture(decisions = false, onPair?: (host: MailboxHost) => void) {
  type Wire = { exchange_id: string; operation: string; authority: Record<string, string> };
  let resolve: ((message: Wire) => void) | undefined;
  const sent = new Promise<Wire>((done) => {
    resolve = done;
  });
  let current: MailboxHost | undefined = {
    hostId: "fixture",
    deviceId: "laptop",
    sessionViewFeatures: [notificationFeature],
    ws: { send: (s: string) => resolve?.(JSON.parse(s) as Wire) } as WebSocketLike,
  };
  const first = current;
  let allowed = true;
  let pairs = 0;
  const api = new PairedNotifications({
    refresh: async () => true,
    host: () => current,
    pair: async (account, host, phone) => {
      pairs++;
      onPair?.(host);
      return allowed && account === "sample" && phone === "phone" && host === current
        ? {
            account_id: account,
            host_id: host.hostId,
            host_device_id: host.deviceId,
            device_id: phone,
          }
        : null;
    },
  }, () => decisions);
  return {
    api,
    sent,
    first,
    replace: () => {
      current = { ...first };
    },
    revoke: () => {
      allowed = false;
    },
    pairs: () => pairs,
  };
}
test("two simultaneous issuer claims admit exactly one currently paired host request", async () => {
  const f = fixture();
  const response = f.api.request("sample", "phone", "answer", submit, new AbortController().signal);
  const m = await f.sent;
  assert.equal(m.authority.audience, notificationAudience);
  const body = { exchange_id: m.exchange_id, grant_id: locator.grant_id, request_id };
  assert.equal((await f.api.claim("sample", "phone", body)).status, 403);
  assert.equal(
    (await f.api.claim("sample", "laptop", { ...body, grant_id: "n-" + "b".repeat(32) })).status,
    403,
  );
  const attempts = await Promise.all([
    f.api.claim("sample", "laptop", body),
    f.api.claim("sample", "laptop", body),
  ]);
  assert.deepEqual(attempts.map((v) => v.status).sort(), [200, 403]);
  f.api.accept(
    f.first,
    JSON.stringify({ type: "paired_notification_result", exchange_id: m.exchange_id, result: receipt }),
  );
  assert.deepEqual(await (await response).json(), receipt);
  assert.equal((await f.api.claim("sample", "laptop", body)).status, 403);
});
test("a revoked caller, replaced owner or original closed request cannot exercise a late claim", async () => {
  for (const mode of ["revoked", "replaced", "cancelled"]) {
    const f = fixture();
    const stop = new AbortController();
    const response = f.api.request("sample", "phone", "answer", submit, stop.signal);
    const m = await f.sent;
    if (mode === "revoked") f.revoke();
    if (mode === "replaced") f.replace();
    if (mode === "cancelled") stop.abort();
    assert.equal(
      (
        await f.api.claim("sample", "laptop", {
          exchange_id: m.exchange_id,
          grant_id: locator.grant_id,
          request_id,
        })
      ).status,
      403,
    );
    stop.abort();
    assert.ok((await response).status >= 400);
  }
});
test("an admitted form is withdrawn if the issuer removes membership at egress", async () => {
  const f = fixture();
  const response = f.api.request("sample", "phone", "show", { locator }, new AbortController().signal);
  const m = await f.sent;
  f.revoke();
  f.api.accept(
    f.first,
    JSON.stringify({ type: "paired_notification_result", exchange_id: m.exchange_id, result: form }),
  );
  assert.equal((await response).status, 403);
  assert.equal(f.pairs(), 2);
});
test("the phone can choose or reply but cannot approve, reject or dismiss on either side of the relay", () => {
  const shows = (id: string, answer: unknown) =>
    reply("show", {
      ...form,
      request: { ...form.request, answer, actions: [{ ...form.request.actions[0], id }] },
    }, { locator });
  const { host_id, seen_updated } = locator;
  const sends = (action: string, value?: unknown) =>
    admits("answer", { locator, submission: { host_id, seen_updated, request_id, action, value } });
  for (const action of [
    "allow_once", "allow_always", "reject_once", "reject_always", "approve", "decline", "dismiss",
  ]) {
    assert.equal(shows(action, { kind: "text" }), false);
    assert.equal(sends(action), false);
  }
  assert.equal(shows("reply", { kind: "approval" }), false);
  assert.equal(shows("reply", null), false);
  assert.equal(reply("show", { ...form, session_id: null }, { locator }), false);
  assert.ok(shows("reply", { kind: "text" }));
  const options = ["red", "blue"];
  assert.ok(shows("choose", { kind: "choice", options }));
  assert.ok(shows("choose_many", { kind: "multi", options }));
  assert.ok(sends("choose", options[0]));
  assert.ok(sends("choose_many", options));
});

test("the mailbox wire represents only the selected generation and content-free statuses", () => {
  assert.ok(admits("answer", submit));
  assert.ok(admits("show", { locator }));
  assert.ok(admits("receipt", { locator, request_id }));
  assert.ok(reply("show", form, { locator }));
  assert.equal(
    admits("answer", { ...submit, submission: { ...submit.submission, host_id: "other" } }),
    false,
  );
  assert.equal(admits("show", { locator: { ...locator, credential: "local" } }), false);
  assert.equal(reply("receipt", { ...receipt, text: "foreign answer" }, { locator, request_id }), false);
  assert.equal(reply("show", { ...form, resolution: { text: "foreign answer" } }, { locator }), false);
  assert.equal(
    reply(
      "show",
      { ...form, request: { ...form.request, answer: { kind: "choice", options: ["same", "same"] } } },
      { locator },
    ),
    false,
  );
});

test("session decisions need a second switch and exactly the two reviewed one-time buttons", () => {
  const approval = {
    ...form.request,
    answer: { kind: "approval" },
    actions: [
      { id: "allow_once", label: "Allow once", surfaces: ["ios"] },
      { id: "reject_once", label: "Reject once", surfaces: ["ios"] },
    ],
  };
  const { host_id, seen_updated } = locator;
  const sends = (action: string, enabled = true, extra = {}) =>
    admits("answer", { locator, submission: { host_id, seen_updated, request_id, action, ...extra } }, enabled);
  const shows = (request: unknown, context = {}) =>
    reply("show", { ...form, request, ...context }, { locator }, true);
  assert.equal(reply("show", { ...form, request: approval }, { locator }), false);
  assert.ok(shows(approval));
  assert.ok(shows({ ...approval, actions: [...approval.actions].reverse() }));
  for (const action of approval.actions) {
    assert.ok(sends(action.id));
    assert.equal(sends(action.id, false), false);
    assert.equal(sends(action.id, true, { text: "also" }), false);
    assert.equal(sends(action.id, true, { value: null }), false);
    assert.equal(shows({ ...approval, actions: [action] }), false);
    assert.equal(shows({ ...approval, actions: [action, action] }), false);
  }
  for (const action of ["allow_always", "reject_always", "dismiss", "approve", "decline"]) {
    assert.equal(sends(action), false);
  }
  const [allow, reject] = approval.actions;
  for (const change of [{ label: reject.label }, { id: "allow_always" }, { surfaces: ["mac"] }]) {
    assert.equal(shows({ ...approval, actions: [{ ...allow, ...change }, reject] }), false);
  }
  assert.equal(shows(approval, { mission_id: "build" }), false);
  assert.equal(shows(approval, { session_id: null }), false);
  assert.equal(shows(approval, { updated: "2026-12-01T10:00:01.000Z" }), false);
  assert.equal(shows({ ...approval, answer_path: "keys" }), false);
  assert.equal(shows({ ...approval, actions: [...approval.actions, ...form.request.actions] }), false);
  assert.equal(shows({ ...approval, answer: { kind: "text" } }), false);
  assert.equal(shows({ ...approval, answer: { kind: "approval", options: ["always"] } }), false);
});

test("an older host cannot see a decision or claim one after feature withdrawal", async () => {
  const f = fixture(true);
  const { host_id, seen_updated } = locator;
  const input = { locator, submission: { host_id, seen_updated, request_id, action: "allow_once" } };
  const abort = new AbortController();
  const request = () => f.api.request("sample", "phone", "answer", input, abort.signal);
  assert.equal((await request()).status, 404);
  f.first.sessionViewFeatures = [notificationFeature, decisionFeature];
  const pending = request();
  const m = await f.sent;
  f.first.sessionViewFeatures = [notificationFeature];
  const body = { exchange_id: m.exchange_id, grant_id: locator.grant_id, request_id };
  assert.equal((await f.api.claim("sample", "laptop", body)).status, 403);
  abort.abort();
  assert.notEqual((await pending).status, 200);
});

test("an old host cannot project even a well-formed decision", async () => {
  const f = fixture(true);
  const response = f.api.request("sample", "phone", "show", { locator }, new AbortController().signal);
  const m = await f.sent;
  const request = { ...form.request, answer: { kind: "approval" }, actions: [
    { id: "allow_once", label: "Allow once", surfaces: ["ios"] },
    { id: "reject_once", label: "Reject once", surfaces: ["ios"] },
  ] };
  f.api.accept(f.first, JSON.stringify({ type: "paired_notification_result", exchange_id: m.exchange_id,
    result: { ...form, request } }));
  assert.equal((await response).status, 403);
});

test("an updated host must still advertise both features after the device lookup", async () => {
  for (const retained of [notificationFeature, decisionFeature]) {
    const f = fixture(true, host => { host.sessionViewFeatures = [retained]; });
    f.first.sessionViewFeatures = [notificationFeature, decisionFeature];
    const result = await f.api.recipient("sample", "laptop", "fixture", "phone", decisionFeature);
    assert.equal(result.status, 404);
  }
});
