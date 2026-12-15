// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  NewsCandidateItem,
  NewsConfigFile,
  NewsTopic,
  NewsTopicsFile,
} from "@vaportown/contracts";
import {
  auditNewsProse,
  canonicalizeNewsUrl,
  clusterNewsCandidates,
  compileNewsDataset,
  isNewsDataset,
  isSafeExternalHttpUrl,
  isSafeSiteRelativeHref,
  renderNewsIndexMarkdown,
  renderNewsRssXml,
  renderNewsTopicMarkdown,
  scoreNewsCandidate,
  selectDiverseNewsShortlist,
} from "../src/news.js";

const TEST_CONFIG: NewsConfigFile = {
  schemaVersion: 1,
  diversity: {
    mmrLambda: 0.68,
    serendipityQuota: 0.25,
    rollingWindowDays: 14,
    authorCooldownDays: 4,
    maxSameEntityPerBatch: 1,
    maxPillarShareInWindow: 0.35,
    minXEngagementLikes: 25,
    minXEngagementBookmarks: 8,
    minHnScore: 35,
  },
  pillars: [
    {
      id: "agents-and-harnesses",
      label: "Coding agents & harnesses",
      shortLabel: "Agents & harnesses",
      summary: "Terminal sessions, harnesses, and multi-subscription routing.",
      keywords: ["coding agent", "claude code", "codex", "harness", "mcp"],
    },
    {
      id: "generative-media-3d",
      label: "Generative audio, video & 3D scenes",
      shortLabel: "Audio, video & 3D",
      summary: "WebGL shaders, generative video, and procedural audio.",
      keywords: ["webgl", "3d scene", "video generation", "audio synthesis"],
    },
    {
      id: "local-and-edge-models",
      label: "Local & on-device models",
      shortLabel: "Local models",
      summary: "On-device MLX weights and quantization.",
      keywords: ["mlx", "apple silicon", "open-weight", "quantization"],
    },
    {
      id: "frontier-evals",
      label: "Frontier model evaluations",
      shortLabel: "Frontier evals",
      summary: "Capability benchmarks and token economics.",
      keywords: ["benchmark", "inference", "prompt cache"],
    },
    {
      id: "autonomous-business",
      label: "Autonomous workflows",
      shortLabel: "Autonomous business",
      summary: "Small-team automated operations.",
      keywords: ["autonomous business", "unit economics"],
    },
    {
      id: "systems-and-verification",
      label: "Systems & formal verification",
      shortLabel: "Systems & proofs",
      summary: "TLA+, Lean 4, Rust, and compilers.",
      keywords: ["tla+", "lean 4", "rust", "vulkan", "compile time"],
    },
    {
      id: "serendipity",
      label: "Surprising artifacts",
      shortLabel: "Exploration",
      summary: "High-conviction orthogonal engineering builds.",
      keywords: [],
    },
  ],
};

