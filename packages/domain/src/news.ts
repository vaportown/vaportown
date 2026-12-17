// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type {
  NewsArchiveHistoryEntry,
  NewsCandidateItem,
  NewsConfigFile,
  NewsDataset,
  NewsDiversityConfig,
  NewsPillarId,
  NewsPillarMeta,
  NewsPost,
  NewsPrimarySource,
  NewsRankedCandidate,
  NewsSourceChannel,
  NewsStats,
  NewsTopic,
  NewsTopicsFile,
} from "@vaportown/contracts";

const PRIVATE_PATH_RE =
  /(?:\/Users\/[A-Za-z0-9._-]+|\/home\/[A-Za-z0-9._-]+|[A-Za-z]:\\Users\\[A-Za-z0-9._-]+)/;

const BANNED_PROSE_PATTERN =
  /\b(?:simply|just|easily|effortlessly|cleanly|completely|genuinely|really|truly|actually|delve|delves|delving|tapestry|testament|landscape|realm|amid|pivotal|underscore|underscores|showcase|showcases|leverage|leverages|leveraging|utilize|utilizes|unlock|unlocks|empower|empowers|elevate|elevates|supercharge|supercharges|seamless|seamlessly|robust|powerful|game-changer|cutting-edge|battle-tested|first-class|journey|honest|plain|factual|calm|checked|real(?!-time\b)|clear|lightweight|thoughtful|VaporTown)\b/i;

const VENDOR_CASING_PATTERN = /\b(?:Apple Silicon|Mac Mini|VaporTown)\b/;

const RELATIVE_TIME_PATTERN =
  /\b(?:yesterday|tomorrow|this week|last week|recently|nowadays|in today's world|as of\s+(?:january|february|march|april|may|june|july|august|september|october|november|december|\d{4}))\b/i;

const SAFE_SITE_RELATIVE_HREF_RE = /^\/[a-z0-9]+(?:[/-][a-z0-9]+)*$/;

const TRACKING_QUERY_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "fbclid",
  "gclid",
  "igshid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_src",
  "ref_url",
  "s",
  "t",
]);

const BLOCKED_PRIMARY_HOSTS = new Set([
  "t.co",
  "bit.ly",
  "tinyurl.com",
  "lnkd.in",
  "techmeme.com",
  "www.techmeme.com",
  "europesays.com",
  "www.europesays.com",
]);

const PRIMARY_ARTIFACT_HOSTS = new Set([
  "github.com",
  "arxiv.org",
  "openreview.net",
  "huggingface.co",
  "dl.acm.org",
  "ieeexplore.ieee.org",
  "zenodo.org",
]);

const STOPWORDS = new Set([
  "about",
  "after",
  "against",
  "also",
  "among",
  "because",
  "before",
  "between",
  "build",
  "building",
  "built",
  "could",
  "every",
  "first",
  "found",
  "from",
  "have",
  "into",
  "launch",
  "launches",
  "launched",
  "makes",
  "model",
  "models",
  "more",
  "most",
  "other",
  "over",
  "paper",
  "release",
  "releases",
  "released",
  "shows",
  "some",
  "study",
  "system",
  "their",
  "there",
  "these",
  "thing",
  "things",
  "those",
  "through",
  "under",
  "using",
  "where",
  "which",
  "while",
  "with",
  "without",
  "would",
]);

export const ALL_NEWS_PILLARS: readonly NewsPillarId[] = [
  "agents-and-harnesses",
  "generative-media-3d",
  "local-and-edge-models",
  "frontier-evals",
  "autonomous-business",
  "systems-and-verification",
  "serendipity",
];

export function isBlockedPrimarySourceHost(hostname: string): boolean {
  const clean = hostname.toLowerCase().replace(/\.$/, "");
  return [...BLOCKED_PRIMARY_HOSTS].some(domain => clean === domain || clean.endsWith("." + domain));
}

const DISCOVERY_HOSTS = [
  "x.com", "twitter.com", "news.ycombinator.com", "hn.algolia.com", "transistor.fm",
  "youtube.com", "youtu.be", "tbpn.com", "reddit.com", "news.google.com", "bing.com",
  "wikipedia.org", "accounts.google.com", "login.microsoftonline.com", "zhihu.com", "facebook.com",
];

export function canBePrimaryUrl(rawUrl: string): boolean {
  if (!isSafeExternalHttpUrl(rawUrl)) return false;
  const url = new URL(rawUrl);
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  return !isBlockedPrimarySourceHost(host) && !DISCOVERY_HOSTS.some(domain =>
    host === domain || host.endsWith("." + domain)) &&
    !((host === "google.com" || host.endsWith(".google.com")) && url.pathname === "/search");
}

export function isPrimaryNewsSource(source: NewsPrimarySource): boolean {
  return source.channel === "primary" &&
    ["paper", "repository", "release", "benchmark", "documentation", "report"].includes(source.kind) &&
    canBePrimaryUrl(source.url);
}

function isDiscoveryLink(source: NewsPrimarySource): boolean {
  if (source.channel === "hacker-news") return source.kind === "discussion" &&
    /^https:\/\/news\.ycombinator\.com\/item\?id=\d+$/.test(source.url);
  if (source.channel !== "tbpn" || source.kind !== "transcript") return false;
  return /^https:\/\/share\.transistor\.fm\/s\/[\w-]+#t=(?:\d+h)?\d+m\d+s$/.test(source.url) ||
    /^https:\/\/(?:www\.)?youtube\.com\/watch\?t=\d+s&v=[\w-]{11}$/.test(canonicalizeNewsUrl(source.url) ?? "");
}

export function newsSourceGroups(topic: NewsTopic) {
  return [
    { id: "sources", label: "Primary sources", links: topic.sources.filter(isPrimaryNewsSource) },
    { id: "discussion", label: "Discussion and episodes", links: topic.sources.filter(s => !isPrimaryNewsSource(s)) },
  ].filter(group => group.links.length > 0);
}

export function newsCitations(topic: NewsTopic, ids?: readonly string[]): NewsPrimarySource[] {
  return topic.sources.filter(s => isPrimaryNewsSource(s) && (!ids || ids.includes(s.id)));
}

export function newsCitationLabel(topic: NewsTopic, source: NewsPrimarySource): string {
  const siblings = newsCitations(topic).filter(s => s.publisher === source.publisher);
  if (siblings.length < 2) return source.publisher;
  if (siblings.filter(s => s.kind === source.kind).length > 1) return source.title;
  return source.publisher + " " + (source.kind === "benchmark" ? "data" : source.kind);
}

export function isSafeExternalHttpUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  const host = parsed.hostname.replace(/\.$/, "");
  if (parsed.username || parsed.password || parsed.port || !host.includes(".") ||
      /(?:^|\.)(?:local|internal|localhost|lan|home|arpa)$|^\d+\.\d+\.\d+\.\d+$|:/i.test(host)) return false;
  return true;
}

export function isSafeSiteRelativeHref(rawHref: string): boolean {
  if (typeof rawHref !== "string") return false;
  return SAFE_SITE_RELATIVE_HREF_RE.test(rawHref);
}

