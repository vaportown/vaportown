// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import { refreshAnalyticsIdentity } from "../lib/analytics";
import { consumeAuthReturn } from "../lib/auth-return";
import { read, Result, send, SignIn, type Said, type Session } from "./AccountPage";

const goOn = () => window.location.replace(consumeAuthReturn() ?? "/account");

/** The link in a sign-in email opens /auth/verify with a token that works once. */
export function AuthPage() {
  const [checking, setChecking] = useState(true);
  const [said, setSaid] = useState<Said>();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.search).get("token");
    void (async () => {
      if (token) {
        // The path stays, because another path would start the page again without the token.
        window.history.replaceState(window.history.state, "", window.location.pathname);
        const { failed } = await send("/api/auth/verify", { token }, "Vapor couldn’t check the link. Ask for a new one.");
        if (!failed) {
          refreshAnalyticsIdentity("signed-in");
          return goOn();
        }
        setSaid({ text: failed, failed: true });
      } else if ((await read<Session>("/api/auth/session"))?.user) {
        return goOn();
      }
      setChecking(false);
    })();
  }, []);

  return (
    <section className="page prose app">
      <h1>Sign in</h1>
      {checking ? <p>One moment…</p> : (
        <>
          <p>Sign in to open Hosted Field or manage your subscription.</p>
          <SignIn back="/account" say={setSaid} onDone={goOn} />
        </>
      )}
      <Result said={said} />
    </section>
  );
}
