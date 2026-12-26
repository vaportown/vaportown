// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SyncAdmission } from "./sync-admission";
import { FrameAdmission, PushCooldowns, RelaySockets, relayRoute, routeVerdict, type RelayRoute } from "./relay-sockets";
import { blobHash, readVerifiedBlob, repairBlob, validJsonBlob, verifyBlob } from "./sync-blobs";
import { MAINTENANCE_SLICE_MS, maintainTenant, nextQuotaMonth, SyncMaintenance, type SyncStorage } from "./sync-maintenance";
import { enterpriseReady, updateEnterpriseCall, type EnterpriseEnv } from "./enterprise";
import { PairedMailbox, PairedNotifications, type Connections } from "./paired-notifications";
import { inputChannel, inputFeature } from "./paired-input-wire";
import { decisionFeature, notificationFeature } from "./paired-notification-wire";
import {
  cancelAllStripeSubscriptions,
  expireCheckoutSession,
  markStripeCustomerDeleted,
  clearStripeCustomerDeletedMark,
  getOrCreateCheckout,
  handleStripeWebhookEvent,
  type BillingPlanId,
  type StripeWebhookEvent,
  type VaporPriceIds,
} from "./stripe";
import { createD1AuthStore } from "@vaportown/adapters";
import { accountDeletionFailureMessage, runAccountDeletion } from "./account-deletion";
import { captureServerEvent } from "./posthog-capture";
import {
  BLOB_HOLD_MS,
  TenantRateLimit,
  TenantSchemaConstraint,
  TenantStateUnavailable,
  connectTenant,
  localRoute,
  matchesLocalRoute,
  parseTarget,
  trialWriter,
  type NativeStorage,
  projectionCopies,
  createCloudflareD1ProvisionerAdapter,
  createTenantDirectory,
  createR2UserBlobAdapter,
  createUserD1Store,
  entityKey,
  type DeviceCursor,
  type PushSelection,
  type R2BucketLike,
  type StoredEntityRow,
  type UserSyncQuotaRow,
} from "@vaportown/adapters";
import {
  wireFieldClocks,
  parseEnterpriseAction,
  parseTaskHistoryTarget,
  confirmedFocus,
  confirmedFocusResult,
  isModelDispatch,
  hostCapabilities,
  validTaskHistoryPage,
  browserViewFeature,
  browserViewRequest,
  maxBrowserRequest,
  pairedSessionRead,
  pairedSessionSubscriptions,
  sessionViewRead,
  SYNC_D1_MAX_BYTES,
  isValidSha256Hex,
  normalizeTaskWireRecord,
  type D1ProvisionerPort,
  type PluginTableSpec,
  type SyncChange,
  type SyncNamespace,
  type SyncOp,
  type SyncOpOutcome,
  type SyncPushResponse,
  type UserBlobStorePort,
} from "@vaportown/contracts";

import { PairedSessionViews, pairedResponse, type PairedSources } from "./paired-session-views";
import { BrowserViews } from "./browser-view";
import {
  blankStoredSessionEnvelope,
  containsBlobSecret,
  evaluateBlobPutQuota,
  evaluateSyncPushQuota,
  formatQuotaPeriodYm,
  isSessionRecord,
  mergeEntityEnvelope,
  mergeSyncOp,
  planBlobChanges,
  storedBlobReferences,
  rollQuotaPeriod,
  sameStoredSyncState,
  syncOutcome,
  SESSION_NEUTRAL_TITLE,
  stepNamespaceTokenBucket,
  toUserSyncQuota,
  validatePluginTableSpec,
  validateSyncOpSafety,
  type EntitySyncState,
} from "@vaportown/domain";
import {
  buildPushForPoolEvent,
  sendApnsPush,
  type ApnsConfig,
  type ApnsJwtCacheEntry,
} from "./apns";
import {
  createD1BillingStore,
  isDeviceTokenLive,
  isEntitled,
  shouldRefreshLastSeen,
  type BillingDeviceStore,
  type SubscriptionRecord,
} from "./billing-store";
import {
  APP_REVIEW_DEMO_HOST_ID,
  APP_REVIEW_DEMO_HOST_NAME,
  APP_REVIEW_DEMO_VERSION,
  AppReviewDemoMac,
  isAppReviewEmail,
  resolveAppReviewConfig,
  seedDemoHostState,
} from "./app-review";

export interface WebSocketLike {
  readonly readyState?: number;
  readonly bufferedAmount?: number;
  serializeAttachment?(value: unknown): void;
  deserializeAttachment?(): unknown;
  accept?(): void;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "close" | "error", listener: () => void): void;
}

export interface WebSocketPairLike {
  readonly 0: WebSocketLike;
  readonly 1: WebSocketLike;
}

export interface DurableObjectStateLike {
  readonly storage?: SyncStorage;
  readonly id?: { toString(): string };
  acceptWebSocket?(socket: WebSocketLike, tags: string[]): void;
  getWebSockets?(tag: string): WebSocketLike[];
  waitUntil?(promise: Promise<unknown>): void;
}

export interface DurableObjectStubLike {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface DurableObjectNamespaceLike {
  idFromName(name: string): unknown;
  get(id: unknown): DurableObjectStubLike;
}

export interface UserPoolEnv extends EnterpriseEnv {
  readonly PAIRED_NOTIFICATION_ANSWERS_ENABLED?: string;
  readonly PAIRED_SESSION_DECISIONS_ENABLED?: string;
  readonly PAIRED_SESSION_INPUT_ENABLED?: string;
  readonly USER_BLOBS?: R2BucketLike;
  readonly CF_ACCOUNT_ID?: string;
  readonly CF_D1_API_TOKEN?: string;
  readonly STRIPE_SECRET_KEY?: string;
  readonly STRIPE_PRICE_ID?: string;
  readonly STRIPE_PRICE_ID_ANNUAL?: string;
  readonly APP_ORIGIN?: string;
  readonly POSTHOG_TOKEN?: string;
  readonly TELEMETRY_ENABLED?: string;
  readonly APNS_KEY_P8?: string;
  readonly APNS_KEY_ID?: string;
  readonly APNS_TEAM_ID?: string;
  readonly APNS_BUNDLE_ID?: string;
  /** A tagged registration also needs a matching, active SQL generation. */
  readonly SYNC_SQL_TRIAL?: string;
  /** Test-only overrides (not set in Cloudflare runtime). */
  readonly __billingStore?: BillingDeviceStore;
  readonly __d1Provisioner?: D1ProvisionerPort;
  readonly __blobStore?: UserBlobStorePort;
  readonly __fetchImpl?: typeof fetch;
  readonly __createWebSocketPair?: () => WebSocketPairLike;
  readonly __createUpgradeResponse?: (client: WebSocketLike) => Response;
  readonly __rpcTimeoutMs?: number;
  readonly __snapshotTimeoutMs?: number;
  readonly __pushCooldownMs?: number;
  readonly __nowMs?: () => number;
}

interface HostConnection {
  readonly generation?: number;
  sessionViewFeatures?: string[];
  version: string;
  connectedAtSecs: number;
  readonly hostId: string;
  tasks: Record<string, unknown>[];
  projects: Record<string, unknown>[];
  ws: WebSocketLike;
  pendingMessages: Promise<void>;
  lastSeenSecs: number;
  hostName: string;
  accounts: Record<string, unknown>[];
  readonly deviceId: string;
  leases: Record<string, unknown>[];
}

interface PendingRpc {
  readonly hostId: string;
  readonly socket: WebSocketLike;
  readonly reject: (err: Error) => void;
  readonly resolve: (value: { status: number; body: unknown }) => void;
  readonly timer: ReturnType<typeof setTimeout>;
  readonly exactNumbers: boolean;
  readonly fuelPool: boolean;
}

const DEFAULT_RPC_TIMEOUT_MS = 15_000;
// Account discovery on the host can consume 20 seconds before returning the preview.
const MODEL_DISCOVERY_RPC_TIMEOUT_MS = 30_000;
const DEFAULT_PUSH_COOLDOWN_MS = 60_000;

// Older hosts remove path-shaped Mission IDs from a pool's weights before sending it.
export function supportsCompletePoolWeights(version: string): boolean {
  if (version.length > 128) return false;
  const release = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\+[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)?$/.exec(version);
  if (!release) return false;
  const major = Number(release[1]);
  const minor = Number(release[2]);
  const patch = Number(release[3]);
  return [major, minor, patch].every(Number.isSafeInteger)
    && (major > 0 || minor > 7 || (minor === 7 && patch >= 2));
}

// Both the Worker and the relay must choose the host assigned to the device.
// Keep the wire spellings accepted by deployed clients.
export function agentHostId(params: URLSearchParams, assigned: string | null): string | null {
  if (!assigned || assigned.trim() !== assigned) return null;
  const ids = params.getAll("hostId").concat(params.getAll("host_id"));
  return ids.length === 1 && ids[0] === assigned ? assigned : null;
}

const inlineLimit = 8192;

function withinInlineLimit(op: SyncOp, merged: EntitySyncState): boolean {
  const fits = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length <= inlineLimit;
  if (fits(merged.envelope)) return true;
  // A released host can fill the entire allowance before the relay clears
  // an omitted holder or decision link. Exempt only the fixed nulls added by
  // the relay. Quota accounting below measures the full stored envelope.
  if (!merged.deleted && op.op === "upsert" && op.namespace === "plugin:forum" &&
      (op.table === "questions" || op.table === "tasks")) {
    const incoming = mergeEntityEnvelope(null, op).state.envelope;
    if (!fits(incoming)) return false;
    const measured = { ...merged.envelope };
    const defaults = op.table === "tasks" ? ["assignee"] :
      ["answer_selection", "answer_revision_id", "promoted_decision_id", "answered_by", "updated_at_secs"];
    for (const field of defaults) {
      if (measured[field] === null && !Object.hasOwn(op.envelope, field) && !Object.hasOwn(op.changedCols, field)) {
        delete measured[field];
      }
    }
    return fits(measured);
  }
  if (merged.deleted || op.op !== "upsert" || !isSessionRecord(op)
    || merged.envelope["title"] !== SESSION_NEUTRAL_TITLE) return false;

  // A released host can retry an 8 KiB record with a one-letter title. The stored
  // sync title can win an equal-stamp tie, adding bytes the host never sent.
  // Count the original title only at the same stamp. Both the incoming row and
  // the rest of the merged row must fit. The stored value stays neutral.
  const incoming = mergeEntityEnvelope(null, op).state;
  const title = incoming.envelope["title"];
  return typeof title === "string" && incoming.colHlcs["title"] !== undefined
    && incoming.colHlcs["title"] === merged.colHlcs["title"] && fits(incoming.envelope)
    && fits({ ...merged.envelope, title });
}

// A missing host lets the relay find one owner. An invalid host must never do that.
type HarnessAction = "hold" | "unhold" | "claim-reset" | "remove";

export function parseHarnessAction(action: HarnessAction, params: URLSearchParams, text: string) {
  let body: Record<string, unknown> | null = null;
  if (text.trim()) {
    try { body = asObj(JSON.parse(text)); } catch { return null; }
    if (!body || Object.keys(body).some(key => key !== "hostId" && key !== "host_id" &&
        !(action === "hold" && (key === "reason" || key === "until_secs")))) return null;
    if (body["reason"] != null && typeof body["reason"] !== "string") return null;
    const until = body["until_secs"];
    if (until != null && (typeof until !== "number" || until < 0 || Object.is(until, -0) || !exactWireIntegers(text))) return null;
    // The object contains only scalar fields. Count separators outside JSON strings
    // to reject repeated keys, including escaped spellings that JSON.parse merges.
    const separators = text.replace(/"(?:[^"\\]|\\.)*"/g, "").split(":").length - 1;
    if (separators !== Object.keys(body).length) return null;
  }

  const hosts: unknown[] = [];
  for (const [key, value] of params) {
    if (key === "host_id" || key === "hostId") hosts.push(value);
    else if (action === "remove" && key === "force" && (value === "true" || value === "false")) continue;
    else if (action === "claim-reset" && (key === "by" || key === "session")) continue;
    else return null;
  }
  if (body) {
    for (const key of ["host_id", "hostId"]) if (Object.hasOwn(body, key)) hosts.push(body[key]);
  }
  if (hosts.length > 1 || params.getAll("force").length > 1) return null;
  const host = hosts[0];
  if (hosts.length && (typeof host !== "string" || !host || host.length > 256 ||
      host.trim() !== host || /\p{Cc}/u.test(host))) return null;
  return { host: typeof host === "string" ? host : null, force: params.get("force") === "true", body };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response([204, 205, 304].includes(status) ? null : JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export async function readLimitedBody(req: Pick<Request, "headers" | "body">, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(req.headers.get("content-length")) > limit) return null;
  const reader = req.body?.getReader();
  if (!reader) return new Uint8Array(0);
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const buffer = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.byteLength; }
  return buffer;
}

