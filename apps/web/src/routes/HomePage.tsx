// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense } from "react";
import { HomeContent } from "../components/HomeContent";
import { StageErrorBoundary, lazyWithRetry } from "../lib/resilient-lazy";

const CoastalDemo = lazyWithRetry(
  () => import("@vaportown/mockups/CoastalDemo").then(m => ({ default: m.CoastalDemo })),
  "CoastalDemo",
);
const BrowserHandoffDemo = lazyWithRetry(() => import("../components/BrowserHandoffDemo"), "BrowserHandoffDemo");
const SessionTour = lazyWithRetry(
  () => import("../components/SessionTour").then(m => ({ default: m.SessionTour })),
  "SessionTour",
);

export function HomePage() {
  const placeholder = <div className="ps-coastal-placeholder" data-route-placeholder aria-hidden="true" />;
  return <HomeContent
    overview={
      <StageErrorBoundary name="CoastalDemo" fallback={<a href="#menu">Follow a session</a>}>
        <Suspense fallback={placeholder}><CoastalDemo /></Suspense>
      </StageErrorBoundary>
    }
    tour={
      <StageErrorBoundary name="SessionTour" fallback={<a href="/app">Explore Vapor for Mac</a>}>
        <Suspense fallback={placeholder}><SessionTour /></Suspense>
      </StageErrorBoundary>
    }
    browser={
      <StageErrorBoundary name="BrowserHandoffDemo" fallback={<p>Open Vapor Browser to see how to return a page to your agent.</p>}>
        <Suspense fallback={placeholder}><BrowserHandoffDemo /></Suspense>
      </StageErrorBoundary>
    }
  />;
}
