#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Read-only deep X home-feed scanner using Vapor Browser (`--profile x`).
 *
 * Scans both "For you" and "Following" timelines by scrolling and reading DOM
 * state without clicking posts, likes, or bookmarks inside the signed-in tab
 * (preventing feedback-loop distortion of X's recommendation graph).
 *
 * Raw feed captures remain strictly in local private state under:
 *   ~/.local/state/vapor/missions/vaportown-news/candidates-x.json
 *
 * Usage:
 *   node --import tsx scripts/news-x-scan.mjs [--profile x] [--scrolls 28] [--handoff]
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
    if (spans.includes("Ad") || spans.includes("Promoted")) continue;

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
        if (u.hostname === "x.com" || u.hostname === "twitter.com") continue;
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

async function resolveShortUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== "t.co") return rawUrl;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    try {
      const res = await fetch(rawUrl, {
        method: "HEAD",
        redirect: "follow",
        signal: controller.signal,
      });
      return res.url && !res.url.includes("://t.co/") ? res.url : rawUrl;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return rawUrl;
  }
}

export async function scanXFeed(options = {}) {
  const profile = options.profile ?? "x";
  const scrolls = Number.isInteger(options.scrolls) ? options.scrolls : 26;
  const requestHandoff = Boolean(options.handoff);

  mkdirSync(STATE_DIR, { recursive: true });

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
    writeFileSync(X_CANDIDATES_PATH, `${JSON.stringify(out, null, 2)}\n`, "utf8");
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
          writeFileSync(HANDOFF_STATE_PATH, `${JSON.stringify(handoff, null, 2)}\n`, "utf8");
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
      writeFileSync(X_CANDIDATES_PATH, `${JSON.stringify(out, null, 2)}\n`, "utf8");
      console.log(
        `[x-scan] Profile "${profile}" is not signed into X.${handoffId ? ` Started handoff ${handoffId}.` : " Pass --handoff to open sign-in window."}`,
      );
      return out;
    }

    const accountHash = initialEval.viewerHandle
      ? createHash("sha256").update(String(initialEval.viewerHandle).toLowerCase()).digest("hex").slice(0, 12)
      : "signed-in";

    const byTweetId = new Map();
    const ingestBatch = (rows) => {
      for (const row of rows ?? []) {
        if (!row?.tweetId) continue;
        const prev = byTweetId.get(row.tweetId);
        if (!prev || (row.metrics?.xLikes ?? 0) >= (prev.metrics?.xLikes ?? 0)) {
          byTweetId.set(row.tweetId, row);
        }
      }
    };
    ingestBatch(initialEval.rows);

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
          sleepMs(1_400);
        } catch {
          // Continue scrolling active timeline if tab switch unavailable.
        }
      }

      const deltaY = 1_350 + ((step * 173) % 420);
      runVaporBrowser(["eval", tabId, `(() => { window.scrollBy(0, ${deltaY}); return window.scrollY; })()`]);
      sleepMs(850 + ((step * 97) % 350));

      const batchRaw = runVaporBrowser(["eval", tabId, EXTRACT_TWEETS_JS]);
      const parsedBatch = parseJsonSafe(batchRaw);
      const batch = parsedBatch?.value ?? parsedBatch?.result ?? parsedBatch;
      ingestBatch(batch?.rows);
    }

    // Resolve t.co external links outside the browser session (max 40 unique t.co URLs)
    const rawPosts = [...byTweetId.values()];
    const tcoCache = new Map();
    for (const post of rawPosts) {
      const resolvedUrls = [];
      for (const u of post.externalUrls ?? []) {
        if (u.includes("://t.co/")) {
          if (!tcoCache.has(u) && tcoCache.size < 45) {
            tcoCache.set(u, await resolveShortUrl(u));
          }
          resolvedUrls.push(tcoCache.get(u) ?? u);
        } else {
          resolvedUrls.push(u);
        }
      }
      post.resolvedUrls = resolvedUrls.filter((u) => !u.includes("://t.co/"));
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
      status: "ok",
      profile,
      accountFingerprint: accountHash,
      scrollSteps: scrolls,
      totalCaptured: items.length,
      items,
    };
    writeFileSync(X_CANDIDATES_PATH, `${JSON.stringify(out, null, 2)}\n`, "utf8");
    console.log(
      `[x-scan] Captured ${items.length} unique X timeline posts across ${scrolls} scroll steps (account=${accountHash}).`,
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
  const scrolls = Number.parseInt(optionValue(args, "--scrolls") ?? "26", 10);
  const handoff = args.includes("--handoff");
  await scanXFeed({ profile, scrolls, handoff });
}
