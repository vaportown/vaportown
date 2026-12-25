// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense } from "react";
import { useLocation } from "@tanstack/react-router";
import { BrowserContent } from "../components/BrowserContent";
import { StageErrorBoundary, lazyWithRetry } from "../lib/resilient-lazy";
import "./browser-page.css";

const BrowserHandoffDemo = lazyWithRetry(
  () => import("../components/BrowserHandoffDemo"),
  "BrowserHandoffDemo",
);
const WorkflowDemo = lazyWithRetry(
  () => import("../components/WorkflowDemo"),
  "WorkflowDemo",
);

export function BrowserPage() {
  const hash = useLocation({ select: location => location.hash });
  return (
    <BrowserContent
      hash={hash}
      handoff={
        <StageErrorBoundary name="BrowserHandoffDemo" fallback={<p>Sign-in example unavailable.</p>}>
          <Suspense fallback={<p data-route-placeholder>Opening the sign-in example…</p>}>
            <BrowserHandoffDemo />
          </Suspense>
        </StageErrorBoundary>
      }
      workflow={
        hash === "teach" && (
          <StageErrorBoundary name="WorkflowDemo" fallback={<p>Sample workspace unavailable.</p>}>
            <Suspense fallback={<p data-route-placeholder>Loading the sample workspace…</p>}>
              <WorkflowDemo />
            </Suspense>
          </StageErrorBoundary>
        )
      }
    />
  );
}
