// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { UTM_KEYS, landingAttribution, userAgentProperties } from "../../apps/web/src/lib/attribution.ts";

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
  it("keeps the referrer's origin and path, never its query or fragment", () => {
    const a = landingAttribution("https://vapor.town/", "https://hraness.com/products/vapor?email=a@b.c#x");
    assert.equal(a.$referrer, "https://hraness.com/products/vapor");
    assert.equal(a.$referring_domain, "hraness.com");
  });

  it("reports a missing or non-web referrer as direct", () => {
    for (const ref of ["", "not a url", "android-app://com.slack/", "file:///Users/x/a.html"]) {
      const a = landingAttribution("https://vapor.town/", ref);
      assert.equal(a.$referrer, "$direct");
      assert.equal(a.$referring_domain, "$direct");
    }
  });

  it("reads every UTM tag from the landing address", () => {
    const a = landingAttribution(
      "https://vapor.town/?utm_source=hraness&utm_medium=referral&utm_campaign=launch&utm_content=hero&utm_term=agents&ref=x",
      "",
    );
    assert.deepEqual(
      UTM_KEYS.map((k) => a[k]),
      ["hraness", "referral", "launch", "hero", "agents"],
    );
    assert.equal(Object.hasOwn(a, "ref"), false);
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
          if (v !== undefined) assert.ok(v.length > 0 && v.length <= 200 && v === v.trim());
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
      assert.equal(p.$raw_user_agent, ua);
    }
    assert.equal(userAgentProperties(CHROME_MAC).$browser_version, 153);
    assert.equal(userAgentProperties(SAFARI_IPHONE).$os_version, "18.2");
  });

  it("never throws and keeps the raw agent bounded", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 2000 }), (ua) => {
        const p = userAgentProperties(ua);
        assert.ok(p.$raw_user_agent.length <= 512);
        assert.ok(["Desktop", "Mobile", "Tablet"].includes(p.$device_type));
        assert.ok(p.$browser_version === undefined || Number.isFinite(p.$browser_version));
      }),
    );
  });
});
