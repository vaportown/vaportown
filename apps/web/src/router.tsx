// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense, useLayoutEffect, useRef } from "react";
import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
  useRouterState,
} from "@tanstack/react-router";
import { REX_GUIDE } from "./data/doc-nav";
import { showPage } from "./lib/initial-page";
import { AppShell } from "./components/AppShell";
import { AppErrorView, lazyWithRetry } from "./lib/resilient-lazy";

const HomePage = lazyWithRetry(
  () => import("./routes/HomePage").then((m) => ({ default: m.HomePage })),
  "HomePage",
);
const AuthPage = lazyWithRetry(
  () => import("./routes/AuthPage").then((m) => ({ default: m.AuthPage })),
  "AuthPage",
);
const NewsIndexPage = lazyWithRetry(
  () => import("./routes/NewsPage").then((m) => ({ default: m.NewsIndexPage })),
  "NewsIndexPage",
);
const NewsTopicPage = lazyWithRetry(
  () => import("./routes/NewsPage").then((m) => ({ default: m.NewsTopicPage })),
  "NewsTopicPage",
);
const BlogIndexPage = lazyWithRetry(
  () => import("./data/blog").then((m) => ({ default: m.BlogIndexRoutePage })),
  "BlogIndexPage",
);
const BlogPostPage = lazyWithRetry(
  () => import("./data/blog").then((m) => ({ default: m.BlogPostRoutePage })),
  "BlogPostPage",
);
const DocsPage = lazyWithRetry(
  () => import("./routes/DocsPage").then((m) => ({ default: m.DocsPage })),
  "DocsPage",
);
const BrowserSitePage = lazyWithRetry(
  () => import("./routes/BrowserSitePage").then((m) => ({ default: m.BrowserSitePage })),
  "BrowserSitePage",
);
const BrowserPage = lazyWithRetry(
  () => import("./routes/BrowserPage").then((m) => ({ default: m.BrowserPage })),
  "BrowserPage",
);
const DeveloperPage = lazyWithRetry(
  () => import("./routes/DeveloperPages").then((m) => ({ default: m.DeveloperPage })),
  "DeveloperPage",
);
const CumulusPage = lazyWithRetry(
  () => import("./routes/DeveloperPages").then((m) => ({ default: m.CumulusPage })),
  "CumulusPage",
);
const VaporSpecPage = lazyWithRetry(
  () => import("./routes/VaporSpecPage").then((m) => ({ default: m.VaporSpecPage })),
  "VaporSpecPage",
);
const VlintLandingPage = lazyWithRetry(
  () => import("./routes/VlintPage").then((m) => ({ default: m.VlintLandingPage })),
  "VlintLandingPage",
);
const VlintDocPage = lazyWithRetry(
  () => import("./routes/VlintPage").then((m) => ({ default: m.VlintDocPage })),
  "VlintDocPage",
);
const HarnessPage = lazyWithRetry(
  () => import("./routes/HarnessPage").then((m) => ({ default: m.HarnessPage })),
  "HarnessPage",
);
const TownPage = lazyWithRetry(
  () => import("./routes/TownPage").then((m) => ({ default: m.TownPage })),
  "TownPage",
);
const LabIndexPage = lazyWithRetry(
  () => import("./routes/LabIndexPage").then((m) => ({ default: m.LabIndexPage })),
  "LabIndexPage",
);
const LabSessionsPage = lazyWithRetry(
  () => import("./routes/LabSessionsPage").then((m) => ({ default: m.LabSessionsPage })),
  "LabSessionsPage",
);
const LabIconsPage = lazyWithRetry(
  () => import("./routes/LabIconsPage").then((m) => ({ default: m.LabIconsPage })),
  "LabIconsPage",
);
const LabRipplePage = lazyWithRetry(
  () => import("./routes/LabRipplePage").then((m) => ({ default: m.LabRipplePage })),
  "LabRipplePage",
);
const LabNanitePage = lazyWithRetry(
  () => import("./routes/LabNanitePage").then((m) => ({ default: m.LabNanitePage })),
  "LabNanitePage",
);
const ForumPage = lazyWithRetry(
  () => import("./routes/ForumPage").then((m) => ({ default: m.ForumPage })),
  "ForumPage",
);
const ForumThreadDetailPage = lazyWithRetry(
  () =>
    import("./routes/ForumPage").then((m) => ({
      default: m.ForumThreadDetailPage,
    })),
  "ForumThreadDetailPage",
);
const ComparePage = lazyWithRetry(
  () => import("./routes/ComparePage").then((m) => ({ default: m.ComparePage })),
  "ComparePage",
);
const CompareDetailPage = lazyWithRetry(
  () =>
    import("./routes/CompareDetailPage").then((m) => ({
      default: m.CompareDetailPage,
    })),
  "CompareDetailPage",
);
const ToolsIndexPage = lazyWithRetry(
  () => import("./routes/ToolsPage").then((m) => ({ default: m.ToolsIndexPage })),
  "ToolsIndexPage",
);
const ToolDetailPage = lazyWithRetry(
  () => import("./routes/ToolsPage").then((m) => ({ default: m.ToolDetailPage })),
  "ToolDetailPage",
);
const ModelsIndexPage = lazyWithRetry(
  () => import("./routes/ModelsPage").then((m) => ({ default: m.ModelsIndexPage })),
  "ModelsIndexPage",
);
const ModelDetailPage = lazyWithRetry(
  () => import("./routes/ModelsPage").then((m) => ({ default: m.ModelDetailPage })),
  "ModelDetailPage",
);
const SystemsPage = lazyWithRetry(
  () => import("./routes/SystemsPage").then((m) => ({ default: m.SystemsPage })),
  "SystemsPage",
);
const TemplatesIndexPage = lazyWithRetry(
  () => import("./routes/TemplatesPage").then((m) => ({ default: m.TemplatesIndexPage })),
  "TemplatesIndexPage",
);
const TemplateDetailPage = lazyWithRetry(
  () => import("./routes/TemplatesPage").then((m) => ({ default: m.TemplateDetailPage })),
  "TemplateDetailPage",
);
const DirectoryPage = lazyWithRetry(
  () => import("./routes/DirectoryPage").then((m) => ({ default: m.DirectoryPage })),
  "DirectoryPage",
);
const VocabIndexPage = lazyWithRetry(
  () => import("./routes/VocabIndexPage").then((m) => ({ default: m.VocabIndexPage })),
  "VocabIndexPage",
);
const VocabRouterView = lazyWithRetry(
  () => import("./routes/VocabPages").then((m) => ({ default: m.VocabRouterView })),
  "VocabRouterView",
);
const DownloadPage = lazyWithRetry(
  () => import("./routes/DownloadPage").then((m) => ({ default: m.DownloadPage })),
  "DownloadPage",
);
const PrivacyPage = lazyWithRetry(
  () => import("./routes/PrivacyPage").then((m) => ({ default: m.PrivacyPage })),
  "PrivacyPage",
);
const PricingPage = lazyWithRetry(
  () => import("./routes/PricingPage").then((m) => ({ default: m.PricingPage })),
  "PricingPage",
);
const AccountPage = lazyWithRetry(
  () => import("./routes/AccountPage").then((m) => ({ default: m.AccountPage })),
  "AccountPage",
);
const DevicePage = lazyWithRetry(
  () => import("./routes/DevicePage").then((m) => ({ default: m.DevicePage })),
  "DevicePage",
);

