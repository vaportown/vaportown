// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";
import { afterEach, describe, it } from "node:test";
import {
  attemptChunkRecoveryReload,
  buildWebExceptionList,
  captureException,
  extractAssetUrl,
  installObservability,
  isChunkLoadErrorMessage,
  isOptedOut,
  parseWebStackFrames,
  reportablePath,
  resetAnalyticsStateForTests,
  shouldReportResourceError,
  trackPageView,
} from "../../apps/web/src/lib/analytics.ts";
import { installObjectHasOwnPolyfill } from "../../apps/web/src/lib/object-has-own-polyfill.ts";
import { SITE_SURFACES, normalizeSitePath, surfaceForPath } from "../../apps/web/src/data/site-attribution.ts";
import { sanitizeEvent, sendToPostHog } from "../../apps/web/src/server/telemetry-proxy.ts";
import { captureServerEvent } from "../../apps/web/src/server/posthog-capture.ts";
import worker from "../../apps/web/src/worker.ts";
import registryWorker from "../../apps/registry/worker.mjs";

const ROOT = resolve(import.meta.dirname, "../..");

describe("Object.hasOwn safety in theme.js and polyfill", () => {
  it("runs public/theme.js without throwing when Object.hasOwn is missing and installs a polyfill", () => {
    const themeSource = readFileSync(resolve(ROOT, "apps/web/public/theme.js"), "utf8");

    const runTheme = (savedValue: string | null) => {
      const metaAttrs = new Map<string, string>();
      const dataset: Record<string, string> = {};
      const storage = new Map<string, string>();
      if (savedValue !== null) storage.set("vapor-design-palette-v1", savedValue);

      const sandbox: Record<string, unknown> = {
        localStorage: { getItem: (k: string) => storage.get(k) ?? null },
        matchMedia: () => ({ matches: true, addEventListener: () => {} }),
        document: {
          documentElement: { dataset },
          querySelector: () => ({ setAttribute: (k: string, v: string) => metaAttrs.set(k, v) }),
        },
        window: { addEventListener: () => {} },
      };
      const ctx = vm.createContext(sandbox);
      // Simulate Safari < 15.4 / older WebViews where Object.hasOwn is undefined.
      vm.runInContext("delete Object.hasOwn;", ctx);
      assert.equal(vm.runInContext("typeof Object.hasOwn", ctx), "undefined");
      vm.runInContext(themeSource, ctx);
      // After theme.js runs in <head>, Object.hasOwn is polyfilled for downstream scripts.
      assert.equal(vm.runInContext("typeof Object.hasOwn", ctx), "function");
      assert.equal(vm.runInContext("Object.hasOwn({ a: 1 }, 'a')", ctx), true);
      assert.equal(vm.runInContext("Object.hasOwn({ a: 1 }, 'toString')", ctx), false);
      return { dataset, themeColor: metaAttrs.get("content") };
    };

    assert.deepEqual(runTheme(null), { dataset: { theme: "system", palette: "paper" }, themeColor: "#0d0d0c" });
    assert.deepEqual(
      runTheme(JSON.stringify({ palette: "tokyo-night", mode: "dark" })),
      { dataset: { theme: "dark", palette: "tokyo-night" }, themeColor: "#11121a" },
    );
    // Prototype keys must not pass the allowlist check.
    assert.deepEqual(
      runTheme(JSON.stringify({ palette: "toString", mode: "constructor" })),
      { dataset: { theme: "system", palette: "paper" }, themeColor: "#0d0d0c" },
    );
    // Corrupt JSON falls back cleanly.
    assert.deepEqual(
      runTheme("{bad-json"),
      { dataset: { theme: "system", palette: "paper" }, themeColor: "#0d0d0c" },
    );
  });

  it("installObjectHasOwnPolyfill installs a spec-compliant fallback when missing", () => {
    const desc = Object.getOwnPropertyDescriptor(Object, "hasOwn");
    try {
      Reflect.deleteProperty(Object, "hasOwn");
      assert.equal(typeof (Object as { hasOwn?: unknown }).hasOwn, "undefined");
      installObjectHasOwnPolyfill();
      assert.equal(typeof Object.hasOwn, "function");
      assert.equal(Object.hasOwn({ a: 1 }, "a"), true);
      assert.equal(Object.hasOwn({ a: 1 }, "toString"), false);
      assert.equal(Object.hasOwn(Object.create(null), "a"), false);
      assert.throws(() => Object.hasOwn(null as unknown as object, "a"), TypeError);
    } finally {
      if (desc) Object.defineProperty(Object, "hasOwn", desc);
    }
  });
});

