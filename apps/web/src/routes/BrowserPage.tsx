// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { lazy, Suspense } from "react";
import { useLocation } from "@tanstack/react-router";
import { BrowserContent } from "../components/BrowserContent";
import "./browser-page.css";

const BrowserHandoffDemo = lazy(() => import("../components/BrowserHandoffDemo"));
const WorkflowDemo = lazy(() => import("../components/WorkflowDemo"));

export function BrowserPage() {
  const hash = useLocation({ select: location => location.hash });
  return (
    <BrowserContent
      hash={hash}
      handoff={<Suspense fallback={<p data-route-placeholder>Opening the sign-in example…</p>}><BrowserHandoffDemo /></Suspense>}
      workflow={hash === "teach" && <Suspense fallback={<p data-route-placeholder>Loading the sample workspace…</p>}><WorkflowDemo /></Suspense>}
    />
  );
}
