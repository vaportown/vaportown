// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { rememberAuthReturn, consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "../components/NerdGlyph";
import { type BillingPlan, formatPlanPrice } from "../lib/billing-plans";
import { refreshAnalyticsIdentity } from "../lib/analytics";

interface SessionResponse {
  readonly authenticated: boolean;
  readonly authMode: "live" | "dev";
  readonly user: { readonly id: string; readonly email: string } | null;
}

interface BillingStatusResponse {
  readonly plan: string;
  readonly status: string;
  readonly active: boolean;
  readonly currentPeriodEndMs: number | null;
  readonly cancelAtPeriodEnd: boolean;
  readonly configured: boolean;
  readonly trialEligible: boolean;
  readonly trialEndsAtMs: number | null;
  readonly interval: "month" | "year" | null;
  readonly graceEndsAtMs: number | null;
  readonly plans: readonly BillingPlan[];
}

interface PublicDevice {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly hostId: string | null;
  readonly hasPushToken: boolean;
  readonly apnsEnvironment: string | null;
  readonly lastSeenAtMs: number;
  readonly createdAtMs: number;
}

interface MagicLinkResponse {
  readonly ok: boolean;
  readonly message?: string;
  readonly error?: { readonly message: string };
  readonly devPreview?: {
    readonly token: string;
    readonly verifyUrl: string;
  };
}

function formatTimestamp(ms: number): string {
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return String(ms);
  }
}

