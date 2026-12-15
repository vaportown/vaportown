#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Read-only deep X home-feed scanner using Vapor Browser (`--profile x`).
 *
 * Prefers the versioned `x.timeline.read@1` capability (`feed: "both"`) and
 * `x.thread.read@1` for top unlinked self-reply links, falling back to DOM
 * scrolling when an older `vapor-browser` binary lacks `op`. Personal X
 * bookmarks are never read by this pipeline.
 *
 * Raw feed captures remain strictly in local private state under:
 *   ~/.local/state/vapor/missions/vaportown-news/candidates-x.json
 *
 * Usage:
 *   node --import tsx scripts/news-x-scan.mjs [--profile x] [--scrolls 28] [--handoff]
 */

import { mapLimit, writeState } from "./news-state.mjs";
import { fetchBytes } from "./news-http.mjs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const STATE_DIR =
  process.env.VAPOR_NEWS_STATE_DIR ??
  resolve(homedir(), ".local/state/vapor/missions/vaportown-news");
const X_CANDIDATES_PATH = resolve(STATE_DIR, "candidates-x.json");
const HANDOFF_STATE_PATH = resolve(STATE_DIR, "x-handoff.json");

function optionValue(args, name) {
  const idx = args.indexOf(name);
  return idx >= 0 ? args[idx + 1] : undefined;
}

