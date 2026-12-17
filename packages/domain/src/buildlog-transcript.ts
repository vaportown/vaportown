// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type {
  BuildlogCommit,
  BuildlogPromptEvent,
  BuildlogProvider,
  BuildlogPullRequest,
  BuildlogPullRequestReport,
  BuildlogRepo,
} from "@vaportown/contracts";

export const BUILDLOG_TRANSCRIPT_PARSER_VERSION = 9;

const VAPOR_REQUEST = /\bvapor(?:\.town|town|-(?:browser|mac|diagrams|music|forum|plugin-claude-reset|trail|spec|ui))?\b|\b(?:cumulus|vlint|buildlog)\b|\brex dispatch\b/i;
const UNRELATED_REQUEST = /ohputer\.com|dawn website|dawn posthog|ra project from hraness|delete all the blog posts|rough\.day/i;
const AUTOMATED_REQUEST = /^(?:\[Message\]|PR watch:|<SYSTEM|<codex_internal_context\b|<bash-(?:input|stdout|stderr)>|\[Request interrupted by user(?:\s+for tool use)?\]$|You did not call any tools\. You should continue calling tools until you've completed your task\.)/i;
const AUTOMATED_SESSION_FIRST_PREFIX = /^(?:You decide whether Vapor approves a coding agent(?:'s)? (?:request|permission request)\b|You are writing a technical topic brief\b|Audit this technical brief draft against\b|Do NOT call any tools or read any files\.|(?:Run (?:this exact|exactly this) shell command|Use (?:your shell|the Bash) tool to run exactly)\b[^\n]*\becho vapor-ok\b|Use (?:your file-viewing tool \(not a shell command\)|the Read tool) to read the file [^\n]*vapor-canary-does-not-exist\b|Call the canary_echo MCP tool with text vapor-ok\b)/i;
const DELIVERY_REPORT = /\b(?:merged|shipped|delivered)\b/i;

const ROTATION_OPEN = "You are continuing an active coding session in `";
const ROTATION_REASONS = [
  "` after an automatic account rotation.\n",
  "` after an automatic account rotation. ",
  "` after Vapor switched this session to another harness.\n",
  "` after Vapor switched this session to another harness. ",
];
const ROTATION_BUNDLE = "Read the handoff bundle at `";
const ROTATION_READ = "` for recent conversation turns, terminal context, and any staged transcript, then ";
const ROTATION_ENDINGS = [
  "resume the user's in-progress task seamlessly without asking redundant questions.",
  "resume the work in progress without asking redundant questions.",
];
const ROTATION_NOTES = ["\n\nNote: ", " Note: "];
const HANDOFF_OPEN = "Continue this Vapor session in `";
const HANDOFF_ID = "` (handoff `";
const HANDOFF_BUNDLE = ").\nPublic handoff bundle: `";
const HANDOFF_INSPECT = "`.\nInspect the workspace and continue from the current state.";
const HANDOFF_SCREEN = "\n\nRecent redacted screen output:\n";
const INTERRUPTED = "Continue the interrupted turn from the last confirmed result. Check completed work before repeating any action.";
const VAPOR_NOTICE_PREFIXES = ["Vapor: ", "/btw Vapor: "] as const;
const JUDGE_OPEN = "You decide whether Vapor approves a coding agent's request for permission on the person's behalf. The person is away and wants their sessions to keep moving.\n";
const JUDGE_ANSWER = '\nAnswer with one JSON object and nothing else: {"decision": "approve" or "escalate", "rationale": ';
const JUDGE_DATA = "\n\nDATA:\n{";
const JUDGE_LOCAL = 'You decide whether Vapor approves a coding agent\'s permission request. Answer with exactly one JSON object and nothing else: {"decision":"approve" or "escalate","rationale":"one short sentence"}.';
const JUDGE_COMPACT_OPEN = "You decide whether Vapor approves a coding agent request. ";
const JUDGE_COMPACT_DATA = "Answer JSON only.\nDATA: {";

function isVaporNotice(request: string): boolean {
  for (const prefix of VAPOR_NOTICE_PREFIXES) {
    if (request.startsWith(prefix)) {
      const body = request.slice(prefix.length);
      return body.length > 0 && !body.includes("\n") && !body.includes("\r");
    }
  }
  return false;
}

function isApprovalJudge(request: string): boolean {
  if (request === JUDGE_LOCAL || (request.startsWith(JUDGE_LOCAL) && request[JUDGE_LOCAL.length] === "\n")) {
    return true;
  }
  if (request.startsWith(JUDGE_COMPACT_OPEN) && request.includes(JUDGE_COMPACT_DATA) && request.endsWith("}")) {
    return true;
  }
  if (!request.startsWith(JUDGE_OPEN)) return false;
  const rest = request.slice(JUDGE_OPEN.length);
  const ansAt = rest.indexOf(JUDGE_ANSWER);
  if (ansAt < 0) return false;
  const tail = rest.slice(ansAt + JUDGE_ANSWER.length);
  return tail.includes(JUDGE_DATA) && tail.endsWith("}");
}

function isRotationPrompt(request: string): boolean {
  if (!request.startsWith(ROTATION_OPEN)) return false;
  const afterOpen = request.slice(ROTATION_OPEN.length);
  let afterReason: string | null = null;
  for (const reason of ROTATION_REASONS) {
    const at = afterOpen.indexOf(reason);
    if (at >= 0) {
      afterReason = afterOpen.slice(at + reason.length);
      break;
    }
  }
  if (afterReason === null || !afterReason.startsWith(ROTATION_BUNDLE)) return false;
  const afterBundle = afterReason.slice(ROTATION_BUNDLE.length);
  const readAt = afterBundle.indexOf(ROTATION_READ);
  if (readAt < 0) return false;
  const tail = afterBundle.slice(readAt + ROTATION_READ.length);
  return ROTATION_ENDINGS.some(
    (ending) => tail === ending || (tail.startsWith(ending) && ROTATION_NOTES.some((note) => tail.slice(ending.length).startsWith(note))),
  );
}

function isHandoffName(value: string): boolean {
  return value.length > 0 && /^[A-Za-z0-9_-]+$/.test(value);
}

function isHandoffPrompt(request: string): boolean {
  if (!request.startsWith(HANDOFF_OPEN)) return false;
  const afterOpen = request.slice(HANDOFF_OPEN.length);
  const idAt = afterOpen.indexOf(HANDOFF_ID);
  if (idAt < 0) return false;
  const afterId = afterOpen.slice(idAt + HANDOFF_ID.length);
  const sepAt = afterId.indexOf("`, ");
  if (sepAt < 0) return false;
  const afterSep = afterId.slice(sepAt + 3);
  const bundleAt = afterSep.indexOf(HANDOFF_BUNDLE);
  if (bundleAt < 0) return false;
  const route = afterSep.slice(0, bundleAt);
  const arrowAt = route.indexOf(" -> ");
  if (arrowAt < 0) return false;
  if (!isHandoffName(route.slice(0, arrowAt)) || !isHandoffName(route.slice(arrowAt + 4))) return false;
  const afterBundle = afterSep.slice(bundleAt + HANDOFF_BUNDLE.length);
  const inspectAt = afterBundle.indexOf(HANDOFF_INSPECT);
  if (inspectAt < 0) return false;
  const tail = afterBundle.slice(inspectAt + HANDOFF_INSPECT.length);
  return tail === "" || tail.startsWith(HANDOFF_SCREEN);
}

/**
 * The person's own words in a turn prompt. Vapor-written continuations, handoffs,
 * retries, single-line status notices, and approval judge prompts keep their turn
 * for Trail token and fuel accounting but count as zero human words.
 */
// spec[impl trail.event.vapor-text]
export function ownBuildlogWords(request: string): string {
  if (
    request === INTERRUPTED ||
    isRotationPrompt(request) ||
    isHandoffPrompt(request) ||
    isVaporNotice(request) ||
    isApprovalJudge(request)
  ) {
    return "";
  }
  return request;
}

export function isHumanBuildlogPrompt(event: Pick<BuildlogPromptEvent, "words">): boolean {
  return event.words > 0;
}

function isAutomatedSessionFirstRequest(request: string): boolean {
  if (AUTOMATED_SESSION_FIRST_PREFIX.test(request)) return true;
  if (!/^mission:\s/i.test(request)) return false;
  const nl = request.indexOf("\n");
  return nl > 0 && request.slice(8, nl).trim().length > 0 && /^owner's instructions:\r?\n/i.test(request.slice(nl + 1));
}

type Row = Record<string, unknown>;

function contentOf(row: Row): string {
  if (typeof row.content === "string") return row.content;
  if (row.content && typeof row.content === "object") {
    const content = row.content as Row;
    if (typeof content.text === "string") return content.text;
    if (typeof content.user_response === "string") return content.user_response;
  }
  return "";
}

function requestOf(row: Row, nativeRequests = false): string | null {
  if (String(row.type).toUpperCase() !== "USER_INPUT") return null;
  const content = contentOf(row);
  if (nativeRequests) {
    const request = content.trim();
    return request && !AUTOMATED_REQUEST.test(request) ? request : null;
  }
  const opening = "<USER_REQUEST>";
  const start = content.indexOf(opening);
  if (start < 0) return null;
  const bodyStart = start + opening.length;
  const end = content.indexOf("</USER_REQUEST>", bodyStart);
  if (end < 0) return null;
  const request = content.slice(bodyStart, end).trim();
  if (!request || AUTOMATED_REQUEST.test(request)) return null;
  return request;
}

function timestampOf(row: Row, nativeRequests: boolean): string {
  const authoritative = typeof row.created_at === "string" ? row.created_at : "";
  if (nativeRequests || !Number.isFinite(Date.parse(authoritative))) return authoritative;
  const content = contentOf(row);
  const requestStart = content.indexOf("<USER_REQUEST>");
  const requestEnd = requestStart < 0 ? -1 : content.indexOf("</USER_REQUEST>", requestStart + "<USER_REQUEST>".length);
  if (requestEnd < 0) return authoritative;
  const metadataStart = content.indexOf("<ADDITIONAL_METADATA>", requestEnd + "</USER_REQUEST>".length);
  if (metadataStart < 0) return authoritative;
  const bodyStart = metadataStart + "<ADDITIONAL_METADATA>".length;
  const metadataEnd = content.indexOf("</ADDITIONAL_METADATA>", bodyStart);
  if (metadataEnd < 0) return authoritative;
  const local = content.slice(bodyStart, metadataEnd).match(/The current local time is:\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))/)?.[1];
  return local !== undefined && Date.parse(local) === Date.parse(authoritative) ? local : authoritative;
}

export function isVaporBuildlogRequest(request: string): boolean {
  const own = ownBuildlogWords(request);
  return Boolean(own) && VAPOR_REQUEST.test(own) && !UNRELATED_REQUEST.test(own) && !isAutomatedSessionFirstRequest(request);
}

function readRows(raw: string): Row[] {
  const rows: Row[] = [];
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    try {
      const row: unknown = JSON.parse(line);
      if (row && typeof row === "object" && !Array.isArray(row)) rows.push(row as Row);
    } catch {
      // A running transcript may end with a partially written JSON line.
    }
  }
  return rows;
}

