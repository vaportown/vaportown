// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * App Review demo account.
 *
 * Apple's reviewers cannot receive a sign-in email or pair a Mac. When both
 * APP_REVIEW_EMAIL and APP_REVIEW_CODE_SHA256 are configured, the account with
 * that email can sign in with a review code, is entitled to Vapor Pro from
 * configuration, and sees an always-online demo Mac in the relay. With either
 * value missing, nothing here changes any behaviour.
 */

export interface AppReviewEnv {
  /** Plain variable: the one email address the review code signs in. */
  readonly APP_REVIEW_EMAIL?: string;
  /** Secret: lowercase hex SHA-256 of the review code. */
  readonly APP_REVIEW_CODE_SHA256?: string;
}

export interface AppReviewConfig {
  readonly email: string;
  readonly codeSha256: string;
}

const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

/** Same normalization as the auth service: trimmed and lowercased. */
export function normalizeReviewEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** The feature is on only when both values are present and the digest is well formed. */
export function resolveAppReviewConfig(env: AppReviewEnv): AppReviewConfig | null {
  const email = normalizeReviewEmail(env.APP_REVIEW_EMAIL ?? "");
  const codeSha256 = (env.APP_REVIEW_CODE_SHA256 ?? "").trim().toLowerCase();
  if (!email || !email.includes("@") || !SHA256_HEX_RE.test(codeSha256)) return null;
  return { email, codeSha256 };
}

export function isAppReviewEmail(config: AppReviewConfig | null, email: string | null | undefined): boolean {
  return config !== null && typeof email === "string" && normalizeReviewEmail(email) === config.email;
}