function validTopic(overrides: Partial<NewsTopic> = {}): NewsTopic {
  return {
    slug: "mlx-quantized-audio-codec-apple-silicon",
    title: "MLX quantized audio codec reaches 42x real-time on M4 Max",
    dek: "Open-weight 4-bit audio codec weights run locally on Apple silicon unified memory with 14 ms streaming frame latency.",
    seoDescription:
      "Measure 4-bit MLX audio codec throughput and frame latency on Apple silicon M4 Max unified memory against FP16 reference weights.",
    directAnswer:
      "An open-weight 4-bit audio codec compiled for Apple MLX processes 24 kHz stereo audio at 42x real-time throughput with 14 ms streaming latency on an M4 Max MacBook Pro, holding spectral distortion within 0.18 dB of the 16-bit checkpoint while using 610 MB of unified memory.",
    targetQuery: "mlx audio codec apple silicon",
    pillar: "local-and-edge-models",
    isSerendipity: false,
    publishedAt: "2026-12-14",
    updatedAt: "2026-12-14",
    readingMinutes: 4,
    channels: ["hacker-news", "x-feed"],
    primaryEntity: "MLX",
    entities: ["MLX", "Apple silicon"],
    evidenceTable: {
      caption: "Measured codec throughput on M4 Max (n = 200 clips)",
      headers: ["Precision", "Memory", "Throughput", "Frame latency"],
      rows: [
        ["FP16 baseline", "2,180 MB", "16x real-time", "29 ms"],
        ["INT4 group-64", "610 MB", "42x real-time", "14 ms"],
      ],
    },
    sections: [
      {
        id: "mechanism",
        heading: "How group-64 quantization preserves phase continuity",
        paragraphs: [
          "Audio codecs sensitive to phase jitter degrade when activation outliers share a single per-tensor scale. Grouping 64 channels per scale keeps transient attacks intact during streaming decode.",
        ],
      },
      {
        id: "verification",
        heading: "Reproducing the local benchmark",
        paragraphs: [
          "The repository ships a deterministic evaluation harness over 200 speech and instrumental stems at 24 kHz.",
        ],
      },
    ],
    limits:
      "Measurements cover macOS 15.2 on M4 Max with 64 GB unified memory; Intel Macs and Linux CUDA kernels are not included in the release.",
    faqs: [
      {
        question: "How much unified memory does the 4-bit codec require?",
        answer: "Peak resident memory is 610 MB during stereo 24 kHz streaming decode.",
      },
      {
        question: "Does the package require network access at runtime?",
        answer: "No. Once weights are cached locally, inference runs offline on the Apple GPU.",
      },
    ],
    sources: [
      {
        id: "src-1",
        title: "example/mlx-codec v0.4 release notes and benchmark harness",
        url: "https://github.com/example/mlx-codec",
        publisher: "GitHub",
        publishedAt: "2026-12-14",
        channel: "primary",
        kind: "repository",
      },
    ],
    relatedLinks: [
      {
        label: "Vapor Music browser synthesizer",
        href: "/music",
        reason: "Compare local Web Audio scheduling and stereo buffer timing in the browser.",
      },
    ],
    review: {
      author: "Vapor editorial mission",
      draftedBy: "Gemini 4 Neon",
      reviewerType: "AI review",
      reviewer: "Gemini 4 Carbon",
      sourceCheckedAt: "2026-12-14",
    },
    ...overrides,
  };
}