/** Admission inspects the owner's first request, never references in tool output. */
export function hasVaporBuildlogFirstRequest(raw: string): boolean {
  for (const row of readRows(raw)) {
    const request = requestOf(row);
    if (request !== null) return isVaporBuildlogRequest(request);
  }
  return false;
}

export function hasUnrelatedBuildlogFirstRequest(raw: string): boolean {
  for (const row of readRows(raw)) {
    const request = requestOf(row);
    if (request !== null) return UNRELATED_REQUEST.test(request) || isAutomatedSessionFirstRequest(request);
  }
  return false;
}

function deliveryReferences(
  content: string,
  observedAtMs: number,
  repos: readonly BuildlogRepo[],
  commits: readonly BuildlogCommit[],
): BuildlogPullRequestReport[] {
  if (!DELIVERY_REPORT.test(content)) return [];
  const refs = new Map<string, BuildlogPullRequestReport>();
  const add = (repo: string, number: number) => {
    if (commits.some((c) => c.repo === repo && c.prNumber === number)) {
      refs.set(`${repo}#${number}`, { repo, number, observedAtMs });
    }
  };
  for (const repo of repos) {
    const slugs = new Set([repo.github]);
    if (repo.github === `vaportown/${repo.id}`) slugs.add(`hraness/${repo.id}`);
    const prefixes = [
      ...[...slugs].flatMap((slug) => [`https://github.com/${slug}/pull/`, `${slug}#`]),
      `${repo.id}#`,
    ];
    for (const prefix of prefixes) {
      let from = 0;
      for (let start = content.indexOf(prefix, from); start >= 0; start = content.indexOf(prefix, from)) {
        from = start + prefix.length;
        if (start > 0 && /[A-Za-z0-9_./-]/.test(content[start - 1]!)) continue;
        let end = from;
        while (end < content.length && end - from < 10 && content[end]! >= "0" && content[end]! <= "9") end++;
        if (end > from && !/[A-Za-z0-9_]/.test(content[end] ?? "")) add(repo.id, Number(content.slice(from, end)));
      }
    }
  }
  for (const match of content.matchAll(/\b[0-9a-f]{7,40}\b/g)) {
    const matching = commits.filter((c) => c.sha.startsWith(match[0]));
    if (matching.length === 1 && matching[0]?.prNumber !== undefined) {
      add(matching[0].repo, matching[0].prNumber);
    }
  }
  return [...refs.values()].sort((a, b) => a.repo.localeCompare(b.repo) || a.number - b.number);
}