const NotFoundPage = lazyWithRetry(() => import("./routes/NotFoundPage"), "NotFoundPage");

// Attach the first route before its layout effects measure or focus elements.
function InitialPage() {
  useLayoutEffect(showPage, []);
  return null;
}

// Mount inside the outlet’s Suspense boundary. The shell can appear before
// the article chunk arrives, when its headings have no DOM nodes yet.
function RouteScroll() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const hash = useRouterState({ select: (s) => s.location.hash });
  const previous = useRef({ pathname, hash });
  useLayoutEffect(() => {
    const moved = previous.current.pathname !== pathname || previous.current.hash !== hash;
    previous.current = { pathname, hash };
    // During a client navigation the address bar can still contain the previous
    // guide's fragment. Use the destination that rendered this outlet.
    if (!hash) {
      // A reader can scroll the initial document while its route loads.
      if (!moved) return;
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      document.querySelector<HTMLElement>(".docs-header h1[tabindex]")?.focus({ preventScroll: true });
      return;
    }
    let id = hash;
    try {
      id = decodeURIComponent(hash);
    } catch {
      // A literal percent sign can also be part of an element ID.
    }
    // The device selectors mount after the lab section. On a cold visit,
    // keep the requested fragment for SessionTour and scroll to its heading.
    const target = document.getElementById(id) ??
      (pathname === "/lab" && ["ios", "limits", "resets", "tour"].includes(id) ? document.getElementById("menu") : null);
    if (!target) return;
    // The workflow inspector focuses the requested step and keeps the graph
    // in view. A second jump here would scroll the graph off the page.
    if (target.matches(".workflow-steps > li") && target === document.activeElement) return;
    // On reload React can replace the disclosure the browser opened for the fragment.
    for (let parent = target.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    target.scrollIntoView({ block: "start", behavior: "instant" });
    if (target.matches(".docs-sidebar")) target.focus({ preventScroll: true });

    // A demo above a bookmark can grow when its chunk arrives. Realign
    // once the preceding placeholders have gone, unless the reader moved on.
    const pending = Array.from(document.querySelectorAll("[data-route-placeholder]"))
      .filter(node => node.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING);
    // The lab's device mockups can reflow once more when their fonts load.
    const labScene = pathname === "/lab" && id === "seascape";
    if (!pending.length && !labScene) return;
    const controller = new AbortController();
    const stop = () => {
      observer.disconnect();
      controller.abort();
    };
    const align = async () => {
      if (pending.some(node => node.isConnected)) return;
      observer.disconnect();
      if (labScene) await document.fonts.ready;
      if (controller.signal.aborted) return;
      stop();
      if (target.isConnected) target.scrollIntoView({ block: "start", behavior: "instant" });
    };
    const observer = new MutationObserver(align);
    for (const node of pending) observer.observe(node.parentElement!, { childList: true });
    for (const type of ["wheel", "pointerdown", "touchstart", "keydown"]) {
      window.addEventListener(type, stop, { passive: true, signal: controller.signal });
    }
    if (!pending.length) void align();
    return stop;
  }, [pathname, hash]);
  return null;
}

