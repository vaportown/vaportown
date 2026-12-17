// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { UTM_KEYS, landingAttribution, userAgentProperties } from "../../apps/web/src/lib/attribution.ts";
import { BROWSER_NAMES, DEVICE_TYPES, OS_NAMES, normalizeSitePath, telemetryReferrer } from "../../apps/web/src/data/telemetry-events.ts";
import { maskMusicPaths } from "../../apps/web/src/data/site-attribution.ts";
import { scrubText } from "../../apps/web/src/server/telemetry-proxy.ts";
import { MUSIC_STUDIO_SLUGS, musicSitemapPaths } from "../../apps/web/src/music-route.ts";
import { SYSTEM_PATHS } from "../../apps/web/src/data/system-nav.ts";
import { vocabSitemapPaths } from "../../apps/web/src/data/vocab/index.ts";

const CHROME_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36";
const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const EDGE_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";
const FIREFOX_LINUX = "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0";
const ANDROID_TABLET =
  "Mozilla/5.0 (Linux; Android 15; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

describe("site landing attribution", () => {
  it("keeps the Lab session page without search terms, fragments or individual session paths", () => {
    const path = "/lab/sessions";
    const query = "?search=an-example&utm_source=example#chapter";
    assert.equal(normalizeSitePath(path + query), path);
    assert.equal(telemetryReferrer("https://vapor.town" + path + query), "https://vapor.town" + path);
    assert.equal(normalizeSitePath(path + "/individual-session"), "/other");
  });

  it("keeps only the origin of another site, never its path, query or fragment", () => {
    const a = landingAttribution("https://vapor.town/", "https://hraness.com/products/vapor?email=a@b.c#x");
    assert.equal(a.$referrer, "https://hraness.com");
    assert.equal(a.$referring_domain, "hraness.com");
    // A capability URL: the path is the secret.
    assert.equal(telemetryReferrer("https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit?usp=sharing"), "https://docs.google.com");
  });

  it("reduces a vapor.town referrer to its published route", () => {
    assert.equal(telemetryReferrer("https://vapor.town/music/v19.abc.def?x=1"), "https://vapor.town/music/score");
    assert.equal(telemetryReferrer("https://vapor.town/docs/faq#top"), "https://vapor.town/docs/faq");
    assert.equal(telemetryReferrer("https://vaportown.co/auth/verify/secret"), "https://vaportown.co/other");
  });

  it("keeps published vocab, workflow, and music lesson routes while collapsing unlisted scores and nested unknowns", () => {
    const published = [
      ...vocabSitemapPaths().filter((p) => !p.endsWith(".md") && !p.endsWith(".txt")),
      ...SYSTEM_PATHS,
      ...musicSitemapPaths().filter((p) => !p.endsWith(".md")),
    ];
    for (const route of published) {
      assert.equal(normalizeSitePath(route), route, route);
      assert.equal(normalizeSitePath(`${route}/?utm_source=google#section`), route, `${route} with query`);
      assert.equal(telemetryReferrer(`https://vapor.town${route}?ref=x#top`), `https://vapor.town${route}`, `referrer ${route}`);
    }
    for (const slug of MUSIC_STUDIO_SLUGS) {
      assert.equal(normalizeSitePath(`/MUSIC/${slug.toUpperCase()}`), `/music/${slug}`);
    }
    // Published Music lesson routes strip queries in error text while extra segments collapse to /music/score.
    assert.equal(maskMusicPaths("at https://vapor.town/music/piano-roll?x=1"), "at https://vapor.town/music/piano-roll");
    assert.equal(maskMusicPaths("at https://vapor.town/music/piano-roll/extra"), "at https://vapor.town/music/score");
    assert.equal(scrubText("Open https://vapor.town/music/piano-roll?token=secret#part"), "Open https://vapor.town/music/piano-roll");
    assert.equal(scrubText("Open https://vapor.town/music/piano-roll/extra?x=1"), "Open https://vapor.town/music/score");
    // Unlisted Music paths and malformed/over-nested routes still collapse safely.
    for (const unlisted of ["/music/my-private-score", "/music/v19.abc.def", "/music/piano-roll/extra"]) {
      assert.equal(normalizeSitePath(unlisted), "/music/score", unlisted);
    }
    for (const unknown of ["/vocab/compare/a/b", "/vocab/defects/a/b", "/vocab/Private_Slug", "/workflows/a/b", "/systems/legacy"]) {
      assert.equal(normalizeSitePath(unknown), "/other", unknown);
    }
  });

  it("keeps only the origin of every other site, even link sites whose paths name people", () => {
    assert.equal(telemetryReferrer("https://news.ycombinator.com/item?id=1"), "https://news.ycombinator.com");
    assert.equal(telemetryReferrer("https://www.reddit.com/user/someone/"), "https://www.reddit.com");
    assert.equal(telemetryReferrer("https://x.com/someone/status/1"), "https://x.com");
    assert.equal(telemetryReferrer("https://x.com/messages/123-456"), "https://x.com");
    assert.equal(telemetryReferrer("https://www.google.com/search?q=vapor"), "https://www.google.com");
    assert.equal(telemetryReferrer("https://user:pw@x.com/a"), "https://x.com");
    fc.assert(fc.property(fc.webUrl({ withQueryParameters: true, withFragments: true }), (href) => {
      const out = telemetryReferrer(href);
      const url = new URL(href);
      if (out !== undefined && !["vapor.town", "www.vapor.town", "vaportown.co", "www.vaportown.co"].includes(url.hostname)) assert.equal(out, url.origin);
    }));
  });

  it("reports a missing or non-web referrer as direct", () => {
    for (const ref of ["", "not a url", "android-app://com.slack/", "file:///Users/x/a.html"]) {
      const a = landingAttribution("https://vapor.town/", ref);
      assert.equal(a.$referrer, "$direct");
      assert.equal(a.$referring_domain, "$direct");
    }
  });

  it("reads utm_source, utm_medium and utm_campaign only, as short plain labels", () => {
    const a = landingAttribution(
      "https://vapor.town/?utm_source=hraness&utm_medium=referral&utm_campaign=launch&utm_content=hero&utm_term=agents&ref=x",
      "",
    );
    assert.deepEqual(UTM_KEYS.map((k) => a[k]), ["hraness", "referral", "launch"]);
    for (const dropped of ["ref", "utm_content", "utm_term"]) assert.equal(Object.hasOwn(a, dropped), false);
    const odd = landingAttribution("https://vapor.town/?utm_source=a%40b.com&utm_campaign=" + "x".repeat(65), "");
    assert.equal(odd.utm_source, undefined, "no email-like tag");
    assert.equal(odd.utm_campaign, undefined, "no long tag");
  });

  it("only ever emits known keys, bounded labels and a web or direct referrer", () => {
    fc.assert(
      fc.property(fc.webUrl({ withQueryParameters: true, withFragments: true }), fc.oneof(fc.webUrl({ withQueryParameters: true, withFragments: true }), fc.string()), fc.dictionary(fc.constantFrom(...UTM_KEYS), fc.string()), (href, ref, tags) => {
        const url = new URL(href);
        for (const [k, v] of Object.entries(tags)) url.searchParams.set(k, v);
        const a = landingAttribution(url.href, ref);
        for (const key of Object.keys(a)) assert.ok(key === "$referrer" || key === "$referring_domain" || (UTM_KEYS as readonly string[]).includes(key));
        for (const k of UTM_KEYS) {
          const v = a[k];
          if (v !== undefined) assert.match(v, /^[A-Za-z0-9._ +-]{1,64}$/);
        }
        assert.ok(a.$referrer === "$direct" || /^https?:\/\/[^?#]*$/.test(a.$referrer));
        assert.equal(a.$referrer === "$direct", a.$referring_domain === "$direct");
      }),
    );
  });
});

describe("site user agent properties", () => {
  it("names browsers, systems and devices as posthog-js does", () => {
    const cases: [string, string, string, string][] = [
      [CHROME_MAC, "Chrome", "Mac OS X", "Desktop"],
      [SAFARI_IPHONE, "Mobile Safari", "iOS", "Mobile"],
      [EDGE_WINDOWS, "Microsoft Edge", "Windows", "Desktop"],
      [FIREFOX_LINUX, "Firefox", "Linux", "Desktop"],
      [ANDROID_TABLET, "Chrome", "Android", "Tablet"],
      [GOOGLEBOT, "Bot", "Unknown", "Desktop"],
    ];
    for (const [ua, browser, os, device] of cases) {
      const p = userAgentProperties(ua);
      assert.deepEqual([p.$browser, p.$os, p.$device_type], [browser, os, device], ua);
      assert.equal(Object.hasOwn(p, "$raw_user_agent"), false, "the user agent string is never sent");
    }
    assert.equal(userAgentProperties(CHROME_MAC).$browser_version, 153);
    assert.equal(userAgentProperties(SAFARI_IPHONE).$os_version, "18.2");
  });

  it("never throws and only names browsers, systems and devices from fixed lists", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 2000 }), (ua) => {
        const p = userAgentProperties(ua);
        assert.ok((BROWSER_NAMES as readonly string[]).includes(p.$browser));
        assert.ok((OS_NAMES as readonly string[]).includes(p.$os));
        assert.ok((DEVICE_TYPES as readonly string[]).includes(p.$device_type));
        assert.ok(p.$os_version === undefined || /^\d{1,4}(?:\.\d{1,4}){0,2}$/.test(p.$os_version));
        assert.ok(p.$browser_version === undefined || Number.isFinite(p.$browser_version));
      }),
    );
  });
});
