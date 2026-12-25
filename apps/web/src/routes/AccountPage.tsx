// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { rememberAuthReturn, consumeAuthReturn, IPHONE_BETA_PATH } from "../lib/auth-return";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "../components/NerdGlyph";
import type { EnterpriseAction, EnterpriseStatus } from "@vaportown/contracts";
import { BillingTerms, BookingSteps, EnterpriseOffer, PAID_CHECKOUT_NOTICE, PlanFeedback, PlanOptions } from "../components/PlanOptions";
import { EnterpriseCall } from "../components/EnterpriseCall";
import { CodeCopyButton } from "../components/CodeCopyButton";
import { IPhoneBeta } from "../components/IPhoneBeta";
import { BOOKING_PATH, BOOKING_REQUIREMENT, PORTAL_PATH } from "../data/enterprise";
import { type BillingPlan, fetchBillingPlans, formatPlanPrice } from "../lib/billing-plans";
import { refreshAnalyticsIdentity, trackEvent } from "../lib/analytics";
import "../styles/member.css";

interface SessionResponse {
  readonly authenticated: boolean;
  readonly authMode: "live" | "dev";
  readonly user: { readonly id: string; readonly email: string } | null;
}

interface BillingStatusResponse {
  readonly status: string;
  readonly cancelAtPeriodEnd: boolean;
  readonly graceEndsAtMs: number | null;
  readonly plan: string;
  readonly trialEligible: boolean;
  readonly active: boolean;
  readonly plans: readonly BillingPlan[];
  readonly currentPeriodEndMs: number | null;
  readonly interval: "month" | "year" | null;
  readonly configured: boolean;
  readonly trialEndsAtMs: number | null;
}

interface PublicDevice {
  readonly hasPushToken: boolean;
  readonly kind: string;
  readonly name: string;
  readonly id: string;
  readonly apnsEnvironment: string | null;
  readonly createdAtMs: number;
  readonly hostId: string | null;
  readonly lastSeenAtMs: number;
}

interface MagicLinkResponse {
  readonly error?: { readonly message: string };
  readonly devPreview?: {
    readonly token: string;
    readonly verifyUrl: string;
  };
  readonly message?: string;
  readonly ok: boolean;
}

function formatTimestamp(ms: number): string {
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return String(ms);
  }
}

