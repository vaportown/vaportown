// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { installObservability } from "./lib/analytics";
import { pageRoot } from "./lib/initial-page";
import { router } from "./router";
import "./styles/app.css";

installObservability();

createRoot(pageRoot(document.getElementById("root")!)).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
