// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Standard PostHog web properties for the site's own capture client
 * (./analytics.ts): referrer, campaign tags, browser, OS and device type,
 * named as posthog-js names them so PostHog's web analytics and channel
 * attribution work on vapor.town events. The user agent string itself is
 * never sent; bots are filtered at the edge from the request's own header.
 *
 * Pure: no DOM access. The caller passes `location.href`, `document.referrer`
 * and `navigator.userAgent`.
 */

import {
  UTM_KEYS,
  UTM_VALUE_RE,
  telemetryReferrer,
  type BROWSER_NAMES,
  type DEVICE_TYPES,
  type OS_NAMES,
} from "../data/site-attribution";

export { UTM_KEYS };
export type UtmKey = (typeof UTM_KEYS)[number];

const MAX_UA = 512;

export interface LandingAttribution {
  /** The referrer as reduced by `telemetryReferrer`; `$direct` when there is none. */
  readonly $referrer: string;
  /** The referrer's host; `$direct` when there is none. */
  readonly $referring_domain: string;
  readonly utm_source?: string;
  readonly utm_medium?: string;
  readonly utm_campaign?: string;
}

/** A campaign tag, or nothing when it is not a short plain label. */
function label(value: string | null): string | undefined {
  if (value === null) return undefined;
  const trimmed = value.trim();
  return UTM_VALUE_RE.test(trimmed) ? trimmed : undefined;
}

/** The referrer and UTM tags of a page load. */
export function landingAttribution(href: string, referrer: string): LandingAttribution {
  let ref = "$direct";
  let domain = "$direct";
  try {
    if (referrer !== "") {
      const url = new URL(referrer);
      const reduced = telemetryReferrer(referrer);
      if (reduced !== undefined && reduced !== "$direct") {
        ref = reduced;
        domain = url.host;
      }
    }
  } catch {
    // An unparsable referrer counts as direct.
  }
  const out: { -readonly [K in keyof LandingAttribution]: LandingAttribution[K] } = {
    $referrer: ref,
    $referring_domain: domain,
  };
  try {
    const params = new URL(href).searchParams;
    for (const key of UTM_KEYS) {
      const value = label(params.get(key));
      if (value !== undefined) out[key] = value;
    }
  } catch {
    // No UTM tags from an unparsable address.
  }
  return out;
}

export interface UserAgentProperties {
  readonly $browser: (typeof BROWSER_NAMES)[number];
  readonly $os_version?: string;
  readonly $os: (typeof OS_NAMES)[number];
  readonly $browser_version?: number;
  readonly $device_type: (typeof DEVICE_TYPES)[number];
}

function versionAfter(ua: string, re: RegExp): number | undefined {
  const match = ua.match(re);
  if (!match?.[1]) return undefined;
  const n = Number.parseFloat(match[1].replace(/_/g, "."));
  return Number.isFinite(n) ? n : undefined;
}

/** At most major.minor.patch, as the proxy accepts. */
function osVersion(ua: string, re: RegExp): string | undefined {
  const match = ua.match(re);
  if (!match?.[1]) return undefined;
  const version = match[1].replace(/_/g, ".").split(".").slice(0, 3).join(".");
  return /^\d{1,4}(?:\.\d{1,4}){0,2}$/.test(version) ? version : undefined;
}

/** posthog-js's browser, OS and device names for a user agent string. */
export function userAgentProperties(userAgent: string): UserAgentProperties {
  const ua = userAgent.slice(0, MAX_UA);
  const ios = /iPhone|iPad|iPod/.test(ua);
  let browser: UserAgentProperties["$browser"] = "Unknown";
  let version: number | undefined;
  if (/\b(?:bot|crawler|spider|crawling|headless)/i.test(ua)) {
    browser = "Bot";
  } else if (/Edg(?:e|A|iOS)?\//.test(ua)) {
    browser = "Microsoft Edge";
    version = versionAfter(ua, /Edg(?:e|A|iOS)?\/([\d.]+)/);
  } else if (/OPR\/|Opera/.test(ua)) {
    browser = "Opera";
    version = versionAfter(ua, /(?:OPR|Version)\/([\d.]+)/);
  } else if (/SamsungBrowser\//.test(ua)) {
    browser = "Samsung Internet";
    version = versionAfter(ua, /SamsungBrowser\/([\d.]+)/);
  } else if (/CriOS\//.test(ua)) {
    browser = "Chrome iOS";
    version = versionAfter(ua, /CriOS\/([\d.]+)/);
  } else if (/FxiOS\//.test(ua)) {
    browser = "Firefox iOS";
    version = versionAfter(ua, /FxiOS\/([\d.]+)/);
  } else if (/Firefox\//.test(ua)) {
    browser = "Firefox";
    version = versionAfter(ua, /Firefox\/([\d.]+)/);
  } else if (/Chrome\//.test(ua)) {
    browser = "Chrome";
    version = versionAfter(ua, /Chrome\/([\d.]+)/);
  } else if (/Safari\//.test(ua) && /Version\//.test(ua)) {
    browser = /Mobile/.test(ua) ? "Mobile Safari" : "Safari";
    version = versionAfter(ua, /Version\/([\d.]+)/);
  }

  let os: UserAgentProperties["$os"] = "Unknown";
  let osv: string | undefined;
  if (ios) {
    os = "iOS";
    osv = osVersion(ua, /OS (\d+(?:_\d+)*)/);
  } else if (/Android/.test(ua)) {
    os = "Android";
    osv = osVersion(ua, /Android (\d+(?:\.\d+)*)/);
  } else if (/Windows/.test(ua)) {
    os = "Windows";
    osv = osVersion(ua, /Windows NT (\d+(?:\.\d+)*)/);
  } else if (/CrOS/.test(ua)) {
    os = "Chrome OS";
  } else if (/Mac OS X|Macintosh/.test(ua)) {
    os = "Mac OS X";
    osv = osVersion(ua, /Mac OS X (\d+(?:_\d+)*)/);
  } else if (/Linux/.test(ua)) {
    os = "Linux";
  }

  const device: UserAgentProperties["$device_type"] = /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))
    ? "Tablet"
    : /Mobi|iPhone|iPod/.test(ua)
      ? "Mobile"
      : "Desktop";

  return {
    $browser: browser,
    ...(version === undefined ? {} : { $browser_version: version }),
    $os: os,
    ...(osv === undefined ? {} : { $os_version: osv }),
    $device_type: device,
  };
}
