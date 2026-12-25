// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { pageRoot } from "./lib/initial-page";
import { rememberWorkflowArticle } from "./lib/workflow-prerender";
import { installObjectHasOwnPolyfill } from "./lib/object-has-own-polyfill";
import { installCanvasRoundRectPolyfill } from "./lib/canvas-round-rect-polyfill";
import { installObservability } from "./lib/analytics";
import { router } from "./router";
import "./styles/vapor.css";
import "@vaportown/ui/styles.css";
import "./styles/superlogical.css";
// Section links also work before the News route loads or with scripts off.
import "./styles/news-bookmarks.css";

installObjectHasOwnPolyfill();
installCanvasRoundRectPolyfill();
installObservability();

const rootEl = document.getElementById("root");
if (rootEl) {
  rememberWorkflowArticle(rootEl);
  createRoot(pageRoot(rootEl)).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}
