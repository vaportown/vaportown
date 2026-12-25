// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { consumeAuthReturn, IPHONE_BETA_PATH } from "../lib/auth-return";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import type { MagicLinkIntent, SessionRecord, UserRecord } from "@vaportown/contracts";
import { BOOKING_PATH } from "../data/enterprise";
import { NerdGlyph } from "../components/NerdGlyph";
import { ReviewCodeSignIn } from "../components/ReviewCodeSignIn";
import { passkeysSupported, registerPasskey, signInWithPasskey } from "../lib/passkey-client";

interface PasskeyView {
  readonly label: string;
  readonly lastUsedAtMs: number | null;
  readonly createdAtMs: number;
  readonly credentialId: string;
  readonly verified: boolean;
}
import { refreshAnalyticsIdentity, trackEvent } from "../lib/analytics";

interface SessionPayload {
  readonly authenticated: boolean;
  readonly user: UserRecord | null;
  readonly passkeys: readonly PasskeyView[];
  readonly authMode: "live" | "dev";
  readonly session: SessionRecord | null;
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

interface GenericAuthResponse {
  readonly intent?: MagicLinkIntent;
  readonly session?: SessionRecord;
  readonly user?: UserRecord;
  readonly error?: { readonly code: string; readonly message: string };
  readonly ok: boolean;
}

export function AuthPage() {
  const [sessionState, setSessionState] = useState<SessionPayload | null>(null);
  const [email, setEmail] = useState("");
  const [magicLinkStatus, setMagicLinkStatus] = useState<string | null>(null);
  const [magicLinkError, setMagicLinkError] = useState<string | null>(null);
  const [devPreview, setDevPreview] =
    useState<MagicLinkResponse["devPreview"]>(undefined);
  const [busy, setBusy] = useState(false);

  const [passkeyLabel, setPasskeyLabel] = useState("This device");
  const [canUsePasskeys, setCanUsePasskeys] = useState(false);
  const [passkeyStatus, setPasskeyStatus] = useState<string | null>(null);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);

  async function refreshSession() {
    try {
      const res = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (res.ok) {
        const data = (await res.json()) as SessionPayload;
        setSessionState(data);
      }
    } catch {
      // Leave state unchanged if offline
    }
  }