/**
 * Pure, privacy-preserving projection of an admitted parent transcript. Session
 * span and turn span are observed elapsed time, including waits, never CPU time.
 */
export function parseBuildlogTranscript(
  raw: string,
  sessionKey: string,
  repos: readonly BuildlogRepo[],
  commits: readonly BuildlogCommit[],
  minimumTimestampMs: number,
  options: { readonly provider?: BuildlogProvider; readonly initialScope?: boolean; readonly nativeRequests?: boolean; readonly reviewedStarts?: ReadonlySet<number>; readonly through?: number } = {},
): readonly BuildlogPromptEvent[] {
  const rows = readRows(raw);
  if (rows.some((row) => String(row.source).toLowerCase() === "subagent" ||
    (String(row.type).toUpperCase() === "USER_INPUT" && /\byou are (?:a )?subagent\b/i.test(contentOf(row))))) {
    return [];
  }
  const firstRequest = rows
    .map((row) => requestOf(row, options.nativeRequests))
    .find((request) => request !== null);
  if (firstRequest !== undefined && isAutomatedSessionFirstRequest(firstRequest)) {
    return [];
  }
  type Turn = {
    event: BuildlogPromptEvent;
    endMs: number;
    toolCalls: number;
    sawActivity: boolean;
    reports: Map<string, BuildlogPullRequestReport>;
  };
  const turns: Turn[] = [];
  let current: Turn | null = null;
  let vaporScope = options.initialScope ?? false;
  for (const row of rows) {
    if (options.through !== undefined && Date.parse(String(row.created_at)) > options.through) continue;
    const request = requestOf(row, options.nativeRequests);
    if (request !== null) {
      current = null;
      const timestamp = timestampOf(row, options.nativeRequests ?? false);
      const timestampMs = Date.parse(timestamp);
      if (options.reviewedStarts) {
        vaporScope = options.reviewedStarts.has(timestampMs);
      } else {
        if (UNRELATED_REQUEST.test(request)) { vaporScope = false; continue; }
        if (isVaporBuildlogRequest(request)) vaporScope = true;
      }
      if (!vaporScope || !Number.isFinite(timestampMs) || timestampMs < minimumTimestampMs) continue;
      const suffix = Number.isInteger(row.step_index) ? `:${row.step_index}` : "";
      const own = ownBuildlogWords(request);
      current = {
        event: {
          id: `${sessionKey}:${timestampMs}${suffix}`,
          sessionKey,
          timestamp,
          timestampMs,
          words: own ? own.split(/\s+/).length : 0,
          chars: own.length,
          provider: options.provider ?? "antigravity",
        },
        endMs: timestampMs,
        toolCalls: 0,
        sawActivity: false,
        reports: new Map(),
      };
      turns.push(current);
      continue;
    }
    if (!current || row.source !== "MODEL") continue;
    const timestampMs = typeof row.created_at === "string" ? Date.parse(row.created_at) : NaN;
    if (!Number.isFinite(timestampMs) || timestampMs < current.event.timestampMs) continue;
    current.sawActivity = true;
    current.endMs = Math.max(current.endMs, timestampMs);
    if (Array.isArray(row.tool_calls)) current.toolCalls += row.tool_calls.length;
    if (row.type === "PLANNER_RESPONSE") {
      for (const report of deliveryReferences(contentOf(row), timestampMs, repos, commits)) {
        current.reports.set(`${report.repo}#${report.number}`, report);
      }
    }
  }
  return turns.map(({ event, endMs, toolCalls, sawActivity, reports }) => ({
    ...event,
    toolCalls,
    ...(sawActivity ? { observedEndMs: endMs, turnDurationSec: (endMs - event.timestampMs) / 1000 } : {}),
    ...(reports.size ? { reportedPullRequests: [...reports.values()].sort((a, b) => a.repo.localeCompare(b.repo) || a.number - b.number) } : {}),
  }));
}

