// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useLayoutEffect, useRef } from "react";
import { ENTERPRISE_BEN, ENTERPRISE_PRICE, ENTERPRISE_STEPS } from "../data/enterprise";
import { type BillingPlan, formatPlanPrice } from "../lib/billing-plans";
import "../styles/plans.css";

export function EnterpriseOffer() {
  return (
    <>
      <p className="plan-price">{ENTERPRISE_PRICE}</p>
      <p>
        Get hands-on help adopting the Vapor suite, coaching on managing agent
        swarms from Vapor creator <a className="sl-link" href={ENTERPRISE_BEN}>Ben Guo</a>,
        and priority for feature requests and support.
      </p>
    </>
  );
}

export function BookingSteps() {
  return (
    <ol className="plan-steps">
      {ENTERPRISE_STEPS.map((step) => <li key={step}>{step}</li>)}
    </ol>
  );
}

// spec[impl vapor-pro.price.from-billing]
export function PlanOptions({ plans, selected, onSelect, disabled }: {
  plans: readonly BillingPlan[];
  selected: BillingPlan;
  onSelect: (id: BillingPlan["id"]) => void;
  disabled: boolean;
}) {
  if (plans.length === 1) return <p className="plan-price">{formatPlanPrice(selected)}</p>;
  return (
    <fieldset className="plan-options" disabled={disabled}>
      <legend>Billing period</legend>
      {plans.map((plan) => (
        <label key={plan.id}>
          <input type="radio" name="plan" value={plan.id} checked={plan.id === selected.id}
            onChange={() => onSelect(plan.id)} />
          <span>{plan.id === "annual" ? "Yearly" : "Monthly"}</span>
          <strong>{formatPlanPrice(plan)}</strong>
        </label>
      ))}
    </fieldset>
  );
}

export const PAID_CHECKOUT_NOTICE = "This checkout has no free trial. Choose the plan again to continue at the listed price.";

// Render after the submitting control or form. A late reply must respect a move elsewhere.
export function PlanFeedback({ status, error }: { status: string | null; error: string | null }) {
  const reply = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = reply.current;
    const previous = element?.previousElementSibling;
    const action = previous?.matches("form, button") ? previous : previous?.querySelector(":scope > button");
    if (!element || !action) return;
    const focus = document.activeElement;
    if (focus && focus !== document.body && !action.contains(focus)) return;
    if (action.getBoundingClientRect().top < window.innerHeight && element.getBoundingClientRect().bottom > window.innerHeight) {
      element.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [status, error]);

  if (!status && !error) return null;
  return (
    <div ref={reply} className={`status-banner ${error ? "status-err" : "status-ok"}`} role={error ? "alert" : "status"}>
      {error ?? status}
    </div>
  );
}

export function BillingTerms({ selected, trial }: { selected: BillingPlan; trial: boolean }) {
  return (
    <p className="plan-note">
      {trial
        ? `Stripe asks for a payment method and charges ${formatPlanPrice(selected)} after 30 days unless you cancel. One free month per eligible customer.`
        : `Stripe charges ${formatPlanPrice(selected)}. Cancel anytime in Stripe.`}
    </p>
  );
}