// The WebSocket carries parsed JSON. A paired host must receive the exact
// integer the owner sent, including nested amounts, revisions, and Unix times.
export function exactWireIntegers(raw: string): boolean {
  const tokens = raw.matchAll(/"(?:\\.|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g);
  for (const [token] of tokens) {
    if (!token.startsWith('"') && (!/^-?\d+$/.test(token) || !Number.isSafeInteger(Number(token)))) return false;
  }
  return true;
}

function missionPayload(bytes: Uint8Array): Record<string, unknown> | null {
  const raw = new TextDecoder("utf-8", {fatal:true}).decode(bytes);
  const payload: unknown = JSON.parse(raw);
  return exactWireIntegers(raw) ? asObj(payload) : null;
}

function asObj(val: unknown): Record<string, unknown> | null {
  return typeof val === "object" && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asObjArray(val: unknown): Record<string, unknown>[] {
  if (!Array.isArray(val)) return [];
  const out: Record<string, unknown>[] = [];
  for (const item of val) {
    const obj = asObj(item);
    if (obj) out.push(obj);
  }
  return out;
}

function asStr(val: unknown): string | null {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

// spec[impl forum.view.documents]
/** Scope cursors to thread reads. Forward decimal offsets as text for the host to
 * check against the post without rounding them through a JavaScript number. */
export function forumHostQuery(params: URLSearchParams, threadRead: boolean): URLSearchParams | null {
  const query = new URLSearchParams();
  for (const key of ["project", "thread"]) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  if (!threadRead || (!params.has("post") && !params.has("offset"))) return query;
  const post = params.get("post");
  const offset = params.get("offset");
  const host = params.get("host_id") ?? params.get("hostId");
  if (!query.has("thread") || !post || !/^[A-Za-z0-9_-]{1,128}$/.test(post) ||
      (offset !== null && !/^[0-9]{1,20}$/.test(offset)) ||
      (host !== null && !agentHostId(params, host)) ||
      ["project", "thread", "post", "offset"].some(key => params.getAll(key).length > 1)) return null;
  query.set("post", post);
  if (offset !== null) query.set("offset", offset);
  return query;
}

/** Credentials and machine-local auth paths never cross the cloud relay boundary. */
export function redactRelayValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactRelayValue);
  const obj = asObj(value);
  if (!obj) return value;
  return Object.fromEntries(Object.entries(obj)
    .filter(([key]) => !["config_dir", "access_token", "refresh_token", "token_hash", "authorization"].includes(key.toLowerCase()))
    .map(([key, item]) => [key, redactRelayValue(item)]));
}

function defaultCreateWebSocketPair(): WebSocketPairLike {
  const Ctor = (globalThis as unknown as { WebSocketPair?: new () => WebSocketPairLike })
    .WebSocketPair;
  if (!Ctor) {
    throw new Error("WebSocketPair is not available in this runtime.");
  }
  return new Ctor();
}

function defaultCreateUpgradeResponse(client: WebSocketLike): Response {
  return new Response(null, {
    status: 101,
    webSocket: client,
  } as unknown as ResponseInit);
}

/**
 * Per-user Cloudflare Durable Object that relays live Vapor state between
 * connected Mac/Linux host agents (`vapord`) and remote clients (Vapor iOS / CLI / web),
 * and dispatches APNs push alerts on critical PoolEvents.
 */
export class UserPoolDO {
  private readonly ctx: DurableObjectStateLike;
  private readonly env: UserPoolEnv;
  private readonly hosts = new Map<string, HostConnection>();
  private readonly pairedSources: PairedSources = {
    host: id => {
      const host = this.hosts.get(id);
      return host && !this.isDemoHost(host) ? host : undefined;
    },
    device: async (account, id) => {
      const row = await this.resolveStore()?.getDeviceById(id);
      return row?.accountId === account && isDeviceTokenLive(row, this.nowMs()) ? row : null;
    },
    entitled: async account => !this.accountDeleted && await this.syncAuthorized(account) && !this.accountDeleted,
  };
  private readonly pairedViews = new PairedSessionViews(this.pairedSources);
  private readonly browserViews = new BrowserViews(this.pairedSources, () => this.nowMs());
  private readonly pairedConnections: Connections = {
    refresh: id => this.freshSnapshots(id),
    host: id => {
      const host = this.hosts.get(id);
      return host && !this.isDemoHost(host) ? host : undefined;
    },
    pair: (account, host, phone) => this.pairedViews.notificationPair(account, host, phone),
  };
  private readonly mailbox = new PairedNotifications(
    this.pairedConnections, () => this.env.PAIRED_SESSION_DECISIONS_ENABLED === "true",
  );
  private readonly sessionInput = new PairedMailbox(this.pairedConnections, inputChannel);
  private readonly clients = new Set<WebSocketLike>();
  private readonly clientDeviceIds = new Map<WebSocketLike, string>();
  private readonly pendingRpcs = new Map<string, PendingRpc>();
  private readonly pushCooldowns: PushCooldowns;
  private readonly sockets: RelaySockets;
  private readonly frames: FrameAdmission;
  private readonly clientQueues = new WeakMap<WebSocketLike, Promise<void>>();
  private readonly apnsJwtCache: { current: ApnsJwtCacheEntry | null } = { current: null };
  private accountId: string | null = null;
  private readonly admission: SyncAdmission | null;
  private readonly maintenance: SyncMaintenance;
  private reconciliationQueue: Promise<unknown> = Promise.resolve();
  private syncQueue: Promise<unknown> = Promise.resolve();
  private tenantStore: Awaited<ReturnType<typeof connectTenant>> = null;
  private defaultProvisioner: D1ProvisionerPort | null = null;
  /** Whether this object's account is the configured App Review account. */
  private appReviewAccount: { readonly accountId: string; readonly value: boolean } | null = null;
  private demoHost: HostConnection | null = null;
  private demoMac: AppReviewDemoMac | null = null;


  constructor(ctx: DurableObjectStateLike, env: UserPoolEnv) {
    this.admission = ctx.storage?.sql ? new SyncAdmission(ctx.storage.sql) : null;
    this.maintenance = new SyncMaintenance(ctx.storage);
    this.ctx = ctx;
    this.env = env;
    this.sockets = new RelaySockets(ctx, env.__snapshotTimeoutMs);
    this.frames = new FrameAdmission(ctx.storage?.sql);
    this.pushCooldowns = new PushCooldowns(ctx.storage?.sql);
    this.sockets.restore((ws, route) => {
      if (this.accountId && route.accountId !== this.accountId) return false;
      this.accountId = route.accountId;
      if (route.tag === "events") {
        this.clients.add(ws);
        this.clientDeviceIds.set(ws, route.deviceId);
        return true;
      }
      const previous = this.hosts.get(route.hostId);
      const saved = previous && this.sockets.route(previous.ws);
      if (saved?.tag === "agent" && saved.generation >= route.generation) return false;
      this.attachHost(ws, route.deviceId, route.hostId, route.hostId, route.connectedAtSecs);
      return true;
    });
  }

  private attachHost(ws: WebSocketLike, deviceId: string, hostId: string, hostName: string, connectedAtSecs: number) {
    const previous = this.hosts.get(hostId);
    if (previous) {
      this.removeHost(hostId, previous.ws, false);
      try { previous.ws.close(1000, "Replaced by newer connection"); } catch { /* already closed */ }
    }
    const route = this.sockets.route(ws);
    const host: HostConnection = {
      ...(route?.tag === "agent" && { generation: route.generation }),
      deviceId, hostId, hostName, ws, connectedAtSecs, lastSeenSecs: connectedAtSecs,
      pendingMessages: Promise.resolve(), accounts: [], leases: [], tasks: [], projects: [], version: "unknown",
    };
    this.hosts.set(hostId, host);
    return host;
  }

  private async authorizeUpgrade(route: RelayRoute) {
    const account = this.accountId;
    if (!account || this.accountDeleted) return false;
    const [device, entitled] = await Promise.all([
      this.resolveStore()?.getDeviceById(route.deviceId), this.syncAuthorized(account),
    ]);
    return !this.accountDeleted && routeVerdict(route, account,
      device && isDeviceTokenLive(device, this.nowMs()) ? device : null,
      entitled, route.tag === "agent" ? route.generation : undefined) === "deliver";
  }

  private async freshSnapshots(target?: string): Promise<boolean> {
    const cold = [...this.hosts.values()].filter(h => (!target || h.hostId === target) && this.sockets.needsHello(h.ws));
    if (!cold.length) return true;
    await this.revalidateConnections();
    const valid = () => cold.every(h => this.hosts.get(h.hostId) === h && this.sockets.maySend(h.ws));
    if (!valid()) return false;
    if (!(await Promise.all(cold.map(h => this.sockets.refresh(h.ws)))).every(Boolean)) return false;
    await this.revalidateConnections();
    return valid() && ![...this.hosts.values()].some(h => (!target || h.hostId === target) && this.sockets.needsHello(h.ws));
  }

  private snapshotRetry() {
    return jsonResponse({ ok: false, error: { code: "HOST_SNAPSHOT_PENDING" } }, 503);
  }

  private nowMs(): number {
    return this.env.__nowMs ? this.env.__nowMs() : Date.now();
  }

  private nowSecs(): number {
    return Math.floor(this.nowMs() / 1000);
  }

  private resolveApnsConfig(): ApnsConfig | null {
    const keyP8 = this.env.APNS_KEY_P8?.trim();
    const keyId = this.env.APNS_KEY_ID?.trim();
    const teamId = this.env.APNS_TEAM_ID?.trim();
    const bundleId = this.env.APNS_BUNDLE_ID?.trim();
    if (!keyP8 || !keyId || !teamId || !bundleId) {
      return null;
    }
    return { keyP8, keyId, teamId, bundleId };
  }

  private resolveStore(): BillingDeviceStore | null {
    if (this.env.__billingStore) return this.env.__billingStore;
    if (this.env.DB) return createD1BillingStore(this.env.DB);
    return null;
  }

  private directory() {
    if (this.env.DB) return createTenantDirectory(this.env.DB);
    throw new Error("Sync directory unavailable.");
  }

  private resolveBlobStore(): UserBlobStorePort {
    if (this.env.__blobStore) return this.env.__blobStore;
    if (this.env.USER_BLOBS) return createR2UserBlobAdapter(this.env.USER_BLOBS);
    throw new Error("Blob store unavailable.");
  }

  private resolveProvisioner(): D1ProvisionerPort {
    if (this.env.__d1Provisioner) return this.env.__d1Provisioner;
    if (!this.defaultProvisioner) {
      this.defaultProvisioner = createCloudflareD1ProvisionerAdapter({
        cfAccountId: this.env.CF_ACCOUNT_ID,
        cfApiToken: this.env.CF_D1_API_TOKEN,
        fetchImpl: this.env.__fetchImpl,
      });
    }
    return this.defaultProvisioner;
  }

  private enqueueSync<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.syncQueue.then(fn);
    // Invalidate before the next queued request. A rejected commit might
    // have lost a revision race while awaiting an object read.
    this.syncQueue = next.catch(error => {
      if (this.env.SYNC_SQL_TRIAL === "enabled" && error instanceof TenantStateUnavailable) this.tenantStore = null;
    });
    return next;
  }

  private take(resource: Parameters<SyncAdmission["take"]>[1], units: number): boolean {
    // Injected test doubles can run without a Durable Object runtime.
    return this.admission?.take(formatQuotaPeriodYm(this.nowMs()), resource, units) ?? Boolean(this.env.__d1Provisioner);
  }

  private syncAvailable(): boolean {
    return Boolean(this.env.__d1Provisioner || (this.env.CF_ACCOUNT_ID && this.env.CF_D1_API_TOKEN && this.env.USER_BLOBS));
  }

  /** Set once account deletion starts removing sync data; never cleared in this instance. */
  private accountDeleted = false;

  /**
   * Re-checked inside every serialized sync operation: a queued write must not
   * run after deletion began or the subscription lapsed while it waited.
   */
  // spec[impl vapor-pro.hosted.required+2]
  private async syncBlocked(accountId: string): Promise<{ readonly status: 402 | 410; readonly code: string } | null> {
    if (this.accountDeleted) return { status: 410, code: "ACCOUNT_DELETED" };
    if (!await this.syncAuthorized(accountId)) return { status: 402, code: "SUBSCRIPTION_REQUIRED" };
    return null;
  }

  private async syncAuthorized(accountId: string): Promise<boolean> {
    const sub = await this.resolveStore()?.getSubscriptionByAccountId(accountId);
    return isEntitled(sub, this.nowMs()) || await this.isAppReviewAccount(accountId);
  }

  /**
   * The App Review account is entitled from configuration, never from a
   * subscription row. One account lookup per object, and none while the
   * feature is off.
   */
  private async isAppReviewAccount(accountId: string | null): Promise<boolean> {
    const config = resolveAppReviewConfig(this.env);
    if (!config || !accountId || !this.env.DB) return false;
    if (this.appReviewAccount?.accountId === accountId) return this.appReviewAccount.value;
    const user = await createD1AuthStore(this.env.DB).getUserById(accountId);
    const value = isAppReviewEmail(config, user?.email);
    this.appReviewAccount = { accountId, value };
    return value;
  }

  private isDemoHost(host: HostConnection): boolean {
    return host === this.demoHost;
  }

  /**
   * Keeps the always-online demo Mac attached for the App Review account. It is
   * an in-memory host: its socket answers RPCs inside this object and nothing
   * leaves it. A real host that connects with the same ID takes precedence.
   */
  private async ensureDemoHost(): Promise<void> {
    if (this.accountDeleted || !(await this.isAppReviewAccount(this.accountId))) return;
    const now = this.nowSecs();
    const current = this.hosts.get(APP_REVIEW_DEMO_HOST_ID);
    if (current && current !== this.demoHost) return;
    if (current && this.demoMac) {
      current.lastSeenSecs = now;
      this.demoMac.rebase(current, now);
      return;
    }
    const demo = this.demoMac ?? new AppReviewDemoMac(now);
    this.demoMac = demo;
    const state = seedDemoHostState(now);
    let host: HostConnection;
    const ws: WebSocketLike = {
      send: (data: string) => {
        let message: Record<string, unknown> | null;
        try { message = asObj(JSON.parse(data)); } catch { return; }
        if (asStr(message?.["type"]) !== "rpc_request") return;
        const requestId = asStr(message?.["request_id"]);
        const method = asStr(message?.["method"]) ?? "GET";
        const path = asStr(message?.["path"]);
        if (!requestId || !path) return;
        const result = demo.handle(host, method, path, message?.["body"] ?? null, this.nowSecs());
        host.pendingMessages = host.pendingMessages.then(async () => {
          for (const event of result.events) {
            await this.handleAgentMessage(host, JSON.stringify({ type: "pool_event", event }));
          }
          await this.handleAgentMessage(host, JSON.stringify({
            type: "rpc_response", request_id: requestId, status: result.status, body: result.body,
          }));
        }).catch(() => undefined);
        this.ctx.waitUntil?.(host.pendingMessages);
      },
      close: () => undefined,
      addEventListener: () => undefined,
    };
    host = {
      deviceId: "",
      pendingMessages: Promise.resolve(),
      hostId: APP_REVIEW_DEMO_HOST_ID,
      hostName: APP_REVIEW_DEMO_HOST_NAME,
      ws,
      ...state,
      version: APP_REVIEW_DEMO_VERSION,
      lastSeenSecs: now,
      connectedAtSecs: now,
    };
    this.demoHost = host;
    this.hosts.set(APP_REVIEW_DEMO_HOST_ID, host);
    // Clients already on the event stream see the demo Mac without refetching.
    this.broadcastMergedSnapshot();
  }

  private priceIds(): VaporPriceIds | null {
    const monthly = this.env.STRIPE_PRICE_ID?.trim();
    if (!monthly) return null;
    return { monthly, annual: this.env.STRIPE_PRICE_ID_ANNUAL?.trim() || null };
  }

  /** Emit server events for billing transitions observed during reconciliation. */
  private emitBillingTransitions(previous: SubscriptionRecord | null, next: SubscriptionRecord | null): void {
    if (!next || !this.accountId) return;
    const ctx = this.ctx.waitUntil ? { waitUntil: (p: Promise<unknown>) => this.ctx.waitUntil!(p) } : null;
    const opts = { nowMs: this.nowMs(), fetchImpl: this.env.__fetchImpl };
    const interval = next.billingInterval ?? "month";
    const was = previous?.status ?? "inactive";
    if (next.status === was) return;
    if (next.plan === "pro" && next.status === "trialing") {
      captureServerEvent(this.env, ctx, "trial_started", this.accountId, { interval }, opts);
    } else if (next.plan === "pro" && next.status === "active") {
      captureServerEvent(this.env, ctx, "subscription_activated", this.accountId, { interval }, opts);
    } else if (next.status === "past_due") {
      captureServerEvent(this.env, ctx, "subscription_past_due", this.accountId, {}, opts);
    } else if (["canceled", "unpaid", "incomplete_expired"].includes(next.status) && previous) {
      captureServerEvent(this.env, ctx, "subscription_canceled", this.accountId, {}, opts);
    }
  }

  private closeAllSockets(reason: string): void {
    for (const ws of this.ctx.getWebSockets?.("sync") ?? []) {
      try { ws.close(1008, reason); } catch { /* already closed */ }
    }
    for (const client of [...this.clients]) {
      this.forgetClient(client);
      try { client.close(1008, reason); } catch { /* already closed */ }
    }
    for (const host of [...this.hosts.values()]) {
      this.removeHost(host.hostId, host.ws, false);
      try { host.ws.close(1008, reason); } catch { /* already closed */ }
    }
  }

  private nativeStorage() {
    const storage = this.ctx.storage;
    return storage?.sql && storage.transactionSync ? storage as NativeStorage : undefined;
  }

  private selectedTenant(row: UserSyncQuotaRow) {
    if (!this.tenantStore || this.tenantStore.id !== row.d1DatabaseId) throw new TenantStateUnavailable();
    return this.tenantStore;
  }

  private async openWriteTenant(accountId: string, nowMs: number, selection?: PushSelection) {
    let tenant = await this.resolveSyncTenant(accountId);
    const register = tenant === null;
    if (!tenant) {
      if (this.accountDeleted || !(await this.resolveStore()?.accountExists(accountId))) {
        throw new TenantStateUnavailable();
      }
      const { databaseId, db } = await this.resolveProvisioner().provision(accountId, null);
      const store = createUserD1Store(this.env.SYNC_SQL_TRIAL === "enabled" ?
        await trialWriter(db,accountId,databaseId) : db);
      tenant = { id: databaseId, key: databaseId, store };
    }
    // An interrupted registration can leave a populated tenant under the
    // deterministic name. Validate its ledger before caching or writing.
    const { ledger, ...snapshot } = await tenant.store.readForWrite(selection);
    const quotaRow = this.tenantQuota(accountId, nowMs, tenant, ledger);
    if (register) {
      await this.directory().register(accountId, tenant.id);
      this.tenantStore = tenant;
    }
    return { ...tenant, quotaRow, ...snapshot };
  }

  private async loadQuotaRow(accountId: string, nowMs: number): Promise<UserSyncQuotaRow> {
    return (await this.loadSyncContext(accountId, nowMs)).quotaRow;
  }

  private async resolveSyncTenant(accountId: string) {
    // A pause can commit in the directory and lose its reply before either
    // SQL writer freezes. Check both authorities on a warm trial request.
    // Ordinary D1 tenants can keep the directory entry for the actor lifetime.
    const trial = this.env.SYNC_SQL_TRIAL === "enabled";
    const key = !trial && this.tenantStore ? this.tenantStore.key : await this.directory().lookup(accountId);
    if (trial && this.tenantStore && (this.tenantStore.key !== key ||
        !matchesLocalRoute(accountId, parseTarget(this.tenantStore.key), this.nativeStorage()))) {
      this.tenantStore = null;
    }
    return this.tenantStore ??= await connectTenant(accountId, key,
      this.resolveProvisioner(), this.nativeStorage(), trial,
      write => this.take("readRows",1) && (!write || this.take("writeRows",1)));
  }

  private tenantQuota(accountId: string, nowMs: number, tenant: typeof this.tenantStore,
      ledger: UserSyncQuotaRow | null): UserSyncQuotaRow {
    const databaseId = tenant?.id ?? null;
    if (!ledger && tenant && tenant.key !== databaseId) throw new TenantStateUnavailable();
    if (ledger && (ledger.accountId !== accountId || ledger.d1DatabaseId !== databaseId)) {
      throw new TenantStateUnavailable();
    }
    return ledger ?? {
      accountId,
      d1DatabaseId: databaseId,
      d1Bytes: 0,
      r2Bytes: 0,
      monthlyWriteOps: 0,
      monthlyBlobPuts: 0,
      quotaPeriodYm: formatQuotaPeriodYm(nowMs),
      headSeq: 0,
      watermarkSeq: 0,
      updatedAtMs: nowMs,
    };
  }

  private async loadSyncContext(accountId: string, nowMs: number, deviceId?: string) {
    const tenant = await this.resolveSyncTenant(accountId);
    if (!tenant) return { quotaRow: this.tenantQuota(accountId, nowMs, null, null), cursor: null };
    // A quiet poll needs only one tenant round trip, including the device's
    // acknowledgement. A missing registration never provisions a read target.
    const { ledger, cursor } = deviceId
      ? await tenant.store.loadLedgerWithCursor(deviceId)
      : { ledger: await tenant.store.loadLedger(), cursor: null };
    return { quotaRow: this.tenantQuota(accountId, nowMs, tenant, ledger), cursor };
  }

  private maintain(store: ReturnType<typeof createUserD1Store>, ledger: UserSyncQuotaRow, ack: DeviceCursor | null) {
    return maintainTenant({
      store, ledger, ack, nowMs: this.nowMs(), take: (resource, units) => this.take(resource, units),
      blobs: this.env.USER_BLOBS || this.env.__blobStore ? this.resolveBlobStore() : null,
    });
  }

  async alarm(): Promise<void> {
    await this.enqueueSync(async () => {
      if (this.accountDeleted) return;
      const job = this.maintenance.job();
      if (!job) return;
      const { account, databaseId, due } = job;
      const now = this.nowMs();
      if (due > now) return this.maintenance.schedule(account, databaseId, due);
      if (this.accountId && this.accountId !== account) return this.maintenance.forget();
      if (!this.take("requests", 1) || !this.take("readRows", 16)) {
        return this.maintenance.schedule(account, databaseId, nextQuotaMonth(now));
      }
      try {
        if (await this.syncBlocked(account)) return this.maintenance.forget();
        const current = await this.directory().lookup(account);
        if (current !== databaseId) {
          // Never collect from a stale alarm. Rebook the same tenant after
          // a move and check the writer and permissions again on that tick.
          const route = this.env.SYNC_SQL_TRIAL === "enabled" && current && parseTarget(current);
          if (!route || route.databaseId !== (parseTarget(databaseId)?.databaseId ?? databaseId)) {
            return this.maintenance.forget();
          }
          const key = matchesLocalRoute(account, route, this.nativeStorage()) ? current : databaseId;
          return this.maintenance.schedule(account, key, now + MAINTENANCE_SLICE_MS);
        }
        const ledger = await this.loadQuotaRow(account, now);
        if (this.tenantStore?.key !== databaseId) return this.maintenance.forget();
        const { store } = this.selectedTenant(ledger);
        const { next } = await this.maintain(store, ledger, null);
        if (next === null) return this.maintenance.forget();
        await this.maintenance.schedule(account, databaseId, next);
      } catch {
        // Persist a bounded retry even after the platform's automatic retries.
        await this.maintenance.schedule(account, databaseId, now + 3_600_000);
      }
    });
  }

  private broadcastSyncDelta(
    serverSeq: number,
    changes: readonly SyncChange[],
    excludeWs?: WebSocketLike | null,
    excludeDeviceId?: string | null,
  ): void {
    if (changes.length === 0) return;
    const encoded = JSON.stringify({ type: "sync_delta", serverSeq, changes });
    for (const ws of this.ctx.getWebSockets?.("sync") ?? []) {
      const device = asObj(ws.deserializeAttachment?.());
      if (ws === excludeWs || device?.["deviceId"] === excludeDeviceId) continue;
      try { ws.send(encoded); } catch { ws.close(1011, "Send failed"); }
    }
    for (const client of Array.from(this.clients)) {
      if (!this.sockets.maySend(client)) continue;
      if (client === excludeWs) continue;
      if (excludeDeviceId && this.clientDeviceIds.get(client) === excludeDeviceId) continue;
      try {
        client.send(encoded);
      } catch {
        this.forgetClient(client);
      }
    }
    for (const host of Array.from(this.hosts.values())) {
      if (!this.sockets.maySend(host.ws)) continue;
      if (host.ws === excludeWs) continue;
      if (excludeDeviceId && host.deviceId === excludeDeviceId) continue;
      try {
        host.ws.send(encoded);
      } catch {
        // ignore closed host socket
      }
    }
  }

  private async processSyncPush(
    accountId: string,
    rawPayload: Record<string, unknown>,
    fallbackDeviceId: string,
    senderWs?: WebSocketLike | null,
  ): Promise<{ readonly status: number; readonly body: SyncPushResponse | Record<string, unknown> }> {
    if (!this.syncAvailable()) return { status: 503, body: { ok: false, error: { code: "SYNC_UNAVAILABLE" } } };
    if (!await this.syncAuthorized(accountId)) return { status: 402, body: { ok: false, error: { code: "SUBSCRIPTION_REQUIRED" } } };
    const deviceId = fallbackDeviceId;
    if (rawPayload["deviceId"] !== undefined && rawPayload["deviceId"] !== deviceId) {
      return { status: 403, body: { ok: false, error: { code: "DEVICE_MISMATCH" } } };
    }
    if (!deviceId) {
      return { status: 400, body: { ok: false, error: { code: "INVALID_DEVICE_ID", message: "deviceId is required." } } };
    }
    const rawOps = rawPayload["ops"];
    if (!Array.isArray(rawOps) || rawOps.length > 100) {
      return { status: 400, body: { ok: false, error: { code: "INVALID_OPS", message: "ops must be an array of at most 100 items." } } };
    }
    const ops = rawOps as SyncOp[];
    for (const op of ops) {
      if (!asObj(op)) {
        return { status: 400, body: { ok: false, error: { code: "INVALID_OP", message: "Each op must be an object." } } };
      }
      const safety = validateSyncOpSafety(op);
      if (!safety.ok) {
        return { status: 400, body: { ok: false, error: { code: safety.code, message: safety.message,
          ...(Number.isSafeInteger(op.localSeq) && op.localSeq >= 0 ? { localSeq: op.localSeq } : {}) } } };
      }
    }

    const rawMigrations = rawPayload["schemaMigrations"];
    let schemaMigrations: PluginTableSpec[] = [];
    if (rawMigrations !== undefined) {
      if (!Array.isArray(rawMigrations) || rawMigrations.length > 32) {
        return { status: 400, body: { ok: false, error: { code: "INVALID_PLUGIN_SCHEMA", message: "schemaMigrations must be an array (<=32)." } } };
      }
      schemaMigrations = rawMigrations as PluginTableSpec[];
      for (const spec of schemaMigrations) {
        const v = validatePluginTableSpec(spec);
        if (!v.ok) {
          return { status: 400, body: { ok: false, error: { code: v.code, message: v.message } } };
        }
      }
    }

    return this.enqueueSync(async () => {
      const blocked = await this.syncBlocked(accountId);
      if (blocked) return { status: blocked.status, body: { ok: false, error: { code: blocked.code } } };
      const nowMs = this.nowMs();
      if (!this.take("readRows", 32 + ops.length * 8 + schemaMigrations.length * 500_001)) {
        return { status: 429, body: { ok: false, error: { code: "QUOTA_EXCEEDED" } } };
      }
      const touchedTables = new Map<string, Pick<PluginTableSpec, "namespace" | "table">>();
      for (const spec of schemaMigrations) {
        const key = `${spec.namespace}\0${spec.table}`;
        if (touchedTables.has(key)) return { status: 400, body: { ok: false, error: { code: "DUPLICATE_SCHEMA" } } };
        touchedTables.set(key, spec);
      }
      for (const op of ops) {
        if (op.namespace !== "core") touchedTables.set(`${op.namespace}\0${op.table}`, { namespace: op.namespace, table: op.table });
      }

      const uniqueKeysMap = new Map<string, Pick<SyncOp, "namespace" | "table" | "pk">>();
      const opsByNamespace: Record<SyncNamespace, number> = {} as Record<SyncNamespace, number>;
      for (const spec of schemaMigrations) {
        opsByNamespace[spec.namespace] = (opsByNamespace[spec.namespace] ?? 0) + 1;
      }
      for (const op of ops) {
        uniqueKeysMap.set(entityKey(op.namespace, op.table, op.pk), {
          namespace: op.namespace,
          table: op.table,
          pk: op.pk,
        });
        opsByNamespace[op.namespace] = (opsByNamespace[op.namespace] ?? 0) + 1;
      }

      const { id: databaseId, store: userStore, quotaRow, existingSchemas, loaded, sizeAfter } =
        await this.openWriteTenant(accountId, nowMs, { tables: [...touchedTables.values()], keys: [...uniqueKeysMap.values()] });
      if (schemaMigrations.length) {
        for (const spec of schemaMigrations) {
          const prev = existingSchemas.get(`${spec.namespace}\0${spec.table}`) ?? null;
          const v = validatePluginTableSpec(spec, prev);
          if (!v.ok) {
            return { status: 400, body: { ok: false, error: { code: v.code, message: v.message } } };
          }
        }
      }

      const working = new Map<string, StoredEntityRow>(loaded);
      const winners: Array<{ op: SyncOp; state: EntitySyncState }> = [];
      const stagedChanges: Array<{
        readonly op: SyncOp;
        readonly state: EntitySyncState;
        readonly bytes: number;
      }> = [];

      let deltaEntityBytes = 0;
      let changelogBytes = 0;
      const outcomes: SyncOpOutcome[] = [];
      for (const op of ops) {
        const key = entityKey(op.namespace, op.table, op.pk);
        const current = working.get(key) ?? null;
        if (op.namespace === "plugin:forum" && op.table === "questions" && (!current || current.deleted) &&
            (op.changedCols["answer_selection"] ?? op.envelope["answer_selection"]) != null) {
          return { status: 422, body: { ok: false, error: { code: "NO_SELECTION_TARGET", localSeq: op.localSeq } } };
        }
        if (op.namespace === "plugin:forum" && op.table === "tasks" && op.op === "upsert" &&
            (!current || current.deleted) && !Object.hasOwn(op.envelope, "id") &&
            !Object.hasOwn(op.changedCols, "id") && !Object.hasOwn(op.changedCols, "status") &&
            !Object.hasOwn(op.envelope, "status") && Object.hasOwn(op.changedCols, "title")) {
          return { status: 422, body: { ok: false, error: { code: "NO_REBASE_TARGET", localSeq: op.localSeq } } };
        }
        const merged = mergeSyncOp(current, op);
        if (!merged.applied) {
          if (merged.reason === "append_only") {
            return {
              status: 409,
              body: { ok: false, error: { code: "APPEND_ONLY_VIOLATION", localSeq: op.localSeq, message: `${op.table} lineage is immutable.` } },
            };
          }
          if (!current) throw new Error("Missing canonical revision for sync outcome.");
          winners.push({ op, state: current });
          outcomes.push(syncOutcome(op, merged, current.updatedSeq));
          continue;
        }
        if (!withinInlineLimit(op, merged.state)) {
          return { status: 413, body: { ok: false, error: { code: "USE_BLOB_STORAGE", localSeq: op.localSeq } } };
        }
        // A live session record or session facet row is stored with its readable fields blank,
        // whatever the client sent. Stamps, fence, deleted flag and sequence stay as the merge
        // made them.
        let state: EntitySyncState = merged.state;
        const blanked = state.deleted ? null : blankStoredSessionEnvelope(op, state.envelope);
        if (blanked) {
          state = { ...state, envelope: blanked };
          if (current && sameStoredSyncState(current, state)) {
            winners.push({ op, state: current });
            outcomes.push(syncOutcome(op, { state, applied: false }, current.updatedSeq));
            continue;
          }
        }
        const envLen = new TextEncoder().encode(JSON.stringify(state.envelope)).length;
        const hlcsLen = new TextEncoder().encode(JSON.stringify(state.colHlcs)).length;
        const nextBytes = envLen + hlcsLen + new TextEncoder().encode(op.pk).length + 64;
        deltaEntityBytes += nextBytes - (current?.bytes ?? 0);
        changelogBytes += nextBytes;
        const updatedSeq = quotaRow.headSeq + stagedChanges.length + 1;
        outcomes.push(syncOutcome(op, { state, applied: true }, updatedSeq));
        working.set(key, {
          namespace: op.namespace,
          table: op.table,
          pk: op.pk,
          hlc: state.hlc,
          fence: state.fence,
          deleted: state.deleted,
          colHlcs: state.colHlcs,
          envelope: state.envelope,
          bytes: nextBytes,
          updatedSeq,
        });
        winners.push({ op, state });
        stagedChanges.push({ op, state, bytes: nextBytes });
      }

      // An acknowledgement lets the device drop its outbox entry. Even an
      // unchanged winner must point to readable bytes, including in a mixed
      // batch. The ordered plan counts repeated links with a zero net delta.
      const plan = planBlobChanges(winners, op => {
        const row = loaded.get(entityKey(op.namespace, op.table, op.pk));
        return row?.deleted ? undefined : row?.envelope;
      });
      if (!plan) return { status: 400, body: { ok: false, error: { code: "INVALID_BLOB_REFERENCE" } } };
      const referenceWrites = Object.keys(plan).length;
      const limited = { status: 429, body: { ok: false, error: { code: "QUOTA_EXCEEDED" } } };
      const unavailable = { status: 409, body: { ok: false, error: { code: "BLOB_NOT_READY" } } };
      if (referenceWrites && !this.take("readRows", referenceWrites * 12)) return limited;
      const bound = await userStore.bindBlobChanges(plan, nowMs);
      if (!bound) return unavailable;
      for (const target of bound.verify) {
        const store = this.resolveBlobStore();
        if (!this.take("blobChecks", 1)) return limited;
        const proof = await store.head(accountId, `${target.sha256}/${target.generation}`);
        const verdict = proof && await verifyBlob(store, accountId, target,
          target.ready === null ? undefined : proof, () => this.take("blobChecks", 1));
        if (verdict === "limited") return limited;
        if (verdict === "unavailable") return { status: 503, body: { ok: false, error: { code: "BLOB_UNAVAILABLE" } } };
        if (verdict !== "ready" || target.ready === null) {
          if (!this.take("writeRows", 4)) return limited;
          await userStore.setBlobReady(target.sha256, target.generation, verdict === "ready");
        }
        if (verdict !== "ready") return unavailable;
      }
      if (!stagedChanges.length && !schemaMigrations.length) {
        return { status: 200, body: { accepted: 0, outcomes, rejectedQuota: false, serverSeq: quotaRow.headSeq,
          quota: toUserSyncQuota(rollQuotaPeriod(quotaRow, nowMs), false) } };
      }
      schemaMigrations = schemaMigrations.filter(spec => JSON.stringify(existingSchemas.get(`${spec.namespace}\0${spec.table}`)) !== JSON.stringify(spec));
      let migrationWork = 0;
      let projectionBytes = 0;
      const projections = new Map(existingSchemas);
      for (const spec of schemaMigrations) {
        const footprint = await userStore.projectionFootprint(spec);
        const indexes = spec.indexes?.length ?? 0;
        const previous = existingSchemas.get(`${spec.namespace}\0${spec.table}`)?.indexes?.length ?? 0;
        migrationWork += footprint.rows * (2 + indexes + Math.max(0, indexes - previous));
        projectionBytes += footprint.reserve + 2 * new TextEncoder().encode(JSON.stringify(spec)).length;
        projections.set(`${spec.namespace}\0${spec.table}`, spec);
      }
      for (const item of stagedChanges) {
        const schema = projections.get(`${item.op.namespace}\0${item.op.table}`);
        if (schema && !item.state.deleted) projectionBytes += 2 * projectionCopies(schema) * (item.bytes + 256);
      }
      const totalWriteOps = ops.length + schemaMigrations.length + migrationWork + referenceWrites;
      // A blob readiness update may have grown the database since the read.
      // Ask again then, or if the provider omitted the last SELECT's size.
      const d1Bytes = referenceWrites || sizeAfter === null ? await userStore.physicalSize() : sizeAfter;
      // Keep page-split headroom for new rows and roots in addition to the
      // estimated backfill. Measure physical usage again on each write.
      const reserve = (stagedChanges.length + schemaMigrations.length) * 131072 + projectionBytes;
      const measured = { ...quotaRow, d1Bytes: Math.max(quotaRow.d1Bytes, d1Bytes) };
      const evalQuota = evaluateSyncPushQuota({
        counters: measured,
        buckets: quotaRow.buckets ?? {},
        opsByNamespace,
        totalWriteOps,
        deltaD1Bytes: Math.max(0, deltaEntityBytes) + changelogBytes + reserve,
        nowMs,
      });


      if (!evalQuota.allowed || !this.take("writeRows", 8 + stagedChanges.length * 11 + schemaMigrations.length * 8 + migrationWork + referenceWrites * 7)) {
        return {
          status: 200,
          body: {
            serverSeq: quotaRow.headSeq,
            accepted: 0,
            rejectedQuota: true,
            quota: evalQuota.quota,
          },
        };
      }

      let headSeq = quotaRow.headSeq;
      const changes: SyncChange[] = [];
      const touchedEntities = new Map<string, StoredEntityRow>();
      for (const item of stagedChanges) {
        const seq = ++headSeq;
        changes.push({
          serverSeq: seq,
          namespace: item.op.namespace,
          table: item.op.table,
          pk: item.op.pk,
          op: item.state.deleted ? "delete" : "upsert",
          hlc: item.state.hlc,
          fence: item.state.fence,
          colHlcs: wireFieldClocks(item.state.colHlcs),
          envelope: item.state.deleted ? {} : item.state.envelope,
        });
        touchedEntities.set(entityKey(item.op.namespace, item.op.table, item.op.pk), {
          namespace: item.op.namespace,
          table: item.op.table,
          pk: item.op.pk,
          hlc: item.state.hlc,
          fence: item.state.fence,
          deleted: item.state.deleted,
          colHlcs: item.state.colHlcs,
          envelope: item.state.envelope,
          bytes: item.bytes,
          updatedSeq: seq,
        });
      }

      const ledger = { ...quotaRow, ...evalQuota.nextCounters, d1Bytes, headSeq, updatedAtMs: nowMs, d1DatabaseId: databaseId,
        buckets: Object.fromEntries(Object.entries(evalQuota.nextBuckets).filter(([, bucket]) => nowMs - bucket.lastRefillMs < 500_000)) };
      await this.maintenance.schedule(accountId, this.selectedTenant(quotaRow).key, nowMs + BLOB_HOLD_MS);
      try {
        await userStore.commitSyncBatch({
        ledger, blobRefChanges: bound.bindings,
        entities: Array.from(touchedEntities.values()),
        changes,
        schemaMigrations,
        existingSchemas,
        deviceId,
        ackedSeq: 0,
        nowMs,
        });
      } catch (error) {
        if (TenantSchemaConstraint.matches(error)) {
          return { status: 409, body: { ok: false, error: { code: "SCHEMA_CONSTRAINT" } } };
        }
        throw error;
      }

      const quota = toUserSyncQuota(ledger, false);
      if (!this.take("readRows", 2 + this.clients.size + this.hosts.size + (this.ctx.getWebSockets?.("sync").length ?? 0))) {
        return { status: 200, body: { accepted: changes.length, outcomes, rejectedQuota: false, serverSeq: headSeq, quota } };
      }
      await this.revalidateConnections();
      this.broadcastSyncDelta(headSeq, changes, senderWs, deviceId);

      return {
        status: 200,
        body: {
          serverSeq: headSeq,
          accepted: changes.length,
          outcomes,
          rejectedQuota: false,
          quota,
        },
      };
    });
  }

  private async handleWsSyncPush(
    ws: WebSocketLike,
    rawObj: Record<string, unknown>,
    fallbackDeviceId: string,
  ): Promise<void> {
    if (!this.accountId) return;
    if (!this.take("requests", 1) || !this.take("readRows", 16)) {
      ws.send(JSON.stringify({ type: "sync_error", status: 429, error: { code: "QUOTA_EXCEEDED" } }));
      return;
    }
    const reqId = asStr(rawObj["request_id"]) ?? asStr(rawObj["id"]);
    const res = await this.processSyncPush(this.accountId, rawObj, fallbackDeviceId, ws).catch((error: unknown) => {
      if (error instanceof TenantStateUnavailable) return { status: 503, body: { error: { code: "SYNC_UNAVAILABLE" } } };
      if (!(error instanceof TenantRateLimit)) throw error;
      return { status: 429, body: { error: { code: "RELAY_BUSY" }, retryAfter: error.seconds } };
    });
    if (!this.sockets.maySend(ws)) return;
    try {
      if (res.status < 400) {
        ws.send(
          JSON.stringify({
            type: "sync_push_ack",
            ...(reqId ? { request_id: reqId } : {}),
            ...(res.body as SyncPushResponse),
          }),
        );
      } else {
        ws.send(
          JSON.stringify({
            type: "sync_error",
            ...(reqId ? { request_id: reqId } : {}),
            status: res.status,
            ...(res.status === 429 ? { retryAfter: 300 } : {}),
            ...(res.body as Record<string, unknown>),
          }),
        );
      }
    } catch {
      // ignore send errors
    }
  }

  private agentFrame(host: HostConnection, data: unknown) {
    host.pendingMessages = host.pendingMessages.then(async () => {
      if (this.hosts.get(host.hostId) !== host) return;
      // Paired results enforce their own two-endpoint authorization.
      if (this.env.PAIRED_NOTIFICATION_ANSWERS_ENABLED === "true" && this.mailbox.accept(host, data)) return;
      if (this.env.PAIRED_SESSION_INPUT_ENABLED === "true" && this.sessionInput.accept(host, data)) return;
      if (this.browserViews.acceptWire(host, data) || this.pairedViews.acceptWire(host, data)) return;
      if (!await this.revalidateConnections(host.deviceId)) {
        this.removeHost(host.hostId, host.ws, false);
        host.ws.close(1008, "Relay frame limit reached");
        return;
      }
      if (this.sockets.maySend(host.ws)) await this.handleAgentMessage(host, data);
    }).catch(() => {
      this.removeHost(host.hostId, host.ws, false);
      host.ws.close(1011, "Authorization unavailable");
    });
    return host.pendingMessages;
  }

  private forgetClient(ws: WebSocketLike) {
    this.clients.delete(ws);
    this.clientDeviceIds.delete(ws);
    this.sockets.retire(ws);
  }

  private clientFrame(ws: WebSocketLike, data: unknown) {
    const message = (this.clientQueues.get(ws) ?? Promise.resolve()).then(async () => {
      const deviceId = this.clientDeviceIds.get(ws);
      if (!deviceId || !this.clients.has(ws)) return;
      if (!await this.revalidateConnections(deviceId)) {
        this.forgetClient(ws);
        ws.close(1008, "Relay frame limit reached");
        return;
      }
      if (!this.clients.has(ws) || !this.sockets.maySend(ws)) return;
      if (typeof data !== "string" || data.length > 1_048_576) return;
      let obj;
      try { obj = asObj(JSON.parse(data)); } catch { return; }
      if (obj?.["type"] === "ping") ws.send(JSON.stringify({ type: "pong", ts: this.nowSecs() }));
      if (obj?.["type"] === "sync_push") await this.handleWsSyncPush(ws, obj, deviceId);
    }).catch(() => {
      this.forgetClient(ws);
      ws.close(1011, "Sync message failure");
    });
    this.clientQueues.set(ws, message);
    return message;
  }

  async webSocketClose(ws: WebSocketLike, code: number, _reason: string, _wasClean: boolean): Promise<void> {
    const route = this.sockets.route(ws);
    if (route?.tag === "events") this.forgetClient(ws);
    if (route?.tag === "agent" && this.hosts.get(route.hostId)?.ws === ws) {
      this.removeHost(route.hostId, ws, false);
      if (this.clients.size) {
        await this.revalidateConnections();
        this.broadcastMergedSnapshot();
      }
    }
    if (code !== 1006) try { ws.close(); } catch { /* closing */ }
  }

  async webSocketError(ws: WebSocketLike): Promise<void> {
    await this.webSocketClose(ws, 1011, "", false);
  }

  async webSocketMessage(ws: WebSocketLike, data: string | ArrayBuffer): Promise<void> {
    const route = this.sockets.route(ws);
    if (route?.tag === "agent") {
      const host = this.hosts.get(route.hostId);
      if (host?.ws === ws) await this.agentFrame(host, data);
      return;
    }
    if (route?.tag === "events") {
      if (this.clients.has(ws)) await this.clientFrame(ws, data);
      return;
    }
    if (!this.take("requests", 1) || !this.take("readRows", 16)) { ws.close(1008, "Sync quota exceeded"); return; }
    const attachment = asObj(ws.deserializeAttachment?.());
    const accountId = asStr(attachment?.["accountId"]);
    const deviceId = asStr(attachment?.["deviceId"]);
    if (!accountId || !deviceId || (this.accountId && this.accountId !== accountId)) {
      ws.close(1008, "Invalid account attachment");
      return;
    }
    this.accountId = accountId;
    await this.revalidateConnections();
    if (!this.ctx.getWebSockets?.("sync").includes(ws)) return;
    const device = await this.resolveStore()?.getDeviceById(deviceId);
    if (device?.accountId !== accountId || !isDeviceTokenLive(device, this.nowMs()) || !await this.syncAuthorized(accountId)) {
      ws.close(1008, "Device no longer authorized");
      return;
    }
    if (typeof data !== "string" || data.length > 1_048_576) { ws.close(1009, "Oversized frame"); return; }
    let message;
    try { message = asObj(JSON.parse(data)); } catch { ws.close(1007, "Invalid JSON"); return; }
    if (message?.["type"] === "sync_push") await this.handleWsSyncPush(ws, message, deviceId);
    else if (message?.["type"] === "ping") ws.send(JSON.stringify({ type: "pong", ts: this.nowSecs() }));
  }

  private buildMergedSnapshot() {
    const accounts: Record<string, unknown>[] = [];
    const leases: Record<string, unknown>[] = [];
    for (const host of this.hosts.values()) {
      for (const acc of host.accounts) {
        accounts.push({ ...acc, host_id: host.hostId });
      }
      for (const lease of host.leases) {
        leases.push({ ...lease, host_id: host.hostId });
      }
    }
    return {
      accounts,
      leases,
      generated_at_secs: this.nowSecs(),
      metadata: {},
    };
  }

  private buildMergedTasks(): Record<string, unknown>[] {
    const tasks: Record<string, unknown>[] = [];
    for (const host of this.hosts.values()) {
      for (const task of host.tasks) {
        tasks.push(
          normalizeTaskWireRecord(task, {
            hostId: host.hostId,
            hostName: host.hostName,
          }),
        );
      }
    }
    return tasks;
  }

  private buildMergedProjects(): Record<string, unknown>[] {
    const projects: Record<string, unknown>[] = [];
    for (const host of this.hosts.values()) {
      for (const project of host.projects) {
        projects.push({
          ...project,
          host_id: host.hostId,
          host_name: host.hostName,
        });
      }
    }
    return projects;
  }

  private broadcastToClients(event: Record<string, unknown>): void {
    const encoded = JSON.stringify(event);
    for (const client of Array.from(this.clients)) {
      if (!this.sockets.maySend(client)) continue;
      try {
        client.send(encoded);
      } catch {
        this.forgetClient(client);
      }
    }
  }

  private broadcastMergedSnapshot(): void {
    if (!this.clients.size) return;
    const cold = [...this.hosts.values()].filter(h => this.sockets.needsHello(h.ws));
    if (cold.length) {
      // A later complete hello will broadcast. Never block an agent's own
      // receive queue on a response to a message we just sent it.
      for (const host of cold) this.ctx.waitUntil?.(this.sockets.refresh(host.ws));
      return;
    }
    this.broadcastToClients({
      type: "snapshot",
      ...this.buildMergedSnapshot(),
    });
  }

  private applyPoolEventToHost(host: HostConnection, event: Record<string, unknown>): void {
    const type = asStr(event["type"]);
    host.lastSeenSecs = this.nowSecs();

    if (type === "snapshot") {
      const snap = asObj(event["snapshot"]) ?? event;
      if (snap) {
        if (Array.isArray(snap["accounts"])) {
          host.accounts = asObjArray(snap["accounts"]);
        }
        if (Array.isArray(snap["leases"])) {
          host.leases = asObjArray(snap["leases"]);
        }
      }
      return;
    }

    if (type === "task_updated") {
      const task = asObj(event["task"]) ?? event;
      if (task) {
        const taskId = asStr(task["id"]) ?? asStr(task["task_id"]);
        if (taskId) {
          const idx = host.tasks.findIndex(
            (t) => (asStr(t["id"]) ?? asStr(t["task_id"])) === taskId,
          );
          if (idx >= 0) {
            host.tasks[idx] = { ...host.tasks[idx], ...task };
          } else {
            host.tasks.push(task);
          }
        }
      }
      return;
    }

    if (type === "account_updated") {
      const account = asObj(event["account"]) ?? event;
      const accountId = asStr(account["id"]);
      if (accountId) {
        const index = host.accounts.findIndex((item) => item["id"] === accountId);
        if (index < 0) host.accounts.push(account); else host.accounts[index] = account;
      }
      return;
    }
    if (type === "usage_observed") {
      const accountId = asStr(event["account_id"]);
      const account = host.accounts.find((item) => item["id"] === accountId);
      if (account) account["usage"] = event["usage"];
      return;
    }
    if (type === "lease_acquired") {
      const lease = asObj(event["lease"]) ?? event;
      host.leases = host.leases.filter((item) => item["token"] !== lease["token"]);
      host.leases.push(lease);
      return;
    }
    if (type === "lease_released") {
      host.leases = host.leases.filter((item) => item["token"] !== event["token"]);
      return;
    }

    if (type === "task_removed") {
      const taskId = asStr(event["task_id"]) ?? asStr(event["id"]);
      if (taskId) {
        host.tasks = host.tasks.filter(
          (t) => (asStr(t["id"]) ?? asStr(t["task_id"])) !== taskId,
        );
      }
    }
  }

  private async maybeDispatchApnsPush(
    host: HostConnection,
    event: Record<string, unknown>,
  ): Promise<void> {
    const apnsConfig = this.resolveApnsConfig();
    const store = this.resolveStore();
    if (!apnsConfig || !store || !this.accountId) {
      return;
    }

    const built = buildPushForPoolEvent(event, host.hostId, host.hostName);
    if (!built) {
      return;
    }
    // Push alerts are a Vapor Pro feature.
    if (!(await this.syncAuthorized(this.accountId))) {
      return;
    }

    const nowMs = this.nowMs();
    const cooldownMs = this.env.__pushCooldownMs ?? DEFAULT_PUSH_COOLDOWN_MS;
    if (!await this.pushCooldowns.take(built.dedupeKey, nowMs, cooldownMs)) return;

    const devices = (await store.listPushDevicesByAccount(this.accountId)).filter((device) => isDeviceTokenLive(device, nowMs));
    if (devices.length === 0) {
      return;
    }

    const nowSecs = Math.floor(nowMs / 1000);
    await Promise.allSettled(
      devices.map(async (device) => {
        if (!device.apnsToken) return;
        const result = await sendApnsPush(
          apnsConfig,
          {
            apnsToken: device.apnsToken,
            environment: device.apnsEnvironment,
          },
          built.notification,
          {
            fetchImpl: this.env.__fetchImpl,
            nowSecs,
            cacheHolder: this.apnsJwtCache,
          },
        );
        if (result.invalidToken && this.accountId) {
          await store.clearDevicePushTokenIfMatch(device.id, device.apnsToken, device.apnsEnvironment);
        }
      }),
    );
  }

  private async handleAgentMessage(host: HostConnection, rawData: unknown): Promise<void> {
    if (typeof rawData !== "string" || rawData.length > 1_048_576) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      return;
    }
    const rawParsedObj = asObj(parsed);
    if (rawParsedObj && asStr(rawParsedObj["type"]) === "sync_push") {
      if (this.hosts.get(host.hostId) !== host) return;
      host.lastSeenSecs = this.nowSecs();
      await this.handleWsSyncPush(host.ws, rawParsedObj, host.deviceId || host.hostId);
      return;
    }

    const msg = asObj(redactRelayValue(parsed));
    if (!msg) return;

    if (this.hosts.get(host.hostId) !== host) return;
    const type = asStr(msg["type"]);
    host.lastSeenSecs = this.nowSecs();

    if (type === "ping") {
      try {
        host.ws.send(JSON.stringify({ type: "pong", ts: this.nowSecs() }));
      } catch {
        // ignore send errors
      }
      return;
    }

    if (type === "host_hello") {
      // Only refresh-capable hosts promise a complete hello. A partial event
      // or a different host identity cannot satisfy a cold snapshot read.
      if (this.sockets.route(host.ws)?.tag === "agent" &&
          ((msg["hostId"] ?? msg["host_id"]) !== host.hostId ||
            !["accounts", "leases", "tasks", "projects"].every(key => Array.isArray(msg[key])))) return;
      const features = msg["sessionViewFeatures"];
      host.sessionViewFeatures = Array.isArray(features)
        ? [pairedSessionRead, pairedSessionSubscriptions, browserViewFeature, notificationFeature, decisionFeature, inputFeature].filter(feature => features.includes(feature)) : [];
      const name = asStr(msg["host_name"]) ?? asStr(msg["hostName"]);
      if (name) host.hostName = name;
      host.version = typeof msg["version"] === "string" ? msg["version"] : "unknown";

      const snapshot = asObj(msg["snapshot"]);
      if (Array.isArray(msg["accounts"])) {
        host.accounts = asObjArray(msg["accounts"]);
      } else if (snapshot && Array.isArray(snapshot["accounts"])) {
        host.accounts = asObjArray(snapshot["accounts"]);
      }

      if (Array.isArray(msg["leases"])) {
        host.leases = asObjArray(msg["leases"]);
      } else if (snapshot && Array.isArray(snapshot["leases"])) {
        host.leases = asObjArray(snapshot["leases"]);
      }

      if (Array.isArray(msg["tasks"])) {
        host.tasks = asObjArray(msg["tasks"]);
      }
      if (Array.isArray(msg["projects"])) {
        host.projects = asObjArray(msg["projects"]);
      }

      this.sockets.receivedHello(host.ws);
      this.broadcastMergedSnapshot();
      return;
    }

    if (type === "pool_event") {
      this.pairedViews.wake(host);
      const event = asObj(msg["event"]) ?? msg;
      this.applyPoolEventToHost(host, event);

      if (asStr(event["type"]) === "snapshot") {
        this.broadcastMergedSnapshot();
      } else {
        this.broadcastToClients({
          ...event,
          host_id: host.hostId,
          host_name: host.hostName,
        });
      }

      if (["task_updated", "task_removed", "account_updated", "usage_observed", "lease_acquired", "lease_released"].includes(asStr(event["type"]) ?? "")) {
        this.broadcastMergedSnapshot();
      }
      // A slow APNs connection must never hold up a daemon's RPC responses.
      const push = this.maybeDispatchApnsPush(host, event).catch(() => undefined);
      this.ctx.waitUntil?.(push);
      return;
    }

    if (type === "rpc_response") {
      const reqId = asStr(msg["request_id"]) ?? asStr(msg["id"]);
      if (!reqId) return;
      const pending = this.pendingRpcs.get(reqId);
      if (!pending || pending.hostId !== host.hostId || pending.socket !== host.ws) return;
      this.pendingRpcs.delete(reqId);
      clearTimeout(pending.timer);

      if (pending.exactNumbers && !exactWireIntegers(rawData)) {
        pending.resolve({status:502,body:{error:{code:"INEXACT_MISSION_NUMBER",message:"Read this value directly on the execution host."}}});
        return;
      }
      const rawStatus = msg["status"];
      if (rawStatus !== undefined && (typeof rawStatus !== "number" || !Number.isInteger(rawStatus) || rawStatus < 200 || rawStatus > 599)) {
        pending.resolve({ status: 502, body: { ok: false, error: { code: "INVALID_HOST_RESPONSE" } } });
        return;
      }
      const status = typeof rawStatus === "number" ? rawStatus : msg["ok"] === false ? 500 : 200;
      const body = msg["body"] !== undefined ? msg["body"] : msg["result"] ?? { ok: status < 400 };
      if (pending.fuelPool && status === 200) {
        const publicBody = asObj(body);
        const original = asObj(rawParsedObj?.["body"] ?? rawParsedObj?.["result"]);
        const weights = asObj(original?.["weights"]);
        if (!publicBody || !weights || Object.keys(weights).length > 128 ||
            Object.entries(weights).some(([id, n]) => !/^[A-Za-z0-9_-]{1,128}$/.test(id) || typeof n !== "number" || !Number.isSafeInteger(n) || n < 1 || n > 4294967295)) {
          pending.resolve({status:502,body:{error:{code:"INVALID_FUEL_POOL"}}});
          return;
        }
        // Inside this map every key is a Mission ID and every value is a weight.
        pending.resolve({status,body:{...publicBody,weights}});
        return;
      }
      pending.resolve({ status, body });
    }
  }

  private removeHost(hostId: string, ws: WebSocketLike, broadcast = true): void {
    const existing = this.hosts.get(hostId);
    if (!existing || existing.ws !== ws) return;
    this.sockets.retire(ws);
    this.pairedViews.disconnected(existing);
    this.browserViews.disconnected(existing);
    this.mailbox.disconnect(existing);
    this.sessionInput.disconnect(existing);
    this.hosts.delete(hostId);

    for (const [reqId, pending] of Array.from(this.pendingRpcs.entries())) {
      if (pending.socket === ws) {
        this.pendingRpcs.delete(reqId);
        clearTimeout(pending.timer);
        pending.reject(new Error(`Host ${hostId} disconnected before completing RPC.`));
      }
    }

    if (broadcast) this.broadcastMergedSnapshot();
  }

  private selectTargetHost(opts: {
    readonly explicitHostId?: string | null;
    readonly taskId?: string | null;
    readonly projectIdOrPath?: string | null;
    readonly accountId?: string | null;
  }): HostConnection | null {
    if (opts.explicitHostId) {
      return this.hosts.get(opts.explicitHostId) ?? null;
    }

    const matches = Array.from(this.hosts.values()).filter((host) => {
      if (opts.taskId) return host.tasks.some((task) => (asStr(task["id"]) ?? asStr(task["task_id"])) === opts.taskId);
      if (opts.projectIdOrPath) return host.projects.some((project) => [project["id"], project["path"], project["name"]].includes(opts.projectIdOrPath));
      if (opts.accountId) return host.accounts.some((account) => (asStr(account["id"]) ?? asStr(account["account_id"])) === opts.accountId);
      return false;
    });
    if (matches.length === 1) return matches[0]!;
    if (matches.length > 1) return null; // Local IDs and project names are not globally unique.

    if (opts.taskId || opts.projectIdOrPath || opts.accountId) return null;

    // Fallback only for untargeted requests. A real host comes before the demo Mac.
    const hosts = Array.from(this.hosts.values());
    return hosts.find((host) => !this.isDemoHost(host)) ?? hosts[0] ?? null;
  }

  // spec[ref library.capture.prompt-links+2]
  // An app can identify a prompt it sent from the composer. The receiving
  // host owns the opt-in and captures links only after accepting the launch.
  private async dispatchPersonPrompt(deviceId: string, host: string, path: "/v1/dispatch" | "/v2/dispatch", body: unknown) {
    const account = this.accountId;
    const sender = await this.resolveStore()?.getDeviceById(deviceId);
    if (!account || !sender || sender.accountId !== account || !isDeviceTokenLive(sender, this.nowMs())
        || (sender.kind !== "ios" && sender.kind !== "mac")) {
      return jsonResponse({ error: "Select a paired device." }, 403);
    }
    return this.dispatchToAuthorizedHost(account, host, "POST", path + "?prompt_author=person", body);
  }

  private async dispatchToAuthorizedHost(
    accountId: string, hostId: string, method: string, path: string, body: unknown,
    inferredHarness?: string,
  ): Promise<Response> {
    if (path.startsWith("/v1/fuel-pools/") && !await this.freshSnapshots(hostId)) return this.snapshotRetry();
    const host = this.hosts.get(hostId);
    if (!host) return jsonResponse({ error: "Selected host is offline" }, 503);
    const [device, active] = await Promise.all([
      this.resolveStore()?.getDeviceById(host.deviceId), this.syncAuthorized(accountId),
    ]);
    if (!active) return jsonResponse({ error: { code: "SUBSCRIPTION_REQUIRED" } }, 402);
    // A second Mac can advertise the same local ID while authorization is pending.
    if (this.hosts.get(hostId) !== host) return jsonResponse({ error: "Selected host is offline" }, 503);
    if (inferredHarness !== undefined && this.selectTargetHost({ accountId: inferredHarness }) !== host) {
      return jsonResponse({ error: "Select the Mac that owns this harness" }, 503);
    }
    if (this.isDemoHost(host)) {
      if (path === "/v2/dispatch" || path === "/v2/meta" || path.endsWith("?prompt_author=person")) {
        return jsonResponse({ error: "Select a paired host for model selection." }, 503);
      }
      if (path.startsWith("/v1/forum/posts/")) return jsonResponse({ error: "A paired Forum host is required" }, 503);
      return this.dispatchRpcToHost(host, method, path, body);
    }
    if (!device || device.accountId !== accountId || device.hostId !== hostId || !isDeviceTokenLive(device, this.nowMs())) {
      return jsonResponse({ error: "Selected host is offline" }, 503);
    }
    if (path.startsWith("/v1/fuel-pools/") && !supportsCompletePoolWeights(host.version)) {
      return jsonResponse({ error: {
        code: "HOST_UPDATE_REQUIRED",
        message: "Remote fuel pools require a stable Vapor host 0.7.2 or later. Update the selected host or run vapor mission pool and vapor mission share directly on it.",
      } }, 409);
    }
    return this.dispatchRpcToHost(host, method, path, body);
  }

  private async dispatchRpcToHost(
    host: HostConnection,
    method: string,
    path: string,
    body: unknown,
  ): Promise<Response> {
    const route = this.sockets.route(host.ws);
    if ((route && !await this.authorizeUpgrade(route)) || this.hosts.get(host.hostId) !== host ||
        !this.sockets.maySend(host.ws)) return jsonResponse({ error: "Selected host is offline" }, 503);
    const requestId = `rpc_${crypto.randomUUID().replaceAll("-", "")}`;
    const probesModels = method === "POST" && (path === "/v1/routing/preview" || path === "/v2/dispatch"
      || path === "/v2/dispatch?prompt_author=person");
    const routeTimeoutMs = probesModels
      ? MODEL_DISCOVERY_RPC_TIMEOUT_MS
      : DEFAULT_RPC_TIMEOUT_MS;
    const timeoutMs = this.env.__rpcTimeoutMs ?? routeTimeoutMs;

    const promise = new Promise<{ status: number; body: unknown }>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRpcs.delete(requestId);
        reject(new Error(`RPC ${method} ${path} timed out after ${timeoutMs}ms.`));
      }, timeoutMs);

      this.pendingRpcs.set(requestId, {
        socket: host.ws,
        fuelPool: path.startsWith("/v1/fuel-pools/"),
        exactNumbers: /^\/v1\/(?:missions|fuel-pools)(?:[/?]|$)/.test(path),
        hostId: host.hostId,
        resolve,
        reject,
        timer,
      });
    });

    try {
      host.ws.send(
        JSON.stringify({
          type: "rpc_request",
          request_id: requestId,
          method,
          path,
          body,
        }),
      );
    } catch (err) {
      const pending = this.pendingRpcs.get(requestId);
      if (pending) {
        this.pendingRpcs.delete(requestId);
        clearTimeout(pending.timer);
      }
      return jsonResponse(
        {
          ok: false,
          error: {
            code: "HOST_UNREACHABLE",
            message: err instanceof Error ? err.message : "Failed to send RPC to host.",
          },
        },
        502,
      );
    }

    try {
      const result = await promise;
      return jsonResponse(result.body, result.status);
    } catch (err) {
      return jsonResponse(
        {
          ok: false,
          error: {
            code: "RPC_TIMEOUT",
            message: err instanceof Error ? err.message : "Host RPC failed.",
          },
        },
        504,
      );
    }
  }

  private async revalidateConnections(sourceDevice?: string, upgrade = false): Promise<boolean> {
    const store = this.resolveStore();
    if (!this.accountId || !store) return true;
    const syncSockets = this.ctx.getWebSockets?.("sync") ?? [];
    const clients = [...this.clients];
    const hosts = [...this.hosts.values()];
    const account = this.accountId;
    const attached = new Set<string>();
    this.pairedViews.addDevices(attached);
    this.browserViews.addDevices(attached);
    for (const client of clients) attached.add(this.clientDeviceIds.get(client) ?? "");
    for (const host of hosts) if (!this.isDemoHost(host)) attached.add(host.deviceId);
    for (const ws of syncSockets) attached.add(asStr(asObj(ws.deserializeAttachment?.())?.["deviceId"]) ?? "");
    if (sourceDevice && !this.frames.take(sourceDevice, attached.size + (upgrade ? 4 : 2), this.nowMs())) return false;
    if (!attached.size) return true;
    const subscription = await store.getSubscriptionByAccountId(this.accountId);
    const nowMs = this.nowMs();
    const active = !this.accountDeleted && (isEntitled(subscription, nowMs) || await this.isAppReviewAccount(this.accountId));
    const devices = active ? await Promise.all([...attached].map(id => store.getDeviceById(id))) : [];
    const live = devices.flatMap(device => device && device.accountId === this.accountId && isDeviceTokenLive(device, nowMs) ? [device] : []);
    const byId = new Map(live.map(device => [device.id, device]));
    const deviceIds = new Set(byId.keys());
    this.pairedViews.revalidate(deviceIds, active);
    this.browserViews.revalidate(deviceIds, active, attached);
    // An open socket is authenticated use: keep its token's idle clock fresh (at most hourly).
    await Promise.all(live.filter(device => shouldRefreshLastSeen(device, nowMs)).map(device => store.touchDeviceLastSeen(device.id, nowMs)));
    for (const ws of syncSockets) {
      const attachment = asObj(ws.deserializeAttachment?.());
      if (!active || attachment?.["accountId"] !== this.accountId || !deviceIds.has(String(attachment["deviceId"]))) {
        ws.close(1008, "Device or subscription no longer authorized");
      }
    }
    // Prune receivers first. A simultaneous host revocation must not leak a
    // final snapshot, and a socket attached during the reads has its own check.
    for (const client of clients) {
      if (!this.clients.has(client)) continue;
      const device = byId.get(this.clientDeviceIds.get(client) ?? "");
      const route = this.sockets.route(client);
      if (!active || !device || (route && routeVerdict(route, account, device, active) !== "deliver")) {
        this.forgetClient(client);
        client.close(1008, "Device or subscription no longer authorized");
      } else this.sockets.authorize(client);
    }
    let lostHost = false;
    for (const host of hosts) {
      if (this.isDemoHost(host) || this.hosts.get(host.hostId) !== host) continue;
      const device = byId.get(host.deviceId);
      const route = this.sockets.route(host.ws);
      if (!active || !device || (route?.tag === "agent" &&
          routeVerdict(route, account, device, active, host.generation) !== "deliver")) {
        this.removeHost(host.hostId, host.ws, false);
        host.ws.close(1008, "Device or subscription no longer authorized");
        lostHost = true;
      } else this.sockets.authorize(host.ws);
    }
    if (lostHost) this.broadcastMergedSnapshot();
    return true;
  }

  /** Keep email delivery ordered with billing and deletion without making
   * Stripe wait for the email provider. Checkout can itself reconcile a plan. */
  private afterBilling(operation: Promise<Response>): Promise<Response> {
    const accountId = this.accountId;
    const mail = operation.then(async (response) => {
      if (response.ok && accountId && !this.accountDeleted && enterpriseReady(this.env)) {
        await updateEnterpriseCall(this.env, accountId, null, this.nowMs());
      }
    }, () => undefined).catch(() => {
      console.warn(JSON.stringify({ event: "enterprise_call_check_failed" }));
    });
    this.reconciliationQueue = mail;
    this.ctx.waitUntil?.(mail);
    return operation;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const syncRoute = url.pathname.startsWith("/api/relay/v1/sync/") || url.pathname.startsWith("/api/relay/v1/blobs/");
    if (!syncRoute) return this.handleRequest(request, url, false);
    if (this.accountDeleted) return jsonResponse({ ok: false, error: { code: "ACCOUNT_DELETED" } }, 410);
    try {
      const response = await this.handleRequest(request, url, true);
      if (response.status === 429) response.headers.set("retry-after", "300");
      return response;
    } catch (error) {
      if (error instanceof TenantStateUnavailable) return jsonResponse({ ok: false, error: { code: "SYNC_UNAVAILABLE" } }, 503);
      if (!(error instanceof TenantRateLimit)) throw error;
      const busy = jsonResponse({ ok: false, error: { code: "RELAY_BUSY" } }, 429);
      busy.headers.set("retry-after", String(error.seconds));
      return busy;
    }
  }

  private async handleRequest(request: Request, url: URL, syncRoute: boolean): Promise<Response> {
    const { pathname } = url;
    const method = request.method.toUpperCase();

    // Only the separate pilot serves these routes. Keep encrypted uploads
    // out of the default relay's JSON and host dispatch paths.
    if (pathname.startsWith("/api/relay/v2/sealed/")) {
      return jsonResponse({ ok: false, error: { code: "NOT_FOUND", message: "Unknown relay endpoint." } }, 404);
    }

    const headerAccountId = request.headers.get("x-vapor-account-id")?.trim();
    if (headerAccountId && this.accountId && this.accountId !== headerAccountId) {
      return jsonResponse({ error: { code: "ACCOUNT_MISMATCH" } }, 403);
    }
    if (headerAccountId) this.accountId = headerAccountId;
    if (syncRoute && (!this.take("requests", 1) || !this.take("readRows", 16)
        || (pathname.startsWith("/api/relay/v1/blobs/") && !this.take("blobRequests", 1)))) {
      return jsonResponse({ ok: false, error: { code: "QUOTA_EXCEEDED" } }, 429);
    }
    // Device lookup at the Worker authenticates each HTTP request. Revalidate attached
    // sockets immediately before a broadcast or when a device/subscription is revoked.
    const inputPrefix = "/api/relay/v2/paired-session-input/";
    const sessionInput = pathname.startsWith(inputPrefix);
    const mailboxPrefix = sessionInput ? inputPrefix : "/api/relay/v2/paired-notifications/";
    if (pathname.startsWith(mailboxPrefix)) {
      const denied = (status: number) => pairedResponse({ kind: "unavailable" }, status);
      const enabled = sessionInput ? this.env.PAIRED_SESSION_INPUT_ENABLED : this.env.PAIRED_NOTIFICATION_ANSWERS_ENABLED;
      if (enabled !== "true") return denied(404);
      const mailbox = sessionInput ? this.sessionInput : this.mailbox;
      const caller = request.headers.get("x-vapor-device-id");
      if (!headerAccountId || !caller || this.accountDeleted || request.headers.has("origin"))
        return denied(403);
      const operation = pathname.slice(mailboxPrefix.length);
      if (operation === "recipient") {
        const decision = !sessionInput && url.searchParams.get("decisions") === "once";
        if (method !== "GET" || url.searchParams.size !== (decision ? 3 : 2)) return denied(400);
        if (decision && this.env.PAIRED_SESSION_DECISIONS_ENABLED !== "true") return denied(404);
        return mailbox.recipient(
          headerAccountId,
          caller,
          url.searchParams.get("host_id") ?? "",
          url.searchParams.get("device_id") ?? "",
          decision ? decisionFeature : undefined,
        );
      }
      if (operation !== "claim" && !mailbox.handles(operation))
        return denied(404);
      if (
        method !== "POST" ||
        url.search ||
        request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json"
      )
        return denied(400);
      const bytes = await readLimitedBody(request, operation === "answer" ? 28 * 1024 : 4096);
      if (!bytes) return denied(413);
      let body: unknown;
      try {
        body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      } catch {
        return denied(400);
      }
      return operation === "claim"
        ? mailbox.claim(headerAccountId, caller, body)
        : mailbox.request(headerAccountId, caller, operation, body, request.signal);
    }
    const browserView = pathname === "/api/relay/v2/browser-view";
    if (browserView || pathname === "/api/relay/v2/queries/read" || pathname === "/api/relay/v2/subscriptions"
        || pathname === "/api/relay/v2/session-views/recipient") {
      const denied = (status: number) => pairedResponse({ kind: "unavailable" }, status);
      const device = request.headers.get("x-vapor-device-id");
      if (!headerAccountId || !device || this.accountDeleted || request.headers.has("origin")) return denied(403);
      if (pathname.endsWith("/subscriptions")) {
        if (method !== "GET") return denied(405);
        if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return denied(426);
        const target = url.searchParams.get("host_id");
        if (url.searchParams.size !== 1 || !target || new TextEncoder().encode(target).byteLength > 256
            || /\p{Cc}/u.test(target)) return denied(400);
        if (!await this.freshSnapshots(target)) return denied(503);
        return this.pairedViews.upgrade(headerAccountId, device, target,
          this.env.__createWebSocketPair ?? defaultCreateWebSocketPair,
          this.env.__createUpgradeResponse ?? defaultCreateUpgradeResponse);
      }
      if (pathname.endsWith("/recipient")) {
        if (method !== "GET") return denied(405);
        const target = url.searchParams.get("device_id");
        if (url.searchParams.size !== 1 || !target || !/^[A-Za-z0-9_-]{1,128}$/.test(target)) return denied(400);
        return this.pairedViews.recipient(headerAccountId, device, target);
      }
      if (method !== "POST") return denied(405);
      const mediaType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
      if (url.search || mediaType !== "application/json") return denied(400);
      const bytes = await readLimitedBody(request, browserView ? maxBrowserRequest : 4096);
      if (!bytes) return denied(413);
      let query: unknown;
      try {
        query = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      } catch {
        return denied(400);
      }
      if (browserView) {
        if (!browserViewRequest(query)) return denied(400);
        if (!await this.freshSnapshots(query.host_id)) return denied(503);
        return this.browserViews.exchange(headerAccountId, device, query, request.signal);
      }
      if (!sessionViewRead(query)) return denied(400);
      if (!await this.freshSnapshots(query.host_id)) return denied(503);
      return this.pairedViews.read(headerAccountId, device, query, request.signal);
    }
    const liveUpgrade = pathname === "/api/relay/agent/ws" || pathname === "/api/relay/v1/events";
    if (!syncRoute && !await this.revalidateConnections(liveUpgrade ? request.headers.get("x-vapor-device-id") ?? "" : undefined, liveUpgrade)) {
      return jsonResponse({ ok: false, error: { code: "RELAY_FRAME_LIMIT" } }, 429);
    }
    if (pathname.startsWith("/api/relay/") && !syncRoute) await this.ensureDemoHost();
    if (pathname === "/internal/revalidate" && method === "POST") return jsonResponse({ ok: true });
    if (pathname === "/internal/enterprise" && method === "POST") {
      const action = parseEnterpriseAction(await request.json() as Record<string, unknown> | null);
      if (!headerAccountId || !action) return jsonResponse({ state: "unavailable" }, 400);
      const operation = this.reconciliationQueue.then(async () => {
        if (this.accountDeleted || await this.isAppReviewAccount(headerAccountId)) {
          return jsonResponse({ state: "unavailable" }, 403);
        }
        return jsonResponse(await updateEnterpriseCall(this.env, headerAccountId, action, this.nowMs()));
      });
      this.reconciliationQueue = operation.catch(() => undefined);
      return operation;
    }
    if (pathname === "/internal/checkout" && method === "POST") {
      const requestedOrigin = request.headers.get("x-vapor-app-origin")?.trim().replace(/\/+$/, "");
      const body = await request.json() as { email: string; plan: BillingPlanId | null; priceId: string | null };
      const operation = this.reconciliationQueue.then(async () => {
        const store = this.resolveStore();
        const priceIds = this.priceIds();
        if (!store || !this.accountId || !this.env.STRIPE_SECRET_KEY || !priceIds || !this.env.APP_ORIGIN) throw new Error("Checkout unavailable.");
        // Deletion may have finished while this request waited in the queue.
        if (this.accountDeleted || !(await store.accountExists(this.accountId))) {
          return jsonResponse({ ok: false, error: { code: "ACCOUNT_DELETED", message: "This account was deleted." } }, 410);
        }
        // spec[impl vapor-pro.price.from-billing]
        // A deploy can change the configured price after the Worker checked the quote.
        const plan = body.plan;
        if (plan !== null && ((plan !== "monthly" && plan !== "annual") || !priceIds[plan] || priceIds[plan] !== body.priceId)) {
          return jsonResponse({ ok: false, error: { code: "PRICE_CHANGED" } }, 409);
        }
        const appOrigin = requestedOrigin === "https://vaportown.co" ? requestedOrigin : this.env.APP_ORIGIN.replace(/\/+$/, "");
        return getOrCreateCheckout({ secretKey: this.env.STRIPE_SECRET_KEY, priceIds, plan, accountId: this.accountId, email: body.email,
          store, appOrigin, nowMs: this.nowMs(),
          ...(this.env.__fetchImpl ? { fetchImpl: this.env.__fetchImpl } : {}),
        });
      });
      return this.afterBilling(operation);
    }
    if (pathname === "/internal/reconcile" && method === "POST") {
      const event = await request.json() as StripeWebhookEvent;
      const operation = this.reconciliationQueue.then(async () => {
        const store = this.resolveStore();
        const priceIds = this.priceIds();
        if (!store || !this.env.STRIPE_SECRET_KEY || !priceIds) throw new Error("Billing reconciliation unavailable.");
        const result = await handleStripeWebhookEvent(event, store, this.nowMs(), {
          secretKey: this.env.STRIPE_SECRET_KEY, priceIds,
          ...(this.accountId ? { expectedAccountId: this.accountId } : {}),
          ...(this.env.__fetchImpl ? { fetchImpl: this.env.__fetchImpl } : {}),
        });
        if (result.subscription && result.subscription.accountId !== this.accountId) throw new Error("Reconciliation account mismatch.");
        this.emitBillingTransitions(result.previous, result.subscription);
        await this.revalidateConnections();
        return jsonResponse({ ok: true, received: true, handled: result.handled });
      });
      return this.afterBilling(operation);
    }


    if (pathname === "/internal/delete-account" && method === "POST") {
      const body = await request.json() as { email?: string };
      const accountId = this.accountId;
      const email = typeof body.email === "string" ? body.email : "";
      if (!accountId || !email) return jsonResponse({ ok: false, error: { code: "INVALID_REQUEST" } }, 400);
      // Serialized behind billing work and sync writes, so nothing re-creates data mid-deletion.
      const operation = this.reconciliationQueue.then(() => this.enqueueSync(async () => {
        const store = this.resolveStore();
        if (!store || !this.env.DB) throw new Error("Account deletion unavailable.");
        const db = this.env.DB;
        const result = await runAccountDeletion({
          cancelBilling: async () => {
            const sub = await store.getSubscriptionByAccountId(accountId);
            const attempt = await store.getCheckoutAttempt(accountId);
            const priceIds = this.priceIds();
            let completed: string | null = null;
            if (sub?.stripeCustomerId || attempt?.sessionId) {
              const secretKey = this.env.STRIPE_SECRET_KEY?.trim();
              if (!secretKey || !priceIds) throw new Error("Billing is not configured, so the subscription cannot be canceled.");
              // Mark the customer first: a subscription that still starts after this
              // (a checkout completing right now) is canceled by the webhook only
              // because this mark proves the account was deleted.
              if (sub?.stripeCustomerId) {
                const marked = await markStripeCustomerDeleted({ secretKey, customerId: sub.stripeCustomerId, nowMs: this.nowMs(), fetchImpl: this.env.__fetchImpl });
                if (!marked.ok) throw new Error(`Stripe customer could not be marked (${marked.error.status}).`);
              }
              // Close an open Checkout first, so it cannot start a subscription after
              // the cancellation below. A completed one is canceled with the rest.
              if (attempt?.sessionId) {
                const closed = await expireCheckoutSession({ secretKey, sessionId: attempt.sessionId, fetchImpl: this.env.__fetchImpl });
                if (!closed.ok) throw new Error(`Stripe checkout could not be closed (${closed.error.status}).`);
                completed = closed.subscriptionId;
                if (completed && !sub?.stripeCustomerId) throw new Error("Unconfirmed subscription.");
              }
            }
            if (sub?.stripeCustomerId) {
              const secretKey = this.env.STRIPE_SECRET_KEY!.trim();
              const canceled = await cancelAllStripeSubscriptions({ secretKey, customerId: sub.stripeCustomerId,
                linkedIds: [sub.stripeSubscriptionId, completed], priceIds: priceIds!, fetchImpl: this.env.__fetchImpl });
              if (!canceled.ok) throw new Error(`Stripe cancellation failed (${canceled.error.status}).`);
            }
            if (sub) await store.upsertSubscription({ accountId, plan: "free", status: sub.stripeSubscriptionId ? "canceled" : sub.status, cancelAtPeriodEnd: false, updatedAtMs: this.nowMs() });
          },
          revokeDevices: async () => { await store.revokeAllDevices(accountId, this.nowMs()); },
          closeSockets: async () => { this.closeAllSockets("Account deleted"); },
          deleteSyncData: async () => {
            // From here on, no queued or new sync operation may write or provision.
            this.accountDeleted = true;
            this.maintenance.forget();
            const provisioner = this.resolveProvisioner();
            // A database that was created but never reached the directory is found by
            // name. That lookup is best effort: most accounts never provisioned one, so
            // a Cloudflare listing error is logged instead of blocking their deletion.
            let databaseId = await createTenantDirectory(db).lookup(accountId);
            // spec[impl identity.delete.effects]
            const route = databaseId ? parseTarget(databaseId) : null;
            const local = localRoute(this.nativeStorage());
            if (local && (local.accountId !== accountId || (databaseId && local.databaseId !== (route?.databaseId ?? databaseId)))) {
              throw new TenantStateUnavailable();
            }
            databaseId = route?.databaseId ?? local?.databaseId ?? databaseId;
            if (route || local) {
              if (!databaseId || !this.ctx.storage?.deleteAll || !provisioner.findDatabaseId) throw new TenantStateUnavailable();
              const owned = await provisioner.findDatabaseId(accountId);
              if (owned === null) {
                if (await provisioner.confirmDatabaseAbsent?.(accountId, databaseId) !== true) throw new TenantStateUnavailable();
                databaseId = null;
              } else if (owned !== databaseId) throw new TenantStateUnavailable();
            }
            if (!route && !local && !databaseId && provisioner.findDatabaseId) {
              try {
                databaseId = await provisioner.findDatabaseId(accountId);
              } catch (error) {
                console.warn(JSON.stringify({ event: "account_delete_db_lookup_failed", reason: error instanceof Error ? error.message : "failed" }));
              }
            }
            const blobs = this.env.__blobStore ?? (this.env.USER_BLOBS ? createR2UserBlobAdapter(this.env.USER_BLOBS) : null);
            if (blobs?.deleteAllForAccount) await blobs.deleteAllForAccount(accountId);
            else if (databaseId || local || route) throw new Error("Blob storage is unavailable, so synced files cannot be deleted.");
            if (databaseId) {
              if (!provisioner.deprovision) throw new Error("Tenant database deletion is unavailable.");
              await provisioner.deprovision(accountId, databaseId);
            }
            this.tenantStore = null;
            if (route || local) {
              await this.ctx.storage!.deleteAlarm?.();
              await this.ctx.storage!.deleteAll!();
            }
          },
          deleteAccountRows: () => createD1AuthStore(db).deleteUserCascade(accountId, email),
        });
        if (!result.ok) {
          // The account still exists, so the deletion mark is not needed until a
          // retry sets it again. Clearing it is best effort: a stale mark only
          // matters once the row is gone, and a retry overwrites it.
          if (await store.accountExists(accountId)) {
            const customerId = (await store.getSubscriptionByAccountId(accountId))?.stripeCustomerId;
            const secretKey = this.env.STRIPE_SECRET_KEY?.trim();
            if (customerId && secretKey) {
              const cleared = await clearStripeCustomerDeletedMark({ secretKey, customerId, fetchImpl: this.env.__fetchImpl }).catch(() => null);
              if (!cleared?.ok) console.warn(JSON.stringify({ event: "account_delete_mark_not_cleared", step: result.failedStep }));
            }
          }
          return jsonResponse({ ok: false, error: { code: "ACCOUNT_DELETION_INCOMPLETE", step: result.failedStep, message: accountDeletionFailureMessage(result.failedStep) } }, 503);
        }
        return jsonResponse({ ok: true, accountRowDeleted: result.accountRowDeleted });
      }));
      this.reconciliationQueue = operation.catch(() => undefined);
      return operation;
    }

    const deviceId = request.headers.get("x-vapor-device-id") ?? "";
    const createPair = this.env.__createWebSocketPair ?? defaultCreateWebSocketPair;
    const createUpgrade =
      this.env.__createUpgradeResponse ?? defaultCreateUpgradeResponse;

    // 1. Agent WebSocket: /api/relay/agent/ws?hostId=...&hostName=...
    if (pathname === "/api/relay/agent/ws" && method === "GET") {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
        return jsonResponse(
          { ok: false, error: { code: "UPGRADE_REQUIRED", message: "Expected WebSocket upgrade." } },
          426,
        );
      }

      const hostId = agentHostId(url.searchParams, request.headers.get("x-vapor-host-id"));
      if (!hostId) {
        return jsonResponse({ ok: false, error: { code: "HOST_IDENTITY_MISMATCH", message: "This device is not authorized for that host." } }, 403);
      }
      const hostName =
        url.searchParams.get("hostName")?.trim() ||
        url.searchParams.get("host_name")?.trim() ||
        hostId;

      const pair = createPair();
      const client = pair[0];
      const server = pair[1];
      const now = this.nowSecs();
      const refresh = url.searchParams.getAll("snapshotRefresh");
      const hibernating = refresh.length === 1 && refresh[0] === "1" && this.sockets.supports(server);
      if (hibernating) {
        const route = relayRoute({ tag: "agent", accountId: this.accountId, deviceId, hostId,
          generation: this.sockets.nextGeneration(), connectedAtSecs: now });
        if (!route || route.tag !== "agent" || !await this.authorizeUpgrade(route)) {
          return jsonResponse({ error: { code: "HOST_IDENTITY_MISMATCH" } }, 403);
        }
        const previous = this.hosts.get(hostId);
        const saved = previous && this.sockets.route(previous.ws);
        if (saved?.tag === "agent" && saved.generation >= route.generation) return this.snapshotRetry();
        this.sockets.accept(server, route);
      } else server.accept?.();
      const host = this.attachHost(server, deviceId, hostId, hostName, now);
      if (!hibernating) {
        server.addEventListener("message", event => {
          const pending = this.agentFrame(host, event.data);
          this.ctx.waitUntil?.(pending);
        });
        server.addEventListener("close", () => this.removeHost(hostId, server));
        server.addEventListener("error", () => this.removeHost(hostId, server));
      }
      return createUpgrade(client);
    }

    // 2. Client WebSocket: /api/relay/v1/events
    if (pathname === "/api/relay/v1/events" && method === "GET") {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
        return jsonResponse(
          { ok: false, error: { code: "UPGRADE_REQUIRED", message: "Expected WebSocket upgrade." } },
          426,
        );
      }

      if (!await this.freshSnapshots()) return this.snapshotRetry();
      const pair = createPair();
      const client = pair[0];
      const server = pair[1];
      if (this.sockets.supports(server)) {
        const route = relayRoute({ tag: "events", accountId: this.accountId, deviceId });
        if (!route || !await this.authorizeUpgrade(route)) {
          return jsonResponse({ error: { code: "UNAUTHORIZED" } }, 403);
        }
        if ([...this.hosts.values()].some(h => this.sockets.needsHello(h.ws))) return this.snapshotRetry();
        this.sockets.accept(server, route);
      } else {
        server.accept?.();
        server.addEventListener("message", event => {
          const pending = this.clientFrame(server, event.data);
          this.ctx.waitUntil?.(pending);
        });
        server.addEventListener("close", () => this.forgetClient(server));
        server.addEventListener("error", () => this.forgetClient(server));
      }
      this.clients.add(server);
      this.clientDeviceIds.set(server, deviceId);
      try {
        server.send(JSON.stringify({ type: "snapshot", ...this.buildMergedSnapshot() }));
      } catch {
        this.forgetClient(server);
        server.close(1011, "Snapshot unavailable");
      }
      return createUpgrade(client);
    }

    // 3. Client REST Reads (merged across connected hosts)
    if (pathname === "/api/relay/v1/health" && method === "GET") {
      return jsonResponse({
        status: "ok", version: "1",
        ok: true,
        relay: true,
        connected_hosts: this.hosts.size,
        connected_clients: this.clients.size,
        generated_at_secs: this.nowSecs(),
      });
    }

    if (method === "GET" && /^\/api\/relay\/v1\/(hosts|snapshot|tasks|projects)$/.test(pathname)
        && !await this.freshSnapshots()) return this.snapshotRetry();
    if (pathname === "/api/relay/v1/hosts" && method === "GET") {
      const hosts = Array.from(this.hosts.values()).map((h) => ({
        host_id: h.hostId,
        name: h.hostName,
        version: h.version,
        last_seen_secs: h.lastSeenSecs,
        connected_at_secs: h.connectedAtSecs,
        online: true,
        account_count: h.accounts.length,
        active_tasks: h.tasks.filter((task) => !["exited", "failed"].includes(String(task["state"] ?? task["status"]))).length,
        project_count: h.projects.length,
      }));
      return jsonResponse(hosts);
    }

    if (pathname === "/api/relay/v1/snapshot" && method === "GET") {
      return jsonResponse(this.buildMergedSnapshot());
    }

    if (pathname === "/api/relay/v1/tasks" && method === "GET") {
      return jsonResponse(this.buildMergedTasks());
    }

    if (pathname === "/api/relay/v1/projects" && method === "GET") {
      return jsonResponse(this.buildMergedProjects());
    }

    // 3b. Per-User Isolated D1 Sync & R2 Content-Addressed Blob Routes
    if (
      pathname.startsWith("/api/relay/v1/sync/") ||
      pathname.startsWith("/api/relay/v1/blobs/")
    ) {
      if (!this.accountId) {
        return jsonResponse(
          { ok: false, error: { code: "UNAUTHORIZED", message: "Account context required." } },
          401,
        );
      }
      const accountId = this.accountId;
      if (!await this.syncAuthorized(accountId)) {
        return jsonResponse({ ok: false, error: { code: "SUBSCRIPTION_REQUIRED" } }, 402);
      }
      // A host-targeted icon is available while its daemon is online, including before a sync.
      const iconMatch = /^\/api\/relay\/v1\/blobs\/([0-9a-f]{64})$/.exec(pathname);
      const selectedHost = url.searchParams.get("host_id") ?? url.searchParams.get("hostId");
      if (method === "GET" && selectedHost && iconMatch) {
        const reply = await this.dispatchToAuthorizedHost(accountId, selectedHost, "GET", `/v1/blobs/${iconMatch[1]}`, null);
        if (!reply.ok) return reply;
        const payload = asObj(await reply.json());
        const encoded = payload?.["png_base64"];
        if (typeof encoded !== "string" || encoded.length > 174_764) {
          return jsonResponse({ error: "Invalid icon response" }, 502);
        }
        try {
          const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
          const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2,"0")).join("");
          if (digest !== iconMatch[1]) return jsonResponse({ error: "Icon digest mismatch" }, 502);
          return new Response(bytes, { headers: { "content-type":"image/png", "cache-control":"private, no-store", "x-content-type-options":"nosniff" } });
        } catch {
          return jsonResponse({ error: "Invalid icon encoding" }, 502);
        }
      }

      if (!this.syncAvailable()) {
        return jsonResponse({ ok: false, error: { code: "SYNC_UNAVAILABLE" } }, 503);
      }

      if (pathname === "/api/relay/v1/sync/events" && method === "GET") {
        if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return jsonResponse({ ok: false }, 426);
        if (!deviceId || !this.ctx.acceptWebSocket) return jsonResponse({ ok: false }, 503);
        const pair = createPair();
        this.ctx.acceptWebSocket(pair[1], ["sync"]);
        pair[1].serializeAttachment?.({ accountId, deviceId });
        return createUpgrade(pair[0]);
      }

      if (pathname === "/api/relay/v1/sync/push" && method === "POST") {
        let pushBody: Record<string, unknown> | null = null;
        try {
          const bytes = await readLimitedBody(request, 1_048_576);
          if (!bytes) return jsonResponse({ ok: false, error: { code: "PAYLOAD_TOO_LARGE" } }, 413);
          pushBody = asObj(JSON.parse(new TextDecoder().decode(bytes)));
        } catch {
          pushBody = null;
        }
        if (!pushBody) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_JSON", message: "Expected JSON object body." } },
            400,
          );
        }
        const result = await this.processSyncPush(accountId, pushBody, deviceId, null);
        return jsonResponse(result.body, result.status);
      }

      if (pathname === "/api/relay/v1/sync/pull" && method === "GET") {
        const rawSince = Number(url.searchParams.get("sinceSeq") ?? "0");
        const rawLimit = Number(url.searchParams.get("limit") ?? "100");
        if (!Number.isSafeInteger(rawSince) || rawSince < 0 || !Number.isSafeInteger(rawLimit) || rawLimit < 1) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_QUERY", message: "Invalid sinceSeq or limit." } },
            400,
          );
        }
        const sinceSeq = Math.trunc(rawSince);
        const limit = Math.min(500, Math.trunc(rawLimit));
        const pullDeviceId = deviceId;
        if (url.searchParams.has("deviceId") && url.searchParams.get("deviceId") !== deviceId) {
          return jsonResponse({ ok: false, error: { code: "DEVICE_MISMATCH" } }, 403);
        }

        return this.enqueueSync(async () => {
          const blocked = await this.syncBlocked(accountId);
          if (blocked) return jsonResponse({ ok: false, error: { code: blocked.code } }, blocked.status);
          const nowMs = this.nowMs();
          const { quotaRow, cursor } = await this.loadSyncContext(accountId, nowMs, pullDeviceId);
          if (!quotaRow.d1DatabaseId) {
            return jsonResponse({ changes: [], watermarkSeq: 0, headSeq: 0 });
          }
          const { store: userStore, key } = this.selectedTenant(quotaRow);
          if (!this.take("readRows", limit + 2)) return jsonResponse({ ok: false, error: { code: "QUOTA_EXCEEDED" } }, 429);
          // spec[impl sync.facets.relay-same]
          // Filter legacy session rows and separate facets before protecting
          // downloads. Both the log and snapshots can predate the allow-list.
          const changes = sinceSeq >= quotaRow.headSeq ? [] :
            (await userStore.pullChanges(sinceSeq, limit, quotaRow.watermarkSeq, quotaRow.headSeq)).map(change => {
              if (change.op !== "upsert") return change;
              const filtered = blankStoredSessionEnvelope(change, change.envelope);
              return filtered ? { ...change, envelope: filtered } : change;
            });
          let watermarkSeq = quotaRow.watermarkSeq;
          const ack = Math.min(sinceSeq, quotaRow.headSeq);
          const needsAck = !cursor || ack > cursor.ackedSeq || nowMs - cursor.updatedAtMs > BLOB_HOLD_MS;
          const downloads = new Set<string>();
          for (const change of changes) {
            if (change.op !== "upsert" || change.serverSeq === quotaRow.headSeq) continue;
            for (const hash of storedBlobReferences(change, change.envelope)?.keys() ?? []) downloads.add(hash);
          }
          if (downloads.size) {
            if (!this.take("readRows", downloads.size * 2) || !this.take("writeRows", downloads.size * 3)) {
              return jsonResponse({ ok: false, error: { code: "QUOTA_EXCEEDED" } }, 429);
            }
            await userStore.holdBlobReads([...downloads], nowMs);
          }
          if (pullDeviceId && needsAck && this.take("writeRows", 2)) {
            await this.maintenance.schedule(accountId, key, nowMs + MAINTENANCE_SLICE_MS);
            const next = { deviceId: pullDeviceId, ackedSeq: ack, updatedAtMs: nowMs };
            watermarkSeq = (await this.maintain(userStore, quotaRow, next)).watermarkSeq;
          }
          return jsonResponse({
            changes,
            watermarkSeq,
            headSeq: quotaRow.headSeq,
          });
        });
      }

      if (pathname === "/api/relay/v1/sync/quota" && method === "GET") {
        return this.enqueueSync(async () => {
          const blocked = await this.syncBlocked(accountId);
          if (blocked) return jsonResponse({ ok: false, error: { code: blocked.code } }, blocked.status);
          const nowMs = this.nowMs();
          const quotaRow = await this.loadQuotaRow(accountId, nowMs);
          const rolled = rollQuotaPeriod(quotaRow, nowMs);
          let rateLimited = false;
          for (const b of Object.values(quotaRow.buckets ?? {})) {
            if (!stepNamespaceTokenBucket(b, 1, nowMs).allowed) {
              rateLimited = true;
              break;
            }
          }
          return jsonResponse(toUserSyncQuota(rolled, rateLimited));
        });
      }

      const blobMatch = pathname.match(/^\/api\/relay\/v1\/blobs\/([^/]+)$/);
      if (blobMatch) {
        const sha256 = blobMatch[1]!;
        if (!isValidSha256Hex(sha256)) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_SHA256", message: "sha256 must be 64 lowercase hex characters." } },
            400,
          );
        }

        if (method === "PUT") {
          const bytes = await readLimitedBody(request, 8 * 1024 * 1024);
          if (!bytes) return jsonResponse({ ok: false, error: { code: "PAYLOAD_TOO_LARGE" } }, 413);
          if (await blobHash(bytes) !== sha256) {
            return jsonResponse(
              { ok: false, error: { code: "SHA256_MISMATCH", message: "Body SHA-256 does not match URL digest." } },
              400,
            );
          }

          const mime = (request.headers.get("content-type") || "application/octet-stream")
            .split(";")[0]!
            .trim()
            .toLowerCase();
          if (containsBlobSecret(new TextDecoder().decode(bytes))) {
            return jsonResponse({ ok: false, error: { code: "SECRET_DETECTED" } }, 400);
          }
          if (mime === "application/json" && !validJsonBlob(bytes)) {
            return jsonResponse({ ok: false, error: { code: "INVALID_JSON" } }, 400);
          }

          return this.enqueueSync(async () => {
            const blocked = await this.syncBlocked(accountId);
            if (blocked) return jsonResponse({ ok: false, error: { code: blocked.code } }, blocked.status);
            const nowMs = this.nowMs();
            const { id: databaseId, store: userStore, quotaRow } = await this.openWriteTenant(accountId, nowMs);
            const blobStore = this.resolveBlobStore();

            const existingMeta = await userStore.getBlobMeta(sha256);
            if (existingMeta?.refs === null) throw new TenantStateUnavailable();
            if (existingMeta && (existingMeta.bytes !== bytes.byteLength || existingMeta.mime !== mime)) {
              return jsonResponse({ ok: false, error: { code: "BLOB_METADATA_MISMATCH" } }, 409);
            }
            const generation = existingMeta?.generation ?? crypto.randomUUID();
            const objectKey = `${sha256}/${generation}`;

            const evalBlob = evaluateBlobPutQuota({
              counters: quotaRow,
              blobBytes: bytes.byteLength,
              deduplicated: Boolean(existingMeta),
              nowMs,
            });
            const d1Capacity = existingMeta || (await userStore.physicalSize()) + 16_384 <= SYNC_D1_MAX_BYTES;
            if (!d1Capacity || !evalBlob.allowed || !this.take("writeRows", existingMeta ? 6 : 14)) {
              return jsonResponse(
                {
                  ok: false,
                  rejectedQuota: true,
                  error: { code: "QUOTA_EXCEEDED", message: "R2 blob quota exceeded." },
                  quota: evalBlob.quota,
                },
                429,
              );
            }

            await this.maintenance.schedule(accountId, this.selectedTenant(quotaRow).key, nowMs + BLOB_HOLD_MS);
            const repair = async (source: NonNullable<typeof existingMeta>) => {
              const result = await repairBlob({ source, store: userStore, blobs: blobStore, ledger: quotaRow, bytes,
                nowMs, take: (resource, units) => this.take(resource, units) });
              return jsonResponse(result.body, result.status);
            };
            if (existingMeta?.repairFrom === generation) return repair(existingMeta);
            const head = existingMeta ? await blobStore.head(accountId, objectKey) : null;
            if (!existingMeta) {
              await userStore.reserveBlob({ ...quotaRow, ...evalBlob.nextCounters, d1DatabaseId: databaseId, updatedAtMs: nowMs },
                sha256, generation, bytes.byteLength, mime, nowMs);
            } else if (!head) {
              await userStore.setBlobReady(sha256, generation, false);
              if (!this.take("blobRequests", 1)) return jsonResponse({ ok: false, error: { code: "QUOTA_EXCEEDED" } }, 429);
            }
            const proof = head ?? await blobStore.put(accountId, objectKey, bytes, mime);
            const target = { sha256, generation, bytes: bytes.byteLength, mime };
            const verified = await verifyBlob(blobStore, accountId, target, proof, () => this.take("blobChecks", 1));
            if (verified === "limited") return jsonResponse({ ok: false, error: { code: "QUOTA_EXCEEDED" } }, 429);
            if (verified === "unavailable") return jsonResponse({ ok: false, error: { code: "BLOB_UNAVAILABLE" } }, 503);
            await userStore.setBlobReady(sha256, generation, verified === "ready", this.nowMs() + BLOB_HOLD_MS);
            if (verified === "corrupt" && existingMeta && head) return repair(existingMeta);
            if (verified !== "ready") return jsonResponse({ ok: false, error: { code: "BLOB_INTEGRITY" } }, 502);
            return jsonResponse({
              ok: true,
              sha256,
              bytes: bytes.byteLength,
              deduplicated: Boolean(head),
              quota: evalBlob.quota,
            });
          });
        }

        if (method === "GET") {
          const blob = await this.enqueueSync(async () => {
            if (await this.syncBlocked(accountId)) return null;
            const row = await this.loadQuotaRow(accountId, this.nowMs());
            if (!row.d1DatabaseId) return null;
            const { store } = this.selectedTenant(row);
            const meta = await store.getBlobMeta(sha256);
            return meta && meta.ready !== false ? readVerifiedBlob(this.resolveBlobStore(), accountId, meta) : null;
          });
          if (!blob) {
            return jsonResponse(
              { ok: false, error: { code: "BLOB_NOT_FOUND", message: "Blob not found." } },
              404,
            );
          }
          const copy = new Uint8Array(blob.bytes.byteLength);
          copy.set(blob.bytes);
          return new Response(copy.buffer, {
            status: 200,
            headers: {
              "content-type": blob.contentType,
              "content-disposition": "attachment",
              "x-content-type-options": "nosniff",
              "content-security-policy": "sandbox; default-src 'none'",
              "content-length": String(blob.size),
              etag: `"${sha256}"`,
              "cache-control": "private, max-age=31536000, immutable",
            },
          });
        }

        return jsonResponse(
          { ok: false, error: { code: "METHOD_NOT_ALLOWED", message: "Allowed methods: PUT, GET." } },
          405,
        );
      }

      return jsonResponse(
        { ok: false, error: { code: "NOT_FOUND", message: "Unknown sync endpoint." } },
        404,
      );
    }

    // 4. Client REST Mutations (routed via rpc_request to target host agent)
    const relaySubPath = pathname.startsWith("/api/relay")
      ? pathname.slice("/api/relay".length)
      : pathname;
    const confirmed = /^\/v1\/tasks\/([^/]+)\/focus-confirmed$/.exec(relaySubPath);
    if (confirmed) {
      if (method !== "POST") return jsonResponse({ error: "Opening a chat requires POST." }, 405);
      const bytes = await readLimitedBody(request, 8192);
      if (!bytes) return jsonResponse({ error: "Selection exceeds 8 KiB." }, 413);
      const selection = confirmedFocus(url.searchParams, confirmed[1]!, bytes);
      if (!this.accountId || !selection) return jsonResponse({ error: "Invalid chat selection." }, 400);
      const host = this.hosts.get(selection.host);
      if (!host || this.isDemoHost(host)) return jsonResponse({ error: "Select an online paired Mac." }, 503);
      const response = await this.dispatchToAuthorizedHost(this.accountId, selection.host, method, selection.path, selection.input);
      if (!response.ok) {
        return jsonResponse({ error: "The selected Mac could not open this chat." }, response.status);
      }
      const result = response.status === 200 && confirmedFocusResult(await response.json().catch(() => null), selection.pane);
      return result ? jsonResponse(result) : jsonResponse({ error: "The Mac did not confirm this pane." }, 502);
    }
    const archive = /^\/v1\/tasks\/([^/]+)\/archive$/.exec(relaySubPath);
    if (archive) {
      if (method !== "POST") return jsonResponse({ error: "Archive requires POST." }, 405);
      const hosts = url.searchParams.getAll("host_id");
      const hostId = hosts[0];
      if (!this.accountId || hosts.length !== 1 || !hostId?.trim() || hostId.length > 256 ||
          [...url.searchParams.keys()].some(key => key !== "host_id")) {
        return jsonResponse({ error: "Select the owning host." }, 400);
      }
      let id: string;
      try { id = decodeURIComponent(archive[1]!); } catch { return jsonResponse({ error: "Invalid session." }, 400); }
      if (!id || id === "." || id === ".." || /[\p{Cc}/]/u.test(id) || new TextEncoder().encode(id).length > 2048) {
        return jsonResponse({ error: "Invalid session." }, 400);
      }
      const bytes = await readLimitedBody(request, 8192);
      if (!bytes) return jsonResponse({ error: "Archive selection exceeds 8 KiB." }, 413);
      let input: Record<string, unknown> | null;
      try { input = asObj(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))); }
      catch { input = null; }
      const keys = ["action", "host_id", "session_id", "created_at_secs", "updated_at_secs", "pid", "rex_session", "rex_window", "rex_block"];
      if (!input || Object.keys(input).some(key => !keys.includes(key)) || input.host_id !== hostId ||
          (input.action !== "archive" && input.action !== "stop") || typeof input.rex_session !== "string" ||
          ![input.created_at_secs, input.updated_at_secs].every(n => typeof n === "number" && Number.isSafeInteger(n) && n >= 0) ||
          (input.pid != null && !(typeof input.pid === "number" && Number.isInteger(input.pid) && input.pid > 0 && input.pid <= 0xffffffff)) ||
          ![input.session_id, input.rex_window, input.rex_block].every(v => v == null || typeof v === "string")) {
        return jsonResponse({ error: "Invalid session selection." }, 400);
      }
      const host = this.hosts.get(hostId);
      if (!host || this.isDemoHost(host)) return jsonResponse({ error: "Selected host is offline." }, 503);
      const response = await this.dispatchToAuthorizedHost(this.accountId, hostId, method,
        "/v1/tasks/" + encodeURIComponent(id) + "/archive", input);
      if (!response.ok) return jsonResponse({ error: "The owning host could not confirm this selection." }, response.status);
      const outcome = asObj(await response.json().catch(() => null))?.outcome;
      if (input.action === "stop" ? outcome !== "stop_requested" : outcome !== "closed" && outcome !== "working") {
        return jsonResponse({ error: "Invalid host response." }, 502);
      }
      return jsonResponse({ outcome });
    }
    // spec[impl session.title.automatic]
    // Reject old clients before the generic request parser can read a private title.
    if (/^\/v1\/tasks\/[^/]+\/rename$/.test(relaySubPath)) {
      return jsonResponse({ ok: false, error: { code: "NOT_FOUND", message: "Session titles are automatic." } }, 404);
    }
    if (relaySubPath === "/v1/history/tasks") {
      if (method !== "GET") return jsonResponse({ error: "Task history requires GET" }, 405);
      const target = parseTaskHistoryTarget(url.searchParams);
      if (!this.accountId || !target) return jsonResponse({ error: "Invalid selected host or history query" }, 400);
      const response = await this.dispatchToAuthorizedHost(this.accountId, target.hostId, method, target.path, null);
      const bytes = await readLimitedBody(response, 512 * 1024);
      if (!bytes) return jsonResponse({ error: "Host task history exceeds 512 KiB" }, 502);
      if (response.ok && (response.status !== 200 || !validTaskHistoryPage(JSON.parse(new TextDecoder().decode(bytes)), target.limit))) {
        return jsonResponse({ error: "Invalid host task history" }, 502);
      }
      return new Response(response.status === 304 ? null : bytes, { status: response.status, headers: response.headers });
    }
    if (relaySubPath === "/v1/ui/pages" || relaySubPath.startsWith("/v1/ui/pages/")) {
      const page = relaySubPath.slice("/v1/ui/pages/".length);
      if (relaySubPath !== "/v1/ui/pages" && (!/^[A-Za-z0-9_.-]{1,128}$/.test(page) || page === "." || page === "..")) {
        return jsonResponse({ error: "Unknown workspace page" }, 404);
      }
      if (method !== "GET") return jsonResponse({ error: "Workspace pages require GET" }, 405);
      const host = url.searchParams.get("host_id") ?? url.searchParams.get("hostId");
      if (!host || !this.accountId) return jsonResponse({ error: "Select a workspace host" }, 400);
      const owners = url.searchParams.getAll("plugin_id");
      if (owners.length > 1 || (owners.length === 1 && (relaySubPath === "/v1/ui/pages" || !/^[!-~]{1,128}$/.test(owners[0]!)))) {
        return jsonResponse({ error: "Invalid page owner" }, 400);
      }
      const target = owners.length ? relaySubPath + "?" + new URLSearchParams({plugin_id: owners[0]!}) : relaySubPath;
      return this.dispatchToAuthorizedHost(this.accountId, host, method, target, null);
    }
    if (relaySubPath === "/v1/ui/session-visuals" || relaySubPath === "/v1/ui/session-slots") {
      if (method !== "POST") return jsonResponse({ error: "Session projections require POST" }, 405);
      const hostId = url.searchParams.get("host_id") ?? url.searchParams.get("hostId");
      if (!this.accountId || !hostId) return jsonResponse({ error: "Select a session host" }, 400);
      const bytes = await readLimitedBody(request, 65536);
      if (!bytes) return jsonResponse({ error: "Session projection exceeds 64 KiB" }, 413);
      let input: unknown;
      try { input = JSON.parse(new TextDecoder().decode(bytes)); } catch { return jsonResponse({ error: "Invalid JSON" }, 400); }
      const legacy = relaySubPath === "/v1/ui/session-visuals";
      const payload = asObj(input);
      const ids = legacy ? input : payload?.["ids"];
      const slots = payload?.["slots"];
      if (!Array.isArray(ids) || ids.length > 128 || !ids.every(id => typeof id === "string" && id.length > 0 && id.length <= 512) ||
          (!legacy && (!payload || Object.keys(payload).some(k => k !== "ids" && k !== "slots") || !Array.isArray(slots) ||
           slots.length === 0 || slots.length > 24 || !slots.every(slot => typeof slot === "string" && slot.length <= 96 &&
             /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(slot))))) {
        return jsonResponse({ error: "Invalid session projection" }, 400);
      }
      return this.dispatchToAuthorizedHost(this.accountId, hostId, method, relaySubPath, input);
    }
    if (relaySubPath.startsWith("/v1/fuel-pools/")) {
      const id = relaySubPath.slice("/v1/fuel-pools/".length);
      const setting = method === "POST" && id === "commands";
      if (!setting && !(method === "GET" && id !== "commands" && /^[A-Za-z0-9_-]{1,128}$/.test(id))) {
        return jsonResponse({ error: "Unknown fuel pool endpoint" }, 404);
      }
      const hosts = url.searchParams.getAll("host_id");
      const host = hosts[0];
      if (!this.accountId || hosts.length !== 1 || !host || host.length > 256 || [...url.searchParams.keys()].some(key => key !== "host_id")) {
        return jsonResponse({ error: "Select one fuel pool host" }, 400);
      }
      let payload: Record<string,unknown> | null = null;
      if (setting) {
        const bytes = await readLimitedBody(request, 65536);
        if (!bytes) return jsonResponse({ error: "Fuel pool request exceeds 64 KiB" }, 413);
        try { payload = missionPayload(bytes); }
        catch { return jsonResponse({error:"Invalid fuel pool command"},400); }
        const weights = asObj(payload?.["weights"]);
        if (!payload || payload["host"] !== host || !weights || Object.keys(weights).length > 128 ||
            !Number.isSafeInteger(payload["daily_microfuel"]) || !Number.isSafeInteger(payload["expected_revision"]) ||
            typeof payload["request_id"] !== "string" || typeof payload["pool_id"] !== "string" ||
            Object.keys(payload).some(key => !["request_id","pool_id","host","expected_revision","daily_microfuel","weights"].includes(key)) ||
            Object.entries(weights).some(([name,value])=> !/^[A-Za-z0-9_-]{1,128}$/.test(name) || !Number.isSafeInteger(value) || Number(value) <= 0)) {
          return jsonResponse({error:"Invalid fuel pool or selected host"},400);
        }
      }
      return this.dispatchToAuthorizedHost(this.accountId,host,method,relaySubPath,payload);
    }
    if (relaySubPath === "/v2/dispatch" || relaySubPath === "/v2/meta") {
      const reading = relaySubPath === "/v2/meta";
      if (method !== (reading ? "GET" : "POST")) return jsonResponse({ error: "Unsupported method" }, 405);
      const hosts = url.searchParams.getAll("host_id");
      const host = hosts[0];
      if (!this.accountId || hosts.length !== 1 || !host || host.length > 256 ||
          [...url.searchParams.keys()].some(key => key !== "host_id")) {
        return jsonResponse({ error: "Select one paired host." }, 400);
      }
      if (reading) {
        const response = await this.dispatchToAuthorizedHost(this.accountId, host, method, relaySubPath, null);
        if (!response.ok) return jsonResponse({ error: "Could not read capabilities from this host." }, response.status);
        const bytes = await readLimitedBody(response, 256 * 1024);
        if (bytes) {
          try {
            const document: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
            const capabilities = hostCapabilities(document, host);
            if (capabilities) return jsonResponse(capabilities);
          } catch {
            // A broken host reply can include local diagnostics.
          }
        }
        return jsonResponse({ error: "Invalid host capabilities." }, 502);
      }
      const bytes = await readLimitedBody(request, 2 * 1024 * 1024);
      if (!bytes) return jsonResponse({ error: "Session request exceeds 2 MiB." }, 413);
      let body: unknown;
      try {
        body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      } catch {
        return jsonResponse({ error: "Invalid session request." }, 400);
      }
      if (!isModelDispatch(body, host)) {
        return jsonResponse({ error: "Confirm the selected host and model." }, 400);
      }
      // Older relays accept only host_id in the v2 query. Ignore this
      // optional header for file shares and requests from a web page.
      if (request.headers.get("x-vapor-prompt-author") === "person" && !request.headers.has("origin") && !body.capture) {
        return this.dispatchPersonPrompt(deviceId, host, "/v2/dispatch", body);
      }
      return this.dispatchToAuthorizedHost(this.accountId, host, method, relaySubPath, body);
    }
    // A Forum start spends fuel on one paired host. Its daemon resolves the post and
    // compares the confirmed coordinates before it records the session or opens Rex.
    if (relaySubPath.startsWith("/v1/forum/posts/")) {
      const route = /^\/v1\/forum\/posts\/[A-Za-z0-9_-]{1,128}(\/dispatch)?$/.exec(relaySubPath);
      if (!route || method !== (route[1] ? "POST" : "GET")) return jsonResponse({ error: "Unknown Forum post endpoint" }, 404);
      const hosts = url.searchParams.getAll("host_id");
      const host = hosts[0];
      const reading = method === "GET";
      if (!this.accountId || hosts.length !== 1 || !host || host.length > 256 ||
          [...url.searchParams.keys()].some(key => key !== "host_id" && !(reading && key === "project"))) {
        return jsonResponse({ error: "Select one Forum host" }, 400);
      }
      if (reading) {
        const projects = url.searchParams.getAll("project");
        if (projects.length > 1 || (projects.length && (!projects[0] || projects[0].length > 256))) {
          return jsonResponse({ error: "Invalid Forum project" }, 400);
        }
        const path = projects[0] ? relaySubPath + "?" + new URLSearchParams({ project: projects[0] }) : relaySubPath;
        return this.dispatchToAuthorizedHost(this.accountId, host, method, path, null);
      }
      const bytes = await readLimitedBody(request, 16 * 1024);
      if (!bytes) return jsonResponse({ error: "Forum start exceeds 16 KiB" }, 413);
      let confirmed: Record<string, unknown> | null;
      try { confirmed = asObj(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))); }
      catch { return jsonResponse({ error: "Invalid Forum start" }, 400); }
      if (!confirmed || Object.keys(confirmed).some(key => !["host_id", "thread_id", "project", "cwd"].includes(key)) ||
          confirmed["host_id"] !== host || typeof confirmed["thread_id"] !== "string" || !confirmed["thread_id"] ||
          typeof confirmed["project"] !== "string" || !confirmed["project"] || typeof confirmed["cwd"] !== "string" ||
          !confirmed["cwd"].startsWith("/")) {
        return jsonResponse({ error: "Confirm the post, project, and folder on the selected host" }, 400);
      }
      return this.dispatchToAuthorizedHost(this.accountId, host, method, relaySubPath, confirmed);
    }
    if (relaySubPath.startsWith("/v1/routing/") || /^\/v1\/forum\/questions\/[A-Za-z0-9_-]{1,128}$/.test(relaySubPath)) {
      const question = relaySubPath.startsWith("/v1/forum/");
      const preview = relaySubPath === "/v1/routing/preview";
      if (!(method === "GET" && (question || relaySubPath === "/v1/routing/preferences")) && !(method === "POST" && preview)) {
        return jsonResponse({ error: "Unknown workspace endpoint" }, 404);
      }
      const hosts = url.searchParams.getAll("host_id");
      const selected = hosts[0];
      if (!this.accountId || hosts.length !== 1 || !selected || selected.length > 256 ||
          [...url.searchParams.keys()].some(key => key !== "host_id" && !(question && key === "project"))) {
        return jsonResponse({ error: "Select one workspace host" }, 400);
      }
      let target = relaySubPath;
      let payload: Record<string, unknown> | null = null;
      if (question) {
        const projects = url.searchParams.getAll("project");
        if (projects.length !== 1 || !projects[0] || projects[0].length > 256) {
          return jsonResponse({ error: "Select the project that owns this question" }, 400);
        }
        target += "?" + new URLSearchParams({ project: projects[0] });
      }
      if (preview) {
        const bytes = await readLimitedBody(request, 8192);
        if (!bytes) return jsonResponse({ error: "Route preview exceeds 8 KiB" }, 413);
        try { payload = asObj(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))); }
        catch { return jsonResponse({ error: "Invalid route preview" }, 400); }
        if (!payload || Object.keys(payload).some(key => !["project", "cwd", "work_class"].includes(key)) ||
            typeof payload["project"] !== "string" || !payload["project"] || typeof payload["cwd"] !== "string" ||
            !payload["cwd"].startsWith("/") || !["taste", "complex", "routine"].includes(String(payload["work_class"]))) {
          return jsonResponse({ error: "Choose a project, directory, and work class" }, 400);
        }
      }
      return this.dispatchToAuthorizedHost(this.accountId, selected, method, target, payload);
    }
    if (relaySubPath === "/v1/missions" || relaySubPath.startsWith("/v1/missions/")) {
      const list = relaySubPath === "/v1/missions";
      const command = relaySubPath === "/v1/missions/commands";
      const detail = /^\/v1\/missions\/[A-Za-z0-9_-]{1,128}$/.test(relaySubPath) && !command;
      const history = /^\/v1\/missions\/[A-Za-z0-9_-]{1,128}\/passes$/.test(relaySubPath);
      if (!(method === "GET" && (list || detail || history)) && !(method === "POST" && command)) {
        return jsonResponse({ error: "Unknown Mission endpoint" }, 404);
      }
      const hosts = url.searchParams.getAll("host_id");
      const selected = hosts[0];
      if (!this.accountId || hosts.length !== 1 || !selected || selected.length > 256 ||
          [...url.searchParams.keys()].some(key => key !== "host_id" && !((list || history) && ["limit", "after"].includes(key)))) {
        return jsonResponse({ error: "Select one Mission host and a supported query" }, 400);
      }
      let payload: Record<string, unknown> | null = null;
      if (command) {
        const encoded = await readLimitedBody(request, 65536);
        if (!encoded) return jsonResponse({ error: "Mission request exceeds 64 KiB" }, 413);
        try { payload = missionPayload(encoded); }
        catch { return jsonResponse({ error: "Invalid Mission command" }, 400); }
        if (!payload || payload["host"] !== selected || typeof payload["mission_id"] !== "string" ||
            typeof payload["request_id"] !== "string" || !Number.isSafeInteger(payload["expected_revision"]) ||
            !asObj(payload["action"]) || Object.keys(payload).some(key =>
              !["request_id", "mission_id", "host", "expected_revision", "action"].includes(key))) {
          return jsonResponse({ error: "Invalid Mission command or selected host" }, 400);
        }
      }
      const page = new URLSearchParams();
      for (const key of ["after", "limit"]) {
        const values = url.searchParams.getAll(key);
        if (!values.length) continue;
        const value = values[0]!;
        if (values.length !== 1 || (key === "after" ? !/^[A-Za-z0-9_-]{1,128}$/.test(value) :
            !/^[1-9][0-9]{0,2}$/.test(value) || Number(value) > 256)) {
          return jsonResponse({ error: "Invalid Mission page" }, 400);
        }
        page.set(key, value);
      }
      return this.dispatchToAuthorizedHost(this.accountId, selected, method, page.size ? relaySubPath + "?" + page : relaySubPath, payload);
    }
    if (relaySubPath === "/v1/registry" || relaySubPath.startsWith("/v1/registry/")) {
      const list = method === "GET" && relaySubPath === "/v1/registry";
      const preview = method === "POST" && relaySubPath === "/v1/registry/preview";
      const install = method === "POST" && relaySubPath === "/v1/registry/install";
      const artifact = method === "GET" && /^\/v1\/registry\/blobs\/([0-9a-f]{64})\.vpkg$/.exec(relaySubPath);
      if (!list && !preview && !install && !artifact) return jsonResponse({ error: "Unknown registry endpoint" }, 404);
      if (!this.accountId || !await this.syncAuthorized(this.accountId)) {
        return jsonResponse({ error: { code: "SUBSCRIPTION_REQUIRED" } }, 402);
      }
      const hostId = url.searchParams.get("host_id") ?? url.searchParams.get("hostId");
      if (!hostId) return jsonResponse({ error: "Select a registry host" }, 400);
      if (artifact) {
        const reply = await this.dispatchToAuthorizedHost(this.accountId, hostId, method, relaySubPath, null);
        if (!reply.ok) return reply;
        const pkg = asObj(await reply.json());
        const data = pkg?.["data"];
        const size = pkg?.["bytes"];
        const publisher = pkg?.["publisher"];
        if (!pkg || pkg["encoding"] !== "base64" || pkg["sha256"] !== artifact[1] || typeof publisher !== "string" ||
            !isValidSha256Hex(publisher) || typeof size !== "number" || !Number.isSafeInteger(size) || size < 1 || size > 524288 ||
            typeof data !== "string" || data.length !== 4 * Math.ceil(size / 3)) return jsonResponse({ error: "Invalid package response" }, 502);
        try {
          const bytes = Uint8Array.from(atob(data), ch => ch.charCodeAt(0));
          const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
          if (bytes.length === size && digest === artifact[1]) {
            return jsonResponse({ sha256: digest, bytes: size, publisher, encoding: "base64", data });
          }
        } catch { /* An invalid encoding fails closed below. */ }
        return jsonResponse({ error: "Invalid package bytes" }, 502);
      }
      if (list) return this.dispatchToAuthorizedHost(this.accountId, hostId, method, relaySubPath, null);
      const encoded = await readLimitedBody(request, 4096);
      if (!encoded) return jsonResponse({ error: "Registry request exceeds 4 KiB" }, 413);
      let input: Record<string, unknown> | null;
      try { input = asObj(JSON.parse(new TextDecoder().decode(encoded))); }
      catch { input = null; }
      const allowed = install ? ["id", "version", "sha256", "approval_token", "approve_permissions"] : ["id", "version", "sha256"];
      if (!input || Object.keys(input).some(key => !allowed.includes(key)) ||
          typeof input["id"] !== "string" || !/^[!-~]{1,128}$/.test(input["id"]) ||
          typeof input["version"] !== "string" || !/^[!-~]{1,64}$/.test(input["version"]) ||
          typeof input["sha256"] !== "string" || !/^[0-9a-f]{64}$/.test(input["sha256"]) ||
          (install && (input["approve_permissions"] !== true || typeof input["approval_token"] !== "string" ||
                       !input["approval_token"].length || input["approval_token"].length > 512))) {
        return jsonResponse({ error: "Invalid registry request" }, 400);
      }
      return this.dispatchToAuthorizedHost(this.accountId, hostId, method, relaySubPath, input);
    }
    const accountAction = /^\/v1\/accounts\/([^/]+)(?:\/(hold|unhold|claim-reset))?$/.exec(relaySubPath);
    if (accountAction && method === (accountAction[2] ? "POST" : "DELETE")) {
      if (!this.accountId) return jsonResponse({ error: "Missing account" }, 403);
      let id: string;
      try { id = decodeURIComponent(accountAction[1]!); }
      catch { return jsonResponse({ error: "Invalid harness ID" }, 400); }
      const bytes = await readLimitedBody(request, 8192);
      if (!bytes) return jsonResponse({ error: "Harness request exceeds 8 KiB" }, 413);
      let text: string;
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
      catch { return jsonResponse({ error: "Invalid harness request" }, 400); }
      const action = (accountAction[2] ?? "remove") as HarnessAction;
      const selection = parseHarnessAction(action, url.searchParams, text);
      if (!selection || /\p{Cc}/u.test(id)) return jsonResponse({ error: "Invalid harness or host" }, 400);
      if (!selection.host && !await this.freshSnapshots()) return this.snapshotRetry();
      const host = this.selectTargetHost({ explicitHostId: selection.host, accountId: id });
      if (!host) return jsonResponse(
        { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host owns this account." } }, 503,
      );
      // Only removal forwards a flag. A paired client cannot elevate a reset to a local person's request.
      const path = selection.force ? relaySubPath + "?force=true" : relaySubPath;
      return this.dispatchToAuthorizedHost(this.accountId, host.hostId, method, path, selection.body,
        selection.host === null ? id : undefined);
    }

    const rpcPath = url.searchParams.get("force") === "true" ? `${relaySubPath}?force=true` : relaySubPath;

    let body: unknown = null;
    if (method !== "GET" && method !== "HEAD") {
      try {
        const text = await request.text();
        if (text.trim().length > 0) {
          body = JSON.parse(text);
        }
      } catch {
        return jsonResponse(
          { ok: false, error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
          400,
        );
      }
    }

    const bodyObj = asObj(body);
    const explicitHostId =
      url.searchParams.get("host_id")?.trim() ||
      url.searchParams.get("hostId")?.trim() ||
      asStr(bodyObj?.["host_id"]) ||
      asStr(bodyObj?.["hostId"]);

    const forumRead = method === "GET" && ["/v1/forum", "/v1/forum/snapshot", "/v1/forum/threads"].includes(relaySubPath);
    const forumWrite = method === "POST" && (relaySubPath === "/v1/forum/posts" || /^\/v1\/forum\/questions\/[A-Za-z0-9_-]+\/answer$/.test(relaySubPath));
    if (forumRead || forumWrite) {
      const query = forumHostQuery(url.searchParams, forumRead && relaySubPath === "/v1/forum");
      if (!query) return jsonResponse({ error: "Select one Forum thread and post for this page" }, 400);
      if (!explicitHostId && this.hosts.size > 1) return jsonResponse({ error: "Select a Forum host" }, 409);
      const host = this.selectTargetHost({ explicitHostId });
      if (!host) return jsonResponse({ error: "Forum host is offline" }, 503);
      return this.dispatchRpcToHost(host, method, query.size ? `${relaySubPath}?${query}` : relaySubPath, body);
    }

    // POST /api/relay/v1/dispatch
    if (pathname === "/api/relay/v1/dispatch" && method === "POST") {
      if (!await this.freshSnapshots()) return this.snapshotRetry();
      const seenAccounts = new Set<string>();
      for (const connected of this.hosts.values()) for (const account of connected.accounts) {
        const id = asStr(account["id"]);
        if (id && seenAccounts.has(id)) return jsonResponse({ ok: false, error: { code: "SHARED_ACCOUNT_UNCOORDINATED", message: "This account is advertised by multiple hosts; choose separate host pools until shared capacity is coordinated." } }, 409);
        if (id) seenAccounts.add(id);
      }
      const projectKey =
        asStr(bodyObj?.["project_id"]) ??
        asStr(bodyObj?.["project"]) ??
        asStr(bodyObj?.["cwd"]);
      // The v1 native transport carries query items, without custom headers.
      if (url.searchParams.has("prompt_author")) {
        if (url.searchParams.size !== 1 || url.searchParams.get("prompt_author") !== "person"
            || !explicitHostId || explicitHostId !== bodyObj?.["host_id"] || bodyObj?.["hostId"] !== undefined
            || typeof bodyObj?.["prompt"] !== "string" || !bodyObj["prompt"].trim()
            || bodyObj["capture"] !== undefined || request.headers.has("origin")) {
          return jsonResponse({ error: "Confirm the selected host and prompt." }, 400);
        }
        return this.dispatchPersonPrompt(deviceId, explicitHostId, "/v1/dispatch", body);
      }
      const host = this.selectTargetHost({
        explicitHostId,
        projectIdOrPath: projectKey,
      });
      if (!host) {
        return jsonResponse(
          { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host available for dispatch." } },
          503,
        );
      }
      return this.dispatchRpcToHost(host, method, rpcPath, body);
    }

    // POST /api/relay/v1/probe
    if (pathname === "/api/relay/v1/probe" && method === "POST") {
      const host = this.selectTargetHost({ explicitHostId });
      if (!host) {
        return jsonResponse(
          { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host available for probe." } },
          503,
        );
      }
      return this.dispatchRpcToHost(host, method, rpcPath, body);
    }

    if (!explicitHostId && pathname.startsWith("/api/relay/v1/tasks/") &&
        !await this.freshSnapshots()) return this.snapshotRetry();
    // POST /api/relay/v1/tasks/:id/focus
    const taskFocusMatch = pathname.match(/^\/api\/relay\/v1\/tasks\/([^/]+)\/focus$/);
    if (taskFocusMatch && method === "POST") {
      const taskId = decodeURIComponent(taskFocusMatch[1]!);
      const host = this.selectTargetHost({ explicitHostId, taskId });
      if (!host) {
        return jsonResponse(
          { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host owns this task." } },
          503,
        );
      }
      return this.dispatchRpcToHost(host, method, rpcPath, body);
    }

    // DELETE /api/relay/v1/tasks/:id
    const taskDeleteMatch = pathname.match(/^\/api\/relay\/v1\/tasks\/([^/]+)$/);
    if (taskDeleteMatch && method === "DELETE") {
      const taskId = decodeURIComponent(taskDeleteMatch[1]!);
      const host = this.selectTargetHost({ explicitHostId, taskId });
      if (!host) {
        return jsonResponse(
          { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host owns this task." } },
          503,
        );
      }
      return this.dispatchRpcToHost(host, method, rpcPath, body);
    }

    return jsonResponse(
      { ok: false, error: { code: "NOT_FOUND", message: "Unknown relay endpoint." } },
      404,
    );
  }
}
