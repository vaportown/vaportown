// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface ApnsConfig {
  readonly keyP8: string;
  readonly teamId: string;
  readonly keyId: string;
  readonly bundleId: string;
}

export interface ApnsPushTarget {
  readonly apnsToken: string;
  readonly environment?: string | null;
}

export interface ApnsNotificationPayload {
  readonly vapor?: Record<string, unknown>;
  readonly body: string;
  readonly threadId?: string;
  readonly subtitle?: string;
  readonly category?: string;
  readonly title: string;
  readonly sound?: string;
}

export interface ApnsSendResult {
  readonly ok: boolean;
  readonly status: number;
  readonly reason?: string | undefined;
  readonly apnsId?: string | undefined;
  readonly invalidToken?: boolean | undefined;
}

export interface ApnsJwtCacheEntry {
  readonly cacheKey: string;
  readonly token: string;
  readonly issuedAtSecs: number;
}

const JWT_TTL_SECS = 50 * 60; // 50 minutes (Apple allows up to 60 min)

let defaultJwtCache: ApnsJwtCacheEntry | null = null;

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlEncodeJson(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return base64UrlEncode(bytes);
}

/**
 * Decodes a PKCS#8 PEM private key (supporting literal or escaped \n) into DER bytes.
 */
export function decodePkcs8Pem(pem: string): ArrayBuffer {
  const normalized = pem.replace(/\\n/g, "\n");
  const stripped = normalized
    .replace(/-----[A-Z0-9 ]+-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(stripped);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Generates or returns a cached APNs ES256 provider authentication JWT (valid 50 minutes).
 */
export async function getApnsJwt(
  config: ApnsConfig,
  nowSecs = Math.floor(Date.now() / 1000),
  cacheHolder?: { current: ApnsJwtCacheEntry | null },
): Promise<string> {
  const cacheKey = `${config.teamId}:${config.keyId}`;
  const current = cacheHolder ? cacheHolder.current : defaultJwtCache;

  if (
    current &&
    current.cacheKey === cacheKey &&
    nowSecs - current.issuedAtSecs < JWT_TTL_SECS &&
    nowSecs >= current.issuedAtSecs
  ) {
    return current.token;
  }

  const pkcs8Der = decodePkcs8Pem(config.keyP8);
  const signingKey = await crypto.subtle.importKey(
    "pkcs8",
    pkcs8Der,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );

  const headerPart = base64UrlEncodeJson({ alg: "ES256", kid: config.keyId });
  const payloadPart = base64UrlEncodeJson({ iss: config.teamId, iat: nowSecs });
  const signingInput = `${headerPart}.${payloadPart}`;

  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    signingKey,
    new TextEncoder().encode(signingInput),
  );

  // Web Crypto ECDSA P-256 returns raw IEEE P1363 (r || s, 64 bytes), matching JWS ES256.
  const token = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
  const entry: ApnsJwtCacheEntry = { cacheKey, token, issuedAtSecs: nowSecs };

  if (cacheHolder) {
    cacheHolder.current = entry;
  } else {
    defaultJwtCache = entry;
  }

  return token;
}

export function resolveApnsEndpoint(apnsToken: string, environment?: string | null): string {
  const host =
    environment === "sandbox"
      ? "api.sandbox.push.apple.com"
      : "api.push.apple.com";
  return `https://${host}/3/device/${encodeURIComponent(apnsToken)}`;
}

export async function sendApnsPush(
  config: ApnsConfig,
  target: ApnsPushTarget,
  notification: ApnsNotificationPayload,
  opts?: {
    readonly fetchImpl?: typeof fetch | undefined;
    readonly nowSecs?: number | undefined;
    readonly cacheHolder?: { current: ApnsJwtCacheEntry | null } | undefined;
  },
): Promise<ApnsSendResult> {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const jwt = await getApnsJwt(config, opts?.nowSecs, opts?.cacheHolder);
  const url = resolveApnsEndpoint(target.apnsToken, target.environment);

  const alert: Record<string, string> = {
    title: notification.title.slice(0, 80),
    body: notification.body.slice(0, 256),
  };
  if (notification.subtitle) {
    alert["subtitle"] = notification.subtitle.slice(0, 80);
  }

  const aps: Record<string, unknown> = {
    alert,
    sound: notification.sound ?? "default",
  };
  if (notification.category) {
    aps["category"] = notification.category;
  }
  if (notification.threadId) {
    aps["thread-id"] = notification.threadId;
  }

  const body: Record<string, unknown> = { aps };
  if (notification.vapor) {
    body["vapor"] = Object.fromEntries(Object.entries(notification.vapor).map(([key, value]) => {
      // A shortened routing ID can select a different session.
      const limit = key === "taskId" ? 256 : 128;
      return [key, typeof value === "string" ? value.slice(0, limit) : value];
    }));
  }

  const res = await fetchImpl(url, {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: {
      authorization: `bearer ${jwt}`,
      "apns-topic": config.bundleId,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const apnsId = res.headers.get("apns-id") ?? undefined;
  if (res.ok) {
    return { ok: true, status: res.status, apnsId };
  }

  let reason: string | undefined;
  try {
    const parsed = (await res.json()) as { reason?: unknown };
    if (typeof parsed.reason === "string") {
      reason = parsed.reason;
    }
  } catch {
    // ignore non-JSON body
  }

  const invalidToken =
    res.status === 410 ||
    reason === "BadDeviceToken" ||
    reason === "Unregistered";

  return {
    ok: false,
    status: res.status,
    apnsId,
    reason,
    invalidToken,
  };
}

export interface PoolEventNotification {
  readonly dedupeKey: string;
  readonly notification: ApnsNotificationPayload;
}

function asObj(val: unknown): Record<string, unknown> | null {
  return typeof val === "object" && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asStr(val: unknown): string | null {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

function providerName(provider: unknown): string | undefined {
  switch (provider) {
    case "claude": return "Claude Code";
    case "codex": return "Codex";
    case "agy": case "antigravity": return "Antigravity";
  }
}

function waitingBody(kind: unknown): string {
  switch (kind) {
    case "permission": return "Open Sessions to review a permission request.";
    case "question": return "Open Sessions to review a question.";
    case "auth": return "Open Sessions to check the sign-in request.";
    case "limit": return "Open Sessions to check the usage limit.";
    case "error": return "Open Sessions to review an error.";
    default: return "Open Sessions to see what needs your attention.";
  }
}

// spec[impl notification.push.no-agent-text] spec[impl notification.browser.private]
// Registering for an alert grants no permission to put a conversation on the
// lock screen. Only the host label, fixed state descriptions, and the IDs
// the phone needs to open the right session belong in the payload.
export function buildPushForPoolEvent(
  event: Record<string, unknown>,
  hostId: string,
  hostName: string,
): PoolEventNotification | null {
  const type = asStr(event["type"]);
  if (!type || !hostId || hostId.length > 128) return null;
  const subtitle = hostName.replace(/[\p{Cc}\p{Cf}]+/gu, " ").trim() || hostId;

  switch (type) {
    case "limit_hit":
    case "reset_eligible": {
      const accountId = asStr(event["account_id"]) ?? asStr(event["accountId"]) ?? asStr(event["account"]);
      const provider = providerName(event["provider"]);
      const limited = type === "limit_hit";
      return {
        dedupeKey: JSON.stringify([type, hostId, accountId]),
        notification: {
          title: limited ? (provider ? `${provider} usage limit reached` : "Usage limit reached")
            : (provider ? `${provider} reset available` : "Usage reset available"),
          subtitle,
          body: limited ? "Open Vapor to check available logins." : "Open Vapor to review the reset.",
          threadId: `vapor-host-${hostId}`,
          category: limited ? "VAPOR_LIMIT" : "VAPOR_RESET",
          vapor: { eventType: type, hostId },
        },
      };
    }

    case "handoff_committed": {
      const fromAccount = asStr(event["from_account_id"]) ?? asStr(event["from_account"]) ?? asStr(event["from"]);
      const toAccount = asStr(event["to_account_id"]) ?? asStr(event["to_account"]) ?? asStr(event["to"]);
      const provider = providerName(event["to_provider"]);
      return {
        dedupeKey: JSON.stringify([type, hostId, fromAccount, toAccount]),
        notification: {
          title: "Vapor switched logins",
          subtitle,
          body: provider ? `Open Vapor to check the ${provider} login in use.` : "Open Vapor to check the login in use.",
          threadId: `vapor-host-${hostId}`,
          category: "VAPOR_HANDOFF",
          vapor: { eventType: type, hostId },
        },
      };
    }

    case "task_updated": {
      const task = asObj(event["task"]) ?? event;
      const status = (asStr(task["status"]) ?? asStr(task["state"]))?.toLowerCase();
      if (status !== "waiting" && status !== "failed" && status !== "exited") return null;

      const id = task["id"] ?? task["task_id"];
      const taskId = typeof id === "string" && /^[A-Za-z0-9_.:@-]{1,256}$/.test(id) ? id : undefined;
      const title = status === "waiting" ? "Session needs you" : status === "failed" ? "Session failed" : "Session ended";
      const body = status === "waiting" ? waitingBody(asObj(task["attention"])?.["kind"])
        : status === "failed" ? "Open Sessions to check what went wrong." : "Open Sessions to review the result.";

      return {
        dedupeKey: JSON.stringify([type, hostId, taskId, status]),
        notification: {
          title,
          subtitle,
          body,
          threadId: `vapor-session-${JSON.stringify([hostId, taskId])}`,
          category: "VAPOR_TASK",
          vapor: { eventType: type, hostId, ...(taskId ? { taskId } : {}), status },
        },
      };
    }

    default:
      return null;
  }
}
