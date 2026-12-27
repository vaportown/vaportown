// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import type { BillingPlanView } from "../server/stripe";

interface Props {
  readonly userId: string;
  readonly prices: readonly BillingPlanView[];
  readonly refresh: () => Promise<void>;
}

// spec[impl vapor-pro.plans.monthly-annual]
// spec[impl vapor-pro.price.from-billing]
export function FieldPlans({ userId, prices, refresh }: Props) {
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const [opening, setOpening] = useState<string>();
  const [error, setError] = useState("");
  const plans = prices.filter(p => p.currency === "usd" && Number.isSafeInteger(p.amountCents) && p.amountCents > 0);
  const cost = (cents: number) => new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
  const month = plans.find(p => p.id === "monthly");
  const year = plans.find(p => p.id === "annual");
  const saving = month && year ? month.amountCents * 12 - year.amountCents : 0;

  async function buy({ id, currency, amountCents }: BillingPlanView) {
    pending.current?.abort();
    const controller = pending.current = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]);
    setOpening(id);
    setError("");
    try {
      const res = await fetch("/api/field/checkout", {
        method: "POST", credentials: "same-origin", cache: "no-store", signal,
        headers: { "content-type": "application/json", "x-vapor-user-id": userId },
        body: JSON.stringify({ plan: id, currency, amountCents }),
      });
      const answer = await res.json() as { url?: string; active?: boolean; error?: { message?: string } };
      if (res.ok && answer.active) return await refresh();
      if (res.ok && answer.url && new URL(answer.url).origin === "https://checkout.stripe.com") {
        const session = await fetch("/api/auth/session", { cache: "no-store", signal });
        const active = await session.json() as { user?: { id: string } };
        if (!session.ok || active.user?.id !== userId) return await refresh();
        if (!signal.aborted) window.location.assign(answer.url);
        return;
      }
      setError(answer.error?.message ?? "Stripe couldn’t open checkout. Refresh and try again.");
    } catch {
      setError("Vapor lost the connection to checkout. Check your plan before trying again.");
    } finally {
      setOpening(undefined);
    }
  }

  return (
    <div className="field-offer">
      <p>Save selected decisions and notes from one computer. Search them from another, even when the first is off. You choose when to replace a saved copy.</p>
      <p>Vapor Pro includes 10 private boards with up to 200 records and 256 KiB each. Local Field stays free.</p>
      {plans.length ? (
        <>
          <div className="field-prices">
            {plans.map(p => (
              <button key={p.id} type="button" disabled={!!opening} onClick={() => void buy(p)}>
                <span>{p.id === "annual" ? "Yearly" : "Monthly"}</span>
                <strong>{cost(p.amountCents)} <small>USD per {p.interval}</small></strong>
                <span>{opening === p.id ? "Opening Stripe…" : p.id === "annual" && saving > 0 ? `Save ${cost(saving)} a year →` : "Continue to Stripe →"}</span>
              </button>
            ))}
          </div>
          <p>Stripe shows the first charge before you subscribe. If it offers a 30-day trial, you’ll need a card. Your plan renews automatically. Cancel here before the next charge.</p>
        </>
      ) : <p>Prices are unavailable. Try again in a moment.</p>}
      {error && <p role="alert">{error}</p>}
      {(!!error || !plans.length) && <button type="button" className="plain" onClick={() => void refresh()}>Refresh plan</button>}
      <p><a href="/privacy#hosted-field">What Vapor stores</a></p>
    </div>
  );
}
