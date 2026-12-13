// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { rememberAuthReturn, consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ShortcutText } from "@vaportown/ui";
import { NerdGlyph } from "../components/NerdGlyph";
import { trackEvent } from "../lib/analytics";
import { type BillingPlan, fetchBillingPlans } from "../lib/billing-plans";
import { BillingTerms, BookingSteps, EnterpriseOffer, PlanOptions } from "../components/PlanOptions";
import { BOOKING_PATH, BOOKING_REQUIREMENT, COMMERCIAL_LICENSING } from "../data/enterprise";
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

const FREE_FEATURES = [
  "Unlimited local Claude Code, Codex, and Antigravity subscriptions",
  "Project Missions with editable briefs, fuel allowances, and session history",
  "In-place harness rotation at 5-hour and weekly limits",
  "Automatic Codex reset claiming and one-click Claude reset helper",
  "Vapor for Mac (⌘⇧V menu bar + ⌘O session window) and cross-platform CLI",
  "Vapor Browser with CLI and MCP tools, saved workflows, and desktop mode",
  "Hot-reloaded lifecycle hooks and routing plugins in ~/.config/vapor/plugins/",
] as const;

const PRO_FEATURES = [
  {
    title: "Cloud Relay",
    detail: "Connect Macs and Linux hosts over outbound HTTPS. No open ports required.",
  },
  {
    title: "Sessions on iPhone",
    detail: "If you have access to the iOS test build, check quota resets and reply to sessions on a paired host.",
  },
  {
    title: "Project Forum",
    detail: "Read and answer project questions from a paired device.",
  },
  {
    title: "Credentials stay local",
    detail: "Cloud Relay carries the workspace data you open or send. Provider tokens stay on your hosts.",
  },
] as const;