/** Compares two strings in time that depends only on their lengths. */
export function timingSafeEqualText(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export async function sha256HexText(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * True only for the configured email with the matching code. The code is
 * always hashed and compared, so a wrong email and a wrong code take the
 * same path.
 */
export async function verifyAppReviewCode(
  config: AppReviewConfig | null,
  email: string,
  code: string,
): Promise<boolean> {
  const submitted = code.trim();
  const digest = await sha256HexText(submitted);
  const expected = config?.codeSha256 ?? "0".repeat(64);
  const codeMatches = timingSafeEqualText(digest, expected);
  return config !== null && submitted.length > 0 && codeMatches && isAppReviewEmail(config, email);
}

// ---------------------------------------------------------------------------
// Demo Mac
// ---------------------------------------------------------------------------

export const APP_REVIEW_DEMO_HOST_ID = "demo-mac";
export const APP_REVIEW_DEMO_HOST_NAME = "Demo Mac";
export const APP_REVIEW_DEMO_VERSION = "0.7.4";
/** Timestamps move forward once they are this old, so the demo always looks current. */
export const APP_REVIEW_DEMO_REBASE_SECS = 10 * 60;
/** Dispatch drops the oldest sessions beyond this many, so memory stays bounded. */
export const APP_REVIEW_DEMO_MAX_TASKS = 50;
/** Replies drop the oldest posts in a thread beyond this many. */
export const APP_REVIEW_DEMO_MAX_POSTS_PER_THREAD = 50;

type Row = Record<string, unknown>;

/** The host-side state the relay keeps for a connected Mac. */
export interface DemoHostState {
  accounts: Row[];
  leases: Row[];
  tasks: Row[];
  projects: Row[];
}

export interface DemoForumState {
  tasks: Row[];
  threads: Row[];
  posts: Row[];
  questions: Row[];
  decisions: Row[];
}

export interface DemoRpcResult {
  readonly status: number;
  readonly body: unknown;
  /** Pool events the relay applies to the host state and forwards to clients. */
  readonly events: readonly Row[];
}

const PROJECTS = [
  { name: "weather-app", path: "/Users/demo/src/weather-app", active_rex_session: true },
  { name: "billing-service", path: "/Users/demo/src/billing-service", active_rex_session: true },
  { name: "docs-site", path: "/Users/demo/src/docs-site", active_rex_session: false },
] as const;

function usageWindow(used: number, resetsAt: number, windowSecs: number): Row {
  return { used, resets_at_secs: resetsAt, window_secs: windowSecs };
}

function usage(now: number, fiveHour: number, weekly: number, fiveHourResetIn: number, weeklyResetIn: number, earned = false): Row {
  return {
    observed_at_secs: now - 40,
    five_hour: usageWindow(fiveHour, now + fiveHourResetIn, 18_000),
    weekly: usageWindow(weekly, now + weeklyResetIn, 604_800),
    groups: [],
    earned_reset_available: earned,
  };
}

function account(id: string, label: string, provider: "claude" | "codex", readiness: unknown, usageRow: Row, active: number): Row {
  return {
    id, label, provider, pinned_host: null, readiness, usage: usageRow,
    active_sessions: active, active_frontier_sessions: active, supports_images: true,
  };
}

interface TaskSeed {
  readonly id: string;
  readonly prompt: string;
  readonly title: string;
  readonly provider: "claude" | "codex";
  readonly project: (typeof PROJECTS)[number];
  readonly accountId: string;
  readonly state: "working" | "waiting" | "idle";
  readonly headline: string;
  readonly ageSecs: number;
  readonly idleSecs: number;
  readonly extra?: Row;
}

function task(now: number, seed: TaskSeed, index: number): Row {
  return {
    id: seed.id,
    prompt: seed.prompt,
    title: seed.title,
    provider: seed.provider,
    cwd: seed.project.path,
    project: seed.project.name,
    rex_session: seed.project.name,
    rex_window: seed.title,
    rex_block: `blk-${index + 1}`,
    account_id: seed.accountId,
    session_id: `${seed.id}-session`,
    pid: 41_200 + index,
    state: seed.state,
    headline: seed.headline,
    created_at_secs: now - seed.ageSecs,
    updated_at_secs: now - seed.idleSecs,
    host_id: APP_REVIEW_DEMO_HOST_ID,
    tier: "frontier",
    origin: "dispatch",
    ...seed.extra,
  };
}

/** Realistic fixture data for the demo Mac, relative to `now`. */
export function seedDemoHostState(now: number): DemoHostState {
  const [weather, billing, docs] = PROJECTS;
  const accounts = [
    account("claude:work", "work@example.com", "claude", "ready", usage(now, 4200, 3100, 2 * 3600 + 900, 4 * 86_400), 2),
    account("claude:personal", "personal@example.com", "claude", "ready", usage(now, 1200, 6800, 4 * 3600, 2 * 86_400), 1),
    account("codex:team", "team@example.com", "codex",
      { limited: { resets_at_secs: now + 38 * 60, reason: "5h rate limit reached" } },
      usage(now, 10_000, 5500, 38 * 60, 3 * 86_400, true), 0),
    account("codex:side", "side@example.com", "codex", "ready", usage(now, 600, 900, 3 * 3600, 6 * 86_400), 1),
  ];
  const seeds: TaskSeed[] = [
    {
      id: "demo-task-1", prompt: "Add an offline cache to the forecast screen", title: "offline-forecast",
      provider: "claude", project: weather, accountId: "claude:work", state: "working",
      headline: "Editing ForecastCache.swift", ageSecs: 18 * 60, idleSecs: 20,
    },
    {
      id: "demo-task-2", prompt: "Run the invoice migration against staging", title: "staging-migration",
      provider: "claude", project: billing, accountId: "claude:personal", state: "waiting",
      headline: "Waiting for permission to run the migration", ageSecs: 9 * 60, idleSecs: 2 * 60,
      extra: { attention: { kind: "permission", message: "Allow `npm run migrate -- --env staging`?", since_secs: now - 2 * 60 } },
    },
    {
      id: "demo-task-3", prompt: "Fix the flaky invoice rounding test", title: "fix-rounding-test",
      provider: "codex", project: billing, accountId: "codex:side", state: "working",
      headline: "Pull request #214: 5 of 7 checks passed", ageSecs: 52 * 60, idleSecs: 45,
      extra: {
        facets: {
          "vapor.landing": {
            repo: "example/billing-service", pr: 214, url: "", phase: "checking",
            checks_passed: 5, checks_total: 7, detail: "", merge: true,
          },
        },
      },
    },
    {
      id: "demo-task-4", prompt: "Write release notes for version 2.3", title: "release-notes",
      provider: "claude", project: docs, accountId: "claude:work", state: "idle",
      headline: "Drafted the 2.3 notes in CHANGELOG.md", ageSecs: 2 * 3600, idleSecs: 74 * 60,
    },
    {
      id: "demo-task-5", prompt: "Summarize the open issues labelled bug", title: "bug-summary",
      provider: "claude", project: weather, accountId: "claude:work", state: "idle",
      headline: "Summarized 12 open bugs by area", ageSecs: 3 * 3600, idleSecs: 2 * 3600,
    },
  ];
  const tasks = seeds.map((seed, index) => task(now, seed, index));
  const leases = [
    { token: 1, session_id: "demo-task-1-session", host_id: APP_REVIEW_DEMO_HOST_ID, account_id: "claude:work", provider: "claude", tier: "frontier", acquired_at_secs: now - 18 * 60, expires_at_secs: now + 300 },
    { token: 2, session_id: "demo-task-3-session", host_id: APP_REVIEW_DEMO_HOST_ID, account_id: "codex:side", provider: "codex", tier: "frontier", acquired_at_secs: now - 52 * 60, expires_at_secs: now + 300 },
  ];
  return {
    accounts,
    leases,
    tasks,
    projects: PROJECTS.map((project) => ({ ...project, host_id: APP_REVIEW_DEMO_HOST_ID })),
  };
}

export function seedDemoForumState(now: number): DemoForumState {
  return {
    tasks: [
      { id: "claim-1", project: "billing-service", title: "Fix the flaky invoice rounding test", status: "claimed", assignee: "codex:side", fence: 3 },
    ],
    threads: [
      { id: "thread-1", project: "billing-service", title: "Invoice rounding", status: "open", created_by: "codex:side", created_at_secs: now - 50 * 60, updated_at_secs: now - 6 * 60 },
      { id: "thread-2", project: "weather-app", title: "Offline forecast cache", status: "open", created_by: "claude:work", created_at_secs: now - 17 * 60, updated_at_secs: now - 4 * 60 },
    ],
    posts: [
      { id: "post-1", thread_id: "thread-1", project: "billing-service", author: "codex:side", body: "The test fails when a line total ends in exactly half a cent. Rounding now uses banker's rounding in one place and half-up in another.", created_at_secs: now - 48 * 60 },
      { id: "post-2", thread_id: "thread-1", project: "billing-service", author: "codex:side", body: "Both paths now call `roundCurrency`. Pull request #214 is open and its checks are running.", created_at_secs: now - 6 * 60 },
      { id: "post-3", thread_id: "thread-2", project: "weather-app", author: "claude:work", body: "Cached forecasts are stored per location for 6 hours. Stale entries show a timestamp instead of a spinner.", created_at_secs: now - 4 * 60 },
    ],
    questions: [
      { id: "question-1", project: "weather-app", question: "Should the offline cache keep forecasts for 6 hours or 24 hours?", author: "claude:work", audience: "owner", answer: null, answered_by: null, promoted_decision_id: null, created_at_secs: now - 5 * 60, updated_at_secs: now - 5 * 60 },
    ],
    decisions: [
      { id: "decision-1", project: "billing-service", title: "Round currency half-up", summary: "Invoices and totals use one rounding function so displayed and charged amounts agree.", status: "kept", author: "codex:side", created_at_secs: now - 2 * 86_400, updated_at_secs: now - 2 * 86_400 },
    ],
  };
}

const TIME_KEYS = new Set([
  "created_at_secs", "updated_at_secs", "since_secs", "observed_at_secs", "resets_at_secs",
  "acquired_at_secs", "expires_at_secs",
]);

/** Moves every timestamp in `value` forward by `delta` seconds, in place. */
export function shiftDemoTimes(value: unknown, delta: number): void {
  if (Array.isArray(value)) {
    for (const item of value) shiftDemoTimes(item, delta);
    return;
  }
  if (typeof value !== "object" || value === null) return;
  const row = value as Row;
  for (const [key, item] of Object.entries(row)) {
    if (TIME_KEYS.has(key) && typeof item === "number") row[key] = item + delta;
    else shiftDemoTimes(item, delta);
  }
}

function asRow(value: unknown): Row | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Row) : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function notFound(message: string): DemoRpcResult {
  return { status: 404, body: { ok: false, error: { code: "NOT_FOUND", message } }, events: [] };
}

function snapshotEvent(state: DemoHostState, now: number): Row {
  return {
    type: "snapshot",
    snapshot: { accounts: state.accounts, leases: state.leases, generated_at_secs: now, metadata: {} },
  };
}

function titleFromPrompt(prompt: string): string {
  const words = prompt.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean).slice(0, 4);
  return words.join("-") || "new-session";
}

