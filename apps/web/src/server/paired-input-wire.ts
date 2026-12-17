// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { deviceId, fields, notificationIssuer, object, receiptId } from "./paired-notification-wire";

export const inputAudience = "vapor.sessions.input.v1";
export const inputFeature = "paired-session-input-v1";
const actions = ["reply", "queue", "steer"];
const phases = ["queued", "outcome_unknown", "submitted", "refused", "cancelled", "expired"];
const scope = ["version", "issuer", "audience", "host_id", "device_id", "grant_id", "view_id", "row_id"] as const;
type Locator = Record<(typeof scope)[number], string | number> & {
  host_id: string; device_id: string; grant_id: string;
};
interface Input {
  locator: Locator;
  submission?: { request_id: string };
  request_id?: string;
}

function locator(v: unknown): v is Locator {
  return object(v) && fields(v, [...scope]) &&
    v.version === 1 && v.issuer === notificationIssuer && v.audience === inputAudience &&
    deviceId(v.host_id) && deviceId(v.device_id) &&
    typeof v.grant_id === "string" && /^i-[a-f0-9]{32}$/u.test(v.grant_id) &&
    typeof v.view_id === "string" && /^g-[a-f0-9]{32}$/u.test(v.view_id) &&
    typeof v.row_id === "string" && /^r-[a-f0-9]{32}$/u.test(v.row_id);
}
const revision = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

// Match vapor_proto::session_input::valid_text. No terminal control sequences,
// command prefixes, mentions, or implicit trimming of the reviewed message.
function typed(v: unknown): boolean {
  return typeof v === "string" && v.length > 0 && v.trim() === v &&
    !/^(?:[\/!#]|Vapor:)|[@\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u.test(v) &&
    new TextEncoder().encode(v).length <= 500;
}

export function inputRequest(op: string, v: unknown): v is Input {
  if (!object(v) || !locator(v.locator)) return false;
  if (op === "read") return fields(v, ["locator"]);
  if (op === "status" || op === "cancel")
    return fields(v, ["locator", "request_id"]) && receiptId(v.request_id);
  const s = v.submission;
  return op === "send" && fields(v, ["locator", "submission"]) && object(s) &&
    fields(s, ["request_id", "timing", "prompt_revision", "text", ...(s.timing === "steer" ? ["steer_turn"] : [])]) &&
    receiptId(s.request_id) && revision(s.prompt_revision) && typed(s.text) &&
    typeof s.timing === "string" && actions.includes(s.timing) &&
    (s.timing !== "steer" || receiptId(s.steer_turn));
}

export function inputReply(op: string, v: unknown, request: Input): boolean {
  if (!object(v)) return false;
  if (op !== "read")
    return fields(v, ["request_id", "phase"]) &&
      v.request_id === (request.request_id ?? request.submission?.request_id) &&
      typeof v.phase === "string" && phases.includes(v.phase);
  const where = v.locator;
  const cols = ["locator", "actions", "expires_at", "prompt_revision", "idle"];
  return fields(v, [...cols, "steer_turn"], cols) && locator(where) &&
    scope.every(k => where[k] === request.locator[k]) &&
    Array.isArray(v.actions) && v.actions.length > 0 && v.actions.length <= actions.length &&
    v.actions.every(a => actions.includes(a)) && new Set(v.actions).size === v.actions.length &&
    revision(v.expires_at) && v.expires_at > Math.floor(Date.now() / 1000) &&
    revision(v.prompt_revision) && typeof v.idle === "boolean" &&
    (!Object.hasOwn(v, "steer_turn") || (!v.idle && v.actions.includes("steer") && receiptId(v.steer_turn)));
}

export const inputChannel = {
  feature: inputFeature,
  audience: inputAudience,
  type: "paired_session_input",
  operations: ["read", "send", "status", "cancel"],
  claims: ["send", "cancel"],
  explicitClaim: true,
  admits: inputRequest,
  reply: inputReply,
};