async function readAccount<T>(path: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const timeout = AbortSignal.timeout(12000);
    const response = await fetch(path, {
      credentials: "same-origin", cache: "no-store", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    return response.ok ? await response.json() as T : null;
  } catch {
    return null;
  }
}

// spec[impl vapor-pro.price.from-billing]
function PublicProTerms() {
  const [plans, setPlans] = useState<readonly BillingPlan[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void fetchBillingPlans({ cache: "no-store", signal }).then((items) => {
      if (!signal.aborted) setPlans(items);
    });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div aria-live="polite">
      {!plans ? <p>Loading Pro prices…</p> : plans.length ? (
        <p className="plan-price" data-type="ui">{plans.map(formatPlanPrice).join(" or ")}</p>
      ) : (
        <div className="cta-row">
          <p>Pro pricing is unavailable.</p>
          <button className="btn" type="button" onClick={() => { setPlans(null); setAttempt((n) => n + 1); }}>
            Reload pricing
          </button>
        </div>
      )}
      {/* claim[pro.trial] */}
      <p>Eligible accounts get the first 30 days free.</p>
    </div>
  );
}

export function AccountPage() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [stale, setStale] = useState(false);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [devices, setDevices] = useState<readonly PublicDevice[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const busy = submitting || loading;

  const [email, setEmail] = useState("");
  const [devPreview, setDevPreview] =
    useState<MagicLinkResponse["devPreview"]>(undefined);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<"email" | "checkout" | "portal" | "call" | "devices" | "delete" | null>(null);
  const [call, setCall] = useState<EnterpriseStatus | null>(null);
  const query = new URLSearchParams(window.location.search);
  const checkoutSuccess = query.get("checkout") === "success";
  const bookingPage = query.get("enterprise") === "1";
  const iosPage = !bookingPage && !checkoutSuccess && query.get("ios") === "1";
  const returnPath = bookingPage ? BOOKING_PATH : iosPage ? IPHONE_BETA_PATH : PORTAL_PATH;
  const [callPosition, setCallPosition] = useState<"first" | "last" | null>(null);
  const callPanel = useRef<HTMLElement>(null);
  const revealCall = useRef(false);
  const [planId, setPlanId] = useState<BillingPlan["id"]>("monthly");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleted, setDeleted] = useState(false);

  function beginAction(target: typeof replyTo = null) {
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setReplyTo(target);
  }

  // A manual refresh can overlap sign-out, including while JSON is decoding.
  // Publish the session and its details together, only for the latest read.
  const refresh = useRef<AbortController | null>(null);
  const sessionChanged = useCallback(() => {
    refresh.current?.abort();
    setSession(null);
    setBilling(null);
    setCall(null);
    setDevices(null);
    setStale(true);
  }, []);
  async function refreshAll(status: string | null = null, sender: "call" | "devices" | null = null) {
    const position = window.scrollY;
    refresh.current?.abort();
    const controller = new AbortController();
    refresh.current = controller;
    const { signal } = controller;
    setReplyTo(sender);
    if (!sender || sender !== replyTo) setErrorMsg(null);
    setStatusMsg(status);
    setLoading(true);
    const current = await readAccount<SessionResponse>("/api/auth/session", signal);
    if (signal.aborted) return;
    const sameViewer = current?.authenticated && current.user && current.user.id === session?.user?.id;
    if (!sameViewer) {
      setReplyTo(null);
      setErrorMsg(null);
    }
    if (current?.authenticated) {
      if (iosPage) {
        setSession(current);
        setLoading(false);
        return;
      }
      const [plan, pairs, request] = await Promise.all([
        readAccount<BillingStatusResponse>("/api/billing/status", signal),
        readAccount<{ devices: PublicDevice[] }>("/api/devices", signal),
        readAccount<EnterpriseStatus>("/api/account/enterprise", signal),
      ]);
      if (signal.aborted) return;
      setBilling(plan);
      setDevices(pairs?.devices ?? null);
      // A returning visitor sees a pending call first. Keep the cards in place during a request.
      if (!sameViewer) {
        const pending = request && request.state !== "idle" && request.state !== "unavailable";
        setCallPosition(bookingPage || pending ? "first" : null);
      }
      if (sameViewer && sender === "call") {
        setCallPosition(slot => slot ?? "last");
        setErrorMsg(null);
        revealIfReading(position);
      }
      setCall(request);
    } else {
      setBilling(null);
      setDevices([]);
      setCall(null);
    }
    setSession(current);
    setLoading(false);
  }

  useEffect(() => {
    void refreshAll();
    return () => refresh.current?.abort();
  }, []);

  // A return from Stripe is a reason to check. Only the server can establish Pro.
  const awaitingPro = Boolean(checkoutSuccess && billing && !billing.active);
  // A failed status read after checkout says nothing about delivery. Keep billing
  // visible and retry the read without asking for another booking email.
  const missingCallStatus = checkoutSuccess && billing?.active === true && call === null;
  const awaitingMail = missingCallStatus || call?.state === "sending" || (billing?.active && call?.state === "waiting");
  useEffect(() => {
    if (busy || !session?.user || (!awaitingPro && !awaitingMail)) return;
    const controller = new AbortController();
    let timer: number;
    let remaining = 10;
    async function check() {
      const { signal } = controller;
      const [plan, request] = await Promise.all([
        missingCallStatus ? null : readAccount<BillingStatusResponse>("/api/billing/status", signal),
        readAccount<EnterpriseStatus>("/api/account/enterprise", signal),
      ]);
      if (signal.aborted) return;
      if (plan) setBilling(plan);
      if (request) setCall(request);
      if (--remaining > 0) timer = window.setTimeout(check, 3000);
    }
    timer = window.setTimeout(check, 2000);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [busy, session?.user, awaitingPro, awaitingMail, missingCallStatus]);

  function revealIfReading(position: number) {
    // A late response must not pull someone back after they moved on.
    const focus = document.activeElement;
    revealCall.current = window.scrollY === position &&
      (!focus || focus === document.body || callPanel.current?.contains(focus) === true);
  }

  useLayoutEffect(() => {
    if (busy || !revealCall.current) return;
    revealCall.current = false;
    const notice = callPanel.current?.querySelector<HTMLElement>('[role="alert"], [role="status"]');
    if (!notice) return;
    const { top, bottom } = notice.getBoundingClientRect();
    const header = document.querySelector(".ui-sticky-header")?.getBoundingClientRect().bottom ?? 0;
    if (top < header || bottom > window.innerHeight) {
      notice.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [busy, call, errorMsg, statusMsg]);

  async function updateCall(action: EnterpriseAction) {
    const position = window.scrollY;
    beginAction("call");
    setCallPosition(slot => slot ?? "last");
    try {
      const res = await fetch("/api/account/enterprise", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ accountId: session?.user?.id, ...action }),
      });
      if (!res.ok) throw new Error();
      const next = await res.json() as EnterpriseStatus;
      setCall(next);
      if (action.action === "cancel" && next.state === "idle") {
        setStatusMsg("Call request canceled.");
        window.history.replaceState({}, "", PORTAL_PATH);
      }
    } catch {
      setCall(null);
      setErrorMsg("Could not confirm your call request. Check its status before trying again.");
    } finally {
      revealIfReading(position);
      setSubmitting(false);
    }
  }

  async function handleRequestMagicLink(event: FormEvent) {
    event.preventDefault();
    beginAction("email");
    setDevPreview(undefined);
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, intent: bookingPage ? "enterprise" : iosPage ? "iphone_beta" : "account" }),
      });
      const data = (await res.json()) as MagicLinkResponse;
      if (!res.ok || !data.ok) {
        void trackEvent("auth_flow_failed", { method: "magic_link", reason: `http_${res.status}` });
        setErrorMsg(data.error?.message ?? "Could not send sign-in link.");
      } else {
        const next = bookingPage ? "sign in and request your call" : iosPage ? "continue to the iPhone beta page" : "continue to your account";
        setStatusMsg(`Check ${email} for a one-time verification link. Open it to ${next}.`);
        setDevPreview(data.devPreview);
      }
    } catch {
      void trackEvent("auth_flow_failed", { method: "magic_link", reason: "network_error" });
      setErrorMsg("Network error while requesting sign-in link.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyToken(token: string) {
    beginAction();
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
        void trackEvent("auth_flow_failed", { method: "verify", reason: `http_${res.status}` });
        setErrorMsg(data.error?.message ?? "Verification failed.");
      } else {
        setDevPreview(undefined);
        consumeAuthReturn();
        refreshAnalyticsIdentity("signed-in");
        await refreshAll("Signed in.");
      }
    } catch {
      void trackEvent("auth_flow_failed", { method: "verify", reason: "network_error" });
      setErrorMsg("Verification failed. Request a new link and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBillingAction(endpoint: "/api/billing/portal" | "/api/billing/checkout") {
    const isCheckout = endpoint === "/api/billing/checkout";
    const plan = selectedPlan?.id ?? "unknown";
    beginAction(isCheckout ? "checkout" : "portal");
    if (isCheckout) {
      void trackEvent("checkout_flow", { action: "started", plan });
    }
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: endpoint === "/api/billing/checkout" ? JSON.stringify({ plan: selectedPlan?.id }) : "{}",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        trial?: boolean;
        error?: { code?: string; message?: string };
      };
      if (!res.ok || !data.ok || !data.url) {
        const reason = (data.error?.code ?? `http_${res.status}`).toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 32) || "billing_error";
        void trackEvent("checkout_flow", {
          action: isCheckout ? "failed" : "portal_failed",
          plan: isCheckout ? plan : "unknown",
          reason,
        });
        setErrorMsg(data.error?.message ?? "Billing redirect failed.");
        return;
      }
      // The page promised a free month but checkout will not include one:
      // say so and let the person choose again instead of redirecting.
      if (data.trial === false && endpoint === "/api/billing/checkout" && billing?.trialEligible) {
        setBilling((prev) => (prev ? { ...prev, trialEligible: false } : prev));
        void trackEvent("checkout_flow", { action: "trial_declined", plan });
        setStatusMsg(PAID_CHECKOUT_NOTICE);
        return;
      }
      window.location.assign(data.url);
    } catch {
      void trackEvent("checkout_flow", {
        action: isCheckout ? "failed" : "portal_failed",
        plan: isCheckout ? plan : "unknown",
        reason: "network_error",
      });
      setErrorMsg("Network error while contacting billing service.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevokeDevice(deviceId: string) {
    beginAction("devices");
    try {
      const res = await fetch(`/api/devices/${encodeURIComponent(deviceId)}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: "{}",
        credentials: "same-origin",
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: { message?: string } };
        setErrorMsg(data.error?.message ?? "Failed to revoke device.");
      } else {
        await refreshAll("Device revoked.", "devices");
      }
    } catch {
      setErrorMsg("Network error while revoking device.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteAccount(event: FormEvent) {
    event.preventDefault();
    beginAction("delete");
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: deleteConfirm.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error?.message ?? "Deleting your account did not finish. Some of it, such as canceling your subscription, may already be done. Try again to finish.");
        return;
      }
      refreshAnalyticsIdentity("signed-out");
      setDeleted(true);
      setDeleteOpen(false);
      setDeleteConfirm("");
      await refreshAll();
    } catch {
      setErrorMsg("Network error while deleting the account. Try again to finish.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    refresh.current?.abort();
    setLoading(true);
    beginAction();
    try {
      const result = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
        credentials: "same-origin",
      });
      if (!result.ok) throw new Error();
      refreshAnalyticsIdentity("signed-out");
      setSession(null);
      setBilling(null);
      setDevices([]);
      setCall(null);
      setDeleteOpen(false);
      setDeleteConfirm("");
      setEmail("");
      await refreshAll("Signed out.");
    } catch {
      setLoading(false);
      setErrorMsg("Could not sign out. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const subBadge = billing?.status === "trialing" && billing.active
    ? "Vapor Pro · free trial"
    : billing?.status === "past_due" && billing.active
      ? "Vapor Pro · payment failed"
      : billing?.active
        ? billing.interval ? `Vapor Pro · ${billing.interval === "year" ? "yearly" : "monthly"}` : "Vapor Pro"
        : billing?.status === "past_due"
          ? "Past due"
          : "Local · Free";
  const plans = billing?.plans ?? [];
  const selectedPlan = plans.find((p) => p.id === planId) ?? plans[0];

  const reply = <PlanFeedback status={statusMsg} error={errorMsg} />;
  const pendingRequest = bookingPage && (!call || call.state === "idle" || call.state === "unavailable");
  const callReply = replyTo === "call" && (statusMsg || (!call && errorMsg)) ? reply : null;
  const showCall = bookingPage || callPosition !== null || (call ? call.state !== "unavailable" : missingCallStatus);
  const enterprise = session?.user && showCall && (
    <EnterpriseCall ref={callPanel} feedback={callReply}
      call={call} email={session.user.email} active={billing?.active} confirming={awaitingPro}
      busy={busy} onUpdate={(action) => void updateCall(action)} onRefresh={() => void refreshAll(null, "call")} />
  );

  if (stale) return (
    <section className="panel t-paper plans member-home">
      <div className="panel-inner member-guide">
        <h1 className="section-title">Your sign-in changed</h1>
        <p role="alert">Reload to check who’s signed in and see the current request.</p>
        <button className="btn btn-primary" type="button" onClick={() => window.location.reload()}>Reload page</button>
      </div>
    </section>
  );
  const beta = session?.user && (
    <IPhoneBeta key={session.user.id} user={session.user} busy={busy} primary={iosPage}
      privacyHref="/privacy#account" onStale={sessionChanged} />
  );
  const bookingFirst = !iosPage && callPosition === "first" && enterprise;

  // spec[impl ui.design.site-and-app]
  return (
    <section className="panel t-paper plans member-home">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Vapor account</div>
        <div className="section-head member-head">
          <h1 className="section-title">
            {bookingPage ? "Book a call about Vapor Enterprise or commercial licensing"
              : iosPage ? session?.authenticated ? "iPhone beta access" : "Request iPhone beta access"
              : session?.authenticated ? "Plan and devices" : "Sign in or create an account"}
          </h1>
          {session?.user ? (
            <div className="section-lead member-identity">
              <span><NerdGlyph name="verified" size="sm" /> {session.user.email}</span>
              <button type="button" className="btn" onClick={() => void handleLogout()} disabled={submitting}>
                Sign out
              </button>
            </div>
          ) : bookingPage ? (
            <div className="section-lead">
              <p>{BOOKING_REQUIREMENT}</p>
              {session && <PublicProTerms />}
            </div>
          ) : iosPage ? (
            <p className="section-lead">Testing is free. Sign in first, then choose whether to request an invitation.</p>
          ) : (
            <p className="section-lead">Manage billing, start Vapor Pro, or connect a Mac or Linux host.</p>
          )}
        </div>

        {checkoutSuccess && billing?.active && (
          <div className="status-banner status-banner-icon status-ok" role="status">
            <NerdGlyph name="pass" />
            <span>Vapor Pro is active. Pair a host with <code>vapor login</code>.</span>
          </div>
        )}
        {deleted && (
          <div className="status-banner status-ok" role="status">
            Your Vapor account is deleted. Paired devices are signed out.
            If you see a continuing subscription or an unexpected charge, email{" "}
            <a href="mailto:security@vapor.town">security@vapor.town</a>.
          </div>
        )}
        {billing?.graceEndsAtMs && billing.active && (
          <div className="status-banner status-err" role="alert">
            Your last payment failed. Vapor Pro stays on until{" "}
            {formatTimestamp(billing.graceEndsAtMs)}. Update your card in Manage
            billing to keep it.
          </div>
        )}
        {!replyTo && statusMsg && <div className="status-banner status-ok" role="status">{statusMsg}</div>}
        {!replyTo && errorMsg && <div className="status-banner status-err" role="alert">{errorMsg}</div>}

        {loading && replyTo !== "call" && replyTo !== "devices" ? (
          <div className="status-banner" role="status">Loading account…</div>
        ) : !session ? (
          <div className="status-banner" role="alert">
            Could not load your account.{" "}
            <button type="button" className="btn" disabled={busy} onClick={() => void refreshAll()}>Try again</button>
          </div>
        ) : !session.authenticated ? (
          <div className="member-entry">
            <div className="member-sign-in">
              <h2>Verify your email</h2>
              <p>{iosPage ? "Use the email where you’d like to receive an invitation." : "Use your Vapor email or enter a new address to get started."}</p>
              <form onSubmit={handleRequestMagicLink} className="field">
                <label htmlFor="account-email">Email address</label>
                <input id="account-email" type="email" required className="input" autoComplete="email"
                  placeholder="you@domain.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                <button type="submit" className="btn btn-primary" disabled={busy || !email.trim()}>
                  <span>Send verification link</span>
                </button>
              </form>
              {replyTo === "email" && reply}
              {bookingPage && <p className="plan-note">Opening this link requests a call. If you have Pro, Ben will email you his calendar link right away.</p>}
              <div className="cta-row">
                <Link to="/auth" className="sl-link" onClick={() => rememberAuthReturn(returnPath)}>
                  Sign in with a passkey
                </Link>
                {bookingPage && <a className="sl-link" href={PORTAL_PATH}>Sign in without booking</a>}
              </div>
              {devPreview && (
                <button type="button" className="btn" disabled={busy}
                  onClick={() => void handleVerifyToken(devPreview.token)}>
                  Verify and sign in
                </button>
              )}
            </div>
            <div className="member-guide">
              {bookingPage ? (
                <>
                  <h2>Vapor Enterprise</h2>
                  <EnterpriseOffer />
                  <p className="plan-note">Booking a call does not start an Enterprise subscription.</p>
                  <BookingSteps />
                </>
              ) : iosPage ? (
                <>
                  <h2>After you sign in</h2>
                  <p>Select <strong>Request iPhone beta access</strong> to send your request. Signing in alone never adds you.</p>
                  <p>No subscription is required. Invitations aren’t guaranteed. You can withdraw your request here at any time.</p>
                  <a href={PORTAL_PATH} className="sl-link">Go to plan and devices</a>
                </>
              ) : (
                <>
                  <h2>Connect your devices with Vapor Pro</h2>
                  <p>Connect a Mac or Linux host through Cloud Relay. To check progress or answer Forum questions from an iPhone, you also need separate access to the iOS test build.</p>
                  <PublicProTerms />
                  <div className="cta-row">
                    <Link to="/pricing" className="btn">Compare plans</Link>
                    <a href={BOOKING_PATH} className="sl-link">Book an Enterprise call</a>
                  </div>
                  <div className="member-guide-beta">
                    <a href={IPHONE_BETA_PATH} className="sl-link">Request iPhone beta access</a>
                    <p>Testing is free. No subscription required.</p>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : iosPage ? (
          <div className="member-entry">
            {beta}
            <div className="member-guide">
              <h2>How invitations work</h2>
              <p>If you’re invited, follow the instructions in the email to install the beta with TestFlight on your iPhone.</p>
              <p>Come back here to check or withdraw your request at any time.</p>
              <a href={PORTAL_PATH} className="sl-link">Plan and devices</a>
            </div>
          </div>
        ) : (
          <div className="member-dashboard">
            <div className={bookingFirst ? "member-primary" : "member-primary member-standard"}>
              {bookingFirst}
              <section className="member-plan" aria-label="Subscription">
                <h2>{awaitingPro ? "Confirming Vapor Pro" : billing ? subBadge : "Subscription"}</h2>
                {!billing ? (
                  <>
                    <p role="alert">Could not load your subscription.</p>
                    <button className="btn" type="button" disabled={busy} onClick={() => void refreshAll()}>Try again</button>
                  </>
                ) : awaitingPro ? (
                  <>
                    <p role="status">Waiting for Stripe to confirm your subscription. We’ll check for 30 seconds.</p>
                    <div className="cta-row">
                      <button className="btn" type="button" disabled={busy} onClick={() => void refreshAll()}>Refresh status</button>
                      <a className="sl-link" href={PORTAL_PATH}>Return to account</a>
                    </div>
                  </>
                ) : (
                  <>
                    {billing.trialEndsAtMs && <p>Free trial ends {formatTimestamp(billing.trialEndsAtMs)}.</p>}
                    {billing.currentPeriodEndMs && !billing.trialEndsAtMs && (
                      <p>{billing.cancelAtPeriodEnd ? "Subscription ends" : "Current period ends"} {formatTimestamp(billing.currentPeriodEndMs)}.</p>
                    )}
                    {!billing.active && billing.status !== "past_due" && (
                      <>
                        <p>Use Vapor Pro to follow sessions, send tasks, and answer Forum questions from your paired devices.</p>
                        {pendingRequest ? (
                          <p>Request a call before checkout, or <a className="sl-link" href={PORTAL_PATH}>continue without a call</a>.</p>
                        ) : billing.configured && selectedPlan ? (
                          <>
                            <PlanOptions plans={plans} selected={selectedPlan} onSelect={setPlanId} disabled={busy} />
                            <button type="button" className="btn btn-primary" disabled={busy}
                              onClick={() => void handleBillingAction("/api/billing/checkout")}>
                              <span>{billing.trialEligible ? "Start your free month" : "Upgrade to Vapor Pro"}</span>
                            </button>
                            {replyTo === "checkout" && reply}
                            <BillingTerms selected={selectedPlan} trial={billing.trialEligible} />
                          </>
                        ) : (
                          <>
                            <p role="alert">Pricing is unavailable.</p>
                            <button className="btn" type="button" disabled={busy} onClick={() => void refreshAll()}>Reload pricing</button>
                          </>
                        )}
                      </>
                    )}
                    {(billing.active || billing.status !== "inactive") && (
                      <>
                        <p>Manage payments, invoices, and your subscription in the Stripe customer portal.</p>
                        <div className="cta-row">
                          <button type="button" className="btn btn-primary" disabled={busy}
                            onClick={() => void handleBillingAction("/api/billing/portal")}>
                            <span>Manage billing</span>
                            <NerdGlyph name="external" />
                          </button>
                          {billing.active && <Link to="/device" className="btn">Pair a device</Link>}
                        </div>
                        {replyTo === "portal" && reply}
                      </>
                    )}
                  </>
                )}
              </section>
              <section className="member-devices" aria-labelledby="connected-devices">
                <h2 id="connected-devices">Connected devices{devices && <> ({devices.length})</>}</h2>
                {replyTo === "devices" && reply}
                {devices === null ? (
                  <>
                    <p role="alert">Could not load paired devices.</p>
                    <button type="button" className="btn" disabled={busy} onClick={() => void refreshAll(null, "devices")}>Reload devices</button>
                  </>
                ) : devices.length === 0 ? (
                  <div className="status-banner status-banner-icon">
                    <NerdGlyph name="info" className="glyph-accent" />
                    <span>No devices paired.</span>
                  </div>
                ) : (
                  <ul className="member-device-list">
                    {devices.map((dev) => (
                      <li key={dev.id}>
                        <div>
                          <strong id={`device-${dev.id}`}>{dev.name}</strong>
                          <span> [{dev.kind}]</span>
                          <p>Last seen {formatTimestamp(dev.lastSeenAtMs)}{dev.hasPushToken && " · Notifications on"}</p>
                        </div>
                        <button type="button" className="btn" disabled={busy} aria-describedby={`device-${dev.id}`}
                          onClick={() => void handleRevokeDevice(dev.id)}>
                          <NerdGlyph name="close" />
                          <span>Revoke</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {beta}
            </div>

            <section aria-labelledby="pairing-instructions" className="member-instructions">
              <h2 id="pairing-instructions">Pairing instructions</h2>
              <div>
                <div className="kv-key">1. Pair a Mac or Linux host</div>
                <div className="kv-val" style={{ marginTop: 6 }}>
                  <code>vapor login</code>
                  <CodeCopyButton text="vapor login" lang="shell" />
                </div>
                <p>Prints an 8-character pairing code. Approve it at <Link to="/device" className="sl-link">vapor.town/device</Link>.</p>
              </div>
              <div>
                <div className="kv-key">2. Pair an iPhone with the iOS test build</div>
                <p>Open Vapor on your iPhone, tap <strong>Sign in with vapor.town</strong>, and approve the code on{" "}
                  <Link to="/device" className="sl-link">the pairing page</Link>.</p>
              </div>
            </section>

            {!bookingFirst && enterprise}
            <section className="member-delete" aria-labelledby="delete-title">
              <h2 id="delete-title">Delete account</h2>
              {!deleteOpen ? (
                <button type="button" className="btn" disabled={busy} onClick={() => setDeleteOpen(true)}>
                  <span>Delete my Vapor account</span>
                </button>
              ) : (
                <form onSubmit={handleDeleteAccount} className="field">
                  <p className="kv-key">
                    Vapor requests cancellation of the Pro subscriptions it finds.
                    You won’t get a refund for the rest of a paid period. Deleting
                    your account signs out paired devices and removes your synced
                    data. Local Vapor keeps working. You cannot undo this.{" "}
                    <a href="/privacy#retention">Read about deletion and refunds</a>.
                  </p>
                  <div className="field">
                    <label htmlFor="delete-confirm">Type {session.user?.email} to confirm</label>
                    <input
                      id="delete-confirm"
                      type="email"
                      className="input"
                      autoComplete="off"
                      value={deleteConfirm}
                      onChange={(e) => setDeleteConfirm(e.target.value)}
                    />
                  </div>
                  <div className="cta-row">
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={busy || deleteConfirm.trim().toLowerCase() !== (session.user?.email ?? "").toLowerCase()}
                    >
                      <span>Delete account</span>
                    </button>
                    <button type="button" className="btn" disabled={busy} onClick={() => { setDeleteOpen(false); setDeleteConfirm(""); setErrorMsg(null); setReplyTo(null); }}>
                      <span>Keep my account</span>
                    </button>
                  </div>
                </form>
              )}
              {deleteOpen && replyTo === "delete" && reply}
            </section>
          </div>
        )}
      </div>
    </section>
  );
}