export function AccountPage() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [devices, setDevices] = useState<readonly PublicDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [email, setEmail] = useState("");
  const [devPreview, setDevPreview] =
    useState<MagicLinkResponse["devPreview"]>(undefined);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState(false);
  const [planId, setPlanId] = useState<BillingPlan["id"]>("monthly");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleted, setDeleted] = useState(false);

  async function refreshAll() {
    setLoading(true);
    try {
      const sRes = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (!sRes.ok) {
        setSession(null);
        setBilling(null);
        setDevices([]);
        return;
      }
      const sData = (await sRes.json()) as SessionResponse;
      setSession(sData);

      if (!sData.authenticated) {
        setBilling(null);
        setDevices([]);
        return;
      }

      const [bRes, dRes] = await Promise.all([
        fetch("/api/billing/status", { credentials: "same-origin" }),
        fetch("/api/devices", { credentials: "same-origin" }),
      ]);

      if (bRes.ok) {
        setBilling((await bRes.json()) as BillingStatusResponse);
      }
      if (dRes.ok) {
        const dData = (await dRes.json()) as { devices?: PublicDevice[] };
        setDevices(dData.devices ?? []);
      }
    } catch {
      setErrorMsg("Unable to load account details.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") {
      setCheckoutSuccess(true);
    }
    void refreshAll();
  }, []);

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
        setStatusMsg(data.message ?? "Sign-in link sent.");
        rememberAuthReturn("/account");
        setDevPreview(data.devPreview);
      }
    } catch {
      setErrorMsg("Network error while requesting sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyToken(token: string) {
    setBusy(true);
    setErrorMsg(null);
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
        setStatusMsg("Signed in.");
        await refreshAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleBillingAction(endpoint: "/api/billing/portal" | "/api/billing/checkout") {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: endpoint === "/api/billing/checkout" ? JSON.stringify({ plan: planId }) : "{}",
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
        setStatusMsg("This email has already had a free month, so checkout starts a paid plan. Choose the plan again to continue.");
        return;
      }
      window.location.assign(data.url);
    } catch {
      setErrorMsg("Network error while contacting billing service.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeDevice(deviceId: string) {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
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
        setStatusMsg("Device revoked.");
        await refreshAll();
      }
    } catch {
      setErrorMsg("Network error while revoking device.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAccount(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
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
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
        credentials: "same-origin",
      });
      refreshAnalyticsIdentity("signed-out");
      setStatusMsg("Signed out.");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  const subBadge = billing?.status === "trialing" && billing.active
    ? "Vapor Pro · free trial"
    : billing?.status === "past_due" && billing.active
      ? "Vapor Pro · payment failed"
      : billing?.active
        ? `Vapor Pro · ${billing.interval === "year" ? "yearly" : "monthly"}`
        : billing?.status === "past_due"
          ? "Past due"
          : "Free";
  const plans = billing?.plans ?? [];
  const selectedPlan = plans.find((p) => p.id === planId) ?? plans[0];

  return (
    <section className="panel t-dark">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Account and devices</div>

        <div className="section-head" style={{ marginBottom: 20 }}>
          <h1 className="section-title">Account and Cloud Relay</h1>
          <p className="section-lead">
            Manage your Vapor Pro subscription, paired Macs and Linux hosts, and
            Vapor for iOS devices.
          </p>
        </div>

        {checkoutSuccess && (
          <div className="status-banner status-banner-icon status-ok" style={{ marginBottom: 18 }}>
            <NerdGlyph name="pass" />
            <span>
              Welcome to Vapor Pro.{" "}
              {billing?.active ? "Your Cloud Relay is active." : "Your subscription is activating."}{" "}
              Pair a host with <code>vapor login</code> below.
            </span>
          </div>
        )}

        {deleted && (
          <div className="status-banner status-ok" style={{ marginBottom: 16 }}>
            Your Vapor account is deleted. Any subscription is canceled and
            every paired device is signed out.
          </div>
        )}
        {billing?.graceEndsAtMs && billing.active && (
          <div className="status-banner status-err" style={{ marginBottom: 16 }}>
            Your last payment failed. Vapor Pro stays on until{" "}
            {formatTimestamp(billing.graceEndsAtMs)}. Update your card in Manage
            billing to keep it.
          </div>
        )}
        {statusMsg && (
          <div className="status-banner status-ok" style={{ marginBottom: 16 }}>
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="status-banner status-err" style={{ marginBottom: 16 }}>
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="status-banner">Loading account state…</div>
        ) : !session?.authenticated ? (
          <div className="auth-grid">
            <div className="auth-col-6">
              <form
                onSubmit={handleRequestMagicLink}
                className="field"
                style={{ gap: 14 }}
              >
                <div className="field">
                  <label htmlFor="account-email">Sign in with email</label>
                  <input
                    id="account-email"
                    type="email"
                    required
                    className="input"
                    placeholder="you@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || !email.trim()}
                >
                  <span>Send sign-in link</span>
                  <NerdGlyph name="arrowRight" />
                </button>
              </form>

              {devPreview && (
                <div className="dev-preview-box" style={{ marginTop: 16 }}>
                  <div>
                    <strong>Dev mode:</strong> click to verify sign-in link:
                  </div>
                  <div className="cta-row" style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={() => void handleVerifyToken(devPreview.token)}
                    >
                      <NerdGlyph name="check" />
                      <span>Verify and sign in</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="auth-col-6">
              <div className="meta">
                <span>
                  <NerdGlyph name="shield" /> <strong>Account scope</strong>
                </span>
              </div>
              <div style={{ display: "grid", gap: 12, fontSize: "0.9rem", color: "var(--muted)" }}>
                <p style={{ margin: 0, lineHeight: 1.65 }}>
                  Local Vapor CLI, Vapor for Mac, and Vapor Browser require no account and run
                  free on one machine.
                </p>
                <p style={{ margin: 0, lineHeight: 1.65 }}>
                  Sign in here only to manage a Vapor Pro subscription, inspect Cloud Relay
                  hosts, or revoke paired Macs, Linux boxes, and iOS devices.
                </p>
                <div className="cta-row" style={{ marginTop: 4 }}>
                  <Link to="/pricing" className="btn">
                    <span>Compare Local and Pro</span>
                  </Link>
                  <Link to="/auth" className="btn">
                    <span>Passkey sign-in</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="auth-grid">
            <div className="auth-col-12">
              <div className="meta" style={{ marginBottom: 12 }}>
                <span>
                  <strong>Subscription</strong>
                </span>
                <button
                  type="button"
                  className="btn"
                  onClick={() => void handleLogout()}
                  disabled={busy}
                >
                  <span>Sign out</span>
                </button>
              </div>

              <div className="kv-grid" style={{ marginBottom: 16 }}>
                <div className="kv-item">
                  <div className="kv-key">Email</div>
                  <div className="kv-val">{session.user?.email}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">Plan</div>
                  <div className="kv-val">{subBadge}</div>
                </div>
                {billing?.trialEndsAtMs ? (
                  <div className="kv-item">
                    <div className="kv-key">Free trial ends</div>
                    <div className="kv-val">{formatTimestamp(billing.trialEndsAtMs)}</div>
                  </div>
                ) : null}
                <div className="kv-item">
                  <div className="kv-key">Current period end</div>
                  <div className="kv-val">
                    {billing?.currentPeriodEndMs
                      ? `${formatTimestamp(billing.currentPeriodEndMs)}${billing.cancelAtPeriodEnd ? " (canceling)" : ""}`
                      : "None"}
                  </div>
                </div>
              </div>

              <div className="cta-row">
                {billing?.active || billing?.status === "past_due" ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void handleBillingAction("/api/billing/portal")}
                  >
                    <span>Manage billing</span>
                    <NerdGlyph name="external" />
                  </button>
                ) : (
                  <>
                    {plans.length > 1 && plans.map((plan) => (
                      <button
                        key={plan.id}
                        type="button"
                        role="radio"
                        aria-checked={plan.id === selectedPlan?.id}
                        className="btn"
                        style={plan.id === selectedPlan?.id ? { borderColor: "currentColor" } : undefined}
                        onClick={() => setPlanId(plan.id)}
                      >
                        <span>{plan.id === "annual" ? "Yearly" : "Monthly"} · {formatPlanPrice(plan)}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy || plans.length === 0}
                      onClick={() =>
                        void handleBillingAction("/api/billing/checkout")
                      }
                    >
                      <span>
                        {billing?.trialEligible ? "Start your free month" : "Upgrade to Vapor Pro"}
                        {selectedPlan ? ` · ${formatPlanPrice(selectedPlan)}` : ""}
                      </span>
                      <NerdGlyph name="arrowRight" />
                    </button>
                  </>
                )}
                <Link to="/device" className="btn">
                  <span>Pair a device</span>
                </Link>
              </div>
            </div>

            <div className="auth-col-6 top-rule" style={{ paddingTop: 18 }}>
              <div className="meta" style={{ marginBottom: 12 }}>
                <span>
                  <strong>Connected devices ({devices.length})</strong>
                </span>
              </div>

              {devices.length === 0 ? (
                <div className="status-banner status-banner-icon">
                  <NerdGlyph name="info" className="glyph-accent" />
                  <span>No paired Macs or iOS devices yet.</span>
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
                  <div className="kv-key">2. Pair Vapor for iOS</div>
                  <div className="kv-key" style={{ marginTop: 6 }}>
                    Open Vapor on your iPhone, tap{" "}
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
                    This cancels any Vapor Pro subscription right away with no
                    refund for the rest of the period, signs out every paired
                    Mac, Linux host, and iPhone, and deletes your synced data.
                    Local Vapor keeps working. You cannot undo this.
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
