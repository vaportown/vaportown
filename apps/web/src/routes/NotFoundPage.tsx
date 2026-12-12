// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef } from "react";
import { startNotFoundOcean } from "../lib/not-found-ocean";

export default function NotFoundPage() {
  const ocean = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ocean.current) return startNotFoundOcean(ocean.current);
  }, []);

  return (
    <main className="not-found-page">
      <div ref={ocean} className="not-found-ocean" />
      <h1 className="not-found-heading"><span>404</span> Page not found</h1>
      <a className="not-found-home" href="/">Vapor home</a>
    </main>
  );
}