  useEffect(() => {
    setCanUsePasskeys(passkeysSupported());
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    if (token) {
      void verifyToken(token);
      window.history.replaceState({}, "", "/auth");
    } else {
      void refreshSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleRequestMagicLink(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMagicLinkStatus(null);
    setMagicLinkError(null);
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
        setMagicLinkError(
          data.error ? `${data.error.code}: ${data.error.message}` : "Request failed.",
        );
      } else {
        setMagicLinkStatus(data.message ?? "Sign-in link sent. Check your inbox.");
        setDevPreview(data.devPreview);
      }
    } catch {
      void trackEvent("auth_flow_failed", { method: "magic_link", reason: "network_error" });
      setMagicLinkError("Network error while requesting sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyToken(token: string) {
    setBusy(true);
    setMagicLinkError(null);
    setMagicLinkStatus(null);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as GenericAuthResponse;
      if (!res.ok || !data.ok) {
        const reason = (data.error?.code ?? `http_${res.status}`).toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 32) || "verify_failed";
        void trackEvent("auth_flow_failed", { method: "verify", reason });
        setMagicLinkError(
          data.error ? `${data.error.code}: ${data.error.message}` : "Verification failed.",
        );
      } else {
        refreshAnalyticsIdentity("signed-in");
        setMagicLinkStatus("Sign-in link verified. Your session is active.");
        setDevPreview(undefined);
        const returnTo = consumeAuthReturn();
        // The verified link can open on a different browser or device.
        if (data.intent === "enterprise") window.location.assign(BOOKING_PATH);
        else if (data.intent === "iphone_beta") window.location.assign(IPHONE_BETA_PATH);
        else if (data.intent === "account") window.location.assign("/account");
        else if (returnTo) window.location.assign(returnTo);
        else await refreshSession();
      }
    } catch {
      void trackEvent("auth_flow_failed", { method: "verify", reason: "network_error" });
      setMagicLinkError("Network error while verifying sign-in link.");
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
      setMagicLinkStatus("Signed out.");
      setPasskeyStatus(null);
      setPasskeyError(null);
      await refreshSession();
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterPasskey(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setPasskeyStatus(null);
    setPasskeyError(null);
    try {
      const result = await registerPasskey(passkeyLabel.trim() || "Passkey");
      if (!result.ok) {
        void trackEvent("auth_flow_failed", { method: "passkey_register", reason: "rejected" });
        setPasskeyError(result.message);
      } else {
        setPasskeyStatus("Passkey added. You can use it to sign in next time.");
        await refreshSession();
      }
    } catch {
      void trackEvent("auth_flow_failed", { method: "passkey_register", reason: "network_error" });
      setPasskeyError("Network error while adding the passkey.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePasskeySignIn() {
    setBusy(true);
    setPasskeyStatus(null);
    setPasskeyError(null);
    try {
      const result = await signInWithPasskey();
      if (!result.ok) {
        void trackEvent("auth_flow_failed", { method: "passkey_signin", reason: "rejected" });
        setPasskeyError(result.message);
      } else {
        setPasskeyStatus("Signed in with your passkey.");
        refreshAnalyticsIdentity("signed-in");
        await refreshSession();
        const returnTo = consumeAuthReturn();
        if (returnTo) window.location.assign(returnTo);
      }
    } catch {
      void trackEvent("auth_flow_failed", { method: "passkey_signin", reason: "network_error" });
      setPasskeyError("Network error during passkey sign-in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel t-dark">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Account sign-in</div>

        <div className="section-head" style={{ marginBottom: 18 }}>
          <h1 className="section-title">Sign in to Vapor</h1>
          <p className="section-lead">
            Sign in with a passkey or a single-use email link to manage your Vapor Pro
            subscription, Cloud Relay hosts, and paired iOS devices.
          </p>
        </div>

        <div className="auth-grid">
          <div className="auth-col-12">
            <div className="meta">
              <span>
                <NerdGlyph name="shield" />{" "}
                <strong>
                  {sessionState?.authenticated ? "Active session" : "Session status"}
                </strong>
              </span>
              {sessionState?.authenticated && (
                <div className="cta-row" style={{ margin: 0 }}>
                  <Link to="/account" className="btn btn-primary">
                    <span>Account &amp; billing</span>
                    <NerdGlyph name="arrowRight" />
                  </Link>
                  <Link to="/device" className="btn">
                    <span>Pair a device</span>
                  </Link>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleLogout()}
                    disabled={busy}
                  >
                    <NerdGlyph name="lock" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>

            {sessionState?.authenticated && sessionState.user && sessionState.session ? (
              <div className="kv-grid">
                <div className="kv-item">
                  <div className="kv-key">Email</div>
                  <div className="kv-val">{sessionState.user.email}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">Account ID</div>
                  <div className="kv-val">{sessionState.user.id}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">Session ID</div>
                  <div className="kv-val">{sessionState.session.id}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">Expires</div>
                  <div className="kv-val">
                    v{sessionState.session.version} ·{" "}
                    {new Date(sessionState.session.expiresAtMs).toISOString()}
                  </div>
                </div>
              </div>
            ) : (
              <div className="status-banner status-banner-icon">
                <NerdGlyph name="info" className="glyph-accent" />
                <span>
                  Not signed in. Local Vapor CLI, Vapor for Mac, and Vapor
                  Browser require no account; sign in below only for Vapor Pro
                  billing and Cloud Relay pairing.
                </span>
              </div>
            )}
          </div>

          <div className="auth-col-6">
            <div className="meta" style={{ marginBottom: 12 }}>
              <span>
                <NerdGlyph name="key" /> <strong>Email sign-in link</strong>
              </span>
            </div>
            <form onSubmit={handleRequestMagicLink} className="field" style={{ gap: 14 }}>
              <div className="field">
                <label htmlFor="auth-email">Email address</label>
                <input
                  id="auth-email"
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
                <NerdGlyph name="arrowRight" />
                <span>Send sign-in link</span>
              </button>
            </form>

            {magicLinkStatus && (
              <div className="status-banner status-ok">{magicLinkStatus}</div>
            )}
            {magicLinkError && (
              <div className="status-banner status-err">{magicLinkError}</div>
            )}

            {!sessionState?.authenticated && (
              <ReviewCodeSignIn
                email={email}
                idPrefix="auth"
                onSignedIn={async () => {
                  refreshAnalyticsIdentity("signed-in");
                  setMagicLinkStatus("Signed in. Your session is active.");
                  await refreshSession();
                  const returnTo = consumeAuthReturn();
                  if (returnTo) window.location.assign(returnTo);
                }}
              />
            )}

            {devPreview && (
              <div className="dev-preview-box">
                <div>
                  <strong>Dev mode:</strong> single-use token generated locally
                  without external SMTP:
                </div>
                <div>Token: {devPreview.token}</div>
                <div>URL: {devPreview.verifyUrl}</div>
                <div className="cta-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void verifyToken(devPreview.token)}
                  >
                    <NerdGlyph name="check" />
                    <span>Verify sign-in link</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="auth-col-6">
            <div className="meta" style={{ marginBottom: 12 }}>
              <span>
                <NerdGlyph name="octKey" /> <strong>Passkey</strong>
              </span>
            </div>

            {!canUsePasskeys ? (
              <div className="status-banner status-banner-icon">
                <NerdGlyph name="info" className="glyph-accent" />
                <span>This browser does not support passkeys. Use an email sign-in link instead.</span>
              </div>
            ) : sessionState?.authenticated ? (
              <form onSubmit={handleRegisterPasskey} className="field" style={{ gap: 10 }}>
                <div className="field">
                  <label htmlFor="passkey-label">Passkey name</label>
                  <input
                    id="passkey-label"
                    type="text"
                    className="input"
                    maxLength={80}
                    value={passkeyLabel}
                    onChange={(e) => setPasskeyLabel(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn" disabled={busy}>
                  <NerdGlyph name="octKey" />
                  <span>Add a passkey</span>
                </button>
              </form>
            ) : (
              <div className="field" style={{ gap: 10 }}>
                <p className="kv-key">
                  Sign in with Touch ID, Face ID, or a security key you have
                  already added to your Vapor account.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => void handlePasskeySignIn()}
                >
                  <NerdGlyph name="verified" />
                  <span>Sign in with a passkey</span>
                </button>
              </div>
            )}

            {passkeyStatus && (
              <div className="status-banner status-ok">{passkeyStatus}</div>
            )}
            {passkeyError && (
              <div className="status-banner status-err">{passkeyError}</div>
            )}

            {sessionState?.authenticated && sessionState.passkeys.length > 0 && (
              <div className="top-rule">
                <div className="kv-key" style={{ marginBottom: 8 }}>
                  Your passkeys ({sessionState.passkeys.length})
                </div>
                <div className="kv-grid">
                  {sessionState.passkeys.map((pk) => (
                    <div className="kv-item" key={pk.credentialId}>
                      <div className="kv-val">{pk.label}</div>
                      <div className="kv-key" style={{ marginTop: 4 }}>
                        {pk.verified
                          ? `Added ${new Date(pk.createdAtMs).toLocaleDateString()}`
                          : "Added before passkey checks. Add it again to keep using it."}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
