// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  isSubscriptionActive,
  type BillingDeviceStore,
  type BillingInterval,
  type SubscriptionRecord,
} from "./billing-store";

export type BillingPlanId = "monthly" | "annual";

/** Price IDs for reconciling previous subscriptions. */
export interface VaporPriceIds {
  readonly monthly: string;
  readonly annual: string | null;
}

export function planForPriceId(priceIds: VaporPriceIds, priceId: string | null): BillingPlanId | null {
  if (!priceId) return null;
  if (priceId === priceIds.monthly) return "monthly";
  if (priceIds.annual && priceId === priceIds.annual) return "annual";
  return null;
}

export function intervalForPlan(plan: BillingPlanId): BillingInterval {
  return plan === "annual" ? "year" : "month";
}

function subscriptionEnded(status: string | null): boolean {
  return status === "canceled" || status === "incomplete_expired";
}

const STRIPE_API_BASE = "https://api.stripe.com/v1";
const DEFAULT_WEBHOOK_TOLERANCE_SECS = 300; // 5 minutes

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const normA = a.toLowerCase();
  const normB = b.toLowerCase();
  if (normA.length !== normB.length || normA.length === 0) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < normA.length; i++) {
    diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
  }
  return diff === 0;
}

export async function computeStripeSignatureHmac(
  payload: string,
  secret: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return bytesToHex(new Uint8Array(sig));
}

export async function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  nowSecs = Math.floor(Date.now() / 1000),
  toleranceSecs = DEFAULT_WEBHOOK_TOLERANCE_SECS,
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret) {
    return false;
  }

  let timestamp: number | null = null;
  const v1Signatures: string[] = [];

  for (const part of signatureHeader.split(",")) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (key === "t") {
      const parsed = Number(val);
      if (Number.isInteger(parsed) && parsed > 0) {
        timestamp = parsed;
      }
    } else if (key === "v1" && val.length > 0) {
      v1Signatures.push(val);
    }
  }

  if (timestamp === null || v1Signatures.length === 0) {
    return false;
  }

  if (Math.abs(nowSecs - timestamp) > toleranceSecs) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = await computeStripeSignatureHmac(signedPayload, webhookSecret);

  for (const candidate of v1Signatures) {
    if (constantTimeEqualHex(expected, candidate)) {
      return true;
    }
  }
  return false;
}

export interface StripeApiError {
  readonly message: string;
  readonly code?: string | undefined;
  readonly type?: string | undefined;
  readonly status: number;
}