/**
 * The demo Mac's answers to relay RPCs. It changes nothing outside the relay:
 * dispatch adds a working session, hold and unhold toggle a harness, dismiss
 * and remove delete rows, and the Forum keeps answers in memory.
 */
export class AppReviewDemoMac {
  readonly forum: DemoForumState;
  private anchorSecs: number;
  private nextTask = 6;
  private nextPost = 4;

  constructor(now: number) {
    this.anchorSecs = now;
    this.forum = seedDemoForumState(now);
  }

  /** Keeps the demo current: after ten quiet minutes every timestamp moves to now. */
  rebase(state: DemoHostState, now: number): boolean {
    const delta = now - this.anchorSecs;
    if (delta < APP_REVIEW_DEMO_REBASE_SECS) return false;
    shiftDemoTimes(state, delta);
    shiftDemoTimes(this.forum, delta);
    this.anchorSecs = now;
    return true;
  }

  handle(state: DemoHostState, method: string, rawPath: string, body: unknown, now: number): DemoRpcResult {
    const url = new URL(rawPath, "https://demo.invalid");
    const path = url.pathname;
    const input = asRow(body);
    const project = url.searchParams.get("project");

    if (method === "POST" && path === "/v1/dispatch") {
      const prompt = text(input?.["prompt"]);
      if (!prompt) return { status: 400, body: { ok: false, error: { code: "INVALID_PROMPT", message: "Enter a prompt." } }, events: [] };
      const requestedProject = text(input?.["project"]) ?? text(input?.["cwd"]);
      const target = state.projects.find((p) => p["name"] === requestedProject || p["path"] === requestedProject) ?? state.projects[0];
      const provider = text(input?.["provider"]) === "codex" ? "codex" : "claude";
      const harness = state.accounts.find((a) => a["provider"] === provider && a["readiness"] === "ready") ?? state.accounts.find((a) => a["readiness"] === "ready");
      const id = `demo-task-${this.nextTask++}`;
      const row: Row = {
        id,
        prompt: prompt.slice(0, 4000),
        title: titleFromPrompt(prompt),
        provider: harness?.["provider"] ?? provider,
        cwd: target?.["path"] ?? "/Users/demo/src",
        project: target?.["name"] ?? "demo",
        rex_session: target?.["name"] ?? "demo",
        rex_window: titleFromPrompt(prompt),
        rex_block: `blk-${id}`,
        account_id: harness?.["id"] ?? null,
        session_id: `${id}-session`,
        pid: 41_200 + this.nextTask,
        state: "working",
        headline: harness ? `Running on ${String(harness["id"])}` : "Starting",
        created_at_secs: now,
        updated_at_secs: now,
        host_id: APP_REVIEW_DEMO_HOST_ID,
        tier: "frontier",
        origin: "dispatch",
      };
      // Keep at most APP_REVIEW_DEMO_MAX_TASKS sessions: remove the oldest first.
      const overflow = state.tasks.length + 1 - APP_REVIEW_DEMO_MAX_TASKS;
      const removed = overflow > 0
        ? [...state.tasks]
          .sort((a, b) => Number(a["created_at_secs"]) - Number(b["created_at_secs"]))
          .slice(0, overflow)
          .map((t) => ({ type: "task_removed", task_id: t["id"] }))
        : [];
      return { status: 200, body: { task: row }, events: [...removed, { type: "task_updated", task: row }] };
    }

    const taskMatch = /^\/v1\/tasks\/([^/]+)(\/focus)?$/.exec(path);
    if (taskMatch) {
      const id = decodeURIComponent(taskMatch[1]!);
      const row = state.tasks.find((t) => t["id"] === id);
      if (!row) return notFound("No session with that ID on the demo Mac.");
      if (taskMatch[2] && method === "POST") {
        return {
          status: 200,
          body: {
            focused_block: true, needs_app_activate: false, rex_session: row["rex_session"],
            rex_window: row["rex_window"] ?? null, rex_block: row["rex_block"] ?? null, rex_session_label: row["project"],
          },
          events: [],
        };
      }
      if (!taskMatch[2] && method === "DELETE") {
        return { status: 200, body: { dismissed: true }, events: [{ type: "task_removed", task_id: id }] };
      }
    }

    const accountMatch = /^\/v1\/accounts\/([^/]+?)(?:\/(hold|unhold|claim-reset))?$/.exec(path);
    if (accountMatch) {
      const id = decodeURIComponent(accountMatch[1]!);
      const action = accountMatch[2];
      const row = state.accounts.find((a) => a["id"] === id);
      if (!row) return notFound("No harness with that ID on the demo Mac.");
      if (method === "POST" && action === "hold") {
        const next = { ...row, readiness: { held: { reason: text(input?.["reason"]) ?? "Held from Vapor" } } };
        return { status: 200, body: { ok: true, account: next }, events: [{ type: "account_updated", account: next }] };
      }
      if (method === "POST" && action === "unhold") {
        const used = asRow(asRow(row["usage"])?.["five_hour"]);
        const limited = typeof used?.["used"] === "number" && used["used"] >= 10_000;
        const readiness = limited ? { limited: { resets_at_secs: used!["resets_at_secs"], reason: "5h rate limit reached" } } : "ready";
        const next = { ...row, readiness };
        return { status: 200, body: { ok: true, account: next }, events: [{ type: "account_updated", account: next }] };
      }
      if (method === "POST" && action === "claim-reset") {
        const current = asRow(row["usage"]);
        if (current?.["earned_reset_available"] !== true) {
          return {
            status: 200,
            body: { account_id: id, provider: row["provider"], status: "unavailable", reason: "This harness has no earned reset to claim.", claim_url: null, source: "demo" },
            events: [],
          };
        }
        const fiveHour = asRow(current["five_hour"]);
        const next = {
          ...row,
          readiness: "ready",
          usage: { ...current, observed_at_secs: now, earned_reset_available: false, five_hour: { ...fiveHour, used: 0, resets_at_secs: now + 18_000 } },
        };
        return {
          status: 200,
          body: { account_id: id, provider: row["provider"], status: "restored", reason: null, claim_url: null, source: "demo" },
          events: [{ type: "account_updated", account: next }],
        };
      }
      if (method === "DELETE" && !action) {
        const revoked = state.leases.filter((l) => l["account_id"] === id).length;
        const remaining: DemoHostState = {
          ...state,
          accounts: state.accounts.filter((a) => a["id"] !== id),
          leases: state.leases.filter((l) => l["account_id"] !== id),
        };
        return { status: 200, body: { removed: true, revoked_leases: revoked }, events: [snapshotEvent(remaining, now)] };
      }
    }

    if (method === "POST" && path === "/v1/probe") {
      const accounts = state.accounts.map((a) => {
        const current = asRow(a["usage"]);
        return current ? { ...a, usage: { ...current, observed_at_secs: now } } : a;
      });
      const event = snapshotEvent({ ...state, accounts }, now);
      return { status: 200, body: event["snapshot"], events: [event] };
    }

    if (method === "GET" && (path === "/v1/forum" || path === "/v1/forum/snapshot")) {
      const only = (rows: Row[]) => (project ? rows.filter((r) => r["project"] === project) : rows);
      return {
        status: 200,
        body: {
          tasks: only(this.forum.tasks), threads: only(this.forum.threads), posts: only(this.forum.posts),
          questions: only(this.forum.questions), decisions: only(this.forum.decisions),
        },
        events: [],
      };
    }
    if (method === "GET" && path === "/v1/forum/threads") {
      return { status: 200, body: project ? this.forum.threads.filter((t) => t["project"] === project) : this.forum.threads, events: [] };
    }
    if (method === "POST" && path === "/v1/forum/posts") {
      const threadId = text(input?.["thread_id"]);
      const thread = this.forum.threads.find((t) => t["id"] === threadId);
      const markdown = text(input?.["body_md"]);
      if (!thread || !markdown) return { status: 400, body: { ok: false, error: { code: "INVALID_POST", message: "Choose a thread and write a reply." } }, events: [] };
      const post: Row = {
        id: `post-${this.nextPost++}`, thread_id: thread["id"], project: thread["project"],
        author: text(input?.["author_label"]) ?? "owner", body: markdown.slice(0, 8000), created_at_secs: now,
      };
      this.forum.posts.push(post);
      const inThread = this.forum.posts.filter((p) => p["thread_id"] === thread["id"]);
      if (inThread.length > APP_REVIEW_DEMO_MAX_POSTS_PER_THREAD) {
        const dropped = new Set(inThread.slice(0, inThread.length - APP_REVIEW_DEMO_MAX_POSTS_PER_THREAD));
        this.forum.posts = this.forum.posts.filter((p) => !dropped.has(p));
      }
      thread["updated_at_secs"] = now;
      return { status: 200, body: post, events: [] };
    }
    const questionMatch = /^\/v1\/forum\/questions\/([A-Za-z0-9_-]+)(\/answer)?$/.exec(path);
    if (questionMatch) {
      const question = this.forum.questions.find((q) => q["id"] === questionMatch[1]);
      if (!question) return notFound("No Forum question with that ID on the demo Mac.");
      if (method === "GET" && !questionMatch[2]) return { status: 200, body: question, events: [] };
      if (method === "POST" && questionMatch[2]) {
        const answer = text(input?.["answer"]);
        if (!answer) return { status: 400, body: { ok: false, error: { code: "INVALID_ANSWER", message: "Write an answer." } }, events: [] };
        question["answer"] = answer.slice(0, 8000);
        question["answered_by"] = "owner";
        question["updated_at_secs"] = now;
        return { status: 200, body: question, events: [] };
      }
    }

    return notFound("The demo Mac does not support this request.");
  }
}