describe("site routes and surface classification", () => {
  it("recognizes /browser/<slug>, /404, /music/play and maps every path to a bounded surface", () => {
    assert.equal(normalizeSitePath("/browser/github"), "/browser/github");
    assert.equal(normalizeSitePath("/browser/gmail-calendar?foo=bar"), "/browser/gmail-calendar");
    assert.equal(normalizeSitePath("/404"), "/404");
    assert.equal(normalizeSitePath("/music/play"), "/music/play");
    // Retired 3D routes collapse to /other instead of polluting static routes.
    for (const retired of ["/npc", "/npc/atlas", "/world", "/world/characters", "/lab/town", "/lab/ripple", "/lab/nanite"]) {
      assert.equal(normalizeSitePath(retired), "/other", retired);
    }

    const cases: readonly [string, string][] = [
      ["/", "marketing"],
      ["/browser/github", "marketing"],
      ["/pricing", "marketing"],
      ["/docs/getting-started", "docs"],
      ["/vlint/docs/findings", "docs"],
      ["/vocab/segmented-control", "docs"],
      ["/workflows/review-a-change", "docs"],
      ["/blog/visual-linting-without-screenshots", "blog"],
      ["/news/gravity-linux-m4-macs-vulkan-1-4", "news"],
      ["/tools/agent-cost-calculator", "tools"],
      ["/compare/codex-vs-claude-code", "tools"],
      ["/models/codex-models", "tools"],
      ["/forum/thread-one", "forum"],
      ["/lab", "lab"],
      ["/lab/sessions", "lab"],
      ["/account", "member"],
      ["/auth/verify", "member"],
      ["/device", "member"],
      ["/music/play", "music"],
      ["/music/v19.secret", "music"],
      ["/404", "error_page"],
      ["/unrecognized/path", "other"],
    ];
    for (const [path, expected] of cases) {
      const surface = surfaceForPath(path);
      assert.ok((SITE_SURFACES as readonly string[]).includes(surface));
      assert.equal(surface, expected, path);
    }
  });
});

