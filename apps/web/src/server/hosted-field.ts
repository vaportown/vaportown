// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { deleteHostedBoard, listHostedBoards, saveHostedBoard } from "@vaportown/adapters";
import { FIELD_LIMITS, parseFieldDelete, parseFieldSave, type UserRecord, type ClockPort } from "@vaportown/contracts";
import type { WorkerEnv } from "../worker";
import { isEntitled, type BillingDeviceStore } from "./billing-store";
import { listBillingPlans } from "./stripe";
import { createFixedWindowLimiter } from "./request-guards";
import { readLimitedBody } from "./user-pool-do";

const checkouts = createFixedWindowLimiter(10, 60_000);
const boardRequests = createFixedWindowLimiter(60, 60_000);

interface Owner {
  readonly user: UserRecord;
  readonly sessionId: string;
  readonly billingStore: BillingDeviceStore;
  readonly clock: ClockPort;
  readonly origin: string;
}

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const error = (status: number, code: string, message: string) => reply({ ok: false, error: { code, message } }, status);
const unavailable = () => error(503, "UNAVAILABLE", "Hosted Field couldn’t finish. Refresh before trying again.");
const changed = () => error(409, "CONFLICT", "This copy changed on another device. Refresh to see the latest version.");
const priceChanged = () => error(409, "PRICE_CHANGED", "The price changed. Refresh your plan before continuing.");
const expired = () => error(401, "UNAUTHORIZED", "Sign in again to open your boards.");

// spec[impl vapor-pro.price.from-billing]
// The browser confirms a quote. Only the account object can choose a Stripe customer or price ID.
async function checkout(env: WorkerEnv, owner: Owner, input: unknown) {
  if (input && typeof input === "object" && Object.keys(input).length === 1 && "check" in input && input.check === true) {
    return queuedCheckout(env, owner, null, null);
  }
  if (!input || typeof input !== "object" || Object.keys(input).length !== 3 ||
      !("plan" in input) || !("amountCents" in input) || !("currency" in input) ||
      (input.plan !== "monthly" && input.plan !== "annual")) {
    return error(400, "INVALID_PLAN", "Choose a monthly or annual plan.");
  }
  const monthly = env.STRIPE_PRICE_ID?.trim();
  const secretKey = env.STRIPE_SECRET_KEY?.trim();
  if (!monthly || !secretKey || !env.STRIPE_WEBHOOK_SECRET?.trim() || !env.USER_POOL_DO || !env.APP_ORIGIN) return unavailable();
  const annual = env.STRIPE_PRICE_ID_ANNUAL?.trim() || null;
  const plans = await listBillingPlans({ secretKey, priceIds: { monthly, annual },
    nowMs: owner.clock.nowMs(), fetchImpl: env.__fetchImpl });
  const quote = plans.find((plan) => plan.id === input.plan);
  if (!quote) return unavailable();
  if (quote.currency !== "usd" || quote.currency !== input.currency || quote.amountCents !== input.amountCents) {
    return priceChanged();
  }
  const sub = await owner.billingStore.getSubscriptionByAccountId(owner.user.id);
  if (isEntitled(sub, owner.clock.nowMs()) ||
      (sub?.stripeSubscriptionId && !["canceled", "incomplete_expired"].includes(sub.status))) {
    return error(409, "HAS_PLAN", "Check your plan in Account before starting another subscription.");
  }
  return queuedCheckout(env, owner, input.plan, input.plan === "annual" ? annual : monthly);
}

async function queuedCheckout(env: WorkerEnv, owner: Owner, plan: "annual" | "monthly" | null, priceId: string | null) {
  if (!env.USER_POOL_DO) return unavailable();
  const stub = env.USER_POOL_DO.get(env.USER_POOL_DO.idFromName(owner.user.id));
  const response = await stub.fetch(new Request("https://relay.internal/internal/checkout", {
    method: "POST",
    headers: { "content-type": "application/json", "x-vapor-account-id": owner.user.id, "x-vapor-app-origin": owner.origin },
    body: JSON.stringify({ email: owner.user.email, plan, priceId }),
  }));
  if (response.status === 409) {
    const { error: reason } = await response.json() as { error?: { code?: string } };
    if (reason?.code === "PRICE_CHANGED") return priceChanged();
    if (reason?.code === "PAYMENT_PROCESSING") {
      return error(409, "PAYMENT_PROCESSING", "No active plan confirmed. Check Stripe before starting another payment.");
    }
  }
  if (!response.ok) return unavailable();
  const { url } = await response.json() as { url?: string };
  if (url === owner.origin + "/account") return reply({ ok: true, active: true });
  if (!url || new URL(url).origin !== "https://checkout.stripe.com") return unavailable();
  return reply({ ok: true, url });
}

// spec[impl vapor-pro.enforce.server]
// Only a current subscription can publish. An owner can always export or remove an earlier copy.
export async function hostedField(request: Request, env: WorkerEnv, owner: Owner): Promise<Response> {
  if (!env.DB) return unavailable();
  const { sessionId, clock } = owner;
  const userId = owner.user.id;
  const scope = () => ({ accountId: userId, sessionId, nowMs: clock.nowMs() });
  const purchase = new URL(request.url).pathname === "/api/field/checkout";
  if (!(purchase ? checkouts : boardRequests).allow(userId, clock.nowMs())) {
    return error(429, "RATE_LIMIT", "Too many requests. Wait a minute, then try again.");
  }
  try {
    if (!purchase && request.method === "GET") {
      const boards = await listHostedBoards(env.DB, scope());
      return boards ? reply({ ok: true, userId, boards }) : expired();
    }
    if (request.method !== "POST" && (purchase || request.method !== "DELETE")) {
      return error(405, "METHOD", "Unsupported Field operation.");
    }
    const bytes = await readLimitedBody(request, purchase || request.method === "DELETE" ? 1024 : FIELD_LIMITS.bytes);
    if (!bytes) return error(413, "TOO_LARGE", "Select fewer records and try again.");
    let body: unknown;
    try {
      body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch {
      return error(400, "INVALID_JSON", "Choose a Field JSON file.");
    }
    if (purchase) return await checkout(env, owner, body);
    if (request.method === "DELETE") {
      const remove = parseFieldDelete(body);
      if (!remove) return error(400, "INVALID_BOARD", "Choose a saved board to delete.");
      const result = await deleteHostedBoard(env.DB, scope(), remove);
      if (result === "unauthorized") return expired();
      return result === "deleted" ? reply({ ok: true, userId }) : changed();
    }
    const save = parseFieldSave(body);
    if (!save) return error(400, "INVALID_BOARD", "Check the name and selected Field records.");
    const subscription = await owner.billingStore.getSubscriptionByAccountId(userId);
    if (!isEntitled(subscription, clock.nowMs())) {
      return error(403, "PLAN_REQUIRED", "Choose a plan or update your payment method before saving.");
    }
    const board = await saveHostedBoard(env.DB, scope(), save);
    if (board === "unauthorized") return expired();
    if (board === "conflict") return changed();
    if (board === "limit") return error(409, "BOARD_LIMIT", "Delete a board before saving another.");
    return reply({ ok: true, userId, board });
  } catch {
    // Board text, filenames, and billing responses are private.
    return unavailable();
  }
}