export function canonicalizeNewsUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (parsed.username || parsed.password) return null;
  parsed.hostname = parsed.hostname.toLowerCase();
  if (parsed.hostname.startsWith("www.") && parsed.hostname !== "www.youtube.com") {
    parsed.hostname = parsed.hostname.slice(4);
  }
  // Deep links to a quoted statement, reference section or timed segment
  // are part of the evidence. Discard ordinary fragments used for tracking.
  const retainAnchor =
    (parsed.hostname === "share.transistor.fm" && /^#t=(?:\d+h)?\d+m\d+s$/.test(parsed.hash)) ||
    (parsed.hostname === "github.com" && /^#(?:discussioncomment|issuecomment)-\d+$/.test(parsed.hash)) ||
    (parsed.hostname === "pkg.go.dev" && /^#[A-Z]\w*(?:\.\w+)?$/.test(parsed.hash));
  if (!retainAnchor) parsed.hash = "";
  for (const key of [...parsed.searchParams.keys()]) {
    if (key === "t" && ["share.transistor.fm", "www.youtube.com", "youtube.com", "youtu.be"].includes(parsed.hostname)
        && /^\d+s?$/.test(parsed.searchParams.get(key) ?? "")) continue;
    if (TRACKING_QUERY_PARAMS.has(key.toLowerCase()) || key.toLowerCase().startsWith("utm_")) {
      parsed.searchParams.delete(key);
    }
  }
  parsed.searchParams.sort();
  while (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
    parsed.pathname = parsed.pathname.slice(0, -1);
  }
  return parsed.toString();
}

export function tokenizeNewsText(text: string): ReadonlySet<string> {
  const tokens = new Set<string>();
  const matches = text.toLowerCase().match(/[a-z0-9][a-z0-9.+-]{2,30}/g) ?? [];
  for (const raw of matches) {
    let start = 0;
    let end = raw.length;
    while (start < end && (raw[start] === "." || raw[start] === "+" || raw[start] === "-")) {
      start += 1;
    }
    while (end > start && (raw[end - 1] === "." || raw[end - 1] === "+" || raw[end - 1] === "-")) {
      end -= 1;
    }
    const clean = raw.slice(start, end);
    if (clean.length >= 3 && !STOPWORDS.has(clean) && !/^\d+$/.test(clean)) {
      tokens.add(clean);
      if (clean.includes("-")) {
        for (const part of clean.split("-")) {
          if (part.length >= 3 && !STOPWORDS.has(part) && !/^\d+$/.test(part)) {
            tokens.add(part);
          }
        }
      }
    }
  }
  return tokens;
}

export function jaccardSimilarity(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  const smaller = a.size <= b.size ? a : b;
  const larger = a.size <= b.size ? b : a;
  for (const token of smaller) {
    if (larger.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function extractPrimaryEntity(title: string, explicitEntities?: readonly string[]): string {
  if (explicitEntities && explicitEntities.length > 0 && explicitEntities[0]!.trim()) {
    return explicitEntities[0]!.trim();
  }
  const known =
    /\b(Claude Code|Claude|Codex|Antigravity|Gemini|OpenAI|Anthropic|DeepSeek|Qwen|Llama|MLX|WebGPU|WebGL|Remotion|Three\.js|Ahrefs|Cloudflare|SQLite|Rust|Lean 4|TLA\+|Kani|Perplexity|Cursor|OpenCode)\b/i.exec(
      title,
    );
  if (known?.[1]) return known[1];
  const capitalized = /\b([A-Z][A-Za-z0-9.+-]{2,22})\b/.exec(title);
  return capitalized?.[1] ?? "general";
}

export function classifyCandidatePillar(
  item: {
    readonly title: string;
    readonly summaryText: string;
    readonly url: string;
    readonly pillarHint?: NewsPillarId | undefined;
  },
  pillars: readonly NewsPillarMeta[],
): NewsPillarId {
  if (item.pillarHint && ALL_NEWS_PILLARS.includes(item.pillarHint)) {
    return item.pillarHint;
  }
  const haystack = `${item.title} ${item.summaryText} ${item.url}`.toLowerCase();
  const terms = " " + haystack.replace(/[^a-z0-9+]+/g, " ") + " ";
  let bestPillar: NewsPillarId = "serendipity";
  let bestHits = 0;
  for (const pillar of pillars) {
    if (pillar.id === "serendipity") continue;
    let hits = 0;
    for (const kw of pillar.keywords) {
      const word = kw.toLowerCase().replace(/[^a-z0-9+]+/g, " ");
      if (terms.includes(" " + word + " ") || terms.includes(" " + word + "s ")) {
        hits += kw.includes(" ") ? 2 : 1;
      }
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestPillar = pillar.id;
    }
  }
  return bestPillar;
}

export function scoreNewsCandidate(
  item: NewsCandidateItem,
  nowMs: number,
  config: NewsDiversityConfig,
): number {
  const publishedMs = Date.parse(item.publishedAt);
  const ageHours = Number.isFinite(publishedMs)
    ? Math.max(0.5, (nowMs - publishedMs) / 3_600_000)
    : 24;
  // Gentle 6-hour half-step decay so same-day research papers are not drowned out by 20-minute-old links.
  const ageDecay = Math.pow(ageHours / 6 + 1, -0.45);

  let hostBonus = 1.0;
  const canonical = canonicalizeNewsUrl(item.url);
  if (canonical) {
    const host = new URL(canonical).hostname;
    if (PRIMARY_ARTIFACT_HOSTS.has(host) || host.endsWith(".edu") || host.startsWith("science.")) {
      hostBonus = 1.3;
    } else if (isBlockedPrimarySourceHost(host)) {
      hostBonus = 0.5;
    }
  }

  if (item.channel === "x-feed") {
    const likes = Math.max(0, item.metrics.xLikes ?? 0);
    const reposts = Math.max(0, item.metrics.xReposts ?? 0);
    const replies = Math.max(0, item.metrics.xReplies ?? 0);
    const bookmarks = Math.max(0, item.metrics.xBookmarks ?? 0);
    const views = Math.max(500, item.metrics.xViews ?? likes * 40);

    if (likes < config.minXEngagementLikes && bookmarks < config.minXEngagementBookmarks) {
      return 0;
    }

    // Bookmarks and reposts signal builder save-intent far more reliably than raw impressions.
    const weightedActions = likes + 3 * reposts + 4 * bookmarks + 1.5 * replies;
    const convictionYield = weightedActions / Math.sqrt(views);
    const mediaMultiplier =
      item.mediaKind === "demo" ? 1.25 : item.mediaKind === "video" ? 1.15 : 1.0;
    const calibrated = Math.sqrt(convictionYield) * 18 * ageDecay * hostBonus * mediaMultiplier;
    return Number(calibrated.toFixed(4));
  }

  if (item.channel === "hacker-news") {
    // Reject discussion-only Ask HN / Tell HN meta-threads with no external primary artifact.
    if (
      /^(?:Ask|Tell)\s+HN:/i.test(item.title.trim()) &&
      canonical !== null &&
      new URL(canonical).hostname === "news.ycombinator.com"
    ) {
      return 0;
    }
    const score = Math.max(0, item.metrics.hnScore ?? 0);
    const comments = Math.max(0, item.metrics.hnComments ?? 0);
    if (score < config.minHnScore) return 0;
    const calibrated = Math.sqrt(score + 0.65 * comments) * 3.4 * ageDecay * hostBonus;
    return Number(calibrated.toFixed(4));
  }

  // TBPN chapter / segment lead calibrated to the same [25..95] scale as HN and X.
  // Timed mentions have no known segment length. A cue is not a measure of news value.
  if (item.searchQuery) return Number((42 * ageDecay * hostBonus).toFixed(4));
  const durationSec = Math.max(60, item.metrics.tbpnDurationSec ?? 360);
  const depthFactor = Math.min(2.2, Math.log2(durationSec / 60 + 1));
  const textSignal = Math.min(1.4, Math.max(0.75, item.summaryText.length / 260));
  const hasResolvedArtifact =
    canonical !== null && !new URL(canonical).hostname.endsWith("transistor.fm") ? 1.22 : 0.88;
  return Number((36 * depthFactor * textSignal * Math.max(0.55, ageDecay * 1.4) * hostBonus * hasResolvedArtifact).toFixed(4));
}

interface InternalCluster {
  readonly clusterId: string;
  readonly items: NewsCandidateItem[];
  readonly urls: Set<string>;
  readonly titleTokens: Set<string>;
  readonly tokens: Set<string>;
  readonly entities: Set<string>;
  readonly channels: Set<Exclude<NewsSourceChannel, "primary">>;
  readonly authors: Set<string>;
}

function hasTitleContainmentMatch(
  shortTitleTokens: ReadonlySet<string>,
  fullTokens: ReadonlySet<string>,
): boolean {
  // Compare leaf tokens when a hyphenated identifier (e.g. "deepseek-v4.1-flash-1214") was also split into its parts,
  // so space-separated mentions ("DeepSeek V4.1 Flash 1214") across X or TBPN match cleanly.
  const leafTokens = [...shortTitleTokens].filter((tok) => {
    if (!tok.includes("-")) return true;
    const parts = tok.split("-").filter((p) => p.length >= 3 && !STOPWORDS.has(p) && !/^\d+$/.test(p));
    return parts.length < 2 || !parts.every((p) => shortTitleTokens.has(p));
  });
  if (leafTokens.length < 2 || leafTokens.length > 6 || fullTokens.size === 0) {
    return false;
  }
  let hits = 0;
  let hasAnchorToken = false;
  for (const tok of leafTokens) {
    if (fullTokens.has(tok)) {
      hits += 1;
      if (tok.includes(".") || tok.includes("-") || /\d/.test(tok) || tok.length >= 6) {
        hasAnchorToken = true;
      }
    }
  }
  return hasAnchorToken && hits >= 2 && hits / leafTokens.length >= 0.85;
}

export function clusterNewsCandidates(
  candidates: readonly NewsCandidateItem[],
  pillars: readonly NewsPillarMeta[],
  nowMs: number,
  config: NewsDiversityConfig,
): readonly NewsRankedCandidate[] {
  const scored = candidates
    .map((item) => ({ item, score: scoreNewsCandidate(item, nowMs, config) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id));

  const clusters: InternalCluster[] = [];

  for (const { item } of scored) {
    const canonical = canonicalizeNewsUrl(item.url);
    const cleanLeadTitle = item.title.replace(/^@[A-Za-z0-9_]+:\s*/, "");
    const itemTitleTokens = tokenizeNewsText(cleanLeadTitle);
    const itemTokens = tokenizeNewsText(`${cleanLeadTitle} ${item.summaryText}`);
    const primaryEntity = extractPrimaryEntity(item.title, item.entities);
    const itemEntities = new Set<string>(
      [primaryEntity, ...(item.entities ?? [])]
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e && e !== "general"),
    );

    let matched: InternalCluster | undefined;
    for (const cluster of clusters) {
      const sameUrl = canonical !== null && canBePrimaryUrl(canonical) && cluster.urls.has(canonical);
      const tokenOverlap = jaccardSimilarity(itemTokens, cluster.tokens);
      const entityOverlap = jaccardSimilarity(itemEntities, cluster.entities);
      const containment =
        hasTitleContainmentMatch(cluster.titleTokens, itemTokens) ||
        hasTitleContainmentMatch(itemTitleTokens, cluster.tokens);
      if (sameUrl || tokenOverlap >= 0.42 || (entityOverlap >= 0.5 && tokenOverlap >= 0.24) || containment) {
        matched = cluster;
        break;
      }
    }

    if (!matched) {
      const urls = new Set<string>();
      if (canonical) urls.add(canonical);
      const channels = new Set<Exclude<NewsSourceChannel, "primary">>([item.channel]);
      const authors = new Set<string>();
      if (item.authorHandle) authors.add(item.authorHandle.toLowerCase().replace(/^@/, ""));
      clusters.push({
        clusterId: `cluster-${clusters.length + 1}-${item.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24)}`,
        items: [item],
        urls,
        titleTokens: new Set(itemTitleTokens),
        tokens: new Set(itemTokens),
        entities: new Set(itemEntities),
        channels,
        authors,
      });
    } else {
      matched.items.push(item);
      if (canonical) matched.urls.add(canonical);
      for (const tok of itemTokens) matched.tokens.add(tok);
      for (const ent of itemEntities) matched.entities.add(ent);
      matched.channels.add(item.channel);
      if (item.authorHandle) matched.authors.add(item.authorHandle.toLowerCase().replace(/^@/, ""));
    }
  }

  return clusters
    .map((cluster) => {
      const lead = cluster.items[0]!;
      const pillar = classifyCandidatePillar(
        {
          title: cluster.items.map((i) => i.title).join(" "),
          summaryText: cluster.items.map((i) => i.summaryText).join(" "),
          url: lead.url,
          pillarHint: cluster.items.find((i) => i.pillarHint)?.pillarHint,
        },
        pillars,
      );
      const bestExternalUrl =
        cluster.items
          .map((i) => canonicalizeNewsUrl(i.url))
          .find((u): u is string => u !== null && canBePrimaryUrl(u)) ??
        canonicalizeNewsUrl(lead.url) ??
        lead.url;

      const itemScores = cluster.items.map((i) => scoreNewsCandidate(i, nowMs, config));
      const peakScore = Math.max(...itemScores);
      // Repeated mentions in one program or thread are one discovery signal.
      const strongest = new Map<string, number>();
      cluster.items.forEach((item, i) => {
        strongest.set(item.channel, Math.max(strongest.get(item.channel) ?? 0, itemScores[i]!));
      });
      const supportingSum = (Array.from(strongest.values()).reduce((sum, n) => sum + n, 0) - peakScore) * 0.2;
      const channelCount = cluster.channels.size;
      const corroborationMultiplier = channelCount >= 3 ? 1.45 : channelCount === 2 ? 1.25 : 1.0;
      const intrinsicScore = Number(((peakScore + supportingSum) * corroborationMultiplier).toFixed(4));

      const primaryEntity = extractPrimaryEntity(lead.title, lead.entities);
      const entities = [
        ...new Set(
          [primaryEntity, ...cluster.items.flatMap((i) => i.entities ?? [])]
            .map((e) => e.trim())
            .filter(Boolean),
        ),
      ].slice(0, 8);
      const channels = [...cluster.channels].sort();

      return {
        clusterId: cluster.clusterId,
        title: lead.title,
        primaryUrl: bestExternalUrl,
        pillar,
        isSerendipitySlot: pillar === "serendipity",
        primaryEntity,
        entities,
        channels,
        authorHandles: [...cluster.authors].sort(),
        intrinsicScore,
        noveltyScore: 1,
        mmrScore: intrinsicScore,
        selectionReason: `Discovered via ${channels.join(", ")}`,
        items: cluster.items,
      };
    })
    .sort((a, b) => b.intrinsicScore - a.intrinsicScore || a.clusterId.localeCompare(b.clusterId));
}

function candidateSimilarity(
  a: {
    readonly title: string;
    readonly pillar: NewsPillarId;
    readonly primaryEntity: string;
    readonly entities: readonly string[];
  },
  b: {
    readonly title: string;
    readonly pillar: NewsPillarId;
    readonly primaryEntity: string;
    readonly entities: readonly string[];
  },
): number {
  const tokSim = jaccardSimilarity(tokenizeNewsText(a.title), tokenizeNewsText(b.title));
  const entA = new Set(a.entities.map((e) => e.toLowerCase()).filter((e) => e !== "general"));
  const entB = new Set(b.entities.map((e) => e.toLowerCase()).filter((e) => e !== "general"));
  const entSim = jaccardSimilarity(entA, entB);
  const samePrimary =
    a.primaryEntity.toLowerCase() !== "general" &&
    a.primaryEntity.toLowerCase() === b.primaryEntity.toLowerCase()
      ? 0.45
      : 0;
  const samePillar = a.pillar === b.pillar ? 0.15 : 0;
  return Math.min(1, Number((0.45 * tokSim + 0.25 * entSim + samePrimary + samePillar).toFixed(4)));
}

export function selectDiverseNewsShortlist(
  clusters: readonly NewsRankedCandidate[],
  recentArchive: readonly NewsArchiveHistoryEntry[],
  config: NewsDiversityConfig,
  nowMs: number,
  limit = 5,
): readonly NewsRankedCandidate[] {
  if (limit <= 0 || clusters.length === 0) return [];

  const windowCutoffMs = nowMs - config.rollingWindowDays * 86_400_000;
  const cooldownCutoffMs = nowMs - config.authorCooldownDays * 86_400_000;

  const windowHistory = recentArchive.filter((entry) => {
    const ms = Date.parse(entry.publishedAt);
    return Number.isFinite(ms) && ms >= windowCutoffMs;
  });

  const cooldownAuthors = new Set<string>();
  for (const entry of recentArchive) {
    const ms = Date.parse(entry.publishedAt);
    if (Number.isFinite(ms) && ms >= cooldownCutoffMs) {
      for (const h of entry.authorHandles ?? []) {
        cooldownAuthors.add(h.toLowerCase().replace(/^@/, ""));
      }
    }
  }

  const pillarHistoryCounts = new Map<NewsPillarId, number>();
  for (const p of ALL_NEWS_PILLARS) pillarHistoryCounts.set(p, 0);
  for (const entry of windowHistory) {
    pillarHistoryCounts.set(entry.pillar, (pillarHistoryCounts.get(entry.pillar) ?? 0) + 1);
  }

  // Build canonicalized archive URL set (excluding shared podcast episode wrappers) so already-published artifacts never re-enter the shortlist.
  const publishedArtifactUrls = new Set<string>();
  for (const entry of recentArchive) {
    for (const rawUrl of entry.sourceUrls ?? []) {
      const canonical = canonicalizeNewsUrl(rawUrl);
      if (
        canonical &&
        !/^https?:\/\/(?:share\.transistor\.fm|youtube\.com|www\.youtube\.com)\b/i.test(canonical)
      ) {
        publishedArtifactUrls.add(canonical);
      }
    }
  }

  // Drop near-duplicates of already-published archive entries and discussion-only threads lacking a primary artifact URL.
  const eligible = clusters.filter((c) => {
    if (!canBePrimaryUrl(c.primaryUrl)) return false;
    const canonicalPrimary = canonicalizeNewsUrl(c.primaryUrl);
    if (canonicalPrimary && publishedArtifactUrls.has(canonicalPrimary)) {
      return false;
    }
    for (const item of c.items) {
      for (const candidateUrl of [item.url, item.discussionUrl]) {
        if (!candidateUrl) continue;
        const canonicalItem = canonicalizeNewsUrl(candidateUrl);
        if (canonicalItem && publishedArtifactUrls.has(canonicalItem)) {
          return false;
        }
      }
    }
    for (const hist of windowHistory) {
      const tokSim = jaccardSimilarity(tokenizeNewsText(c.title), tokenizeNewsText(hist.title));
      if (tokSim >= 0.68) return false;
    }
    return true;
  });

  if (eligible.length === 0) return [];

  // A viral post without a source must not suppress every eligible story.
  const maxIntrinsic = Math.max(...eligible.map(c => c.intrinsicScore), 1);
  const targetCount = Math.min(limit, eligible.length);
  const reservedSerendipitySlots =
    targetCount >= 3 ? Math.max(1, Math.round(targetCount * config.serendipityQuota)) : 0;
  const standardSlots = targetCount - reservedSerendipitySlots;

  const selected: NewsRankedCandidate[] = [];
  const entityBatchCounts = new Map<string, number>();

  const pickNext = (serendipityMode: boolean, allowOffPillarInStandard = false): NewsRankedCandidate | null => {
    let best: NewsRankedCandidate | null = null;
    let bestUtility = -Infinity;

    const corePillars = ALL_NEWS_PILLARS.filter((p) => p !== "serendipity");
    const minCorePillarCount = Math.min(...corePillars.map((p) => pillarHistoryCounts.get(p) ?? 0));

    for (const cand of eligible) {
      if (selected.some((s) => s.clusterId === cand.clusterId)) continue;

      // Standard slots prioritize the six Vapor builder pillars; serendipity slots explore outside them.
      if (!serendipityMode && !allowOffPillarInStandard && cand.pillar === "serendipity") {
        continue;
      }

      const entityKey = cand.primaryEntity.toLowerCase();
      if (
        entityKey !== "general" &&
        (entityBatchCounts.get(entityKey) ?? 0) >= config.maxSameEntityPerBatch
      ) {
        continue;
      }

      const qualifiesAsExploration =
        cand.pillar === "serendipity" ||
        (pillarHistoryCounts.get(cand.pillar) ?? 0) <= minCorePillarCount;
      if (serendipityMode && !qualifiesAsExploration) {
        continue;
      }

      // Check rolling pillar saturation cap when non-saturated candidates remain.
      const totalWithSelected = windowHistory.length + selected.length + 1;
      const nextPillarCount = (pillarHistoryCounts.get(cand.pillar) ?? 0) + 1;
      const exceedsPillarCap =
        totalWithSelected >= 4 &&
        nextPillarCount / totalWithSelected > config.maxPillarShareInWindow;

      const authorInCooldown = cand.authorHandles.some((h) => cooldownAuthors.has(h));
      const cooldownFactor = authorInCooldown ? 0.55 : 1.0;
      const saturationFactor = exceedsPillarCap ? 0.45 : 1.0;

      // Reduce repeated exposure to a single feed. This only affects reading
      // order. A lead still has to earn a place and pass the same source checks.
      const repeated = selected.filter(prev => cand.channels.every(c => prev.channels.includes(c))).length;
      const spread = 1 / Math.sqrt(1 + repeated);
      const normalizedQuality = (cand.intrinsicScore / maxIntrinsic) * cooldownFactor * saturationFactor * spread;

      let maxSim = 0;
      for (const prev of selected) {
        maxSim = Math.max(maxSim, candidateSimilarity(cand, prev));
      }
      for (const hist of windowHistory) {
        maxSim = Math.max(maxSim, candidateSimilarity(cand, hist) * 0.85);
      }

      const noveltyScore = Number((1 - maxSim).toFixed(4));
      const lambda = serendipityMode ? Math.max(0.4, config.mmrLambda - 0.18) : config.mmrLambda;
      const mmrScore = Number(
        (lambda * normalizedQuality - (1 - lambda) * maxSim).toFixed(4),
      );

      if (mmrScore > bestUtility) {
        bestUtility = mmrScore;
        const channelDesc = cand.channels.join(" + ");
        const reason = serendipityMode
          ? `Exploration slot (${cand.pillar}, novelty ${noveltyScore.toFixed(2)}) via ${channelDesc}`
          : `MMR ${mmrScore.toFixed(2)} (novelty ${noveltyScore.toFixed(2)}) via ${channelDesc}`;
        best = {
          ...cand,
          isSerendipitySlot: serendipityMode || cand.pillar === "serendipity",
          noveltyScore,
          mmrScore,
          selectionReason: reason,
        };
      }
    }

    return best;
  };

  for (let i = 0; i < standardSlots; i++) {
    const picked = pickNext(false, false) ?? pickNext(false, true);
    if (!picked) break;
    selected.push(picked);
    const ek = picked.primaryEntity.toLowerCase();
    if (ek !== "general") entityBatchCounts.set(ek, (entityBatchCounts.get(ek) ?? 0) + 1);
    pillarHistoryCounts.set(picked.pillar, (pillarHistoryCounts.get(picked.pillar) ?? 0) + 1);
  }

  for (let i = 0; i < reservedSerendipitySlots; i++) {
    const picked = pickNext(true, true) ?? pickNext(false, true);
    if (!picked) break;
    selected.push(picked);
    const ek = picked.primaryEntity.toLowerCase();
    if (ek !== "general") entityBatchCounts.set(ek, (entityBatchCounts.get(ek) ?? 0) + 1);
    pillarHistoryCounts.set(picked.pillar, (pillarHistoryCounts.get(picked.pillar) ?? 0) + 1);
  }

  return selected;
}

function stripDoubleQuotedSpans(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === '"') {
      const close = text.indexOf('"', i + 1);
      if (close === -1) {
        out += text.slice(i);
        break;
      }
      i = close + 1;
      continue;
    }
    if (ch === "\u201c") {
      const close = text.indexOf("\u201d", i + 1);
      if (close === -1) {
        out += text.slice(i);
        break;
      }
      i = close + 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

export function auditNewsProse(
  label: string,
  text: string,
  options: { readonly checkRelativeDates?: boolean } = {},
): readonly string[] {
  const issues: string[] = [];
  if (!text.trim()) {
    issues.push(`${label}: authored prose must not be empty.`);
    return issues;
  }
  if (text.includes("\u2014")) {
    issues.push(`${label}: contains a banned em dash (U+2014).`);
  }
  if (text.includes(" - ")) {
    issues.push(`${label}: contains a banned spaced hyphen (" - ").`);
  }
  if (text.includes("!")) {
    issues.push(`${label}: contains a banned exclamation mark.`);
  }
  if (PRIVATE_PATH_RE.test(text)) {
    issues.push(`${label}: leaks a private local filesystem path.`);
  }
  // Strip verbatim double-quoted spans in linear time before checking banned words or relative dates.
  const unquoted = stripDoubleQuotedSpans(text);
  const banned = BANNED_PROSE_PATTERN.exec(unquoted);
  if (banned) {
    issues.push(`${label}: contains banned STYLE.md word "${banned[0]}".`);
  }
  const vendor = VENDOR_CASING_PATTERN.exec(unquoted);
  if (vendor) {
    issues.push(`${label}: uses non-canonical vendor casing "${vendor[0]}" (see STYLE.md).`);
  }
  if (options.checkRelativeDates !== false) {
    const rel = RELATIVE_TIME_PATTERN.exec(unquoted);
    if (rel) {
      issues.push(`${label}: contains relative date phrase "${rel[0]}"; use explicit calendar dates.`);
    }
  }
  return issues;
}

export interface CompileNewsResult {
  readonly dataset: NewsDataset;
  readonly errors: readonly string[];
}

// Date.parse can roll February 30 into March. Require the same calendar day.
function isNewsDate(value: string): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

type NewsDates = Pick<NewsTopic, "publishedAt" | "updatedAt" | "publishedTime" | "updatedTime">;

// An issue can go live after midnight UTC. Never synthesize a time from its label.
export function newsPublicationDates(topic: NewsDates) {
  const published = topic.publishedTime ?? topic.publishedAt;
  const modified = topic.updatedTime ?? (topic.updatedAt === topic.publishedAt ? published : topic.updatedAt);
  return { published, modified };
}

function validNewsTimes(topic: NewsDates): boolean {
  const utc = (value: string) => typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?Z$/.test(value) &&
    isNewsDate(value.slice(0, 10));
  if (topic.publishedTime !== undefined && (!utc(topic.publishedTime) || topic.publishedTime.slice(0, 10) < topic.publishedAt)) return false;
  if (topic.updatedTime !== undefined && (!utc(topic.updatedTime) || topic.updatedTime.slice(0, 10) !== topic.updatedAt)) return false;
  const { published, modified } = newsPublicationDates(topic);
  return modified.length === 10 ? modified >= published.slice(0, 10) : Date.parse(modified) >= Date.parse(published);
}

// The timestamp is encoded in the high bits of an X Snowflake. Keep IDs
// as strings until shifting so adjacent posts cannot round to the same ID.
export function newsPostTime(id: string): number {
  return /^[1-9]\d{16,18}$/.test(id) ? Number(BigInt(id) >> 22n) + 1288834974657 : NaN;
}

export function newsPostId(url: string): string | undefined {
  return /^https:\/\/x\.com\/(?!i\/)[\w]{1,15}\/status\/([1-9]\d{16,18})$/i.exec(url)?.[1];
}

function isPublicPost(value: unknown): value is NewsPost {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 4) return false;
  const { url, author, publishedAt, summary } = value as NewsPost;
  const id = typeof url === "string" && url.startsWith("https://x.com/") && newsPostId(url);
  // Plain editorial text only. Reject copied embed markup, additional links
  // and extra fields such as private metrics, media and original post text.
  return !!id && new Date(newsPostTime(id)).toISOString().slice(0, 10) === publishedAt &&
    [author, summary].every(s => typeof s === "string" && s.trim() === s && !!s &&
      !/[\r\n<>\[\]`*\\]|https?:|www\./iu.test(s)) &&
    author.length <= 80 && summary.length <= 240;
}

function invalidNewsSectionIds(sections: NewsTopic["sections"]): string[] {
  const used = new Set(["root", "table-title", "evidence", "sources", "discussion", "questions",
    "limits", "related", "summary", "correction"]);
  const invalid: string[] = [];
  for (const { id } of sections) {
    if (!/^[a-z0-9-]+$/.test(id) || used.has(id)) invalid.push(id);
    used.add(id);
  }
  return invalid;
}

export function compileNewsDataset(
  configFile: NewsConfigFile,
  topicsFile: NewsTopicsFile,
): CompileNewsResult {
  const errors: string[] = [];

  if (configFile.schemaVersion !== 1) {
    errors.push(`Unsupported config schemaVersion: ${String(configFile.schemaVersion)}`);
  }
  if (topicsFile.schemaVersion !== 1) {
    errors.push(`Unsupported topics schemaVersion: ${String(topicsFile.schemaVersion)}`);
  }

  for (const [key, val] of [
    ["meta.title", topicsFile.meta.title],
    ["meta.subtitle", topicsFile.meta.subtitle],
    ["meta.methodNote", topicsFile.meta.methodNote],
  ] as const) {
    errors.push(...auditNewsProse(key, val));
  }

  // RSS lastBuildDate must be independent of the build machine's time zone.
  const { updatedAt } = topicsFile.meta;
  const zoned = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/.exec(updatedAt);
  if (!zoned || !isNewsDate(zoned[1]!) || !Number.isFinite(Date.parse(updatedAt))) {
    errors.push("meta.updatedAt must be an ISO timestamp with a calendar date and time zone.");
  }

  const pillarIds = new Set<NewsPillarId>();
  for (const p of configFile.pillars) {
    if (pillarIds.has(p.id)) errors.push(`Duplicate pillar id: ${p.id}`);
    pillarIds.add(p.id);
    errors.push(...auditNewsProse(`pillar(${p.id}).label`, p.label));
    errors.push(...auditNewsProse(`pillar(${p.id}).shortLabel`, p.shortLabel));
    errors.push(...auditNewsProse(`pillar(${p.id}).summary`, p.summary));
  }

  const seenSlugs = new Set<string>();
  const seenSeoDescriptions = new Set<string>();
  const sortedTopics = [...topicsFile.topics].sort(
    (a, b) => b.publishedAt.localeCompare(a.publishedAt),
  );
  const normalizedTopics: NewsTopic[] = [];

  const pillarCounts: Record<NewsPillarId, number> = {
    "agents-and-harnesses": 0,
    "generative-media-3d": 0,
    "local-and-edge-models": 0,
    "frontier-evals": 0,
    "autonomous-business": 0,
    "systems-and-verification": 0,
    serendipity: 0,
  };
  const channelCounts: Record<Exclude<NewsSourceChannel, "primary">, number> = {
    tbpn: 0,
    "hacker-news": 0,
    "x-feed": 0,
  };

  let serendipityTopics = 0;
  let multiSourceTopics = 0;
  let totalPrimarySources = 0;

  for (const topic of sortedTopics) {
    const prefix = `topic(${topic.slug})`;
    if (topic.post !== undefined) {
      if (!isPublicPost(topic.post)) errors.push(prefix + ".post: expected a dated public X permalink, author and plain summary.");
      else {
        errors.push(...auditNewsProse(prefix + ".post.summary", topic.post.summary));
        errors.push(...auditNewsProse(prefix + ".post.author", topic.post.author, { checkRelativeDates: false }));
      }
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic.slug) || topic.slug.length > 76) {
      errors.push(`${prefix}: slug must be lowercase kebab-case <= 76 chars.`);
    }
    if (seenSlugs.has(topic.slug)) {
      errors.push(`${prefix}: duplicate topic slug.`);
    }
    seenSlugs.add(topic.slug);

    if (topic.title.length < 12 || topic.title.length > 68) {
      errors.push(`${prefix}.title: length ${topic.title.length} outside STYLE.md [12, 68] budget.`);
    }
    if (topic.dek.length < 40 || topic.dek.length > 180) {
      errors.push(`${prefix}.dek: length ${topic.dek.length} outside STYLE.md [40, 180] budget.`);
    }
    if (topic.seoDescription.length < 110 || topic.seoDescription.length > 160) {
      errors.push(
        `${prefix}.seoDescription: length ${topic.seoDescription.length} outside STYLE.md [110, 160] budget.`,
      );
    }
    if (seenSeoDescriptions.has(topic.seoDescription)) {
      errors.push(`${prefix}.seoDescription: must be unique across all topics.`);
    }
    seenSeoDescriptions.add(topic.seoDescription);

    if (!pillarIds.has(topic.pillar)) {
      errors.push(`${prefix}: unknown pillar "${topic.pillar}".`);
    } else {
      pillarCounts[topic.pillar] += 1;
    }
    if (topic.isSerendipity || topic.pillar === "serendipity") {
      serendipityTopics += 1;
    }

    if (!isNewsDate(topic.publishedAt)) {
      errors.push(`${prefix}.publishedAt must be a calendar date in YYYY-MM-DD format.`);
    }
    if (!isNewsDate(topic.updatedAt)) {
      errors.push(`${prefix}.updatedAt must be a calendar date in YYYY-MM-DD format.`);
    }
    if (isNewsDate(topic.publishedAt) && isNewsDate(topic.updatedAt) && !validNewsTimes(topic)) {
      errors.push(prefix + ": use verified UTC publication and update times in chronological order.");
    }
    if (!Number.isSafeInteger(topic.readingMinutes) || topic.readingMinutes < 1 || topic.readingMinutes > 30) {
      errors.push(`${prefix}.readingMinutes: must be integer in [1, 30].`);
    }

    if (topic.channels.length === 0) {
      errors.push(`${prefix}.channels: must name at least one discovery channel.`);
    }
    const uniqChannels = new Set(topic.channels);
    if (uniqChannels.size !== topic.channels.length) errors.push(prefix + ": duplicate discovery channel.");
    for (const ch of uniqChannels) {
      if (!Object.hasOwn(channelCounts, ch)) errors.push(prefix + ": unknown discovery channel.");
      else channelCounts[ch] += 1;
    }

    errors.push(...auditNewsProse(`${prefix}.title`, topic.title));
    errors.push(...auditNewsProse(`${prefix}.dek`, topic.dek));
    errors.push(...auditNewsProse(`${prefix}.seoDescription`, topic.seoDescription));
    errors.push(...auditNewsProse(`${prefix}.directAnswer`, topic.directAnswer));
    errors.push(...auditNewsProse(`${prefix}.limits`, topic.limits));

    if (topic.correction !== undefined) errors.push(...auditNewsProse(prefix + ".correction", topic.correction));
    if (topic.updatedAt < topic.publishedAt) errors.push(prefix + ": update predates publication.");

    if (topic.evidenceTable) {
      const colCount = topic.evidenceTable.headers.length;
      if (colCount < 2 || colCount > 6) {
        errors.push(`${prefix}.evidenceTable: must have 2 to 6 columns.`);
      }
      if (topic.evidenceTable.rows.length < 2) {
        errors.push(`${prefix}.evidenceTable: must have at least 2 rows for comparison.`);
      }
      errors.push(...auditNewsProse(`${prefix}.evidenceTable.caption`, topic.evidenceTable.caption));
      for (let hIdx = 0; hIdx < topic.evidenceTable.headers.length; hIdx++) {
        errors.push(
          ...auditNewsProse(`${prefix}.evidenceTable.headers[${hIdx}]`, topic.evidenceTable.headers[hIdx]!),
        );
      }
      for (let rIdx = 0; rIdx < topic.evidenceTable.rows.length; rIdx++) {
        const row = topic.evidenceTable.rows[rIdx]!;
        if (row.length !== colCount) {
          errors.push(`${prefix}.evidenceTable: row column count (${row.length}) != headers (${colCount}).`);
        }
        for (let cIdx = 0; cIdx < row.length; cIdx++) {
          errors.push(...auditNewsProse(`${prefix}.evidenceTable.rows[${rIdx}][${cIdx}]`, row[cIdx]!));
        }
      }
    }

    if (topic.sections.length < 1) {
      errors.push(`${prefix}.sections: must contain at least one section.`);
    }
    for (const id of invalidNewsSectionIds(topic.sections)) {
      errors.push(`${prefix}.section(${id}): invalid or duplicate section id.`);
    }
    for (const sec of topic.sections) {
      errors.push(...auditNewsProse(`${prefix}.section(${sec.id}).heading`, sec.heading));
      if (sec.paragraphs.length === 0) {
        errors.push(`${prefix}.section(${sec.id}): must have at least one paragraph.`);
      }
      for (let i = 0; i < sec.paragraphs.length; i++) {
        errors.push(...auditNewsProse(`${prefix}.section(${sec.id}).p[${i}]`, sec.paragraphs[i]!));
      }
      if (sec.codeBlock) {
        if (!sec.codeBlock.language.trim() || !sec.codeBlock.code.trim()) {
          errors.push(`${prefix}.section(${sec.id}).codeBlock: language and code must be non-empty.`);
        }
        if (PRIVATE_PATH_RE.test(sec.codeBlock.code)) {
          errors.push(`${prefix}.section(${sec.id}).codeBlock: leaks a private local filesystem path.`);
        }
      }
    }

    if (topic.faqs.length > 5) {
      errors.push(`${prefix}.faqs: use at most five questions.`);
    }
    for (let i = 0; i < topic.faqs.length; i++) {
      const faq = topic.faqs[i]!;
      errors.push(...auditNewsProse(`${prefix}.faq[${i}].question`, faq.question));
      errors.push(...auditNewsProse(`${prefix}.faq[${i}].answer`, faq.answer));
    }

    if (topic.sources.length === 0) {
      errors.push(`${prefix}.sources: must cite at least one verified primary source.`);
    }
    const primaryIds = new Set<string>();
    const seenUrls = new Set<string>();
    const sourceIds = new Set<string>();
    const normalizedSources: NewsTopic["sources"][number][] = [];
    for (const src of topic.sources) {
      if (sourceIds.has(src.id)) errors.push(`${prefix}.source(${src.id}): duplicate id.`);
      sourceIds.add(src.id);
      if (!/^[a-z][\w-]*$/.test(src.id) || !src.title.trim() || !src.publisher.trim()) {
        errors.push(prefix + ": source needs a stable id, title and publisher.");
      }
      if (src.publishedAt !== undefined && !isNewsDate(src.publishedAt)) {
        errors.push(`${prefix}.source(${src.id}).publishedAt must be a calendar date in YYYY-MM-DD format.`);
      }
      const canonical = canonicalizeNewsUrl(src.url);
      if (!canonical || !isSafeExternalHttpUrl(canonical)) {
        errors.push(`${prefix}.source(${src.id}): invalid HTTP(S) URL "${src.url}".`);
        normalizedSources.push(src);
      } else {
        normalizedSources.push({ ...src, url: canonical });
        const host = new URL(canonical).hostname;
        if (isBlockedPrimarySourceHost(host)) {
          errors.push(`${prefix}.source(${src.id}): blocked secondary aggregator host "${host}".`);
        }
        if (seenUrls.has(canonical)) errors.push(prefix + ": duplicate source URL.");
        seenUrls.add(canonical);
        if (isPrimaryNewsSource(src)) primaryIds.add(src.id);
        else if (src.channel === "primary" || !uniqChannels.has(src.channel) || !isDiscoveryLink(src)) {
          errors.push(prefix + ": discovery links must be labeled with their channel and role.");
        }
      }
    }
    if (!primaryIds.size) errors.push(prefix + ".sources: requires at least one primary source beyond discussion/transcript threads.");
    totalPrimarySources += primaryIds.size;
    if (primaryIds.size >= 2) multiSourceTopics++;
    const referenced = new Set<string>();
    for (const block of [topic, ...topic.sections, ...topic.faqs, ...(topic.evidenceTable ? [topic.evidenceTable] : [])]) {
      if (!block.sourceIds && primaryIds.size === 1) {
        referenced.add([...primaryIds][0]!);
        continue;
      }
      const ids = block.sourceIds ?? [];
      if (!ids.length || new Set(ids).size !== ids.length || ids.some(id => !primaryIds.has(id))) {
        errors.push(prefix + ": each passage must reference valid primary source IDs.");
      }
      for (const id of ids) referenced.add(id);
    }
    if ([...primaryIds].some(id => !referenced.has(id))) errors.push(prefix + ": unreferenced primary source.");

    for (const rel of topic.relatedLinks) {
      if (!isSafeSiteRelativeHref(rel.href)) {
        errors.push(`${prefix}.relatedLinks(${rel.href}): must be a clean site-relative vapor.town path.`);
      }
      errors.push(...auditNewsProse(`${prefix}.relatedLinks(${rel.href}).label`, rel.label));
      errors.push(...auditNewsProse(`${prefix}.relatedLinks(${rel.href}).reason`, rel.reason));
    }

    if (!topic.review.draftedBy.trim() || !topic.review.reviewer.trim() || topic.review.reviewer === "Pending" ||
        !topic.review.author.trim() || !["AI review", "Editorial review"].includes(topic.review.reviewerType)) {
      errors.push(`${prefix}.review: must record both draftedBy and independent reviewer.`);
    }
    if (!isNewsDate(topic.review.sourceCheckedAt) || topic.review.sourceCheckedAt < topic.updatedAt) {
      errors.push(prefix + ".review.sourceCheckedAt must be a calendar date on or after the last update.");
    }

    normalizedTopics.push({
      ...topic,
      sources: normalizedSources,
    });
  }

  const stats: NewsStats = {
    totalTopics: normalizedTopics.length,
    serendipityTopics,
    multiSourceTopics,
    totalPrimarySources,
    pillarCounts,
    channelCounts,
    latestPublishedAt: normalizedTopics[0]?.publishedAt ?? null,
  };

  return {
    dataset: {
      schemaVersion: 1,
      meta: topicsFile.meta,
      diversity: configFile.diversity,
      pillars: configFile.pillars,
      stats,
      topics: normalizedTopics,
    },
    errors,
  };
}

function textList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(s => typeof s === "string");
}

export function isNewsDataset(value: unknown): value is NewsDataset {
  if (typeof value !== "object" || value === null) return false;
  const rec = value as Record<string, unknown>;
  if (
    rec.schemaVersion !== 1 ||
    typeof rec.meta !== "object" ||
    rec.meta === null ||
    !Array.isArray(rec.pillars) ||
    !Array.isArray(rec.topics) ||
    typeof rec.stats !== "object" ||
    rec.stats === null
  ) {
    return false;
  }
  const meta = rec.meta as NewsDataset["meta"];
  if (!textList([meta.title, meta.subtitle, meta.methodNote, meta.updatedAt]) ||
    !rec.pillars.every(p => typeof p?.id === "string" && typeof p?.shortLabel === "string") ||
    typeof (rec.stats as NewsStats).pillarCounts !== "object" || !(rec.stats as NewsStats).pillarCounts) return false;
  for (const rawTopic of rec.topics) {
    if (typeof rawTopic !== "object" || rawTopic === null) return false;
    const topic = rawTopic as Record<string, unknown>;
    if (typeof topic.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic.slug)) {
      return false;
    }
    if (!Array.isArray(topic.sources) || !Array.isArray(topic.relatedLinks)) {
      return false;
    }
    const candidate = rawTopic as NewsTopic;
    if (![candidate.title, candidate.dek, candidate.directAnswer, candidate.primaryEntity, candidate.limits,
        candidate.review?.reviewer, candidate.review?.draftedBy].every(v => typeof v === "string") ||
        !isNewsDate(candidate.publishedAt) || !isNewsDate(candidate.updatedAt) || !validNewsTimes(candidate) ||
        !textList(candidate.entities) || !textList(candidate.channels) || !candidate.channels.length ||
        !candidate.channels.every(c => ["tbpn", "hacker-news", "x-feed"].includes(c)) ||
        !ALL_NEWS_PILLARS.includes(candidate.pillar) || typeof candidate.targetQuery !== "string" ||
        typeof candidate.isSerendipity !== "boolean" || candidate.updatedAt < candidate.publishedAt ||
        !Number.isSafeInteger(candidate.readingMinutes) || typeof candidate.seoDescription !== "string" ||
        (candidate.post !== undefined && !isPublicPost(candidate.post)) ||
        (candidate.correction !== undefined && typeof candidate.correction !== "string") ||
        !isNewsDate(candidate.review.sourceCheckedAt) || candidate.review.sourceCheckedAt < candidate.updatedAt ||
        !textList([candidate.review.author]) || !["AI review", "Editorial review"].includes(candidate.review.reviewerType) ||
        !Array.isArray(candidate.sections) || !candidate.sections.length || !Array.isArray(candidate.faqs) ||
        !candidate.sections.every(sec => textList([sec?.id, sec?.heading]) && textList(sec?.paragraphs) &&
          (!sec.codeBlock || textList([sec.codeBlock.code, sec.codeBlock.language]))) ||
        invalidNewsSectionIds(candidate.sections).length ||
        !candidate.faqs.every(faq => typeof faq?.question === "string" && typeof faq.answer === "string")) return false;
    const table = candidate.evidenceTable;
    if (table !== undefined && (!table || typeof table.caption !== "string" ||
        !textList(table.headers) || !Array.isArray(table.rows) ||
        !table.rows.every(row => textList(row) && row.length === table.headers.length))) return false;
    for (const rawSrc of topic.sources) {
      if (typeof rawSrc !== "object" || rawSrc === null) return false;
      const srcUrl = (rawSrc as Record<string, unknown>).url;
      if (typeof srcUrl !== "string" || !isSafeExternalHttpUrl(srcUrl) ||
        !textList([rawSrc.id, rawSrc.title, rawSrc.publisher, rawSrc.kind, rawSrc.channel]) ||
          (rawSrc.publishedAt !== undefined && !isNewsDate(rawSrc.publishedAt)) ||
          (!isPrimaryNewsSource(rawSrc) && (!candidate.channels.includes(rawSrc.channel) || !isDiscoveryLink(rawSrc)))) return false;
    }
    const ids = new Set(newsCitations(candidate).map(source => source.id));
    if (!ids.size || new Set(candidate.sources.map(s => s.id)).size !== candidate.sources.length) return false;
    for (const block of [candidate, ...candidate.sections, ...candidate.faqs, ...(table ? [table] : [])]) {
      if (block.sourceIds === undefined && ids.size === 1) continue;
      if (!textList(block.sourceIds) || !block.sourceIds.length || !block.sourceIds.every((id: string) => ids.has(id))) return false;
    }
    for (const rawRel of topic.relatedLinks) {
      if (typeof rawRel !== "object" || rawRel === null) return false;
      const relHref = (rawRel as Record<string, unknown>).href;
      if (typeof relHref !== "string" || !isSafeSiteRelativeHref(relHref) || !textList([rawRel.label, rawRel.reason])) return false;
    }
  }
  return true;
}

export function formatNewsChannelLabel(channel: NewsSourceChannel): string {
  switch (channel) {
    case "tbpn":
      return "TBPN";
    case "hacker-news":
      return "Hacker News";
    case "x-feed":
      return "X feed";
    case "primary":
      return "Primary source";
  }
}

export function formatNewsProvenanceNote(review: NewsTopic["review"]): string {
  return `Vapor News drafted this brief with ${review.draftedBy}. ${review.reviewerType} by ${review.reviewer}. Primary sources checked on ${review.sourceCheckedAt}.`;
}

export function escapeMarkdownInlineHtml(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === "`") {
      let tickEnd = i + 1;
      while (tickEnd < text.length && text[tickEnd] === "`") tickEnd += 1;
      const fence = text.slice(i, tickEnd);
      const close = text.indexOf(fence, tickEnd);
      if (close !== -1) {
        out += text.slice(i, close + fence.length);
        i = close + fence.length;
        continue;
      }
      out += fence;
      i = tickEnd;
      continue;
    }
    if (text[i] === "<" && i + 1 < text.length && /[A-Za-z!/?]/.test(text[i + 1]!)) {
      out += "&lt;";
      i += 1;
      continue;
    }
    out += text[i]!;
    i += 1;
  }
  return out;
}

function escapeMarkdownTableCell(cell: string): string {
  return escapeMarkdownInlineHtml(
    cell
      .replaceAll("\\", "\\\\")
      .replaceAll("\r", " ")
      .replaceAll("\n", " ")
      .replace(/ {2,}/g, " ")
      .replaceAll("|", "\\|")
      .trim(),
  );
}

function escapeMarkdownLinkText(label: string): string {
  return escapeMarkdownInlineHtml(
    label.replaceAll("\\", "\\\\").replaceAll("[", "\\[").replaceAll("]", "\\]"),
  );
}

function escapeMarkdownLinkHref(url: string): string {
  return url.replaceAll("(", "%28").replaceAll(")", "%29").replace(/\s+/g, "%20");
}

export const NEWS_CORRECTIONS_URL = "https://github.com/vaportown/vaportown/issues/new?title=News%20correction";
export const NEWS_PUBLISHER_NOTE = "XTE Industries LLC publishes Vapor News. Include the story URL and a link to the original source when reporting an error. GitHub issues are public. Leave out private details.";

export function renderNewsTopicMarkdown(topic: NewsTopic, siteOrigin = "https://vapor.town"): string {
  const { published, modified } = newsPublicationDates(topic);
  const lines: string[] = [
    `# ${escapeMarkdownInlineHtml(topic.title)}`,
    "",
    `> ${escapeMarkdownInlineHtml(topic.dek)}`,
    "",
    `- Canonical URL: ${siteOrigin}/news/${topic.slug}`,
    `- By [Vapor News](${siteOrigin}/news#reporting)`,
    `- Published: ${published}${modified !== published ? ` (Updated ${modified})` : ""}`,
    `- Discovery channels: ${topic.channels.map(formatNewsChannelLabel).join(", ")}`,
    `- Reading time: ${topic.readingMinutes} min`,
    "",
    "---",
    "",
    escapeMarkdownInlineHtml(topic.directAnswer),
    "",
  ];
  const references = (ids?: readonly string[]) => {
    lines.push(newsCitations(topic, ids).map(src =>
      `[${escapeMarkdownLinkText(newsCitationLabel(topic, src))}](${escapeMarkdownLinkHref(src.url)})`
    ).join(" · "), "");
  };
  references(topic.sourceIds);
  if (topic.post) {
    const { url, author, publishedAt, summary } = topic.post;
    lines.push(`[${escapeMarkdownLinkText(author)} on X](${url}) · ${publishedAt}\\`, escapeMarkdownInlineHtml(summary), "");
  }
  const table = topic.evidenceTable;
  if (table) {
    lines.push(
      `## ${escapeMarkdownInlineHtml(table.caption)}`, "",
      `| ${table.headers.map(escapeMarkdownTableCell).join(" | ")} |`,
      `| ${table.headers.map(() => "---").join(" | ")} |`,
      ...table.rows.map((row) => `| ${row.map(escapeMarkdownTableCell).join(" | ")} |`), "",
    );
    if (newsCitations(topic).length > 1) references(table.sourceIds);
  }

  for (const sec of topic.sections) {
    lines.push(`## ${escapeMarkdownInlineHtml(sec.heading)}`, "");
    for (const p of sec.paragraphs) {
      lines.push(escapeMarkdownInlineHtml(p), "");
    }
    if (newsCitations(topic).length > 1) references(sec.sourceIds);
    if (sec.codeBlock) {
      const fence = sec.codeBlock.code.includes("```") ? "~~~~" : "```";
      lines.push(`${fence}${sec.codeBlock.language}`, sec.codeBlock.code, fence, "");
    }
  }

  lines.push("## Limits", "", escapeMarkdownInlineHtml(topic.limits), "");

  if (topic.faqs.length) lines.push("## Common questions", "");
  for (const faq of topic.faqs) {
    lines.push(
      `### ${escapeMarkdownInlineHtml(faq.question)}`,
      "",
      escapeMarkdownInlineHtml(faq.answer),
      "",
    );
    if (newsCitations(topic).length > 1) references(faq.sourceIds);
  }

  if (topic.correction) {
    lines.push("## Correction", "", escapeMarkdownInlineHtml(topic.correction), "");
  }

  if (topic.relatedLinks.length > 0) {
    lines.push("## Related on Vapor", "");
    for (const rel of topic.relatedLinks) {
      lines.push(
        `- [${escapeMarkdownLinkText(rel.label)}](${escapeMarkdownLinkHref(`${siteOrigin}${rel.href}`)}): ${escapeMarkdownInlineHtml(rel.reason)}`,
      );
    }
    lines.push("");
  }

  for (const group of newsSourceGroups(topic)) {
    lines.push(`## ${group.label}`, "");
    for (const src of group.links) {
      lines.push(
        `- [${escapeMarkdownLinkText(src.title)}](${escapeMarkdownLinkHref(src.url)}) · ${escapeMarkdownInlineHtml(src.publisher)}${src.publishedAt ? " · " + src.publishedAt : ""}`,
      );
    }
    lines.push("");
  }

  lines.push("---", "", formatNewsProvenanceNote(topic.review), "");
  return lines.join("\n");
}

export function renderNewsIndexMarkdown(dataset: NewsDataset, siteOrigin = "https://vapor.town"): string {
  const lines: string[] = [
    `# ${escapeMarkdownInlineHtml(dataset.meta.title)}`,
    "",
    `> ${escapeMarkdownInlineHtml(dataset.meta.subtitle)}`,
    "",
    `- Canonical URL: ${siteOrigin}/news`,
    `- JSON feed: ${siteOrigin}/news.json`,
    `- RSS feed: ${siteOrigin}/news/rss.xml`,
    `- Updated: ${dataset.meta.updatedAt}`,
    "",
    "---",
    "",
    `[RSS](${siteOrigin}/news/rss.xml) · [JSON](${siteOrigin}/news.json)`,
    "",
    "## Reporting",
    "",
    escapeMarkdownInlineHtml(dataset.meta.methodNote),
    "",
    NEWS_PUBLISHER_NOTE,
    "",
    `[Request a correction on GitHub](${NEWS_CORRECTIONS_URL})`,
    "",
    "## Latest stories",
    "",
  ];

  for (const topic of dataset.topics) {
    const pillarMeta = dataset.pillars.find((p) => p.id === topic.pillar);
    const label = pillarMeta?.shortLabel ?? topic.pillar;
    lines.push(
      `### [${escapeMarkdownLinkText(topic.title)}](${siteOrigin}/news/${topic.slug})`,
      "",
      `${topic.publishedAt} edition · ${escapeMarkdownInlineHtml(label)} · [Markdown](${siteOrigin}/news/${topic.slug}.md)`,
      "",
      escapeMarkdownInlineHtml(topic.dek),
      "",
    );
  }

  return lines.join("\n");
}

function stripInlineCodeBackticks(text: string): string {
  return text.replace(/`([^`]+)`/g, "$1");
}

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function renderNewsRssXml(dataset: NewsDataset, siteOrigin = "https://vapor.town"): string {
  const items = dataset.topics
    .map((topic) => {
      const url = `${siteOrigin}/news/${topic.slug}`;
      const { published } = newsPublicationDates(topic);
      return [
        "    <item>",
        `      <title>${escapeXml(stripInlineCodeBackticks(topic.title))}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        ...(topic.publishedTime ? [`      <pubDate>${new Date(published).toUTCString()}</pubDate>`] : []),
        `      <dc:date>${escapeXml(published)}</dc:date>`,
        `      <category>${escapeXml(topic.pillar)}</category>`,
        `      <description>${escapeXml(stripInlineCodeBackticks(topic.directAnswer))}</description>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  const buildDate = new Date(dataset.meta.updatedAt).toUTCString();
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    "  <channel>",
    `    <title>${escapeXml(dataset.meta.title)} · Vapor</title>`,
    `    <link>${escapeXml(siteOrigin)}/news</link>`,
    `    <atom:link href="${escapeXml(siteOrigin)}/news/rss.xml" rel="self" type="application/rss+xml" />`,
    `    <description>${escapeXml(dataset.meta.subtitle)}</description>`,
    "    <language>en-us</language>",
    `    <lastBuildDate>${escapeXml(buildDate)}</lastBuildDate>`,
    items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

export function newsLlmsSection(
  topics: readonly Pick<NewsTopic, "slug" | "title" | "dek" | "publishedAt" | "channels">[],
  siteOrigin = "https://vapor.town",
): string {
  const lines = [
    "## Technical news & primary-source briefs",
    "",
    `- [Vapor News index](${siteOrigin}/news.md): Developer news with links to original sources. TBPN, Hacker News, and X supply leads. JSON feed at ${siteOrigin}/news.json and RSS at ${siteOrigin}/news/rss.xml.`,
  ];
  for (const t of topics) {
    lines.push(
      `- [${t.title}](${siteOrigin}/news/${t.slug}.md) (${t.publishedAt}): ${t.dek}`,
    );
  }
  return lines.join("\n");
}
