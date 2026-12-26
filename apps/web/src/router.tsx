// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { createRootRoute, createRoute, createRouter, Outlet, useRouterState, type RouteComponent } from "@tanstack/react-router";
import { Suspense, useEffect } from "react";
import { trackPageView } from "./lib/analytics";
import { AppErrorView, lazyWithRetry } from "./lib/resilient-lazy";

function Root() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  useEffect(() => trackPageView(pathname), [pathname]);
  return (
    <Suspense fallback={null}>
      <Outlet />
    </Suspense>
  );
}

const root = createRootRoute({ component: Root });
const route = <const Path extends string>(path: Path, component: RouteComponent) =>
  createRoute({ getParentRoute: () => root, path, component });

const Account = lazyWithRetry(async () => ({ default: (await import("./routes/AccountPage")).AccountPage }), "AccountPage");
const Auth = lazyWithRetry(async () => ({ default: (await import("./routes/AuthPage")).AuthPage }), "AuthPage");
const Device = lazyWithRetry(async () => ({ default: (await import("./routes/DevicePage")).DevicePage }), "DevicePage");

export const router = createRouter({
  routeTree: root.addChildren([
    route("/account", Account),
    route("/auth", Auth),
    route("/auth/verify", Auth),
    route("/device", Device),
  ]),
  defaultPreload: "intent",
  defaultErrorComponent: AppErrorView,
  scrollRestoration: true,
  scrollRestorationBehavior: "instant",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