function RootLayout() {
  const notFound = useRouterState({ select: (state) => state.matches[0]?.globalNotFound });
  const outlet = <Suspense fallback={null}><InitialPage /><Outlet /><RouteScroll /></Suspense>;
  return notFound ? outlet : <AppShell>{outlet}</AppShell>;
}

function NotFoundView() {
  return <Suspense fallback={null}><NotFoundPage /></Suspense>;
}

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundView,
  errorComponent: AppErrorView,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: ({ location }) => {
    // Old tour and guide bookmarks should still land on the relevant example.
    const hash = location.hash.replace(/^#/, "");
    switch (hash) {
      case "menu":
      case "tour":
        throw redirect({ to: "/", hash: "rex-prompt", replace: true });
      case "resets":
      case "limits":
        throw redirect({ to: "/harness", hash, replace: true });
      case "ios":
        throw redirect({ to: "/download", hash: "iphone", replace: true });
      case "price":
        throw redirect({ to: "/pricing", replace: true });
      case "browser":
        throw redirect({ to: "/browser", replace: true });
      case "field":
        throw redirect({ to: "/forum", replace: true });
      case "seascape":
        throw redirect({ to: "/lab", hash, replace: true });
      case "mission-introduction":
        throw redirect({ to: "/docs/$slug", params: { slug: "missions" }, replace: true });
      case "pr-shepherd":
        throw redirect({ to: "/harness", hash: "forges", replace: true });
    }
  },
  component: HomePage,
});

const docsIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/docs",
  component: () => <DocsPage slug="getting-started" />,
});

const docsSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/docs/$slug",
  component: function DocsSlugView() {
    const { slug } = docsSlugRoute.useParams();
    return <DocsPage slug={slug} />;
  },
});

const browserRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/browser",
  component: BrowserPage,
});

const browserSiteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/browser/$site",
  component: function BrowserSiteView() {
    const { site } = browserSiteRoute.useParams();
    return <BrowserSitePage slug={site} />;
  },
});

const vaporBrowserRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vapor-browser",
  beforeLoad: () => {
    throw redirect({ to: "/browser", replace: true });
  },
});

const harnessRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/harness",
  component: HarnessPage,
});

const routerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/router",
  beforeLoad: ({ location }) => {
    const hash = location.hash.replace(/^#/, "");
    throw redirect({ to: "/harness", ...(hash ? { hash } : {}), replace: true });
  },
});

const labRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/lab",
  component: LabIndexPage,
});

const labSessionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/lab/sessions",
  component: LabSessionsPage,
});

const labIconsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/lab/icons",
  component: LabIconsPage,
});

const labRippleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/lab/ripple",
  component: LabRipplePage,
});

const labNaniteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/lab/nanite",
  component: LabNanitePage,
});

const labTownRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/lab/town",
  component: TownPage,
});

const forumRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forum",
  component: ForumPage,
});

const forumSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forum/$slug",
  component: function ForumSlugView() {
    const { slug } = forumSlugRoute.useParams();
    return <ForumThreadDetailPage slug={slug} />;
  },
});

// Fragments do not reach the Worker. Handle old bookmarks after a 308
// to /download as well as links opened by a running single-page session.
function legacyAppLink({ pathname, hash }: { pathname: string; hash: string }) {
  const target = hash.replace(/^#/, "");
  if (target === "missions" || target === "routing") {
    const slug = target === "missions" ? "missions" : REX_GUIDE.slug;
    throw redirect({ to: "/docs/$slug", params: { slug }, replace: true });
  }
  const anchor = target === "ios" ? "iphone"
    : ["tour", "install", "ask-your-agent"].includes(target) ? "mac" : target;
  if (pathname !== "/download" || target !== anchor) {
    throw redirect({ to: "/download", hash: anchor, search: true, replace: true });
  }
}

const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/app",
  beforeLoad: ({ location }) => legacyAppLink(location),
});

const dispatchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dispatch",
  beforeLoad: ({ location }) => legacyAppLink(location),
});

const updatesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/updates",
  beforeLoad: () => {
    throw redirect({ to: "/blog", replace: true });
  },
});

const changelogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/changelog",
  beforeLoad: () => {
    throw redirect({ to: "/blog", replace: true });
  },
});

const downloadRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/download",
  beforeLoad: ({ location }) => legacyAppLink(location),
  component: DownloadPage,
});

const blogIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/blog",
  component: BlogIndexPage,
});

const blogSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/blog/$slug",
  component: function BlogSlugView() {
    const { slug } = blogSlugRoute.useParams();
    return <BlogPostPage slug={slug} />;
  },
});

const newsIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/news",
  component: NewsIndexPage,
});

const newsSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/news/$slug",
  component: NewsTopicPage,
});

const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/auth",
  component: AuthPage,
});

const authVerifyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/auth/verify",
  component: AuthPage,
});

const pricingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/pricing",
  component: PricingPage,
});

const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/privacy",
  component: PrivacyPage,
});

const compareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/compare",
  component: ComparePage,
});

const compareSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/compare/$slug",
  component: function CompareSlugView() {
    const { slug } = compareSlugRoute.useParams();
    return <CompareDetailPage slug={slug} />;
  },
});

const toolsIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tools",
  component: ToolsIndexPage,
});

const toolsSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tools/$slug",
  component: function ToolsSlugView() {
    const { slug } = toolsSlugRoute.useParams();
    return <ToolDetailPage slug={slug} />;
  },
});

const modelsIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/models",
  component: ModelsIndexPage,
});

const modelsSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/models/$slug",
  component: function ModelsSlugView() {
    const { slug } = modelsSlugRoute.useParams();
    return <ModelDetailPage slug={slug} />;
  },
});

const systemsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workflows",
  component: () => <SystemsPage path="/workflows" />,
});
const guideSystemRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workflows/check-a-guide",
  component: () => <SystemsPage path="/workflows/check-a-guide" />,
});

const reviewWorkflowRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workflows/review-a-change",
  component: () => <SystemsPage path="/workflows/review-a-change" />,
});
const batchWorkflowRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workflows/compare-items",
  component: () => <SystemsPage path="/workflows/compare-items" />,
});
const editorialSystemRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workflows/editorial-missions",
  component: () => <SystemsPage path="/workflows/editorial-missions" />,
});

const templatesIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/templates",
  component: TemplatesIndexPage,
});

const templatesSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/templates/$slug",
  component: function TemplatesSlugView() {
    const { slug } = templatesSlugRoute.useParams();
    return <TemplateDetailPage slug={slug} />;
  },
});

const directoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/directory",
  component: DirectoryPage,
});

const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/account",
  component: AccountPage,
});

const deviceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/device",
  component: DevicePage,
});

const townRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/town",
  beforeLoad: () => {
    throw redirect({ to: "/lab/town", replace: true });
  },
});

const developerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/developers",
  component: DeveloperPage,
});

const cumulusRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/cumulus",
  component: CumulusPage,
});

const vaporSpecRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vapor-spec",
  component: VaporSpecPage,
});

const vlintRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vlint",
  component: VlintLandingPage,
});

const vlintDocsIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vlint/docs",
  component: () => <VlintDocPage slug="quickstart" />,
});

const vlintDocsSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vlint/docs/$slug",
  component: function VlintDocSlugView() {
    const { slug } = vlintDocsSlugRoute.useParams();
    return <VlintDocPage slug={slug} />;
  },
});

const vocabIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vocab",
  component: () => <VocabIndexPage />,
});

const vocabSplatRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vocab/$",
  component: function VocabSplatView() {
    const { _splat } = vocabSplatRoute.useParams();
      // TanStack can match /vocab with an empty splat on a direct visit.
      return _splat ? <VocabRouterView splat={_splat} /> : <VocabIndexPage />;
  },
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  harnessRoute,
  routerRoute,
  appRoute,
  dispatchRoute,
  townRoute,
  labRoute,
  labSessionsRoute,
  labIconsRoute,
  labRippleRoute,
  labNaniteRoute,
  labTownRoute,
  forumRoute,
  forumSlugRoute,
  browserRoute,
  vaporBrowserRoute,
  developerRoute,
  cumulusRoute,
  vaporSpecRoute,
  vlintRoute,
  vlintDocsIndexRoute,
  vlintDocsSlugRoute,
  vocabIndexRoute,
  vocabSplatRoute,
  docsIndexRoute,
  docsSlugRoute,
  blogIndexRoute,
  blogSlugRoute,
  newsIndexRoute,
  newsSlugRoute,
  updatesRoute,
  changelogRoute,
  downloadRoute,
  pricingRoute,
  privacyRoute,
  browserSiteRoute,
  compareRoute,
  compareSlugRoute,
  toolsIndexRoute,
  toolsSlugRoute,
  modelsIndexRoute,
  modelsSlugRoute,
  systemsRoute,
  guideSystemRoute,
  reviewWorkflowRoute,
  batchWorkflowRoute,
  editorialSystemRoute,
  templatesIndexRoute,
  templatesSlugRoute,
  directoryRoute,
  accountRoute,
  deviceRoute,
  authRoute,
  authVerifyRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  defaultErrorComponent: AppErrorView,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