describe("Vapor News ranking, anti-monoculture MMR, and STYLE.md compiler", () => {
  const nowMs = Date.parse("2026-12-14T12:00:00Z");

  it("canonicalizes URLs and strips tracking query parameters while rejecting credentialed or non-HTTP links", () => {
    assert.equal(
      canonicalizeNewsUrl("https://www.GitHub.com/org/repo/?utm_source=x&s=20&tab=readme#sec"),
      "https://github.com/org/repo?tab=readme",
    );
    assert.equal(canonicalizeNewsUrl("javascript:alert(1)"), null);
    assert.equal(canonicalizeNewsUrl("https://user:secret@example.com/post"), null);
  });

  it("rewards X bookmark conviction over passive mega-account impressions and rejects Ask HN threads without primary URLs", () => {
    const highBookmarkDemo: NewsCandidateItem = {
      id: "x:1",
      channel: "x-feed",
      title: "@builder: Real-time WebGL ocean shader with 4 KB mesh",
      summaryText: "WebGL 3D scene demo with interactive shader repository.",
      url: "https://github.com/example/webgl-ocean",
      publishedAt: "2026-12-14T09:00:00Z",
      mediaKind: "demo",
      metrics: { xLikes: 140, xReposts: 45, xBookmarks: 190, xReplies: 18, xViews: 4_200 },
    };
    const lowConvictionMeme: NewsCandidateItem = {
      id: "x:2",
      channel: "x-feed",
      title: "@viral: Funny meme about AI",
      summaryText: "Funny reaction picture.",
      url: "https://x.com/viral/status/2",
      publishedAt: "2026-12-14T09:00:00Z",
      mediaKind: "image",
      metrics: { xLikes: 220, xReposts: 8, xBookmarks: 2, xReplies: 40, xViews: 600_000 },
    };
    const askHnMeta: NewsCandidateItem = {
      id: "hn:99",
      channel: "hacker-news",
      title: "Ask HN: What are you working on?",
      summaryText: "Monthly thread",
      url: "https://news.ycombinator.com/item?id=99",
      discussionUrl: "https://news.ycombinator.com/item?id=99",
      publishedAt: "2026-12-14T08:00:00Z",
      metrics: { hnScore: 500, hnComments: 800 },
    };

    assert.ok(
      scoreNewsCandidate(highBookmarkDemo, nowMs, TEST_CONFIG.diversity) >
        scoreNewsCandidate(lowConvictionMeme, nowMs, TEST_CONFIG.diversity) * 3,
    );
    assert.equal(scoreNewsCandidate(askHnMeta, nowMs, TEST_CONFIG.diversity), 0);
  });

  it("merges corroborating TBPN + HN + X signals for the same topic and reserves exploration diversity against monoculture", () => {
    const candidates: NewsCandidateItem[] = [
      // Topic A corroborated across all 3 channels
      {
        id: "tbpn:1",
        channel: "tbpn",
        title: "Codex worktree harness protocol benchmark",
        summaryText: "TBPN segment covering the new coding agent worktree harness benchmark.",
        url: "https://github.com/example/harness-bench",
        publishedAt: "2026-12-14T10:00:00Z",
        metrics: { tbpnDurationSec: 540 },
      },
      {
        id: "hn:1",
        channel: "hacker-news",
        title: "Harness-Bench: Reproducible coding agent worktree evaluation",
        summaryText: "Evaluation suite for coding agent harnesses.",
        url: "https://github.com/example/harness-bench?utm_source=hn",
        publishedAt: "2026-12-14T09:30:00Z",
        metrics: { hnScore: 310, hnComments: 120 },
      },
      {
        id: "x:1",
        channel: "x-feed",
        title: "@author1: Released Harness-Bench for coding agents",
        summaryText: "Open benchmark for coding agent harnesses.",
        url: "https://github.com/example/harness-bench",
        authorHandle: "author1",
        publishedAt: "2026-12-14T09:15:00Z",
        metrics: { xLikes: 280, xReposts: 60, xBookmarks: 150, xViews: 12_000 },
      },
      // Flood of additional agents-and-harnesses items (testing anti-monoculture)
      {
        id: "hn:2",
        channel: "hacker-news",
        title: "Claude Code MCP tool latency profiler",
        summaryText: "MCP profiler for Claude Code coding agent sessions.",
        url: "https://github.com/example/mcp-profiler",
        publishedAt: "2026-12-14T08:00:00Z",
        metrics: { hnScore: 240, hnComments: 70 },
      },
      {
        id: "hn:3",
        channel: "hacker-news",
        title: "Claude Code terminal wrapper tips",
        summaryText: "Another Claude Code coding agent article.",
        url: "https://example.org/claude-tips",
        publishedAt: "2026-12-14T08:00:00Z",
        metrics: { hnScore: 220, hnComments: 60 },
      },
      // Distinct WebGL 3D generative topic
      {
        id: "x:4",
        channel: "x-feed",
        title: "@shaderdev: Procedural WebGL 3D scene generator with audio synthesis",
        summaryText: "Interactive WebGL 3D scene and audio synthesis demo.",
        url: "https://github.com/example/webgl-world",
        authorHandle: "shaderdev",
        publishedAt: "2026-12-14T10:30:00Z",
        mediaKind: "demo",
        metrics: { xLikes: 190, xReposts: 55, xBookmarks: 210, xViews: 9_000 },
      },
      // Surprising orthogonal serendipity research artifact
      {
        id: "hn:5",
        channel: "hacker-news",
        title: "Acoustic tomography of volcanic magma chambers using fiber cables",
        summaryText: "Subsurface seismic imaging with dark-fiber interferometry.",
        url: "https://science.example.edu/volcano-fiber",
        publishedAt: "2026-12-14T07:00:00Z",
        metrics: { hnScore: 420, hnComments: 95 },
      },
    ];

    const clusters = clusterNewsCandidates(candidates, TEST_CONFIG.pillars, nowMs, TEST_CONFIG.diversity);
    const harnessCluster = clusters.find((c) => c.primaryUrl === "https://github.com/example/harness-bench");
    assert.ok(harnessCluster, "Expected merged multi-source cluster");
    assert.deepEqual(harnessCluster.channels, ["hacker-news", "tbpn", "x-feed"]);

    // Verify asymmetric concise TBPN title ("Astra 6.3 Launch") merges with verbose X thread mentioning "GPT-6.3 Astra"
    const asymmetric = clusterNewsCandidates(
      [
        {
          id: "tbpn:astra",
          channel: "tbpn",
          title: "Astra 6.3 Launch",
          summaryText: "TBPN hosts discuss the release timing and computer-use demos.",
          url: "https://openai.com/index/gpt-6-astra",
          publishedAt: "2026-12-14T10:00:00Z",
          metrics: { tbpnDurationSec: 480 },
        },
        {
          id: "x:astra",
          channel: "x-feed",
          title: "@SemiAnalysis_: OpenAI said GPT-6.3 Astra comes with 3x the usage of earlier models",
          summaryText: "OpenAI said GPT-6.3 Astra comes with 3x the usage of earlier Astra models and we benchmarked throughput across 40 runs.",
          url: "https://x.com/SemiAnalysis_/status/2132309660434571639",
          publishedAt: "2026-12-14T10:30:00Z",
          metrics: { xLikes: 1600, xBookmarks: 480, xReposts: 180, xViews: 250_000 },
        },
      ],
      TEST_CONFIG.pillars,
      nowMs,
      TEST_CONFIG.diversity,
    );
    assert.equal(asymmetric.length, 1, "Expected concise TBPN title and verbose X post on GPT-6.3 Astra to merge");
    assert.deepEqual(asymmetric[0]!.channels, ["tbpn", "x-feed"]);
    assert.equal(asymmetric[0]!.primaryUrl, "https://openai.com/index/gpt-6-astra");

    // Verify hyphenated model release title ("DeepSeek-v4.1-Flash-1214") merges with space-separated X benchmark thread ("DeepSeek V4.1 Flash 1214")
    const hyphenVsSpaced = clusterNewsCandidates(
      [
        {
          id: "hn:ds",
          channel: "hacker-news",
          title: "DeepSeek-v4.1-Flash-1214",
          summaryText: "DeepSeek-v4.1-Flash-1214",
          url: "https://api-docs.deepseek.com/zh-cn/updates",
          publishedAt: "2026-12-14T12:00:00Z",
          metrics: { hnScore: 980, hnComments: 450 },
        },
        {
          id: "x:ds",
          channel: "x-feed",
          title: "@builder: Tested DeepSeek V4.1 Flash 1214 across 2 repos and 105 replanted bugs",
          summaryText: "Tested DeepSeek V4.1 Flash 1214 across 2 repos and 105 replanted bugs.",
          url: "https://x.com/builder/status/123",
          publishedAt: "2026-12-14T13:00:00Z",
          metrics: { xLikes: 650, xBookmarks: 90, xReposts: 40, xViews: 24_000 },
        },
      ],
      TEST_CONFIG.pillars,
      nowMs,
      TEST_CONFIG.diversity,
    );
    assert.equal(hyphenVsSpaced.length, 1, "Expected hyphenated HN release and space-separated X thread to merge");
    assert.deepEqual(hyphenVsSpaced[0]!.channels, ["hacker-news", "x-feed"]);

    const shortlist = selectDiverseNewsShortlist(clusters, [], TEST_CONFIG.diversity, nowMs, 4);
    assert.equal(shortlist.length, 4);
    assert.ok(
      shortlist.some((s) => s.isSerendipitySlot),
      "Expected at least one reserved exploration/serendipity slot",
    );
    // Max 1 Claude Code primary entity per batch enforced
    const claudeCount = shortlist.filter((s) => s.primaryEntity.toLowerCase() === "claude code").length;
    assert.ok(claudeCount <= 1, `Expected at most 1 Claude Code topic per batch, got ${claudeCount}`);

    // Verify sourceUrls deduplication drops candidates whose primaryUrl is already published under a rewritten STYLE.md title,
    // while keeping distinct topics that merely appeared on the same Transistor podcast episode URL.
    const deduped = selectDiverseNewsShortlist(
      [
        ...asymmetric,
        {
          clusterId: "cluster-sibling-tbpn",
          title: "Neros autonomous drone software race",
          primaryUrl: "https://neros.tech/blog/autonomous-race",
          pillar: "autonomous-business",
          isSerendipitySlot: false,
          primaryEntity: "Neros",
          entities: ["Neros"],
          channels: ["tbpn"],
          authorHandles: [],
          intrinsicScore: 60,
          noveltyScore: 1,
          mmrScore: 60,
          selectionReason: "Corroborated across tbpn",
          items: [
            {
              id: "tbpn:sibling",
              channel: "tbpn",
              title: "Neros autonomous drone software race",
              summaryText: "Identical drone hardware benchmarked across software stacks.",
              url: "https://neros.tech/blog/autonomous-race",
              discussionUrl: "https://share.transistor.fm/s/f3a21916",
              publishedAt: "2026-12-14T10:00:00Z",
              metrics: { tbpnDurationSec: 420 },
            },
          ],
        },
      ],
      [
        {
          slug: "gpt-6-3-astra-launch",
          title: "OpenAI GPT-6.3 Astra update and GPT-6 Astra 3D benchmarks",
          pillar: "generative-media-3d",
          primaryEntity: "GPT-6.3 Astra",
          entities: ["OpenAI", "GPT-6.3 Astra"],
          sourceUrls: ["https://openai.com/index/gpt-6-astra", "https://share.transistor.fm/s/f3a21916"],
          publishedAt: "2026-12-14",
        },
      ],
      TEST_CONFIG.diversity,
      nowMs,
      4,
    );
    assert.equal(deduped.length, 1);
    assert.equal(deduped[0]!.primaryUrl, "https://neros.tech/blog/autonomous-race");
  });

  it("rejects bad inputs violating STYLE.md, relative dates, aggregator links, or character budgets", () => {
    assert.ok(auditNewsProse("t", "Uses an em dash \u2014 here.").length > 0);
    assert.ok(auditNewsProse("t", "Uses a spaced hyphen - here.").length > 0);
    assert.ok(auditNewsProse("t", "Excited exclamation!").length > 0);
    assert.ok(auditNewsProse("t", "We delve into a seamless workflow.").length > 0);
    assert.ok(auditNewsProse("t", "Released yesterday for developers.").length > 0);
    assert.ok(auditNewsProse("t", "Stored in /Users/alice/secret/file.json.").length > 0);

    const badTopicsFile: NewsTopicsFile = {
      schemaVersion: 1,
      meta: {
        title: "Vapor News",
        subtitle: "Primary-source technical briefs across TBPN, Hacker News, and X.",
        methodNote: "Checked against primary sources and compiled deterministically.",
        updatedAt: "2026-12-14T12:00:00Z",
      },
      topics: [
        validTopic({
          sources: [
            {
              id: "src-bad",
              title: "Techmeme aggregator link",
              url: "https://www.techmeme.com/261214/p1",
              publisher: "Techmeme",
              publishedAt: "2026-12-14",
              channel: "primary",
              kind: "release",
            },
          ],
        }),
      ],
    };

    const failed = compileNewsDataset(TEST_CONFIG, badTopicsFile);
    assert.ok(
      failed.errors.some((e) => e.includes("blocked secondary aggregator host")),
      `Expected Techmeme rejection, got: ${failed.errors.join("; ")}`,
    );

    const goodTopicsFile: NewsTopicsFile = {
      ...badTopicsFile,
      meta: {
        ...badTopicsFile.meta,
        methodNote: "Verified against primary sources and compiled deterministically.",
      },
      topics: [
        validTopic({
          sources: [
            {
              id: "src-1",
              title: "example/mlx-codec [v0.4] release notes",
              url: "https://www.GitHub.com/example/mlx-codec/?utm_source=hn#readme",
              publisher: "GitHub",
              publishedAt: "2026-12-14",
              channel: "primary",
              kind: "repository",
            },
          ],
        }),
      ],
    };
    const passed = compileNewsDataset(TEST_CONFIG, goodTopicsFile);
    assert.deepEqual(passed.errors, []);
    assert.equal(
      passed.dataset.topics[0]!.sources[0]!.url,
      "https://github.com/example/mlx-codec",
      "Expected compiled dataset to persist canonicalized source URL without tracking params or fragment",
    );
    assert.equal(isNewsDataset(passed.dataset), true);
    assert.equal(
      isNewsDataset({
        ...passed.dataset,
        topics: [
          {
            ...passed.dataset.topics[0]!,
            sources: [{ ...passed.dataset.topics[0]!.sources[0]!, url: "javascript:alert(1)" }],
          },
        ],
      }),
      false,
    );
    assert.equal(
      isNewsDataset({
        ...passed.dataset,
        topics: [
          {
            ...passed.dataset.topics[0]!,
            relatedLinks: [{ label: "Evil", href: "/\\evil.com", reason: "Cross-origin bypass." }],
          },
        ],
      }),
      false,
    );
    assert.equal(isSafeExternalHttpUrl("https://github.com/example/repo"), true);
    assert.equal(isSafeExternalHttpUrl("javascript:alert(1)"), false);
    assert.equal(isSafeSiteRelativeHref("/tools/agent-cost-calculator"), true);
    assert.equal(isSafeSiteRelativeHref("/\\evil.com"), false);
    assert.equal(isSafeSiteRelativeHref("//evil.com"), false);

    // Reject backslash-prefixed relatedLinks, vendor casing errors, self-grading "checked", and "As of <date>"
    assert.ok(auditNewsProse("t", "Checked against the repo.").length > 0);
    assert.ok(auditNewsProse("t", "Runs on Apple Silicon laptops.").length > 0);
    assert.ok(auditNewsProse("t", "Tested on an M4 Mac Mini desktop.").length > 0);
    assert.ok(auditNewsProse("t", "As of December 1, 2026, the archive holds 100 items.").length > 0);

    const backslashRel = compileNewsDataset(TEST_CONFIG, {
      ...goodTopicsFile,
      topics: [
        validTopic({
          relatedLinks: [{ label: "Bypass", href: "/\\evil.com", reason: "Valid sentence." }],
        }),
      ],
    });
    assert.ok(
      backslashRel.errors.some((e) => e.includes("relatedLinks")),
      "Expected /\\evil.com to fail compileNewsDataset",
    );

    const md = renderNewsTopicMarkdown(
      validTopic({
        directAnswer:
          "Magnet URIs encode digests as urn:btmh:1220<v2> while keeping `<inline>` code intact and neutralizing <script>alert(1)</script>.",
        evidenceTable: {
          caption: "Pipe and bracket escaping",
          headers: ["Key | Field", "Rule"],
          rows: [
            ["a | b", "Line 1\nLine 2"],
            ["c", "tag <v2>"],
          ],
        },
        sources: [
          {
            id: "src-1",
            title: "Spec [Draft] (v2)",
            url: "https://example.org/spec_(v2)",
            publisher: "Example",
            publishedAt: "2026-12-14",
            channel: "primary",
            kind: "documentation",
          },
        ],
      }),
    );
    assert.ok(md.indexOf("Magnet URIs encode") < md.indexOf("## Pipe and bracket escaping"));
    assert.ok(md.includes("## Primary sources"));
    assert.ok(md.includes("## Limits"));
    assert.ok(md.includes("Gemini 4 Neon"));
    assert.ok(md.includes("urn:btmh:1220&lt;v2>"), "Expected raw <v2> outside code spans to be escaped");
    assert.ok(md.includes("`<inline>`"), "Expected inline backtick code spans to stay unescaped");
    assert.ok(!md.includes("<script>"), "Expected raw <script> tag to be escaped in Markdown output");
    assert.ok(md.includes("Key \\| Field"), "Expected pipe characters inside Markdown table cells to be escaped");
    assert.ok(md.includes("\\[Draft\\]"), "Expected brackets in link labels to be escaped");
    assert.match(md, /\]\(https:\/\/example\.org\/spec_%28v2%29\)/, "Expected parentheses in link URLs to be encoded");

    const indexMd = renderNewsIndexMarkdown(passed.dataset);
    assert.match(
      indexMd,
      /^### \[MLX quantized audio codec reaches 42x real-time on M4 Max\]\(https:\/\/vapor\.town\/news\/mlx-quantized-audio-codec-apple-silicon\)$/m,
    );

    const rss = renderNewsRssXml({
      ...passed.dataset,
      topics: [
        validTopic({
          directAnswer:
            "The `mlx_codec` runtime decodes 24 kHz stereo audio at 42x real-time with 14 ms streaming frame latency on Apple silicon unified memory.",
        }),
      ],
    });
    assert.ok(rss.includes("<rss version=\"2.0\""));
    const guidMatch = /<guid isPermaLink="true">([^<]+)<\/guid>/.exec(rss);
    assert.ok(guidMatch, "Expected RSS <guid>");
    const parsedGuid = new URL(guidMatch[1]!);
    assert.equal(parsedGuid.origin, "https://vapor.town");
    assert.equal(parsedGuid.pathname, "/news/mlx-quantized-audio-codec-apple-silicon");
    assert.ok(rss.includes("The mlx_codec runtime"), "Expected RSS <description> to strip inline backticks");
    assert.ok(!rss.includes("`mlx_codec`"), "Expected no raw backtick in RSS XML");
  });
});