async function stripeRequest<T>(
  secretKey: string,
  method: "GET" | "POST" | "DELETE",
  path: string,
  params?: Record<string, string>,
  fetchImpl: typeof fetch = fetch,
  idempotencyKey?: string,
): Promise<{ readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: StripeApiError }> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${secretKey}`,
  };

  if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;

  let body: string | undefined;
  if ((method === "POST" || method === "DELETE") && params) {
    const form = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      form.append(k, v);
    }
    body = form.toString();
    headers["content-type"] = "application/x-www-form-urlencoded";
  }

  const init: RequestInit = { method, headers };
  if (body !== undefined) {
    init.body = body;
  }
  const res = await fetchImpl(`${STRIPE_API_BASE}${path}`, init);

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // non-JSON error body
  }

  if (!res.ok) {
    const errObj =
      typeof parsed["error"] === "object" && parsed["error"] !== null
        ? (parsed["error"] as Record<string, unknown>)
        : null;
    return {
      ok: false,
      error: {
        status: res.status,
        message:
          typeof errObj?.["message"] === "string"
            ? errObj["message"]
            : `Stripe API request failed (${res.status})`,
        type: typeof errObj?.["type"] === "string" ? errObj["type"] : undefined,
        code: typeof errObj?.["code"] === "string" ? errObj["code"] : undefined,
      },
    };
  }

  return { ok: true, data: parsed as T };
}

export async function createStripePortalSession(opts: {
  readonly secretKey: string;
  readonly customerId: string;
  readonly appOrigin: string;
  readonly portalConfigId?: string | undefined;
  readonly fetchImpl?: typeof fetch | undefined;
}): Promise<
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly error: StripeApiError }
> {
  const origin = opts.appOrigin.replace(/\/+$/, "");
  const params: Record<string, string> = {
    customer: opts.customerId,
    return_url: `${origin}/account`,
  };
  if (opts.portalConfigId?.trim()) {
    params["configuration"] = opts.portalConfigId.trim();
  }

  const res = await stripeRequest<{ url: string | null }>(
    opts.secretKey,
    "POST",
    "/billing_portal/sessions",
    params,
    opts.fetchImpl,
  );

  if (!res.ok) {
    return res;
  }

  if (!res.data.url) {
    return {
      ok: false,
      error: { status: 502, message: "Stripe Billing Portal did not return a URL." },
    };
  }

  return { ok: true, url: res.data.url };
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return typeof val === "object" && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asString(val: unknown): string | null {
  return typeof val === "string" && val.length > 0 ? val : null;
}

function extractStripeId(val: unknown): string | null {
  if (typeof val === "string" && val.length > 0) return val;
  const obj = asRecord(val);
  return obj ? asString(obj["id"]) : null;
}

function extractAccountIdFromMetadata(obj: Record<string, unknown> | null): string | null {
  if (!obj) return null;
  const meta = asRecord(obj["metadata"]);
  return meta ? asString(meta["account_id"]) : null;
}

async function resolveAccountIdForStripeObject(
  store: BillingDeviceStore,
  obj: Record<string, unknown>,
  customerId: string | null,
  subscriptionId: string | null,
): Promise<string | null> {
  const fromMeta = extractAccountIdFromMetadata(obj);
  if (fromMeta) return fromMeta;

  const clientRef = asString(obj["client_reference_id"]);
  if (clientRef) return clientRef;

  if (subscriptionId) {
    const bySub = await store.getSubscriptionByStripeSubscriptionId(subscriptionId);
    if (bySub) return bySub.accountId;
  }

  if (customerId) {
    const byCust = await store.getSubscriptionByStripeCustomerId(customerId);
    if (byCust) return byCust.accountId;
  }

  return null;
}

export async function getStripeEventAccountId(event: StripeWebhookEvent, store: BillingDeviceStore): Promise<string | null> {
  const obj = asRecord(event.data?.object);
  if (!obj) return null;
  const customerId = extractStripeId(obj["customer"]);
  const subscriptionId = event.type.startsWith("customer.subscription.") ? asString(obj["id"]) : extractStripeId(obj["subscription"]);
  return resolveAccountIdForStripeObject(store, obj, customerId, subscriptionId);
}

export interface StripeWebhookEvent {
  readonly created: number;
  readonly id: string;
  readonly data?: { readonly object?: Record<string, unknown> };
  readonly type: string;
}

/** Reconcile from Stripe's current subscription, never from an out-of-order invoice snapshot. */
export async function handleStripeWebhookEvent(
  event: StripeWebhookEvent,
  store: BillingDeviceStore,
  nowMs: number,
  opts: { readonly secretKey: string; readonly priceIds: VaporPriceIds; readonly fetchImpl?: typeof fetch; readonly expectedAccountId?: string },
): Promise<{ readonly handled: boolean; readonly subscription: SubscriptionRecord | null; readonly previous: SubscriptionRecord | null }> {
  const unhandled = { handled: false, subscription: null, previous: null } as const;
  const obj = asRecord(event.data?.object);
  const supported = new Set([
    "checkout.session.completed", "customer.subscription.created", "customer.subscription.updated",
    "customer.subscription.deleted", "invoice.paid", "invoice.payment_failed",
  ]);
  if (!obj || !supported.has(event.type)) return unhandled;
  const parent = asRecord(obj["parent"]);
  const details = asRecord(parent?.["subscription_details"]);
  const subscriptionId = event.type.startsWith("customer.subscription.")
    ? asString(obj["id"])
    : extractStripeId(obj["subscription"]) ?? extractStripeId(details?.["subscription"]);
  if (!subscriptionId) return unhandled;

  const current = await stripeRequest<Record<string, unknown>>(
    opts.secretKey, "GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    undefined, opts.fetchImpl,
  );
  if (!current.ok) throw new Error(`Stripe subscription reconciliation failed (${current.error.status}).`);
  let subscription = current.data;
  if (asString(subscription["id"]) !== subscriptionId) throw new Error("Stripe returned a mismatched subscription.");
  const customerId = extractStripeId(subscription["customer"]);
  const accountId = await resolveAccountIdForStripeObject(store, subscription, customerId, subscriptionId);
  if (!accountId || !customerId) return unhandled;
  if (opts.expectedAccountId && accountId !== opts.expectedAccountId) throw new Error("Stripe account routing mismatch.");
  // A deleted account never gets billing rows back from a late webhook. If a
  // Vapor subscription still runs for it (a checkout that completed after the
  // deletion), cancel and refund it so nobody pays for a deleted account. A
  // missing row alone is not enough: deletion marks the Stripe customer first,
  // and only that mark lets this branch cancel anything.
  if (!(await store.accountExists(accountId))) {
    const liveItems = asRecord(subscription["items"]);
    const vaporItem = (Array.isArray(liveItems?.["data"]) ? liveItems["data"] : [])
      .map(asRecord).some((item) => planForPriceId(opts.priceIds, extractStripeId(item?.["price"])) !== null);
    const ended = subscriptionEnded(asString(subscription["status"]));
    if (!vaporItem) return unhandled;
    const customer = await stripeRequest<Record<string, unknown>>(
      opts.secretKey, "GET", `/customers/${encodeURIComponent(customerId)}`, undefined, opts.fetchImpl,
    );
    if (!customer.ok) throw new Error(`Stripe customer lookup failed (${customer.error.status}).`);
    if (!isDeletedAccountCustomer(customer.data, accountId)) {
      console.warn(JSON.stringify({ event: "stripe_webhook_account_missing", subscriptionId, reason: "no_deletion_mark" }));
      return unhandled;
    }
    // Refund first, then cancel; both are idempotent, so a redelivered webhook
    // retries a failed refund even after the cancellation went through. Only a
    // subscription started after the mark is refunded: one that ran before the
    // deletion was canceled by it, and its past charges stand.
    if (startedAfterDeletionMark(subscription, customer.data)) {
      const refunded = await refundLatestPaidInvoice({
        secretKey: opts.secretKey, invoiceId: extractStripeId(subscription["latest_invoice"]), fetchImpl: opts.fetchImpl,
      });
      if (!refunded.ok) throw new Error(`Stripe refund for a deleted account failed (${refunded.error.status}).`);
    }
    if (!ended) {
      const canceled = await stripeRequest<Record<string, unknown>>(
        opts.secretKey, "DELETE", `/subscriptions/${encodeURIComponent(subscriptionId)}`,
        { prorate: "false" }, opts.fetchImpl, `vapor-account-delete-${subscriptionId}`,
      );
      if (!canceled.ok && !(canceled.error.status === 404 || canceled.error.code === "resource_missing")) {
        throw new Error(`Stripe cancellation for a deleted account failed (${canceled.error.status}).`);
      }
    }
    return { handled: true, subscription: null, previous: null };
  }
  const existing = await store.getSubscriptionByAccountId(accountId);
  if (existing?.stripeCustomerId && existing.stripeCustomerId !== customerId) {
    throw new Error("Stripe customer does not match the linked account.");
  }
  const itemPlan = (item: Record<string, unknown> | null) => planForPriceId(opts.priceIds, extractStripeId(item?.["price"]));
  const entitling = (status: string | null) => isSubscriptionActive(status) || status === "past_due";
  if (existing?.stripeSubscriptionId && existing.stripeSubscriptionId !== subscriptionId) {
    const previous = await stripeRequest<Record<string, unknown>>(opts.secretKey, "GET", `/subscriptions/${encodeURIComponent(existing.stripeSubscriptionId)}`, undefined, opts.fetchImpl);
    if (!previous.ok) throw new Error("Current linked subscription could not be reconciled.");
    if (extractStripeId(previous.data["customer"]) !== customerId || asString(previous.data["id"]) !== existing.stripeSubscriptionId) throw new Error("Linked subscription customer mismatch.");
    const matches = (record: Record<string, unknown>) => {
      const items = asRecord(record["items"]);
      return Array.isArray(items?.["data"]) && items["data"].some((item) => itemPlan(asRecord(item)) !== null);
    };
    // A completed checkout can have a pending payment. An ended predecessor
    // must not hide that payment or make the account eligible to pay twice.
    const previousStatus = asString(previous.data["status"]);
    const previousActive = isSubscriptionActive(previousStatus) && matches(previous.data);
    const canReplace = subscriptionEnded(previousStatus) ||
      (!previousActive && isSubscriptionActive(asString(subscription["status"])));
    if (!canReplace || !matches(subscription)) subscription = previous.data;
  }
  const selectedSubscriptionId = asString(subscription["id"])!;
  const items = asRecord(subscription["items"]);
  const itemRows = Array.isArray(items?.["data"]) ? items["data"] : [];
  const matchingItem = itemRows.map(asRecord).find((item) => itemPlan(item) !== null) ?? null;
  // Ignore unrelated products sold from the same Stripe account.
  if (!matchingItem && existing?.stripeSubscriptionId !== selectedSubscriptionId) {
    return unhandled;
  }
  const plan = itemPlan(matchingItem);
  const status = asString(subscription["status"]) ?? "inactive";
  const periodEnd = subscription["current_period_end"] ?? matchingItem?.["current_period_end"];
  const trialEnd = subscription["trial_end"];
  const trialStart = subscription["trial_start"];
  const hadTrial = status === "trialing" || typeof trialEnd === "number" || typeof trialStart === "number";
  const record = await store.upsertSubscription({
    accountId, stripeCustomerId: customerId, stripeSubscriptionId: selectedSubscriptionId,
    plan: matchingItem && entitling(status) ? "pro" : "free", status,
    currentPeriodEndMs: typeof periodEnd === "number" && Number.isFinite(periodEnd) ? periodEnd * 1000 : null,
    cancelAtPeriodEnd: subscription["cancel_at_period_end"] === true,
    billingInterval: plan ? intervalForPlan(plan) : (existing?.billingInterval ?? null),
    trialEndsAtMs: typeof trialEnd === "number" && Number.isFinite(trialEnd) ? trialEnd * 1000 : null,
    ...(hadTrial ? { trialUsedAtMs: nowMs } : {}),
    // Grace starts the first time we observe past_due and ends when it clears.
    // It starts at Stripe's event time, but never more than an hour back, so a
    // replayed or long-delayed event cannot cut the grace short.
    pastDueSinceMs: status === "past_due"
      ? (existing?.status === "past_due" && existing.pastDueSinceMs !== null
        ? existing.pastDueSinceMs
        : pastDueStartMs(event.created, nowMs))
      : null,
    updatedAtMs: nowMs,
  });
  return { handled: true, subscription: record, previous: existing };
}

/** How far back a past_due event may start the grace clock. */
export const PAST_DUE_EVENT_MAX_AGE_MS = 60 * 60 * 1000;

/** Grace start for a newly past_due subscription: the event time, clamped to the last hour. */
export function pastDueStartMs(eventCreatedSecs: number, nowMs: number): number {
  const eventMs = Number.isSafeInteger(eventCreatedSecs) && eventCreatedSecs > 0 ? eventCreatedSecs * 1000 : nowMs;
  return Math.min(nowMs, Math.max(eventMs, nowMs - PAST_DUE_EVENT_MAX_AGE_MS));
}

/** Customer metadata key that account deletion sets before canceling anything. */
export const DELETED_ACCOUNT_METADATA_KEY = "vapor_deleted_at";

/** True only for a Stripe customer that account deletion marked for this account. */
export function isDeletedAccountCustomer(customer: Record<string, unknown>, accountId: string): boolean {
  // An empty account id names no account, so it can never match a mark.
  if (customer["deleted"] === true || accountId.length === 0) return false;
  const metadata = asRecord(customer["metadata"]);
  const mark = asString(metadata?.[DELETED_ACCOUNT_METADATA_KEY]);
  return Boolean(mark && /^\d+$/.test(mark) && asString(metadata?.["account_id"]) === accountId);
}

/** True when the subscription was created at or after the customer's deletion mark. */
export function startedAfterDeletionMark(subscription: Record<string, unknown>, customer: Record<string, unknown>): boolean {
  const raw = asString(asRecord(customer["metadata"])?.[DELETED_ACCOUNT_METADATA_KEY]);
  const mark = raw && /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  const created = subscription["created"];
  if (!Number.isSafeInteger(mark) || typeof created !== "number" || !Number.isFinite(created)) return false;
  // Stripe times are whole seconds; compare at that precision.
  return created >= Math.floor(mark / 1000);
}

/**
 * Remove the deletion mark again. Called when a deletion stops while the
 * account still exists, so a stale mark never outlives an abandoned attempt.
 */
export async function clearStripeCustomerDeletedMark(opts: {
  readonly secretKey: string;
  readonly customerId: string;
  readonly fetchImpl?: typeof fetch | undefined;
}): Promise<{ readonly ok: true } | { readonly ok: false; readonly error: StripeApiError }> {
  const res = await stripeRequest<Record<string, unknown>>(
    opts.secretKey, "POST", `/customers/${encodeURIComponent(opts.customerId)}`,
    { [`metadata[${DELETED_ACCOUNT_METADATA_KEY}]`]: "" }, opts.fetchImpl,
  );
  if (res.ok || res.error.status === 404 || res.error.code === "resource_missing") return { ok: true };
  return res;
}

/**
 * Mark a Stripe customer as belonging to a deleted account. Runs first in the
 * deletion billing step; it is the evidence the webhook needs before it
 * cancels a subscription that started after the account was gone.
 */
export async function markStripeCustomerDeleted(opts: {
  readonly secretKey: string;
  readonly customerId: string;
  readonly nowMs: number;
  readonly fetchImpl?: typeof fetch | undefined;
}): Promise<{ readonly ok: true } | { readonly ok: false; readonly error: StripeApiError }> {
  const res = await stripeRequest<Record<string, unknown>>(
    opts.secretKey, "POST", `/customers/${encodeURIComponent(opts.customerId)}`,
    { [`metadata[${DELETED_ACCOUNT_METADATA_KEY}]`]: String(Math.floor(opts.nowMs)) }, opts.fetchImpl,
  );
  if (res.ok) return { ok: true };
  // A customer removed in Stripe has no subscriptions left to charge.
  if (res.error.status === 404 || res.error.code === "resource_missing") return { ok: true };
  return res;
}

/**
 * Refund what a subscription's latest invoice collected. Used only for a
 * subscription that started after its account was deleted. Idempotent per
 * invoice. Reads the payment from Invoice Payments (API 2025-03-31.basil and
 * later) and falls back to the older `payment_intent` / `charge` fields.
 */
export async function refundLatestPaidInvoice(opts: {
  readonly secretKey: string;
  readonly invoiceId: string | null;
  readonly fetchImpl?: typeof fetch | undefined;
}): Promise<{ readonly ok: true; readonly refunded: boolean } | { readonly ok: false; readonly error: StripeApiError }> {
  if (!opts.invoiceId) return { ok: true, refunded: false };
  const invoice = await stripeRequest<Record<string, unknown>>(
    opts.secretKey, "GET", `/invoices/${encodeURIComponent(opts.invoiceId)}`, undefined, opts.fetchImpl,
  );
  if (!invoice.ok) return invoice;
  const paid = invoice.data["status"] === "paid" && typeof invoice.data["amount_paid"] === "number" && invoice.data["amount_paid"] > 0;
  if (!paid) return { ok: true, refunded: false };
  let paymentIntent: string | null = null;
  let charge: string | null = null;
  const payments = await stripeRequest<{ data?: unknown[] }>(
    opts.secretKey, "GET", `/invoice_payments?invoice=${encodeURIComponent(opts.invoiceId)}&limit=10`, undefined, opts.fetchImpl,
  );
  if (payments.ok) {
    for (const row of Array.isArray(payments.data.data) ? payments.data.data : []) {
      const record = asRecord(row);
      if (record?.["status"] !== "paid") continue;
      const payment = asRecord(record["payment"]);
      paymentIntent = extractStripeId(payment?.["payment_intent"]);
      charge = extractStripeId(payment?.["charge"]);
      if (paymentIntent || charge) break;
    }
  } else if (!(payments.error.status === 404 || payments.error.code === "resource_missing")) {
    return payments;
  }
  // Accounts pinned to an API version before basil still return these fields.
  paymentIntent ??= charge ? null : extractStripeId(invoice.data["payment_intent"]);
  charge ??= paymentIntent ? null : extractStripeId(invoice.data["charge"]);
  if (!paymentIntent && !charge) {
    console.warn(JSON.stringify({ event: "stripe_refund_payment_not_found", invoiceId: opts.invoiceId }));
    return { ok: true, refunded: false };
  }
  const refund = await stripeRequest<Record<string, unknown>>(
    opts.secretKey, "POST", "/refunds",
    { ...(paymentIntent ? { payment_intent: paymentIntent } : { charge: charge! }), reason: "requested_by_customer", "metadata[reason]": "account_deleted" },
    opts.fetchImpl, `vapor-account-delete-refund-${opts.invoiceId}`,
  );
  if (refund.ok) return { ok: true, refunded: true };
  if (refund.error.code === "charge_already_refunded") return { ok: true, refunded: false };
  return refund;
}

/**
 * During deletion, request cancellation for the matching Vapor prices in
 * the first 100 Stripe subscriptions. A later page can contain more matches.
 * Skip ended subscriptions and use a stable idempotency key for each request.
 */
export async function cancelAllStripeSubscriptions(opts: {
  readonly secretKey: string;
  readonly customerId: string;
  readonly linkedIds: readonly (string | null)[];
  readonly priceIds: VaporPriceIds;
  readonly fetchImpl?: typeof fetch | undefined;
}): Promise<{ readonly ok: true; readonly canceled: number } | { readonly ok: false; readonly error: StripeApiError }> {
  const listed = await stripeRequest<{ data?: unknown[] }>(
    opts.secretKey, "GET",
    `/subscriptions?customer=${encodeURIComponent(opts.customerId)}&status=all&limit=100`,
    undefined, opts.fetchImpl,
  );
  if (!listed.ok) return listed;
  let canceled = 0;
  // Include a completed checkout even when its price prevented the webhook
  // from linking it. Unknown prices and missing rows cannot prove an end.
  const unresolved = new Set(opts.linkedIds);
  unresolved.delete(null);
  for (const row of Array.isArray(listed.data.data) ? listed.data.data : []) {
    const sub = asRecord(row);
    const id = asString(sub?.["id"]);
    const status = asString(sub?.["status"]);
    if (!id) continue;
    if (subscriptionEnded(status)) {
      unresolved.delete(id);
      continue;
    }
    const items = asRecord(sub?.["items"]);
    const vapor = (Array.isArray(items?.["data"]) ? items["data"] : [])
      .some((item) => planForPriceId(opts.priceIds, extractStripeId(asRecord(item)?.["price"])) !== null);
    if (!vapor) continue;
    const res = await stripeRequest<Record<string, unknown>>(
      opts.secretKey, "DELETE", `/subscriptions/${encodeURIComponent(id)}`,
      { prorate: "false" }, opts.fetchImpl, `vapor-account-delete-${id}`,
    );
    // A subscription that ended between list and cancel is already in the desired state.
    if (!res.ok && !(res.error.status === 404 || res.error.code === "resource_missing")) return res;
    unresolved.delete(id);
    canceled++;
  }
  if (unresolved.size) return { ok: false, error: { status: 409, message: "Unconfirmed subscription." } };
  return { ok: true, canceled };
}

/**
 * Close an open Checkout Session so it can no longer start a subscription.
 * Return the subscription to check on completion or null on expiry.
 */
export async function expireCheckoutSession(opts: {
  readonly secretKey: string;
  readonly sessionId: string;
  readonly fetchImpl?: typeof fetch | undefined;
}): Promise<{ readonly ok: true; readonly subscriptionId: string | null } | { readonly ok: false; readonly error: StripeApiError }> {
  const path = `/checkout/sessions/${encodeURIComponent(opts.sessionId)}`;
  const expired = { ok: true, subscriptionId: null } as const;
  const read = () => stripeRequest<Record<string, unknown>>(opts.secretKey, "GET", path, undefined, opts.fetchImpl);
  let current = await read();
  if (!current.ok) {
    if (current.error.status === 404 || current.error.code === "resource_missing") return expired;
    return current;
  }
  if (current.data["status"] === "open") {
    const close = await stripeRequest<Record<string, unknown>>(opts.secretKey, "POST", `${path}/expire`, {}, opts.fetchImpl);
    if (close.ok && close.data["status"] === "expired") return expired;
    // Stripe may have completed the subscription before expiry.
    current = await read();
    if (!current.ok) return current;
  }
  if (current.data["status"] === "expired") return expired;
  const id = current.data["status"] === "complete" && extractStripeId(current.data["subscription"]);
  return id ? { ok: true, subscriptionId: id } : { ok: false, error: { status: 409, message: "Unconfirmed subscription." } };
}