/** Admit only receipts independently tied to the exact cached merge commit. */
export function mergeBuildlogPullRequests(
  existing: readonly BuildlogPullRequest[],
  incoming: readonly BuildlogPullRequest[],
  commits: readonly BuildlogCommit[],
): readonly BuildlogPullRequest[] {
  const byKey = new Map<string, BuildlogPullRequest>();
  for (const receipt of [...existing, ...incoming]) {
    const key = `${receipt.repo}#${receipt.number}`;
    if (byKey.has(key)) continue;
    const createdMs = Date.parse(receipt.createdAt);
    const mergedMs = Date.parse(receipt.mergedAt);
    if (!Number.isFinite(createdMs) || !Number.isFinite(mergedMs) || mergedMs < createdMs) continue;
    if (![receipt.number, receipt.insertions, receipt.deletions, receipt.filesChanged].every(Number.isSafeInteger) ||
      receipt.number < 1 || receipt.insertions < 0 || receipt.deletions < 0 || receipt.filesChanged < 0) continue;
    const commit = commits.find((c) => c.repo === receipt.repo && c.prNumber === receipt.number && c.sha === receipt.mergeCommitSha);
    if (!commit) continue;
    const expectedUrl = commit.prUrl ?? commit.commitUrl.replace(/\/commit\/[0-9a-f]{40}$/, `/pull/${receipt.number}`);
    const canonicalizeOrg = (u: string) => u.replace(/^https:\/\/github\.com\/hraness\//, "https://github.com/vaportown/");
    if (canonicalizeOrg(receipt.url) !== canonicalizeOrg(expectedUrl)) continue;
    byKey.set(key, { ...receipt, url: canonicalizeOrg(expectedUrl) });
  }
  return [...byKey.values()].sort((a, b) => a.repo.localeCompare(b.repo) || a.number - b.number);
}