describe("analytics client telemetry & structured $exception_list", () => {
  const savedWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const savedDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const savedNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const savedFetch = Object.getOwnPropertyDescriptor(globalThis, "fetch");
  const savedPerformance = Object.getOwnPropertyDescriptor(globalThis, "performance");
  const savedPerformanceObserver = Object.getOwnPropertyDescriptor(globalThis, "PerformanceObserver");

  afterEach(() => {
    resetAnalyticsStateForTests();
    const restore = (key: string, desc: PropertyDescriptor | undefined) => {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else Reflect.deleteProperty(globalThis, key);
    };
    restore("window", savedWindow);
    restore("document", savedDocument);
    restore("navigator", savedNavigator);
    restore("fetch", savedFetch);
    restore("performance", savedPerformance);
    restore("PerformanceObserver", savedPerformanceObserver);
  });

  function installDomMock(options: {
    readonly pathname?: string;
    readonly webdriver?: boolean;
    readonly doNotTrack?: string | null;
    readonly globalPrivacyControl?: boolean;
  } = {}) {
    const sentBatches: Array<Record<string, unknown>> = [];
    const storage = new Map<string, string>();
    const listeners = new Map<string, Array<(ev: unknown) => void>>();
    const docListeners = new Map<string, Array<(ev: unknown) => void>>();
    let reloadCount = 0;

    const addListener = (map: Map<string, Array<(ev: unknown) => void>>) => (type: string, fn: (ev: unknown) => void) => {
      const list = map.get(type) ?? [];
      list.push(fn);
      map.set(type, list);
    };
    const removeListener = (map: Map<string, Array<(ev: unknown) => void>>) => (type: string, fn: (ev: unknown) => void) => {
      const list = map.get(type);
      if (list) map.set(type, list.filter((item) => item !== fn));
    };

    const pathname = options.pathname ?? "/pricing";
    const win = {
      location: {
        origin: "https://vapor.town",
        hostname: "vapor.town",
        pathname,
        href: `https://vapor.town${pathname}`,
        reload: () => { reloadCount += 1; },
      },
      innerWidth: 1280,
      innerHeight: 800,
      sessionStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => void storage.set(k, v),
        removeItem: (k: string) => void storage.delete(k),
      },
      setTimeout: (fn: () => void) => { fn(); return 1; },
      clearTimeout: () => {},
      addEventListener: addListener(listeners),
      removeEventListener: removeListener(listeners),
    };
    const doc = {
      referrer: "",
      readyState: "complete",
      visibilityState: "visible",
      addEventListener: addListener(docListeners),
      removeEventListener: removeListener(docListeners),
    };
    const nav = {
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36",
      onLine: true,
      doNotTrack: options.doNotTrack ?? null,
      globalPrivacyControl: options.globalPrivacyControl ?? false,
      webdriver: options.webdriver ?? false,
      sendBeacon: (_url: string, blob: Blob) => {
        void blob.text().then((text) => {
          const parsed = JSON.parse(text) as { batch: Array<Record<string, unknown>> };
          sentBatches.push(...parsed.batch);
        });
        return true;
      },
    };
    const fetchMock = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/analytics/config") {
        return new Response(JSON.stringify({ enabled: true, commitSha: "abc1234" }), { status: 200 });
      }
      if (url === "/api/auth/session") {
        return new Response(JSON.stringify({ authenticated: false, user: null }), { status: 200 });
      }
      if (url === "/t/batch" && init?.body) {
        const parsed = JSON.parse(String(init.body)) as { batch: Array<Record<string, unknown>> };
        sentBatches.push(...parsed.batch);
      }
      return new Response(JSON.stringify({ status: 1 }), { status: 200 });
    };

    Object.defineProperty(globalThis, "window", { configurable: true, value: win });
    Object.defineProperty(globalThis, "document", { configurable: true, value: doc });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: nav });
    Object.defineProperty(globalThis, "fetch", { configurable: true, value: fetchMock });

    return {
      sentBatches,
      storage,
      getReloadCount: () => reloadCount,
      emitWindow: (type: string, ev: unknown) => {
        for (const fn of listeners.get(type) ?? []) fn(ev);
      },
    };
  }

  it("parses V8 and Safari stack traces into scrubbed PostHog $exception_list frames", () => {
    const v8Stack = [
      "TypeError: Object.hasOwn is not a function",
      "    at read (https://vapor.town/theme.js:32:14)",
      "    at extHelper (chrome-extension://abcdef/content.js?token=secret:10:4)",
      "    at render (https://vapor.town/assets/index-abc123.js:120:45)",
    ].join("\n");
    const frames = parseWebStackFrames(v8Stack, "https://vapor.town");
    assert.equal(frames.length, 3);
    // Reversed (oldest first, innermost last) for PostHog Error Tracking.
    assert.deepEqual(frames[0], {
      filename: "https://vapor.town/assets/index-abc123.js",
      module: "index-abc123.js",
      function: "render",
      lineno: 120,
      colno: 45,
      in_app: true,
      platform: "web",
    });
    assert.equal(frames[1]!.filename, undefined, "third-party extension URL must not be kept in filename");
    assert.equal(frames[1]!.in_app, false);
    assert.equal(frames[1]!.module, "content.js");
    assert.deepEqual(frames[2], {
      filename: "https://vapor.town/theme.js",
      module: "theme.js",
      function: "read",
      lineno: 32,
      colno: 14,
      in_app: true,
      platform: "web",
    });

    const safariStack = [
      "global code@https://vapor.town/theme.js:33:16",
      "verifyAndCheckout@https://vapor.town/assets/PricingPage-123.js:88:12",
      "@https://vapor.town/assets/index-abc.js:1:99",
    ].join("\n");
    const safariFrames = parseWebStackFrames(safariStack, "https://vapor.town");
    assert.equal(safariFrames.length, 3);
    assert.equal(safariFrames[1]!.function, "verifyAndCheckout");
    assert.equal(safariFrames[1]!.lineno, 88);
    assert.equal(safariFrames[1]!.colno, 12);
    assert.deepEqual(safariFrames[2], {
      filename: "https://vapor.town/theme.js",
      module: "theme.js",
      function: "global code",
      lineno: 33,
      colno: 16,
      in_app: true,
      platform: "web",
    });

    // Non-frame message lines with colons (e.g. timestamps) must never be parsed as stack frames.
    assert.deepEqual(parseWebStackFrames("Error: invalid time 10:12:34", "https://vapor.town"), []);

    // Passes cleanly through telemetry-proxy sanitizer with filename & colno preserved for web.
    const list = buildWebExceptionList("TypeError", "Object.hasOwn is not a function", v8Stack, {
      source: "window.error",
      handled: false,
      pageOrigin: "https://vapor.town",
    });
    const sanitized = sanitizeEvent({
      event: "$exception",
      distinct_id: "anon_0011aabb2233445566778899",
      properties: {
        app: "vaportown-web",
        surface: "marketing",
        $exception_list: list,
        $exception_type: "TypeError",
        $exception_message: "Object.hasOwn is not a function",
      },
    });
    assert.ok(sanitized);
    const forwardedList = sanitized.properties.$exception_list as Array<{
      type: string;
      value: string;
      mechanism: { handled: boolean; type: string };
      stacktrace: { type: string; frames: Array<Record<string, unknown>> };
    }>;
    assert.equal(forwardedList.length, 1);
    assert.equal(forwardedList[0]!.type, "TypeError");
    assert.deepEqual(forwardedList[0]!.mechanism, { handled: false, type: "window_error" });
    assert.equal(forwardedList[0]!.stacktrace.frames[2]!.filename, "https://vapor.town/theme.js");
    assert.equal(forwardedList[0]!.stacktrace.frames[2]!.colno, 14);
    assert.equal(forwardedList[0]!.stacktrace.frames[1]!.filename, undefined);
  });

  it("opts out when navigator.webdriver is true and sends nothing", async () => {
    assert.equal(isOptedOut({ webdriver: true }), true);
    assert.equal(isOptedOut({ webdriver: false, doNotTrack: "0", globalPrivacyControl: false }), false);
    const env = installDomMock({ webdriver: true });
    trackPageView("/pricing");
    captureException(new Error("boom"), { source: "test" });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(env.sentBatches.length, 0);
  });

  it("emits $exception with $exception_list, deduplicates repeats, and enforces chunk reload cooldown", async () => {
    const env = installDomMock({ pathname: "/docs/getting-started" });
    const err = new TypeError("Failed to fetch dynamically imported module: https://vapor.town/assets/DocsPage-123.js");
    err.stack = "TypeError: Failed to fetch\n    at load (https://vapor.town/assets/index-123.js:10:5)";

    captureException(err, { source: "lazyWithRetry", chunkName: "DocsPage" });
    // Duplicate error from same source should be deduplicated.
    captureException(err, { source: "lazyWithRetry", chunkName: "DocsPage" });
    await new Promise((r) => setTimeout(r, 25));

    const exceptionEvents = env.sentBatches.filter((e) => e.event === "$exception");
    const chunkEvents = env.sentBatches.filter((e) => e.event === "chunk_load_error");
    assert.equal(exceptionEvents.length, 1);
    assert.equal(chunkEvents.length, 1);
    const props = exceptionEvents[0]!.properties as Record<string, unknown>;
    assert.equal(props.surface, "docs");
    assert.ok(Array.isArray(props.$exception_list));
    assert.equal(props.is_chunk_error, true);

    assert.equal(isChunkLoadErrorMessage(err.message), true);
    assert.equal(extractAssetUrl(err.message), "https://vapor.town/assets/DocsPage-123.js");
    assert.equal(shouldReportResourceError("script", "", "https://vapor.town/theme.js", "https://vapor.town"), true);
    assert.equal(shouldReportResourceError("script", "", "https://vapor.town/assets/index.js", "https://vapor.town"), true);
    assert.equal(shouldReportResourceError("script", "", "https://static.cloudflareinsights.com/beacon.js", "https://vapor.town"), false);
    assert.equal(shouldReportResourceError("link", "preload", "https://vapor.town/assets/a.js", "https://vapor.town"), false);
    assert.equal(shouldReportResourceError("link", "stylesheet", "https://vapor.town/assets/a.css", "https://vapor.town"), true);

    // Reload guard allows one reload per 30s window.
    assert.equal(attemptChunkRecoveryReload("test", "/assets/DocsPage-123.js"), true);
    assert.equal(attemptChunkRecoveryReload("test", "/assets/DocsPage-123.js"), false);
    assert.equal(env.getReloadCount(), 1);
  });

  it("uses event.filename/lineno/colno fallback when window.error has null event.error", async () => {
    const env = installDomMock({ pathname: "/" });
    installObservability();
    env.emitWindow("error", {
      target: globalThis.window,
      error: null,
      message: "Script error in theme loader",
      filename: "https://vapor.town/theme.js",
      lineno: 33,
      colno: 16,
    });
    await new Promise((r) => setTimeout(r, 25));

    const exceptionEvent = env.sentBatches.find((e) => e.event === "$exception");
    assert.ok(exceptionEvent);
    const props = exceptionEvent.properties as Record<string, unknown>;
    const list = props.$exception_list as Array<{
      value: string;
      stacktrace?: { frames: Array<Record<string, unknown>> };
    }>;
    assert.equal(list.length, 1);
    assert.equal(list[0]!.value, "Script error in theme loader");
    assert.deepEqual(list[0]!.stacktrace?.frames, [
      {
        filename: "https://vapor.town/theme.js",
        module: "theme.js",
        lineno: 33,
        colno: 16,
        in_app: true,
        platform: "web",
      },
    ]);
  });

  it("reports page_load_vitals and $pageview with surface", async () => {
    const env = installDomMock({ pathname: "/404" });
    Object.defineProperty(globalThis, "performance", {
      configurable: true,
      value: {
        getEntriesByType: (kind: string) => {
          if (kind === "navigation") {
            return [{
              requestStart: 10,
              responseStart: 55,
              domContentLoadedEventEnd: 180,
              loadEventEnd: 320,
              transferSize: 16384,
              type: "navigate",
            }];
          }
          if (kind === "paint") {
            return [{ name: "first-contentful-paint", startTime: 120 }];
          }
          return [];
        },
      },
    });
    Object.defineProperty(globalThis, "PerformanceObserver", { configurable: true, value: undefined });

    installObservability();
    trackPageView("/404");
    await new Promise((r) => setTimeout(r, 25));

    const pv = env.sentBatches.find((e) => e.event === "$pageview");
    const vitals = env.sentBatches.find((e) => e.event === "page_load_vitals");
    assert.ok(pv);
    assert.ok(vitals);
    assert.equal((pv.properties as Record<string, unknown>).$pathname, "/404");
    assert.equal((pv.properties as Record<string, unknown>).surface, "error_page");
    assert.equal((vitals.properties as Record<string, unknown>).ttfb_ms, 45);
    assert.equal((vitals.properties as Record<string, unknown>).fcp_ms, 120);
    assert.equal((vitals.properties as Record<string, unknown>).transfer_kb, 16);
    assert.equal(reportablePath("/404"), "/404");
  });
});

