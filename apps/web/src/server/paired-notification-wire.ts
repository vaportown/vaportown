// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const notificationIssuer = "https://vapor.town";
export const notificationAudience = "vapor.notifications.answer.paired.v1";
export const decisionFeature = "paired-session-decisions-v1";
export const notificationFeature = "paired-notification-mailbox-v1";
export type Operation = "show" | "answer" | "receipt";
type ObjectValue = Record<string, unknown>;
export function object(value: unknown): value is ObjectValue {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
export function fields(x: ObjectValue, accepted: string[], required = accepted): boolean {
  return Object.keys(x).every((k) => accepted.includes(k)) && required.every((k) => Object.hasOwn(x, k));
}
export function deviceId(x: unknown): x is string {
  return typeof x === "string" && /^[a-zA-Z0-9_-]{1,128}$/u.test(x);
}
export function receiptId(x: unknown): x is string {
  return typeof x === "string" && /^[a-f0-9]{32}$/u.test(x);
}
function time(x: unknown): x is string {
  return (
    typeof x === "string" &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/u.test(x) &&
    Number.isFinite(Date.parse(x)) &&
    new Date(x).toISOString() === x
  );
}
interface Locator {
  version: 1;
  issuer: typeof notificationIssuer;
  audience: typeof notificationAudience;
  host_id: string;
  device_id: string;
  grant_id: string;
  notification_id: string;
  seen_updated: string;
}
function locator(v: unknown): v is Locator {
  return (
    object(v) &&
    fields(v, [
      "version",
      "issuer",
      "audience",
      "host_id",
      "device_id",
      "grant_id",
      "notification_id",
      "seen_updated",
    ]) &&
    v.version === 1 &&
    v.issuer === notificationIssuer &&
    v.audience === notificationAudience &&
    deviceId(v.host_id) &&
    deviceId(v.device_id) &&
    typeof v.grant_id === "string" &&
    /^n-[a-f0-9]{32}$/u.test(v.grant_id) &&
    typeof v.notification_id === "string" &&
    /^ntf_[a-zA-Z0-9_]{1,60}$/u.test(v.notification_id) &&
    time(v.seen_updated)
  );
}
// One-time decisions need a separate opt-in on top of the question path.
// Never project arbitrary action labels as permission buttons.
const decisionLabels = new Map([["allow_once", "Allow once"], ["reject_once", "Reject once"]]);
const actions = new Set(["choose", "choose_many", "reply"]);
const dispositions = new Set([
  "applied",
  "already_resolved_elsewhere",
  "not_applied",
  "outcome_unknown",
  "unavailable",
]);
const cleanLine = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.trim().length > 0 && Array.from(v).length <= max && !/\p{Cc}/u.test(v);
const choice = (v: unknown) => cleanLine(v, 48);
export interface RequestData {
  locator: Locator;
  request_id?: string;
  submission?: {
    request_id: string;
    host_id: string;
    seen_updated: string;
    action: string;
    value?: unknown;
    text?: string;
  };
}
// The original mailbox capability also exists on hosts that predate the
// session-only checks. Do not let a newer phone send them a decision.
export function requiredFeature(input: RequestData, result?: unknown) {
  if (decisionLabels.has(input.submission?.action ?? "")) return decisionFeature;
  if (object(result) && object(result.request) && object(result.request.answer) &&
      result.request.answer.kind === "approval") return decisionFeature;
  return undefined;
}

export function admits(op: Operation, v: unknown, decisions = false): v is RequestData {
  if (!object(v) || !locator(v.locator)) return false;
  const l = v.locator;
  if (op === "show") return fields(v, ["locator"]);
  if (op === "receipt") return fields(v, ["locator", "request_id"]) && receiptId(v.request_id);
  const s = v.submission;
  if (
    !fields(v, ["locator", "submission"]) ||
    !object(s) ||
    !fields(
      s,
      ["host_id", "request_id", "seen_updated", "action", "value", "text"],
      ["host_id", "request_id", "seen_updated", "action"],
    ) ||
    s.host_id !== l.host_id ||
    !receiptId(s.request_id) ||
    s.seen_updated !== l.seen_updated ||
    typeof s.action !== "string" ||
    (!actions.has(s.action) && !(decisions && decisionLabels.has(s.action)))
  )
    return false;
  // Host checks its current, inspected grant and the exact notification generation.
  if (decisionLabels.has(s.action)) return !("text" in s) && !("value" in s);
  if (s.action === "reply")
    return (
      s.value == null &&
      typeof s.text === "string" &&
      s.text.trim().length > 0 &&
      Array.from(s.text).length <= 4000
    );
  if (s.action === "choose") return s.text == null && choice(s.value);
  if (s.action === "choose_many")
    return (
      s.text == null &&
      Array.isArray(s.value) &&
      s.value.length > 0 &&
      s.value.length <= 8 &&
      s.value.every(choice) &&
      new Set(s.value).size === s.value.length
    );
  return false;
}
export function reply(op: Operation, value: unknown, req: RequestData, decisions = false): boolean {
  if (!object(value)) return false;
  if (op !== "show")
    return (
      fields(value, ["request_id", "disposition"]) &&
      value.request_id === (req.request_id ?? req.submission?.request_id) &&
      typeof value.disposition === "string" &&
      dispositions.has(value.disposition)
    );
  const source = req.locator;
  const optionalText = (x: unknown) =>
    x == null || (typeof x === "string" && Array.from(x).length <= 4000 && !/[^\P{Cc}\n\t]/u.test(x));
  const ref = (x: unknown) =>
    x == null || (typeof x === "string" && x.length > 0 && x.length <= 256 && !/[\p{Cc}\s]/u.test(x));
  if (
    !fields(value, [
      "id",
      "mission_id",
      "session_id",
      "title",
      "body",
      "detail",
      "updated",
      "state",
      "request",
      "snoozed_until",
    ]) ||
    value.id !== source.notification_id ||
    value.updated !== source.seen_updated ||
    (value.state !== "open" && value.state !== "acknowledged") ||
    !ref(value.mission_id) ||
    value.session_id == null || !ref(value.session_id) ||
    !cleanLine(value.title, 200) ||
    !optionalText(value.body) ||
    !optionalText(value.detail) ||
    !(value.snoozed_until == null || time(value.snoozed_until))
  )
    return false;
  const r = value.request;
  if (
    !object(r) ||
    !fields(r, ["answer", "actions", "answer_path", "expires"]) ||
    r.answer_path !== "mailbox" ||
    !(r.expires == null || time(r.expires)) ||
    !Array.isArray(r.actions) ||
    r.actions.length < 1 ||
    r.actions.length > 8
  )
    return false;
  const seen = new Set<string>();
  for (const a of r.actions) {
    if (
      !object(a) ||
      !fields(a, ["id", "label", "surfaces"]) ||
      typeof a.id !== "string" ||
      (!actions.has(a.id) && !(decisions && decisionLabels.has(a.id) && a.label === decisionLabels.get(a.id))) ||
      !cleanLine(a.label, 48) ||
      !Array.isArray(a.surfaces) ||
      a.surfaces.length !== 1 ||
      a.surfaces[0] !== "ios" ||
      seen.has(a.id)
    )
      return false;
    seen.add(a.id);
  }
  const a = r.answer;
  if (!object(a) || !fields(a, ["kind", "options"], ["kind"])) return false;
  const opts = a.options ?? [];
  if (
    !Array.isArray(opts) ||
    (seen.has("choose") && a.kind !== "choice") ||
    (seen.has("choose_many") && a.kind !== "multi")
  )
    return false;
  if (a.kind === "approval")
    return decisions && value.mission_id == null && opts.length === 0 &&
      seen.size === 2 && seen.has("allow_once") && seen.has("reject_once");
  if (Array.from(seen).some(id => decisionLabels.has(id))) return false;
  if (a.kind === "choice" || a.kind === "multi")
    return opts.length >= 2 && opts.length <= 8 && opts.every(choice) && new Set(opts).size === opts.length;
  return a.kind === "text" && opts.length === 0;
}
