// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { rememberAuthReturn, consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "../components/NerdGlyph";
import { ReviewCodeSignIn } from "../components/ReviewCodeSignIn";
import { isStorefrontSafeLocation } from "../lib/storefront-safe";
import { refreshAnalyticsIdentity, trackEvent } from "../lib/analytics";

interface SessionResponse {
  readonly authenticated: boolean;
  readonly user: { readonly id: string; readonly email: string } | null;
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

export function DevicePage() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [approvedDevice, setApprovedDevice] = useState<{
    readonly name: string;
    readonly kind: string;
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [devPreview, setDevPreview] =
    useState<MagicLinkResponse["devPreview"]>(undefined);
  const [fromIos, setFromIos] = useState(false);

  async function refreshSession() {
    try {
      const res = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (res.ok) {
        setSession((await res.json()) as SessionResponse);
      }
    } catch {
      // ignore offline
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setFromIos(isStorefrontSafeLocation(window.location.pathname, window.location.search));
    const initialCode = params.get("code");
    if (initialCode) {
      setCode(initialCode.trim().toUpperCase());
    }
    void refreshSession();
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
        void trackEvent("auth_flow_failed", { method: "magic_link", reason: `http_${res.status}` });
        setErrorMsg(data.error?.message ?? "Could not send sign-in link.");
      } else {
        setStatusMsg(data.message ?? "Sign-in link sent.");
        rememberAuthReturn(`/device?code=${encodeURIComponent(code)}${fromIos ? "&client=ios" : ""}`);
        setDevPreview(data.devPreview);
      }
    } catch {
      void trackEvent("auth_flow_failed", { method: "magic_link", reason: "network_error" });
      setErrorMsg("Network error while sending sign-in link.");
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
        void trackEvent("auth_flow_failed", { method: "verify", reason: `http_${res.status}` });
        setErrorMsg(data.error?.message ?? "Could not verify sign-in link.");
      } else {
        setDevPreview(undefined);
        consumeAuthReturn();
        refreshAnalyticsIdentity("signed-in");
        setStatusMsg("Signed in. Click Approve device below.");
        await refreshSession();
      }
    } catch {
      void trackEvent("auth_flow_failed", { method: "verify", reason: "network_error" });
      setErrorMsg("Network error while verifying sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/device/approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ userCode: code }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        device?: { name: string; kind: string };
        error?: { code?: string; message?: string };
      };
      if (!res.ok || !data.ok) {
        const reason = (data.error?.code ?? `http_${res.status}`).toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 32) || "approve_failed";
        void trackEvent("device_pairing_failed", { reason });
        setErrorMsg(data.error?.message ?? "Could not approve device code.");
      } else {
        setApprovedDevice(
          data.device ?? { name: "Your device", kind: "device" },
        );
      }
    } catch {
      void trackEvent("device_pairing_failed", { reason: "network_error" });
      setErrorMsg("Network error while approving device.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel t-dark">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Device pairing</div>

        <div className="section-head" style={{ marginBottom: 20 }}>
          <h1 className="section-title">Approve a device</h1>
          <p className="section-lead">
            Confirm the eight characters shown by{" "}
            <code>vapor login</code> or the iOS test build.{" "}
            {session?.authenticated
              ? `Signed in as ${session.user?.email}.`
              : "Sign in below first."}
          </p>
        </div>

        <div className="auth-grid">
          <div className="auth-col-6">
            {approvedDevice ? (
              <div style={{ display: "grid", gap: 16 }}>
                <div className="status-banner status-banner-icon status-ok">
                  <NerdGlyph name="pass" />
                  <span>
                    Approved <strong>{approvedDevice.name}</strong> (
                    {approvedDevice.kind}). You can return to your Mac, Linux
                    host, or iPhone now.
                  </span>
                </div>
                {!fromIos && (
                  <div className="cta-row">
                    <Link to="/account" className="btn btn-primary">
                      <span>View connected devices</span>
                      <NerdGlyph name="arrowRight" />
                    </Link>
                  </div>
                )}
              </div>
            ) : !session?.authenticated ? (
              <div style={{ display: "grid", gap: 16 }}>
                {code && (
                  <div className="kv-item">
                    <div className="kv-key">Pending pairing code</div>
                    <div
                      className="kv-val"
                      style={{ fontSize: "1.35rem", letterSpacing: "0.12em" }}
                    >
                      {code}
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleRequestMagicLink}
                  className="field"
                  style={{ gap: 14 }}
                >
                  <div className="field">
                    <label htmlFor="device-email">
                      Sign in with email to approve this device
                    </label>
                    <input
                      id="device-email"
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
                  <div className="dev-preview-box">
                    <div>
                      <strong>Dev mode:</strong> verify sign-in link inline:
                    </div>
                    <div className="cta-row" style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy}
                        onClick={() => void handleVerifyToken(devPreview.token)}
                      >
                        <NerdGlyph name="check" />
                        <span>Verify and continue</span>
                      </button>
                    </div>
                  </div>
                )}

                <ReviewCodeSignIn
                  email={email}
                  idPrefix="device"
                  onSignedIn={async () => {
                    refreshAnalyticsIdentity("signed-in");
                    setStatusMsg("Signed in. Click Approve device below.");
                    await refreshSession();
                  }}
                />
              </div>
            ) : (
              <form
                onSubmit={handleApprove}
                className="field"
                style={{ gap: 14 }}
              >
                <div className="field">
                  <label htmlFor="device-code">Pairing code (XXXX-XXXX)</label>
                  <input
                    id="device-code"
                    type="text"
                    required
                    className="input"
                    placeholder="ABCD-EFGH"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    style={{
                      fontSize: "1.25rem",
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                    }}
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || code.trim().length < 8}
                >
                  <NerdGlyph name="check" />
                  <span>{busy ? "Approving…" : "Approve device"}</span>
                </button>
              </form>
            )}

            {statusMsg && (
              <div className="status-banner status-ok" style={{ marginTop: 14 }}>
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div className="status-banner status-err" style={{ marginTop: 14 }}>
                {errorMsg}
              </div>
            )}
          </div>

          <div className="auth-col-6">
            <div className="meta">
              <span>
                <NerdGlyph name="shield" /> <strong>What pairing grants</strong>
              </span>
            </div>
            <div style={{ display: "grid", gap: 12, fontSize: "0.9rem", color: "var(--muted)" }}>
              <p style={{ margin: 0, lineHeight: 1.65 }}>
                Approving this code issues a host-scoped Cloud Relay device token so{" "}
                <code>vapor login</code>, Vapor for Mac, or Vapor for iOS can sync session
                status, Missions, and Forum threads over outbound HTTPS.
              </p>
              <p style={{ margin: 0, lineHeight: 1.65 }}>
                Your {harnessText("Claude Code, Codex, and Antigravity")} credentials stay inside their native
                local directories and Keychain entries; they are never uploaded to Vapor.
              </p>
              {!fromIos && (
                <p style={{ margin: 0, lineHeight: 1.65 }}>
                  You can inspect or revoke any paired device at any time from{" "}
                  <Link to="/account" className="sl-link">
                    Account and devices
                  </Link>
                  .
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
