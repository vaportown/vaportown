// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Use a separate route so a host that only understands focus by ID
// cannot silently discard the dispatch receipt.
const keys = ["host_id", "task_id", "created_at_secs", "provider", "pid", "session_id", "account_id",
  "rex_session", "rex_window", "rex_block", "prompt_sha256", "cwd_sha256", "project_sha256"] as const;
const encoder = new TextEncoder();

function identifier(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.trim() === value &&
    !/[\p{Cc}\p{Cs}]/u.test(value) && encoder.encode(value).length <= 2048;
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** This flat object contains only strings, integers and explicit nulls.
 * Count members before JSON.parse's duplicate-key collapse can matter.
 * Reject fractions and exponents even if rounding yields a safe integer. */
function unambiguous(source: string): boolean {
  let quoted = false;
  let members = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted && c === "\\") i++;
    else if (c === '"') quoted = !quoted;
    else if (!quoted && c === ":") members++;
    else if (!quoted && (c === "." || c === "E" || c === "e" || c === "-")) return false;
  }
  return members === keys.length;
}

// spec[impl mission.reader.target]
export function confirmedFocus(query: URLSearchParams, encodedId: string, bytes: Uint8Array) {
  const host = query.get("host_id");
  if (query.size !== 1 || !identifier(host) || host.length > 256 || bytes.byteLength > 8192) return null;
  let id: string;
  let input: unknown;
  try {
    id = decodeURIComponent(encodedId);
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!unambiguous(raw)) return null;
    input = JSON.parse(raw);
  } catch { return null; }
  if (!identifier(id) || id === "." || id === ".." || id.includes("/") || id.includes("\\") ||
      !object(input) || !keys.every(key => Object.hasOwn(input, key)) ||
      input.host_id !== host || input.task_id !== id ||
      typeof input.created_at_secs !== "number" || !Number.isSafeInteger(input.created_at_secs) || input.created_at_secs < 0 ||
      (input.pid !== null && !(typeof input.pid === "number" && Number.isInteger(input.pid) && input.pid > 0 && input.pid <= 0xffffffff)) ||
      (input.provider !== "codex" && input.provider !== "claude" && input.provider !== "antigravity") ||
      !identifier(input.rex_block) || !identifier(input.rex_session) ||
      (input.rex_window !== null && !identifier(input.rex_window)) ||
      ![input.session_id, input.account_id].every(value => value === null || identifier(value)) ||
      ![input.prompt_sha256, input.project_sha256, input.cwd_sha256].every(hash =>
        typeof hash === "string" && /^[0-9a-f]{64}$/.test(hash))) return null;
  const pane = { block: input.rex_block, session: input.rex_session, window: input.rex_window };
  return { host, path: "/v1/tasks/" + encodeURIComponent(id) + "/focus-confirmed", input, pane };
}

/** Forward only the pane result. Labels and diagnostic text stay on the host. */
export function confirmedFocusResult(value: unknown, pane: { block: string; session: string; window: string | null }) {
  if (!object(value) || value.focused_block !== true || value.rex_block !== pane.block ||
      typeof value.needs_app_activate !== "boolean" || value.rex_session !== pane.session ||
      (pane.window !== null && value.rex_window !== pane.window) ||
      (value.rex_window !== null && !identifier(value.rex_window))) return null;
  return {
    focused_block: true, needs_app_activate: value.needs_app_activate,
    rex_session: pane.session, rex_window: value.rex_window, rex_block: pane.block,
  };
}
