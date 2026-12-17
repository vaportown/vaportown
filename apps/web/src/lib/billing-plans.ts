// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/** Vapor Pro plans as served by /api/billing/plans and /api/billing/status. */
export interface BillingPlan {
  readonly id: "monthly" | "annual";
  readonly interval: "month" | "year";
  readonly currency: string;
  readonly amountCents: number;
}

export function formatPlanAmount(plan: BillingPlan): string {
  const amount = plan.amountCents / 100;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: plan.currency.toUpperCase(),
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount} ${plan.currency.toUpperCase()}`;
  }
}

export function formatPlanPrice(plan: BillingPlan): string {
  return `${formatPlanAmount(plan)}/${plan.interval}`;
}

export async function fetchBillingPlans(options?: Pick<RequestInit, "signal" | "cache">): Promise<readonly BillingPlan[]> {
  try {
    const res = await fetch("/api/billing/plans", options);
    if (!res.ok) return [];
    const data = (await res.json()) as { plans?: BillingPlan[] };
    return Array.isArray(data.plans) ? data.plans : [];
  } catch {
    return [];
  }
}
