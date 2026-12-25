// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect } from "react";
import { trackPageView } from "../lib/analytics";
import "../styles/not-found.css";

export default function NotFoundPage() {
  useEffect(() => {
    trackPageView("/404");
  }, []);

  return (
    <main className="not-found-page">
      <div className="not-found-card">
        <p className="not-found-code" aria-hidden="true">404</p>
        <h1 className="not-found-heading"><span>404</span> Page not found</h1>
        <p className="not-found-lead" data-type="reading">
          This address has moved or does not exist on vapor.town.
        </p>
        <nav className="not-found-actions" aria-label="Recovery links">
          <a className="not-found-home" href="/">Vapor home</a>
          <a className="not-found-link" href="/docs/getting-started">Docs</a>
          <a className="not-found-link" href="/download">Download</a>
          <a className="not-found-link" href="/directory">Directory</a>
        </nav>
      </div>
    </main>
  );
}
