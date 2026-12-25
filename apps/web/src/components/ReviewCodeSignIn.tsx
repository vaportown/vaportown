// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { NerdGlyph } from "./NerdGlyph";
import { trackEvent } from "../lib/analytics";

interface ReviewCodeResponse {
  readonly ok?: boolean;
  readonly error?: { readonly message?: string };
}

/**
 * Sign-in for an app store reviewer who was given an email and a review code
 * instead of an inbox. Collapsed by default; the server accepts only the one
 * configured address.
 */
export function ReviewCodeSignIn({
  email: initialEmail,
  idPrefix,
  onSignedIn,
}: {
  readonly email: string;
  readonly idPrefix: string;
  readonly onSignedIn: () => void | Promise<void>;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
  }, [initialEmail]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/review-code", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, code }),
      });
      const data = (await res.json().catch(() => ({}))) as ReviewCodeResponse;
      if (!res.ok || !data.ok) {
        void trackEvent("auth_flow_failed", { method: "review_code", reason: `http_${res.status}` });
        setError(data.error?.message ?? "That email and review code do not match.");
        return;
      }
      setCode("");
      await onSignedIn();
    } catch {
      void trackEvent("auth_flow_failed", { method: "review_code", reason: "network_error" });
      setError("Network error while checking the review code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="review-code-signin" style={{ fontSize: "0.9rem" }}>
      <summary style={{ cursor: "pointer", color: "var(--muted)" }}>Have a review code?</summary>
      <form onSubmit={handleSubmit} className="field" style={{ gap: 12, marginTop: 12 }}>
        <div className="field">
          <label htmlFor={`${idPrefix}-review-email`}>Email address</label>
          <input
            id={`${idPrefix}-review-email`}
            type="email"
            required
            autoComplete="username"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-review-code`}>Review code</label>
          <input
            id={`${idPrefix}-review-code`}
            type="password"
            required
            autoComplete="one-time-code"
            className="input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy || !email.trim() || !code.trim()}>
          <NerdGlyph name="arrowRight" />
          <span>{busy ? "Signing in…" : "Sign in with review code"}</span>
        </button>
        {error && <div className="status-banner status-err">{error}</div>}
      </form>
    </details>
  );
}
