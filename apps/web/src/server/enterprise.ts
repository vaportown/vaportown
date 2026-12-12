// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  createCloudflareEmailAdapter,
  createD1AuthStore,
  enterpriseCalls,
  type CloudflareEmailBinding,
} from "@vaportown/adapters";
import type { EnterpriseAction, EnterpriseStatus } from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";
import {
  ENTERPRISE_REQUEST_TTL_MS,
  enterpriseStatus,
  isBookingUrl,
  renderEnterpriseEmail,
} from "@vaportown/domain";
import { isAppReviewEmail, resolveAppReviewConfig, type AppReviewEnv } from "./app-review";
import { createD1BillingStore, isEntitled } from "./billing-store";

export interface EnterpriseEnv extends AppReviewEnv {
  readonly DB?: D1DatabaseLike;
  readonly SEND_EMAIL?: CloudflareEmailBinding;
  readonly EMAIL_FROM?: string;
  readonly ENTERPRISE_BOOKING_URL?: string;
}

export function enterpriseReady<T extends EnterpriseEnv>(env: T): env is T & Required<Omit<EnterpriseEnv, keyof AppReviewEnv>> {
  return Boolean(env.DB && typeof env.SEND_EMAIL?.send === "function" && env.EMAIL_FROM?.trim()
    && isBookingUrl(env.ENTERPRISE_BOOKING_URL));
}

/** Only called inside the account's billing queue. A null action checks an
 * outstanding request after reconciliation, never creates a request. */
export async function updateEnterpriseCall(
  env: EnterpriseEnv,
  accountId: string,
  action: EnterpriseAction | null,
  nowMs: number,
): Promise<EnterpriseStatus> {
  if (!enterpriseReady(env)) return { state: "unavailable" };
  const calls = enterpriseCalls(env.DB, accountId);
  if (action?.action === "cancel") {
    await calls.cancel(action.requestedAtMs);
    return enterpriseStatus(await calls.read(), nowMs);
  }
  if (action?.action === "request") {
    await calls.request(nowMs, nowMs - ENTERPRISE_REQUEST_TTL_MS);
  }
  const request = await calls.read();
  const status = enterpriseStatus(request, nowMs);
  const resend = action?.action === "resend" && "canResend" in status && status.canResend
    && status.attemptedAtMs === action.attemptedAtMs;
  if (!request || (action?.action === "resend" ? !resend : status.state !== "waiting")) return status;

  // spec[impl vapor-pro.enforce.server] spec[impl vapor-pro.active.grace]
  // Account email comes only from the verified user. Neither checkout redirects
  // nor the App Review entitlement can authorize calendar access.
  const [user, subscription] = await Promise.all([
    createD1AuthStore(env.DB).getUserById(accountId),
    createD1BillingStore(env.DB).getSubscriptionByAccountId(accountId),
  ]);
  if (!user || isAppReviewEmail(resolveAppReviewConfig(env), user.email)) return { state: "unavailable" };
  if (!isEntitled(subscription, nowMs)) return status;

  // Cloudflare's send binding has no idempotency key. Reserve before sending,
  // and require an explicit resend after any ambiguous result.
  if (await calls.claim(request, nowMs)) {
    const result = await createCloudflareEmailAdapter(env.SEND_EMAIL, "live").send(
      renderEnterpriseEmail({ from: env.EMAIL_FROM, to: user.email, bookingUrl: env.ENTERPRISE_BOOKING_URL }),
    );
    await calls.finish(nowMs, result.ok);
  }
  return enterpriseStatus(await calls.read(), nowMs);
}