export function PricingPage() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [plansLoaded, setPlansLoaded] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [devPreview, setDevPreview] =
    useState<MagicLinkResponse["devPreview"]>(undefined);
  const [canceledNotice, setCanceledNotice] = useState(false);
  const [plans, setPlans] = useState<readonly BillingPlan[]>([]);
  const [planId, setPlanId] = useState<BillingPlan["id"]>("monthly");
  const selected = plans.find((p) => p.id === planId) ?? plans[0];
  // Checkout confirms trial eligibility after the visitor signs in.
  // Set when checkout answers without a trial, even if status never loaded.
  const [trialDeclined, setTrialDeclined] = useState(false);
  const trialOffered = !trialDeclined && (billing ? billing.trialEligible : true);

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
    if (hash === "#enterprise" || hash === "#licensing") {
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
        error?: { message?: string };
      };
      if (!res.ok || !data.ok || !data.url) {
        setErrorMsg(
          data.error?.message ?? "Unable to start Stripe Checkout right now.",
        );
        return;
      }
      // The page promised a free month but checkout will not include one:
      // say so and let the person choose again instead of redirecting.
      if (data.trial === false && trialOffered) {
        setTrialDeclined(true);
        setStatusMsg("This email has already had a free month, so checkout starts a paid plan. Choose the plan again to continue.");
        return;
      }
      window.location.assign(data.url);
    } catch {
      setErrorMsg("Network error while creating checkout session.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePrimaryCta() {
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
        error?: { message?: string };
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error?.message ?? "Sign-in link could not be verified.");
        return;
      }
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
      setErrorMsg("Network error while verifying sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel t-dark plans">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Plans and pricing</div>
        <div className="section-head">
          <h1 className="section-title">
            Run free locally or connect your devices with Vapor Pro
          </h1>
          <p className="section-lead">
            Explore <a className="sl-link" href="#enterprise">Vapor Enterprise</a> for team support
            or <a className="sl-link" href="#licensing">commercial licensing</a> for your product.{" "}
            <Link className="sl-link" to="/account">Open your account</Link> to manage billing and devices.
          </p>
        </div>

        {canceledNotice && (
          <div className="status-banner" role="status">
            Checkout was canceled. No charge was made.{" "}
            <Link className="sl-link" to="/account">Return to your account</Link>
          </div>
        )}

        <div className="plan-grid">
          <article className="plan plan-pro">
            <h2>Vapor Pro</h2>
            <p>Run agents on a Mac or Linux host. Connect a second device through Cloud Relay.</p>
            {billing?.active || billing?.status === "past_due" ? (
              <>
                <p className="plan-price">
                  {billing.status === "past_due" ? "Payment due" : "Vapor Pro is active"} · {session?.user?.email}
                </p>
                <Link to="/account" className="btn btn-primary">Manage billing and devices</Link>
              </>
            ) : session?.authenticated && !billing ? (
              <Link to="/account" className="btn">Check your subscription</Link>
            ) : selected ? (
              <>
                <PlanOptions plans={plans} selected={selected} onSelect={setPlanId} disabled={busy} />
                {!showSignIn || session?.authenticated ? (
                  <button type="button" className="btn btn-primary" disabled={busy || !session}
                    onClick={() => void handlePrimaryCta()}>
                    <span>{busy ? "Preparing checkout…" : trialOffered ? "Start your free month" : "Start Vapor Pro"}</span>
                    <NerdGlyph name="arrowRight" />
                  </button>
                ) : (
                  <form onSubmit={handleRequestMagicLink} className="field">
                    <label htmlFor="pricing-email">Email address</label>
                    <input id="pricing-email" type="email" required className="input"
                      placeholder="you@domain.com" autoComplete="email" value={email}
                      onChange={(e) => setEmail(e.target.value)} />
                    <p className="plan-note">Verify your email to continue to Stripe Checkout.</p>
                    <button type="submit" className="btn btn-primary" disabled={busy || !email.trim()}>
                      <span>Send sign-in link</span>
                      <NerdGlyph name="arrowRight" />
                    </button>
                  </form>
                )}
                <BillingTerms selected={selected} trial={trialOffered} />
              </>
            ) : plansLoaded ? (
              <p role="alert">Pricing is unavailable. <a className="sl-link" href="/pricing">Reload pricing</a></p>
            ) : <p role="status">Loading pricing…</p>}

            {statusMsg && <div className="status-banner status-ok" role="status">{statusMsg}</div>}
            {errorMsg && <div className="status-banner status-err" role="alert">{errorMsg}</div>}
            {devPreview && (
              <button type="button" className="btn" disabled={busy}
                onClick={() => void verifyAndCheckout(devPreview.token)}>
                Verify and start checkout
              </button>
            )}
            <ul className="plan-features">
              {PRO_FEATURES.map((item) => (
                <li key={item.title}>
                  <NerdGlyph name="check" className="glyph-accent" />
                  <span><strong>{item.title}</strong>{item.detail}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className="plan" id="enterprise" tabIndex={-1}>
            <h2>Vapor Enterprise</h2>
            <EnterpriseOffer />
            <a className="btn" href={BOOKING_PATH}>
              <span>Book a call</span>
              <NerdGlyph name="arrowRight" />
            </a>
            <BookingSteps />
            <p className="plan-note">Booking a call does not start an Enterprise subscription.</p>
          </article>

          <article className="plan">
            <h2>Local</h2>
            <p className="plan-price">$0 · No account required</p>
            <p>Run Missions and switch between your own subscriptions for free on one machine.</p>
            <Link to="/download" className="btn"
              onClick={() => void trackEvent("download_cta_clicked", { cta_location: "pricing_local", cta_target: "download" })}>
              <span>Download Vapor</span>
              <NerdGlyph name="arrowRight" />
            </Link>
            <ul className="plan-features">
              {FREE_FEATURES.map((feature) => (
                <li key={feature}>
                  <NerdGlyph name="check" className="glyph-accent" />
                  <span><ShortcutText text={feature} /></span>
                </li>
              ))}
            </ul>
            <p className="plan-note">Source available under FSL-1.1-MIT.</p>
          </article>

          <article className="plan plan-licensing" id="licensing" tabIndex={-1}>
            <div>
              <h2>{COMMERCIAL_LICENSING.title}</h2>
              <p>
                {COMMERCIAL_LICENSING.description}{" "}
                <a className="sl-link" href={`${REPOS.vapor}/blob/main/LICENSE`}>{COMMERCIAL_LICENSING.source}</a>.
              </p>
            </div>
            <div>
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
