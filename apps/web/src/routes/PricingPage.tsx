// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { rememberAuthReturn, consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "../components/NerdGlyph";
import { refreshAnalyticsIdentity, trackEvent } from "../lib/analytics";
import { type BillingPlan, fetchBillingPlans } from "../lib/billing-plans";
import { BillingTerms, BookingSteps, EnterpriseOffer, PAID_CHECKOUT_NOTICE, PlanFeedback, PlanOptions } from "../components/PlanOptions";
import { BOOKING_PATH, BOOKING_REQUIREMENT, COMMERCIAL_LICENSING } from "../data/enterprise";
import { CLI_TERMS, FREE_FEATURES, PRICING, PRO_FEATURES } from "../data/plan-features";
import { REPOS } from "../data/product";

interface SessionResponse {
  readonly authenticated: boolean;
  readonly authMode: "live" | "dev";
  readonly user: { readonly id: string; readonly email: string } | null;
}

interface BillingStatusResponse {
  readonly trialEligible: boolean;
  readonly status: string;
  readonly active: boolean;
  readonly cancelAtPeriodEnd: boolean;
  readonly currentPeriodEndMs: number | null;
  readonly configured: boolean;
  readonly plan: string;
}

interface MagicLinkResponse {
  readonly error?: { readonly code: string; readonly message: string };
  readonly devPreview?: {
    readonly token: string;
    readonly verifyUrl: string;
    readonly expiresAtMs: number;
  };
  readonly message?: string;
  readonly ok: boolean;
}

