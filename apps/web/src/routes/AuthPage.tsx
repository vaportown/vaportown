// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import { refreshAnalyticsIdentity } from "../lib/analytics";
import { consumeAuthReturn } from "../lib/auth-return";
import { read, Result, send, SignIn, type Said, type Session } from "./AccountPage";

/** The link in a sign-in email opens /auth/verify with a token that works once. */
export function AuthPage() {
  const [checking, setChecking] = useState(true);
  const [said, setSaid] = useState<Said>();
  const [current, setCurrent] = useState<Session["user"]>();
  const started = useRef(false);

  function goOn(destination: string | null) {
    // An email can open on a different device or alongside an unrelated pairing tab.
    window.location.replace(destination ?? "/account");
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.search).get("token");
    void (async () => {
      if (token) {
        window.history.replaceState(window.history.state, "", window.location.pathname);
        const { ok, failed } = await send<{ ok: boolean }>("/api/auth/verify", { token }, "Vapor couldn’t check the link. Ask for a new one.");
        if (ok && !failed) {
          refreshAnalyticsIdentity("signed-in");
          return goOn(consumeAuthReturn());
        }
        // A link can be reopened after the browser received the cookie but lost the reply.
        const user = (await read<Session>("/api/auth/session"))?.user;
        setCurrent(user);
        setSaid({ text: user ? "This link is unavailable. Continue with your current sign-in or request a new link." :
          failed ?? "Request a new sign-in link.", failed: true });
      } else if ((await read<Session>("/api/auth/session"))?.user) {
        return goOn(consumeAuthReturn());
      }
      setChecking(false);
    })();
  }, []);

  return (
    <section className="page prose app account-page entry">
      <h1>Sign in</h1>
      {checking ? <p role="status">Checking your sign-in…</p> : (
        <>
          <Result said={said} />
          {current && <button type="button" onClick={() => goOn(consumeAuthReturn())}>Continue as {current.email}</button>}
          <SignIn back="/account" say={setSaid} onDone={goOn} />
        </>
      )}
    </section>
  );
}