function runVaporBrowser(args, timeoutMs = 25_000) {
  return execFileSync("vapor-browser", args, {
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function parseJsonSafe(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function parseCompactCount(raw) {
  if (typeof raw !== "string") return 0;
  const clean = raw.trim().replace(/,/g, "");
  if (!clean) return 0;
  const match = /^(\d+(?:\.\d+)?)\s*([KkMmBb])?$/.exec(clean);
  if (!match) return 0;
  const base = Number.parseFloat(match[1]);
  if (!Number.isFinite(base)) return 0;
  const unit = (match[2] ?? "").toUpperCase();
  if (unit === "K") return Math.round(base * 1_000);
  if (unit === "M") return Math.round(base * 1_000_000);
  if (unit === "B") return Math.round(base * 1_000_000_000);
  return Math.round(base);
}

function sleepMs(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function checkExistingHandoff() {
  if (!existsSync(HANDOFF_STATE_PATH)) return null;
  const saved = parseJsonSafe(readFileSync(HANDOFF_STATE_PATH, "utf8"));
  if (!saved?.id) return null;
  try {
    const status = parseJsonSafe(runVaporBrowser(["handoff", "status", saved.id]));
    return status;
  } catch {
    return null;
  }
}

const EXTRACT_TWEETS_JS = `(() => {
  const parseMetricFromAria = (aria, labelPattern) => {
    if (!aria) return 0;
    const re = new RegExp("(\\\\d[\\\\d,.]*)\\\\s*" + labelPattern, "i");
    const m = re.exec(aria);
    if (!m) return 0;
    return Number(String(m[1]).replace(/,/g, "")) || 0;
  };
  const parseCompact = (txt) => {
    if (!txt) return 0;
    const clean = txt.trim().replace(/,/g, "");
    const m = /^(\\d+(?:\\.\\d+)?)\\s*([KkMmBb])?$/.exec(clean);
    if (!m) return 0;
    const n = parseFloat(m[1]);
    const u = (m[2] || "").toUpperCase();
    return Math.round(n * (u === "B" ? 1e9 : u === "M" ? 1e6 : u === "K" ? 1e3 : 1));
  };
  const profileLink = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
  const viewerHandle = profileLink ? (profileLink.getAttribute("href") || "").replace(/^\\//, "") : null;
  const loggedOut =
    location.pathname.startsWith("/i/flow/login") ||
    location.pathname === "/login" ||
    (!viewerHandle && document.querySelectorAll('article[data-testid="tweet"]').length === 0);

  const articles = Array.from(document.querySelectorAll('article[data-testid="tweet"]'));
  const rows = [];
  for (const art of articles) {
    // Skip promoted ads
    const spans = Array.from(art.querySelectorAll("span")).map((s) => (s.textContent || "").trim());
    if (spans.includes("Ad") || spans.includes("Promoted") ||
        art.querySelector('[aria-label*="protected" i], [data-testid="icon-lock"]')) continue;

    const timeEl = art.querySelector("time[datetime]");
    const publishedAt = timeEl ? timeEl.getAttribute("datetime") : null;
    const statusAnchor = timeEl ? timeEl.closest("a[href*='/status/']") : art.querySelector("a[href*='/status/']");
    const statusHref = statusAnchor ? statusAnchor.getAttribute("href") : null;
    if (!statusHref || !publishedAt) continue;

    const statusMatch = /^\\/?([A-Za-z0-9_]{1,15})\\/status\\/(\\d+)/.exec(statusHref);
    if (!statusMatch) continue;
    const authorHandle = statusMatch[1];
    const tweetId = statusMatch[2];

    const textNodes = Array.from(art.querySelectorAll('[data-testid="tweetText"]'));
    const mainText = textNodes.map((n) => (n.innerText || n.textContent || "").trim()).filter(Boolean).join(" — ");
    if (mainText.length < 20) continue;

    // Collect external links (cards, GitHub, arXiv, blog posts) without clicking
    const anchors = Array.from(art.querySelectorAll("a[href]"));
    const externalUrls = [];
    for (const a of anchors) {
      const href = a.getAttribute("href") || "";
      const titleAttr = a.getAttribute("title") || "";
      const candidate = /^https?:\\/\\//i.test(titleAttr) ? titleAttr : href;
      if (!/^https?:\\/\\//i.test(candidate)) continue;
      try {
        const u = new URL(candidate);
        if (
          u.hostname === "x.com" ||
          u.hostname.endsWith(".x.com") ||
          u.hostname === "twitter.com" ||
          u.hostname.endsWith(".twitter.com")
        ) {
          continue;
        }
        externalUrls.push(u.href);
      } catch {}
    }

    const group = art.querySelector('[role="group"][aria-label]');
    const groupAria = group ? group.getAttribute("aria-label") || "" : "";
    const metricText = (tid) => {
      const el = art.querySelector('[data-testid="' + tid + '"]');
      return el ? parseCompact(el.innerText || el.textContent || "") : 0;
    };

    const replies = parseMetricFromAria(groupAria, "repl(?:y|ies)") || metricText("reply");
    const reposts = parseMetricFromAria(groupAria, "repost") || metricText("retweet");
    const likes = parseMetricFromAria(groupAria, "like") || metricText("like");
    const bookmarks = parseMetricFromAria(groupAria, "bookmark") || metricText("bookmark");
    let views = parseMetricFromAria(groupAria, "view");
    if (!views) {
      const analyticsAnchor = art.querySelector("a[href$='/analytics']");
      if (analyticsAnchor) views = parseCompact(analyticsAnchor.innerText || analyticsAnchor.textContent || "");
    }

    const hasVideo = Boolean(art.querySelector("video, [data-testid='videoPlayer'], [data-testid='videoComponent']"));
    const hasCard = Boolean(art.querySelector("[data-testid='card.wrapper']"));
    const hasPhoto = Boolean(art.querySelector("[data-testid='tweetPhoto']"));
    const mediaKind = hasVideo && externalUrls.length > 0 ? "demo" : hasVideo ? "video" : hasCard || hasPhoto ? "image" : "text";

    rows.push({
      tweetId,
      authorHandle,
      publishedAt,
      text: mainText.slice(0, 1400),
      permalink: "https://x.com/" + authorHandle + "/status/" + tweetId,
      externalUrls: Array.from(new Set(externalUrls)).slice(0, 4),
      mediaKind,
      metrics: {
        xReplies: replies,
        xReposts: reposts,
        xLikes: likes,
        xBookmarks: bookmarks,
        xViews: views || Math.max(500, likes * 38),
      },
    });
  }
  return { loggedOut, viewerHandle, count: rows.length, rows };
})()`;

// Only follow links the author supplied. Searching fragments of a home
// timeline or guessing an account's identity would disclose it to third parties.
export function linkedArtifact(post) {
  const text = String(post.text ?? "");
  // Bare owner/repo or domain/path written in tweet text without https://
  const bareGh = /\bgithub\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i.exec(text);
  if (bareGh) return `https://github.com/${bareGh[1].replace(/[.…]+$/, "")}`;
  const bareHf = /\bhuggingface\.co\/((?:datasets\/|spaces\/)?[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i.exec(text);
  if (bareHf) return `https://huggingface.co/${bareHf[1].replace(/[.…]+$/, "")}`;
  const bareArxiv = /\barxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5})/i.exec(text);
  if (bareArxiv) return `https://arxiv.org/abs/${bareArxiv[1]}`;

  return null;
}

async function resolveShortUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== "t.co") return rawUrl;
    const { finalUrl } = await fetchBytes(rawUrl, { timeoutMs: 5_000, maxBytes: 1, truncate: true });
    return new URL(finalUrl).hostname !== "t.co" ? finalUrl : rawUrl;
  } catch {
    return rawUrl;
  }
}

function isNonXExternalUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !/^https?:\/\//i.test(rawUrl)) return false;
  try {
    const u = new URL(rawUrl);
    const h = u.hostname.toLowerCase();
    if (h === "x.com" || h.endsWith(".x.com") || h === "twitter.com" || h.endsWith(".twitter.com")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function shareablePost(post) {
  return !!post && typeof post === "object" && !post.protected && !post.isProtected &&
    !post.author?.protected && !post.author?.isProtected;
}

export function normalizeTimelineOpReceipt(receipt) {
  if (!receipt || typeof receipt !== "object") {
    return { supported: false };
  }
  if (receipt.state === "handoff_required") {
    return {
      supported: true,
      loggedOut: true,
      reason: String(receipt.reason ?? "signed_out"),
      handoffId:
        typeof receipt.handoffId === "string" && receipt.handoffId.trim()
          ? receipt.handoffId.trim()
          : null,
      rows: [],
    };
  }
  if (receipt.state !== "ok" || !Array.isArray(receipt.output?.items)) {
    return { supported: false };
  }

  const rows = [];
  const seen = new Set();
  for (const item of receipt.output.items) {
    if (!shareablePost(item)) continue;
    const tweetId = String(item.id ?? "").trim();
    const authorHandle = String(item.authorHandle ?? "").replace(/^@/, "").trim();
    const text = String(item.text ?? "").trim();
    if (!/^\d+$/.test(tweetId) || !authorHandle || text.length < 20 || seen.has(tweetId)) {
      continue;
    }
    const rawDate = String(item.createdAt ?? "").trim();
    const parsedMs = rawDate ? Date.parse(rawDate) : Number.NaN;
    if (!Number.isFinite(parsedMs)) continue;
    seen.add(tweetId);

    const externalUrls = Array.from(
      new Set((Array.isArray(item.externalUrls) ? item.externalUrls : []).filter(isNonXExternalUrl)),
    ).slice(0, 4);

    const m = item.metrics && typeof item.metrics === "object" ? item.metrics : {};
    const likes = Number(m.likes ?? 0) || 0;
    const replies = Number(m.replies ?? 0) || 0;
    const reposts = Number(m.reposts ?? 0) || 0;
    const bookmarks = Number(m.bookmarks ?? 0) || 0;
    const views = Number(m.views ?? 0) || Math.max(500, likes * 38);

    rows.push({
      tweetId,
      authorHandle,
      publishedAt: new Date(parsedMs).toISOString(),
      text: text.slice(0, 1400),
      permalink: `https://x.com/${authorHandle}/status/${tweetId}`,
      externalUrls,
      mediaKind: typeof item.mediaKind === "string" && item.mediaKind ? item.mediaKind : "text",
      metrics: {
        xReplies: replies,
        xReposts: reposts,
        xLikes: likes,
        xBookmarks: bookmarks,
        xViews: views,
      },
    });
  }

  return {
    supported: true,
    loggedOut: false,
    viewerHandle: receipt.handle ? String(receipt.handle).replace(/^@/, "").trim() : null,
    rungUsed: typeof receipt.rungUsed === "string" ? receipt.rungUsed : "network_tap",
    rows,
  };
}

export function extractThreadExternalUrls(receipt) {
  if (receipt?.state !== "ok" || !shareablePost(receipt.output)) {
    return [];
  }
  // Thread-wide URL lists do not say which post supplied each link.
  // Resolve only URLs attributed to individual, unprotected posts.
  const candidates = [];
  if (Array.isArray(receipt.output.authorThread)) {
    for (const post of receipt.output.authorThread) {
      if (shareablePost(post) && Array.isArray(post.externalUrls)) {
        candidates.push(...post.externalUrls);
      }
    }
  }
  return Array.from(new Set(candidates.filter(isNonXExternalUrl))).slice(0, 4);
}

function tryScanViaVaporBrowserOp(profile, scrolls) {
  const maxItems = Math.min(200, Math.max(40, scrolls * 3));
  const scrollPages = Math.min(20, Math.max(2, Math.round(scrolls / 4)));
  try {
    const raw = runVaporBrowser(
      [
        "op",
        "run",
        "x.timeline.read@1",
        "--profile",
        profile,
        "--params",
        JSON.stringify({ feed: "both", maxItems, scrollPages }),
      ],
      Math.max(60_000, scrollPages * 6_000),
    );
    return normalizeTimelineOpReceipt(parseJsonSafe(raw));
  } catch {
    return { supported: false };
  }
}

function closeHandoffTab(handoffId) {
  if (!handoffId || typeof handoffId !== "string") return false;
  let leakedTabId = null;
  if (handoffId.startsWith("transient:")) {
    leakedTabId = handoffId.slice("transient:".length).trim() || null;
  } else {
    try {
      const status = parseJsonSafe(runVaporBrowser(["handoff", "status", handoffId], 8_000));
      leakedTabId = typeof status?.tabID === "string" && status.tabID.trim() ? status.tabID.trim() : null;
    } catch {
      leakedTabId = null;
    }
  }
  if (!leakedTabId) return false;
  try {
    runVaporBrowser(["close", leakedTabId], 8_000);
    return true;
  } catch {
    return false;
  }
}

function tryReadThreadPrimaryUrls(profile, tweetId) {
  try {
    const raw = runVaporBrowser(
      [
        "op",
        "run",
        "x.thread.read@1",
        "--profile",
        profile,
        "--params",
        JSON.stringify({ tweetId: String(tweetId), maxReplies: 6 }),
      ],
      35_000,
    );
    const receipt = parseJsonSafe(raw);
    if (receipt?.state === "handoff_required") {
      if (typeof receipt.handoffId === "string" && receipt.handoffId.trim()) {
        closeHandoffTab(receipt.handoffId.trim());
      }
      return { urls: [], signedOut: true };
    }
    return { urls: extractThreadExternalUrls(receipt), signedOut: false };
  } catch {
    return { urls: [], signedOut: false };
  }
}

export async function scanXFeed(options = {}) {
  const profile = options.profile ?? "x";
  const scrolls = Number.isInteger(options.scrolls) ? options.scrolls : 48;
  const requestHandoff = Boolean(options.handoff);

  mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });

  const existingHandoff = checkExistingHandoff();
  if (existingHandoff && existingHandoff.status === "needsYou") {
    console.log(
      `[x-scan] Active X sign-in handoff (${existingHandoff.id}) is waiting on profile "${profile}" (${existingHandoff.tabID}).`,
    );
    const out = {
      schemaVersion: 1,
      scannedAt: new Date().toISOString(),
      status: "needs_login",
      profile,
      handoffId: existingHandoff.id,
      items: [],
    };
    writeState(X_CANDIDATES_PATH, out);
    return out;
  }
  if (existingHandoff && existingHandoff.tabID) {
    try {
      runVaporBrowser(["close", existingHandoff.tabID], 8_000);
    } catch {
      // Ignore already-closed handoff tab.
    }
    try {
      rmSync(HANDOFF_STATE_PATH, { force: true });
    } catch {
      // Ignore missing state file.
    }
  }

  let tabId = null;
  let keepTabForHandoff = false;

  const cleanup = () => {
    if (tabId && !keepTabForHandoff) {
      try {
        runVaporBrowser(["close", tabId], 8_000);
      } catch {
        // Ignore already-closed tab on exit.
      }
      tabId = null;
    }
  };

  const onSigInt = () => {
    cleanup();
    process.exit(130);
  };
  const onSigTerm = () => {
    cleanup();
    process.exit(143);
  };
  process.once("SIGINT", onSigInt);
  process.once("SIGTERM", onSigTerm);

  try {
    let viewerHandle = null;
    let usedCapability = false;
    let rungUsed = "dom_eval";
    const byTweetId = new Map();
    const ingestBatch = (rows) => {
      for (const row of rows ?? []) {
        if (!shareablePost(row) || !row.tweetId) continue;
        const prev = byTweetId.get(row.tweetId);
        if (!prev || (row.metrics?.xLikes ?? 0) >= (prev.metrics?.xLikes ?? 0)) {
          byTweetId.set(row.tweetId, row);
        }
      }
    };

    const opAttempt = tryScanViaVaporBrowserOp(profile, scrolls);
    if (opAttempt.supported && opAttempt.loggedOut) {
      let handoffId = null;
      if (requestHandoff) {
        if (opAttempt.handoffId) {
          handoffId = opAttempt.handoffId;
          let handoffRecord = { id: handoffId };
          if (!handoffId.startsWith("transient:")) {
            try {
              const liveStatus = parseJsonSafe(runVaporBrowser(["handoff", "status", handoffId], 8_000));
              if (liveStatus && typeof liveStatus === "object") {
                handoffRecord = liveStatus;
              }
            } catch {
              // Persist bare handoffId fallback if status query fails.
            }
          }
          writeState(HANDOFF_STATE_PATH, handoffRecord);
        } else {
          const opened = parseJsonSafe(
            runVaporBrowser([
              "open",
              "https://x.com/i/flow/login",
              "--profile",
              profile,
              "--reason",
              "vaportown-news X sign-in handoff",
            ]),
          );
          tabId = opened?.tabId ?? null;
          if (tabId) {
            const handoff = parseJsonSafe(
              runVaporBrowser([
                "handoff",
                "request",
                tabId,
                "--message",
                `Sign in to your X account in the "${profile}" profile for vaportown-news, then choose Return to agent`,
              ]),
            );
            if (handoff?.id) {
              handoffId = handoff.id;
              keepTabForHandoff = true;
              writeState(HANDOFF_STATE_PATH, handoff);
            }
          }
        }
      } else if (opAttempt.handoffId) {
        const closed = closeHandoffTab(opAttempt.handoffId);
        if (!closed) {
          writeState(HANDOFF_STATE_PATH, { id: opAttempt.handoffId });
        }
      }
      const out = {
        schemaVersion: 1,
        scannedAt: new Date().toISOString(),
        status: "needs_login",
        profile,
        handoffId,
        items: [],
      };
      writeState(X_CANDIDATES_PATH, out);
      console.log(
        `[x-scan] Profile "${profile}" is not signed into X.${handoffId ? ` Started handoff ${handoffId}.` : " Pass --handoff to open sign-in window."}`,
      );
      return out;
    }

    if (opAttempt.supported && !opAttempt.loggedOut && opAttempt.rows.length > 0) {
      usedCapability = true;
      viewerHandle = opAttempt.viewerHandle;
      rungUsed = opAttempt.rungUsed;
      ingestBatch(opAttempt.rows);
    } else {
      const opened = parseJsonSafe(
        runVaporBrowser([
          "open",
          "https://x.com/home",
          "--profile",
          profile,
          "--reason",
          "vaportown-news read-only X home feed scan",
        ]),
      );
      tabId = opened?.tabId ?? null;
      if (!tabId) {
        throw new Error("vapor-browser did not return a tabId");
      }

      try {
        runVaporBrowser(["wait", tabId, "--selector", 'article[data-testid="tweet"]', "--timeout", "8"]);
      } catch {
        // Page may be on login redirect; check state below.
      }

      const initialEvalRaw = runVaporBrowser(["eval", tabId, EXTRACT_TWEETS_JS]);
      const parsedInitial = parseJsonSafe(initialEvalRaw);
      const initialEval = parsedInitial?.value ?? parsedInitial?.result ?? parsedInitial;

      if (!initialEval || initialEval.loggedOut) {
        let handoffId = null;
        if (requestHandoff) {
          runVaporBrowser(["navigate", tabId, "https://x.com/i/flow/login"]);
          const handoff = parseJsonSafe(
            runVaporBrowser([
              "handoff",
              "request",
              tabId,
              "--message",
              `Sign in to your X account in the "${profile}" profile for vaportown-news, then choose Return to agent`,
            ]),
          );
          if (handoff?.id) {
            handoffId = handoff.id;
            keepTabForHandoff = true;
            writeState(HANDOFF_STATE_PATH, handoff);
          }
        }
        const out = {
          schemaVersion: 1,
          scannedAt: new Date().toISOString(),
          status: "needs_login",
          profile,
          handoffId,
          items: [],
        };
        writeState(X_CANDIDATES_PATH, out);
        console.log(
          `[x-scan] Profile "${profile}" is not signed into X.${handoffId ? ` Started handoff ${handoffId}.` : " Pass --handoff to open sign-in window."}`,
        );
        return out;
      }

      viewerHandle = initialEval.viewerHandle;
      ingestBatch(initialEval.rows);

      // Offscreen WKWebView tabs suspend requestAnimationFrame when no NSWindow is visible,
      // which freezes X's VirtualScroller at ~5 mounted cells. Shim rAF to a 16ms timer
      // inside this disposable read-only tab so virtualized timeline cells mount continuously.
      runVaporBrowser([
        "eval",
        tabId,
        `(() => {
          window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
          window.cancelAnimationFrame = (id) => clearTimeout(id);
          return true;
        })()`,
      ]);

      // Deep read-only scroll across current tab ("For you") + switch to "Following" halfway through
      const switchStep = Math.floor(scrolls * 0.6);
      for (let step = 0; step < scrolls; step++) {
        if (step === switchStep) {
          // Switch to "Following" timeline tab via read-only tablist click if available so chronological gems surface too
          try {
            runVaporBrowser([
              "eval",
              tabId,
              `(() => {
                const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
                const following = tabs.find((t) => /following/i.test(t.textContent || ""));
                if (following) { following.click(); window.scrollTo(0, 0); return true; }
                return false;
              })()`,
            ]);
            sleepMs(1_200);
          } catch {
            // Continue scrolling active timeline if tab switch unavailable.
          }
        }

        runVaporBrowser([
          "eval",
          tabId,
          `(() => {
            window.scrollBy(0, Math.round((window.innerHeight || 860) * 1.4));
            window.dispatchEvent(new Event("scroll"));
            document.dispatchEvent(new Event("scroll"));
            return { y: Math.round(window.scrollY), sh: document.documentElement.scrollHeight };
          })()`,
        ]);
        sleepMs(720 + ((step * 67) % 220));

        const batchRaw = runVaporBrowser(["eval", tabId, EXTRACT_TWEETS_JS]);
        const parsedBatch = parseJsonSafe(batchRaw);
        const batch = parsedBatch?.value ?? parsedBatch?.result ?? parsedBatch;
        ingestBatch(batch?.rows);
      }
    }

    const accountHash = viewerHandle
      ? createHash("sha256").update(String(viewerHandle).toLowerCase()).digest("hex").slice(0, 12)
      : "signed-in";

    // Resolve t.co external links outside the browser session (max 140 unique t.co URLs)
    const rawPosts = [...byTweetId.values()];
    const tcoCache = new Map();
    const resolveExternalList = async (urls) => {
      const resolvedUrls = [];
      for (const u of urls ?? []) {
        if (u.includes("://t.co/")) {
          if (!tcoCache.has(u) && tcoCache.size < 140) {
            tcoCache.set(u, resolveShortUrl(u));
          }
          resolvedUrls.push(await tcoCache.get(u) ?? u);
        } else {
          resolvedUrls.push(u);
        }
      }
      return resolvedUrls.filter((u) => !u.includes("://t.co/") && isNonXExternalUrl(u));
    };
    await mapLimit(rawPosts, 5, async post => {
      post.resolvedUrls = await resolveExternalList(post.externalUrls);
    });

    // Resolve primary artifact URLs for top X posts without direct card URLs:
    // 1. Expand author self-reply links via `x.thread.read@1` (top 6 posts when op mode is active).
    // 2. Recognize explicit GitHub, Hugging Face and arXiv links without a scheme.
    const topUnlinked = [...rawPosts]
      .filter((p) => p.resolvedUrls.length === 0 && ((p.metrics?.xLikes ?? 0) >= 25 || (p.metrics?.xBookmarks ?? 0) >= 8))
      .sort((a, b) => (b.metrics?.xBookmarks ?? 0) * 4 + (b.metrics?.xLikes ?? 0) - ((a.metrics?.xBookmarks ?? 0) * 4 + (a.metrics?.xLikes ?? 0)))
      .slice(0, 20);
    let threadLookups = 0;
    let threadSignedOut = false;
    for (const post of topUnlinked) {
      if (usedCapability && !threadSignedOut && threadLookups < 6) {
        threadLookups += 1;
        const threadResult = tryReadThreadPrimaryUrls(profile, post.tweetId);
        if (threadResult.signedOut) {
          threadSignedOut = true;
        } else {
          const threadUrls = await resolveExternalList(threadResult.urls);
          if (threadUrls.length > 0) {
            post.resolvedUrls.push(threadUrls[0]);
            continue;
          }
        }
      }
      const inferred = linkedArtifact(post);
      if (inferred) {
        post.resolvedUrls.push(inferred);
      }
    }

    const items = rawPosts.map((post) => {
      const firstSentence = post.text.split(/(?<=[.?!])\s+|\n+/)[0]?.trim() ?? post.text;
      const cleanTitle =
        firstSentence.length > 110 ? `${firstSentence.slice(0, 107).trim()}...` : firstSentence;
      return {
        id: `x:${post.tweetId}`,
        channel: "x-feed",
        title: `@${post.authorHandle}: ${cleanTitle}`,
        summaryText: post.text,
        url: post.resolvedUrls[0] ?? post.permalink,
        discussionUrl: post.permalink,
        authorHandle: post.authorHandle,
        publishedAt: new Date(post.publishedAt).toISOString(),
        mediaKind: post.mediaKind,
        metrics: post.metrics,
      };
    });

    const out = {
      schemaVersion: 1,
      scannedAt: new Date().toISOString(),
      status: items.length ? "ok" : "empty",
      profile,
      accountFingerprint: accountHash,
      transport: usedCapability ? `capability:${rungUsed}` : "dom_eval",
      scrollSteps: scrolls,
      totalCaptured: items.length,
      items,
    };
    writeState(X_CANDIDATES_PATH, out);
    console.log(
      `[x-scan] Captured ${items.length} unique X timeline posts via ${out.transport}.`,
    );
    return out;
  } finally {
    process.off("SIGINT", onSigInt);
    process.off("SIGTERM", onSigTerm);
    cleanup();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const profile = optionValue(args, "--profile") ?? "x";
  const scrolls = Number.parseInt(optionValue(args, "--scrolls") ?? "48", 10);
  const handoff = args.includes("--handoff");
  await scanXFeed({ profile, scrolls, handoff });
}