export function PricingPage() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [plansLoaded, setPlansLoaded] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const subscribe = useRef<HTMLButtonElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const restoreSubscribe = useRef(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [devPreview, setDevPreview] =
    useState<MagicLinkResponse["devPreview"]>(undefined);
  const [canceledNotice, setCanceledNotice] = useState(false);
  const [plans, setPlans] = useState<readonly BillingPlan[]>([]);
  // spec[impl vapor-pro.plans.monthly-annual]
  const [planId, setPlanId] = useState<BillingPlan["id"]>("monthly");
  const selected = plans.find((p) => p.id === planId) ?? plans[0];
  // Checkout confirms trial eligibility after the visitor signs in.
  // Set when checkout answers without a trial, even if status never loaded.
  const [trialDeclined, setTrialDeclined] = useState(false);
  const manageBilling = billing && (billing.active || billing.status === "past_due");
  const missingBilling = session?.authenticated && !billing;
  const trialOffered = !trialDeclined && (billing ? billing.trialEligible : true);

  useLayoutEffect(() => {
    if (showSignIn) {
      emailField.current?.focus();
      emailField.current?.form?.scrollIntoView({ block: "nearest", behavior: "instant" });
    } else if (restoreSubscribe.current) {
      subscribe.current?.focus();
    }
    restoreSubscribe.current = false;
  }, [showSignIn]);

  function closeEmailForm() {
    if (busy) return;
    setStatusMsg(null);
    setErrorMsg(null);
    setDevPreview(undefined);
    restoreSubscribe.current = true;
    setShowSignIn(false);
  }

  async function loadState(): Promise<{
    authenticated: boolean;
    billing: BillingStatusResponse | null;
  }> {
    try {
      const sRes = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (!sRes.ok) throw new Error();
      const sData = (await sRes.json()) as SessionResponse;
      setSession(sData);

      if (sData.authenticated) {
        const bRes = await fetch("/api/billing/status", {
          credentials: "same-origin",
        });
        if (bRes.ok) {
          const bData = (await bRes.json()) as BillingStatusResponse;
          setBilling(bData);
          return { authenticated: true, billing: bData };
        }
      } else {
        setBilling(null);
      }
      return { authenticated: sData.authenticated, billing: null };
    } catch {
      setErrorMsg("Unable to check your subscription. Reload this page to try again.");
      return { authenticated: false, billing: null };
    }
  }

  useEffect(() => {
    // Pricing can mount after the browser and app shell look for the fragment.
    const { hash } = window.location;
    if (hash === "#enterprise" || hash === "#licensing" || hash === "#cloud-relay") {
      const offer = document.getElementById(hash.slice(1));
      offer?.focus({ preventScroll: true });
      offer?.scrollIntoView({ block: "start", behavior: "instant" });
    }
    void fetchBillingPlans().then((plans) => { setPlans(plans); setPlansLoaded(true); });
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("plan");
    if (requested === "annual" || requested === "monthly") setPlanId(requested);
    if (params.get("checkout") === "canceled") {
      setCanceledNotice(true);
      void trackEvent("checkout_flow", {
        action: "canceled",
        plan: requested === "annual" ? "annual" : requested === "monthly" ? "monthly" : "unknown",
      });
    }
    const token = params.get("token");
    if (token) {
      void verifyAndCheckout(token);
      window.history.replaceState({}, "", "/pricing");
    } else {
      void loadState().then((state) => {
        if (params.get("checkout") === "resume" && state.authenticated && state.billing && !state.billing.active && state.billing.status !== "past_due") {
          void startCheckout(requested === "annual" ? "annual" : "monthly");
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startCheckout(plan: BillingPlan["id"] = selected?.id ?? "monthly") {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    void trackEvent("checkout_flow", { action: "started", plan });
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        trial?: boolean;
        error?: { code?: string; message?: string };
      };
      if (!res.ok || !data.ok || !data.url) {
        const reason = (data.error?.code ?? `http_${res.status}`).toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 32) || "checkout_error";
        void trackEvent("checkout_flow", { action: "failed", plan, reason });
        setErrorMsg(
          data.error?.message ?? "Unable to start Stripe Checkout right now.",
        );
        return;
      }
      // The page promised a free month but checkout will not include one:
      // say so and let the person choose again instead of redirecting.
      if (data.trial === false && trialOffered) {
        setTrialDeclined(true);
        void trackEvent("checkout_flow", { action: "trial_declined", plan });
        setStatusMsg(PAID_CHECKOUT_NOTICE);
        return;
      }
      window.location.assign(data.url);
    } catch {
      void trackEvent("checkout_flow", { action: "failed", plan, reason: "network_error" });
      setErrorMsg("Network error while creating checkout session.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePrimaryCta() {
    setCanceledNotice(false);
    if (!session?.authenticated) {
      setShowSignIn(true);
      setErrorMsg(null);
      return;
    }
    await startCheckout();
  }

  async function handleRequestMagicLink(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setDevPreview(undefined);
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as MagicLinkResponse;
      if (!res.ok || !data.ok) {
        const reason = (data.error?.code ?? `http_${res.status}`).toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 32) || "request_failed";
        void trackEvent("auth_flow_failed", { method: "magic_link", reason });
        setErrorMsg(data.error?.message ?? "Could not send sign-in link.");
      } else {
        setStatusMsg(
          data.message ??
            "Check your inbox for a sign-in link. Once verified, you will continue directly to Stripe Checkout.",
        );
        rememberAuthReturn(`/pricing?checkout=resume&plan=${selected?.id ?? "monthly"}`);
        setDevPreview(data.devPreview);
      }
    } catch {
      void trackEvent("auth_flow_failed", { method: "magic_link", reason: "network_error" });
      setErrorMsg("Network error while sending sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyAndCheckout(token: string) {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: { code?: string; message?: string };
      };
      if (!res.ok || !data.ok) {
        const reason = (data.error?.code ?? `http_${res.status}`).toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 32) || "verify_failed";
        void trackEvent("auth_flow_failed", { method: "verify", reason });
        setErrorMsg(data.error?.message ?? "Sign-in link could not be verified.");
        return;
      }
      refreshAnalyticsIdentity("signed-in");
      setDevPreview(undefined);
      consumeAuthReturn();
      setShowSignIn(false);
      const loaded = await loadState();
      if (!loaded.billing || loaded.billing.status === "past_due") {
        setStatusMsg("Open your account to check your billing status.");
        return;
      }
      if (loaded.billing.active) {
        setStatusMsg("You are signed in and Vapor Pro is already active.");
        return;
      }
      await startCheckout();
    } catch {
      void trackEvent("auth_flow_failed", { method: "verify", reason: "network_error" });
      setErrorMsg("Network error while verifying sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel t-dark plans pricing">
      <link rel="stylesheet" href="/styles/pricing.css?v=008fa1906d47" precedence="page" />
      <div className="panel-inner">
        <div className="pricing-heading">
          <h1>Plans and pricing</h1>
          <nav aria-label="Pricing links">
            <a className="sl-link" href="#enterprise">Enterprise</a>
            <a className="sl-link" href="#licensing">Licensing</a>
            <Link className="sl-link" to="/account" aria-label="Open your account">Account</Link>
          </nav>
        </div>
        <p className="pricing-provider">{PRICING.provider}</p>

        {canceledNotice && (
          <div className="status-banner" role="status">
            Checkout was canceled. No charge was made.{" "}
            <Link className="sl-link" to="/account">Return to your account</Link>
          </div>
        )}

        <div className="plan-grid">
          <article className="pricing-free">
            <div>
              <h2>Free on one computer</h2>
              <p>{PRICING.local}</p>
            </div>
            <div className="pricing-download">
              <p className="plan-price" data-type="ui">$0 · No Vapor sign-in</p>
              <Link to="/download" className="btn"
                onClick={() => void trackEvent("download_cta_clicked", { cta_location: "pricing_local", cta_target: "download" })}>
                <span>Download Vapor</span>
                <NerdGlyph name="arrowRight" />
              </Link>
            </div>
          </article>

          <article className="plan-pro" id="cloud-relay" tabIndex={-1}>
            <div>
              <h2>Vapor Pro</h2>
              <p>{PRICING.remote}</p>
            </div>
            <div className="pricing-billing">
              {manageBilling ? (
                <>
                  <p className="plan-price" data-type="ui">
                    {billing.status === "past_due" ? "Payment due" : "Vapor Pro is active"} · {session?.user?.email}
                  </p>
                  <Link to="/account" className="btn btn-primary">Manage billing and devices</Link>
                </>
              ) : missingBilling ? (
                <Link to="/account" className="btn">Check your subscription</Link>
              ) : selected ? (
                <>
                  <PlanOptions plans={plans} selected={selected} onSelect={setPlanId} disabled={busy} />
                  {!showSignIn || session?.authenticated ? (
                    <button type="button" ref={subscribe} className="btn btn-primary" disabled={busy || !session}
                      onClick={() => void handlePrimaryCta()}>
                      <span>{busy ? "Preparing checkout…" : trialOffered ? "Start your free month" : "Start Vapor Pro"}</span>
                      <NerdGlyph name="arrowRight" />
                    </button>
                  ) : (
                    <form onSubmit={handleRequestMagicLink} className="field"
                      onKeyDown={(event) => {
                        if (event.key === "Escape" && !event.nativeEvent.isComposing) closeEmailForm();
                      }}>
                      <label htmlFor="pricing-email">Email address</label>
                      <input ref={emailField} id="pricing-email" type="email" required className="input"
                        placeholder="you@domain.com" autoComplete="email" value={email}
                        onChange={(e) => setEmail(e.target.value)} />
                      <p className="plan-note">Verify your email to continue to Stripe Checkout.</p>
                      <div className="pricing-form-actions">
                        <button type="submit" className="btn btn-primary" disabled={busy || !email.trim()}>
                          {busy ? <span>Sending…</span> : (
                            <span>Send sign-in link</span>
                          )}
                        </button>
                        <button type="button" className="btn" onClick={closeEmailForm} disabled={busy}>Back</button>
                      </div>
                    </form>
                  )}
                </>
              ) : plansLoaded ? (
                <p role="alert">Pricing is unavailable. <a className="sl-link" href="/pricing">Reload pricing</a></p>
              ) : <p role="status">Loading pricing…</p>}

              <PlanFeedback status={statusMsg} error={errorMsg} />
              {selected && !manageBilling && !missingBilling && <BillingTerms selected={selected} trial={trialOffered} />}
              {devPreview && (
                <button type="button" className="btn" disabled={busy}
                  onClick={() => void verifyAndCheckout(devPreview.token)}>
                  Verify and start checkout
                </button>
              )}
            </div>

            <div className="pricing-hosting">
              <p>{PRICING.hosting}</p>
              <Link className="sl-link" to="/docs/$slug" params={{ slug: "cloud-relay" }}>{PRICING.guide}</Link>
            </div>
          </article>

          <details className="pricing-features" data-example="pricing-features">
            <summary>Compare plan features</summary>
            <div>
              <section>
                <h3>Included with both plans</h3>
                <ul className="plan-features">
                  {FREE_FEATURES.map((feature) => <li key={feature}>{harnessText(feature)}</li>)}
                </ul>
                <p className="plan-note">{CLI_TERMS}</p>
              </section>
              <section>
                <h3>Vapor Pro adds</h3>
                <ul className="plan-features">
                  {PRO_FEATURES.map(({ title, parts }) => (
                    <li key={title}>
                      <strong>{title}.</strong>{" "}
                      {parts.map((part) => typeof part === "string" ? harnessText(part) : (
                        <a className="sl-link" key={part.href} href={part.href}>{part.label}</a>
                      ))}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </details>
        </div>

        <div className="pricing-services">
          <article id="enterprise" tabIndex={-1}>
            <h2>Vapor Enterprise</h2>
            <EnterpriseOffer />
            <details data-example="pricing-booking">
              <summary>How booking works</summary>
              <BookingSteps />
              <p className="plan-note">Booking a call does not start an Enterprise subscription.</p>
            </details>
            <div className="pricing-booking">
              <a className="btn" href={BOOKING_PATH} aria-describedby="enterprise-requirement">
                <span>Book a call</span>
                <NerdGlyph name="arrowRight" />
              </a>
              <p className="plan-note" id="enterprise-requirement">{BOOKING_REQUIREMENT}</p>
            </div>
          </article>

          <article id="licensing" tabIndex={-1}>
            <h2>{COMMERCIAL_LICENSING.title}</h2>
            <p>
              {COMMERCIAL_LICENSING.description}{" "}
              <a className="sl-link" href={`${REPOS.vapor}/blob/main/LICENSE`}>{COMMERCIAL_LICENSING.source}</a>.
            </p>
            <div className="pricing-booking">
              <a className="btn" href={BOOKING_PATH} aria-describedby="licensing-requirement">
                <span>{COMMERCIAL_LICENSING.action}</span>
                <NerdGlyph name="arrowRight" />
              </a>
              <p className="plan-note" id="licensing-requirement">{BOOKING_REQUIREMENT}</p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
