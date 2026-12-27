// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import type { BillingPlanId, BillingPlanView } from "../server/stripe";

interface Props {
  readonly userId: string;
  readonly prices: readonly BillingPlanView[];
  readonly preferred: BillingPlanId | undefined;
  readonly refresh: () => Promise<unknown>;
  readonly busy: boolean;
  readonly setBusy: (value: boolean) => void;
}

const cost = (cents: number) => new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
}).format(cents / 100);

export const cadence = (id: BillingPlanId) => id === "annual" ? "Yearly" : "Monthly";

export function offer(prices: readonly BillingPlanView[] | undefined, id: BillingPlanId) {
  if (!Array.isArray(prices)) return;
  return prices.find((p: BillingPlanView) => p?.id === id && p.currency === "usd" &&
    p.interval === (id === "annual" ? "year" : "month") &&
    Number.isSafeInteger(p.amountCents) && p.amountCents > 0) as BillingPlanView | undefined;
}

export const rate = (price: BillingPlanView) => cost(price.amountCents) + " USD per " + price.interval;

// spec[impl vapor-pro.plans.monthly-annual]
// spec[impl vapor-pro.price.from-billing]
export function FieldPlans({ userId, prices, preferred, refresh, busy, setBusy }: Props) {
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => { pending.current?.abort(); }, []);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const [chosen, choose] = useState(preferred);
  const month = offer(prices, "monthly");
  const year = offer(prices, "annual");
  const saving = month && year ? month.amountCents * 12 - year.amountCents : 0;
  const selected = chosen === "annual" ? year : chosen === "monthly" ? month : undefined;

  async function buy({ id, currency, amountCents }: BillingPlanView) {
    if (busy || pending.current) return;
    const controller = pending.current = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]);
    setBusy(true);
    setOpening(true);
    setError("");
    try {
      const res = await fetch("/api/field/checkout", {
        method: "POST", credentials: "same-origin", cache: "no-store", signal,
        headers: { "content-type": "application/json", "x-vapor-user-id": userId },
        body: JSON.stringify({ plan: id, currency, amountCents }),
      });
      const answer = await res.json() as { url?: string; active?: boolean; error?: { message?: string } };
      if (res.ok && answer.active) { await refresh(); return; }
      if (res.ok && answer.url && new URL(answer.url).origin === "https://checkout.stripe.com") {
        const session = await fetch("/api/auth/session", { cache: "no-store", signal });
        const active = await session.json() as { user?: { id: string } };
        if (!session.ok || active.user?.id !== userId) { await refresh(); return; }
        if (!signal.aborted) window.location.assign(answer.url);
        return;
      }
      setError(answer.error?.message ?? "Stripe couldn’t open checkout. Refresh and try again.");
    } catch {
      setError("Vapor lost the connection to checkout. Check your plan before trying again.");
    } finally {
      pending.current = null;
      setOpening(false);
      setBusy(false);
    }
  }

  async function reload() {
    setBusy(true);
    setError("");
    try { await refresh(); } finally { setBusy(false); }
  }

  return (
    <div className="field-offer">
      <p>Save the Field decisions and notes you choose. Search from another computer, even when the first is off.</p>
      {month || year ? (
        <form onSubmit={event => { event.preventDefault(); if (selected) void buy(selected); }}>
          <fieldset className="plan-options" disabled={busy}>
            <legend>Choose how often to pay</legend>
            {[month, year].map(p => p && (
              <label key={p.id}>
                <input type="radio" name="interval" value={p.id} checked={p.id === chosen}
                  onChange={() => { choose(p.id); setError(""); }} />
                <span>{cadence(p.id)}
                  {p.id === "annual" && saving > 0 && <small>Save {cost(saving)} a year</small>}
                </span>
                <strong>{cost(p.amountCents)} <small>USD per {p.interval}</small></strong>
              </label>
            ))}
          </fieldset>
          {chosen && !selected && <p role="status">The {cadence(chosen).toLowerCase()} price is unavailable. Refresh or choose another plan.</p>}
          <p className="plan-terms">Stripe shows your first charge and date. Eligible subscribers get 30 days free with a card. Your plan renews automatically. Cancel here before your next charge.</p>
          <button type="submit" className="continue" disabled={busy || !selected}>
            {opening ? "Opening Stripe…" : "Continue to Stripe"}
            {!opening && selected && <span>{cost(selected.amountCents)}/{selected.interval} →</span>}
          </button>
        </form>
      ) : <p role="status">Vapor couldn’t load prices. Your local boards are available without a plan.</p>}
      {error && <p role="alert">{error}</p>}
      {(!!error || (!month && !year) || (chosen && !selected)) &&
        <button type="button" disabled={busy} className="plain" onClick={() => void reload()}>Refresh plan</button>}
      <p className="plan-terms">Includes 10 private boards, each with up to 200 records and 256 KiB. You choose when to update them. <a href="/privacy#hosted-field">What Vapor stores</a></p>
      <a href="/pricing#field-sample">Try a sample board</a>
    </div>
  );
}