describe("server-side Worker error reporting and upstream warnings", () => {
  it("logs sanitized structured errors for unhandled fetch and scheduled failures", async () => {
    const logged: string[] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      logged.push(args.map(String).join(" "));
    };
    try {
      const brokenAssets = {
        async fetch(): Promise<Response> {
          throw new Error("boom for alice@example.com with Bearer secretToken12345 at /Users/alice/app");
        },
      };
      const res = await worker.fetch(new Request("https://vapor.town/docs/getting-started?secret=1"), {
        ASSETS: brokenAssets,
      });
      assert.equal(res.status, 500);
      assert.equal(logged.length, 1);
      const entry = JSON.parse(logged[0]!) as Record<string, string>;
      assert.equal(entry.scope, "fetch");
      assert.equal(entry.path, "/docs/getting-started");
      assert.ok(!logged[0]!.includes("alice@example.com"));
      assert.ok(!logged[0]!.includes("secretToken12345"));
      assert.ok(!logged[0]!.includes("/Users/alice"));

      // /api/* unhandled error returns 500 JSON and redacts dynamic resource IDs in logged path
      const brokenDb = {
        prepare() {
          throw new Error("D1 unavailable for carol@example.com");
        },
      };
      const apiRes = await worker.fetch(
        new Request("https://vapor.town/api/devices/dev_secret1234567890", {
          method: "DELETE",
          headers: {
            origin: "https://vapor.town",
            "content-type": "application/json",
            authorization: "Bearer vt_dev_secret_token",
          },
        }),
        { DB: brokenDb as never, APP_ORIGIN: "https://vapor.town", AUTH_MODE: "live" },
      );
      assert.equal(apiRes.status, 500);
      assert.deepEqual(await apiRes.json(), {
        ok: false,
        error: { code: "INTERNAL_ERROR", message: "Internal server error." },
      });
      const apiLog = JSON.parse(logged[1]!) as Record<string, string>;
      assert.equal(apiLog.scope, "fetch");
      assert.equal(apiLog.path, "/api/devices/:id");
      assert.ok(!logged[1]!.includes("dev_secret1234567890"));
      assert.ok(!logged[1]!.includes("carol@example.com"));

      // Main worker scheduled() logs structured sanitized error and rethrows
      await assert.rejects(() =>
        worker.scheduled(
          { cron: "17 4 * * *", scheduledTime: Date.parse("2026-12-09T04:17:00Z") },
          {
            get POSTHOG_TOKEN(): string {
              throw new Error("env binding failure for dave@example.com");
            },
          },
        ),
      );
      const schedLog = JSON.parse(logged[2]!) as Record<string, string>;
      assert.equal(schedLog.scope, "scheduled");
      assert.equal(schedLog.cron, "17 4 * * *");
      assert.ok(!logged[2]!.includes("dave@example.com"));

      // Registry worker scheduled error logging
      const waitTasks: Promise<unknown>[] = [];
      await assert.rejects(() =>
        registryWorker.scheduled(
          { cron: "*/5 * * * *" },
          { PUBLIC_REGISTRY: { get: async () => { throw new Error("R2 down for bob@example.com"); } } },
          { waitUntil: (p: Promise<unknown>) => void waitTasks.push(p) },
        ),
      );
      await Promise.allSettled(waitTasks);
      assert.equal(logged.length, 4);
      const regEntry = JSON.parse(logged[3]!) as Record<string, string>;
      assert.equal(regEntry.service, "vapor-registry-worker");
      assert.ok(!logged[3]!.includes("bob@example.com"));
    } finally {
      console.error = origError;
    }
  });

  it("logs concise sanitized warnings when upstream PostHog requests fail", async () => {
    const warnings: string[] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map(String).join(" "));
    };
    try {
      const token = ["phc", "superSecretToken999"].join("_");
      const ok = await sendToPostHog(
        async () => new Response("rate limited", { status: 429 }),
        token,
        [{ event: "$pageview", distinct_id: "anon_00112233445566778899aabb", properties: { app: "vaportown-web" } }],
      );
      assert.equal(ok, false);

      const pending: Promise<unknown>[] = [];
      captureServerEvent(
        { POSTHOG_TOKEN: token },
        { waitUntil: (p) => void pending.push(p) },
        "account_created",
        "acct_00112233445566778899aabbccddeeff",
        {},
        {
          nowMs: Date.now(),
          fetchImpl: async () => new Response("bad gateway", { status: 502 }),
        },
      );
      await Promise.all(pending);

      assert.equal(warnings.length, 2);
      for (const line of warnings) {
        assert.ok(!line.includes(token), "token must never appear in warning logs");
        assert.ok(!line.includes("acct_00112233445566778899aabbccddeeff"), "distinct_id must never appear in warning logs");
      }
      assert.equal(JSON.parse(warnings[0]!).status, 429);
      assert.equal(JSON.parse(warnings[1]!).status, 502);
    } finally {
      console.warn = origWarn;
    }
  });
});
