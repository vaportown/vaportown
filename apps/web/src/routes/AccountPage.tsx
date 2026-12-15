// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { rememberAuthReturn, consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "../components/NerdGlyph";
import type { EnterpriseAction, EnterpriseStatus } from "@vaportown/contracts";
import { BillingTerms, BookingSteps, EnterpriseOffer, PAID_CHECKOUT_NOTICE, PlanFeedback, PlanOptions } from "../components/PlanOptions";
import { EnterpriseCall } from "../components/EnterpriseCall";
import { BOOKING_PATH, BOOKING_REQUIREMENT } from "../data/enterprise";
import { type BillingPlan, fetchBillingPlans, formatPlanPrice } from "../lib/billing-plans";
import { refreshAnalyticsIdentity } from "../lib/analytics";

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
    const response = await fetch(path, { credentials: "same-origin", signal: signal ?? null });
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
        <p className="plan-price">{plans.map(formatPlanPrice).join(" or ")}</p>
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
  const [replyTo, setReplyTo] = useState<"email" | "checkout" | "portal" | "call" | null>(null);
  const [call, setCall] = useState<EnterpriseStatus | null>(null);
  const query = new URLSearchParams(window.location.search);
  const checkoutSuccess = query.get("checkout") === "success";
  const bookingPage = query.get("enterprise") === "1";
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
  async function refreshAll(status: string | null = null, sender: "call" | null = null) {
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
      if (sameViewer && sender) {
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
        window.history.replaceState({}, "", "/account");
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
        body: JSON.stringify({ email, intent: bookingPage ? "enterprise" : "account" }),
      });
      const data = (await res.json()) as MagicLinkResponse;
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error?.message ?? "Could not send sign-in link.");
      } else {
        setStatusMsg(`Check ${email} for a one-time verification link. Open it to ${bookingPage ? "sign in and request your call" : "continue to your account"}.`);
        setDevPreview(data.devPreview);
      }
    } catch {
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
        setErrorMsg(data.error?.message ?? "Verification failed.");
      } else {
        setDevPreview(undefined);
        consumeAuthReturn();
        refreshAnalyticsIdentity("signed-in");
        await refreshAll("Signed in.");
      }
    } catch {
      setErrorMsg("Verification failed. Request a new link and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBillingAction(endpoint: "/api/billing/portal" | "/api/billing/checkout") {
    beginAction(endpoint === "/api/billing/checkout" ? "checkout" : "portal");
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
        error?: { message?: string };
      };
      if (!res.ok || !data.ok || !data.url) {
        setErrorMsg(data.error?.message ?? "Billing redirect failed.");
        return;
      }
      // The page promised a free month but checkout will not include one:
      // say so and let the person choose again instead of redirecting.
      if (data.trial === false && endpoint === "/api/billing/checkout" && billing?.trialEligible) {
        setBilling((prev) => (prev ? { ...prev, trialEligible: false } : prev));
        setStatusMsg(PAID_CHECKOUT_NOTICE);
        return;
      }
      window.location.assign(data.url);
    } catch {
      setErrorMsg("Network error while contacting billing service.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevokeDevice(deviceId: string) {
    beginAction();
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
        await refreshAll("Device revoked.");
      }
    } catch {
      setErrorMsg("Network error while revoking device.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteAccount(event: FormEvent) {
    event.preventDefault();
    beginAction();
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

  return (
    <section className="panel t-dark plans">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Vapor account</div>
        <div className="section-head">
          <h1 className="section-title">
            {bookingPage ? "Book a call about Vapor Enterprise or commercial licensing"
              : session?.authenticated ? "Plan and devices" : "Sign in or create an account"}
          </h1>
          {session?.user ? (
            <div className="section-lead cta-row">
              <span>{session.user.email}</span>
              <button type="button" className="btn" onClick={() => void handleLogout()} disabled={submitting}>
                Sign out
              </button>
            </div>
          ) : bookingPage ? (
            <div className="section-lead">
              <p>{BOOKING_REQUIREMENT}</p>
              {session && <PublicProTerms />}
            </div>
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

        {loading && replyTo !== "call" ? (
          <div className="status-banner" role="status">Loading account…</div>
        ) : !session ? (
          <div className="status-banner" role="alert">
            Could not load your account.{" "}
            <button type="button" className="btn" disabled={busy} onClick={() => void refreshAll()}>Try again</button>
          </div>
        ) : !session.authenticated ? (
          <div className="auth-grid">
            <div className="auth-col-6">
              <h2>Verify your email</h2>
              <p>Enter the email you use for Vapor Pro or a new address to create your account.</p>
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
                <Link to="/auth" className="sl-link" onClick={() => rememberAuthReturn(bookingPage ? BOOKING_PATH : "/account")}>
                  Sign in with a passkey
                </Link>
                {bookingPage && <a className="sl-link" href="/account">Sign in without booking</a>}
              </div>
              {devPreview && (
                <button type="button" className="btn" disabled={busy}
                  onClick={() => void handleVerifyToken(devPreview.token)}>
                  Verify and sign in
                </button>
              )}
            </div>
            <div className="auth-col-6">
              {bookingPage ? (
                <>
                  <h2>Vapor Enterprise</h2>
                  <EnterpriseOffer />
                  <p className="plan-note">Booking a call does not start an Enterprise subscription.</p>
                  <BookingSteps />
                </>
              ) : (
                <>
                  <h2>Connect your devices with Vapor Pro</h2>
                  <p>Connect a Mac or Linux host through Cloud Relay. To check progress or answer Forum questions from an iPhone, you also need separate access to the iOS test build.</p>
                  <PublicProTerms />
                  <p>Choose your plan after sign-in.</p>
                  <div className="cta-row">
                    <Link to="/pricing" className="btn">Compare plans</Link>
                    <a href={BOOKING_PATH} className="sl-link">Book an Enterprise call</a>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="auth-grid">
            {callPosition === "first" && enterprise}
            <section className={enterprise ? "auth-col-6" : "auth-col-12"} aria-label="Subscription">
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
                    <a className="sl-link" href="/account">Return to account</a>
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
                        <p>Request a call before checkout, or <a className="sl-link" href="/account">continue without a call</a>.</p>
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
            {callPosition !== "first" && enterprise}

            <div className="auth-col-6 top-rule" style={{ paddingTop: 18 }}>
              <div className="meta" style={{ marginBottom: 12 }}>
                <span>
                  <strong>Connected devices{devices && <> ({devices.length})</>}</strong>
                </span>
              </div>

              {devices === null ? (
                <div className="status-banner status-err" role="alert">
                  Could not load paired devices. Refresh to try again.
                </div>
              ) : devices.length === 0 ? (
                <div className="status-banner status-banner-icon">
                  <NerdGlyph name="info" className="glyph-accent" />
                  <span>No devices paired.</span>
                </div>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  {devices.map((dev) => (
                    <div
                      key={dev.id}
                      className="kv-item"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 12,
                      }}
                    >
                      <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                        <div className="kv-val" style={{ fontWeight: 700 }}>
                          {dev.name}{" "}
                          <span
                            style={{
                              fontSize: "0.75rem",
                              textTransform: "uppercase",
                              opacity: 0.72,
                              whiteSpace: "nowrap",
                            }}
                          >
                            [{dev.kind}]
                          </span>
                        </div>
                        <div className="kv-key">
                          Last seen: {formatTimestamp(dev.lastSeenAtMs)}
                          {dev.hasPushToken
                            ? " · Notifications on"
                            : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={() => void handleRevokeDevice(dev.id)}
                      >
                        <NerdGlyph name="close" />
                        <span>Revoke</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="auth-col-6 top-rule" style={{ paddingTop: 18 }}>
              <div className="meta" style={{ marginBottom: 12 }}>
                <span>
                  <strong>Pairing instructions</strong>
                </span>
              </div>
              <div style={{ display: "grid", gap: 14 }}>
                <div className="kv-item">
                  <div className="kv-key">1. Pair a Mac or Linux host</div>
                  <div className="kv-val" style={{ marginTop: 6 }}>
                    <code>vapor login</code>
                  </div>
                  <div className="kv-key" style={{ marginTop: 6 }}>
                    Prints an 8-character pairing code and opens{" "}
                    <code>vapor.town/device</code> to approve.
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">2. Pair an iPhone with the iOS test build</div>
                  <div className="kv-key" style={{ marginTop: 6 }}>
                    If you have test access, open Vapor on your iPhone, tap{" "}
                    <strong>Sign in with vapor.town</strong>, and approve the
                    code on{" "}
                    <Link to="/device" style={{ textDecoration: "underline" }}>
                      /device
                    </Link>
                    . Enable notifications to receive rate-limit, handoff, and
                    blocked-session alerts.
                  </div>
                </div>
              </div>
            </div>

            <div className="auth-col-12 top-rule" style={{ paddingTop: 18 }}>
              <div className="meta" style={{ marginBottom: 12 }}>
                <span>
                  <strong>Delete account</strong>
                </span>
              </div>
              {!deleteOpen ? (
                <button type="button" className="btn" disabled={busy} onClick={() => setDeleteOpen(true)}>
                  <span>Delete my Vapor account</span>
                </button>
              ) : (
                <form onSubmit={handleDeleteAccount} className="field" style={{ gap: 12, maxWidth: 520 }}>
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
                    <button type="button" className="btn" disabled={busy} onClick={() => { setDeleteOpen(false); setDeleteConfirm(""); }}>
                      <span>Keep my account</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
