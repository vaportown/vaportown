// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense } from "react";
import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from "@tanstack/react-router";
import { AppShell } from "./components/AppShell";
import { Guides } from "./components/Guides";
import { AppErrorView, lazyWithRetry } from "./lib/resilient-lazy";
import { HomePage } from "./routes/HomePage";

const AuthPage = lazyWithRetry(
  () => import("./routes/AuthPage").then((m) => ({ default: m.AuthPage })),
  "AuthPage",
);
const BuildlogPage = lazyWithRetry(
  () => import("./routes/BuildlogPage").then((m) => ({ default: m.BuildlogPage })),
  "BuildlogPage",
);
const VisionPage = lazyWithRetry(
  () => import("./routes/VisionPage").then((m) => ({ default: m.VisionPage })),
  "VisionPage",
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
const BrowserPage = lazyWithRetry(
  () => import("./routes/BrowserPage").then((m) => ({ default: m.BrowserPage })),
  "BrowserPage",
);
const RaLandingPage = lazyWithRetry(
  () => import("./routes/RaPage").then((m) => ({ default: m.RaLandingPage })),
  "RaLandingPage",
);
const RaDocPage = lazyWithRetry(
  () => import("./routes/RaPage").then((m) => ({ default: m.RaDocPage })),
  "RaDocPage",
);
const HarnessPage = lazyWithRetry(
  () => import("./routes/HarnessPage").then((m) => ({ default: m.HarnessPage })),
  "HarnessPage",
);
const StudioPage = lazyWithRetry(
  () => import("./routes/StudioPage").then((m) => ({ default: m.StudioPage })),
  "StudioPage",
);
const TownPage = lazyWithRetry(
  () => import("./routes/TownPage").then((m) => ({ default: m.TownPage })),
  "TownPage",
);
const LabIndexPage = lazyWithRetry(
  () => import("./routes/LabIndexPage").then((m) => ({ default: m.LabIndexPage })),
  "LabIndexPage",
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
const VocabRouterView = lazyWithRetry(
  () => import("./routes/VocabPages").then((m) => ({ default: m.VocabRouterView })),
  "VocabRouterView",
);
const AppPage = lazyWithRetry(
  () => import("./routes/AppPage").then((m) => ({ default: m.AppPage })),
  "AppPage",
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

function RootLayout() {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    </AppShell>
  );
}

function NotFoundView() {
  return (
    <section className="panel t-paper">
      <Guides />
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span>
            <strong>404 · Page not found</strong>
          </span>
          <span>VAPOR.TOWN</span>
        </div>
        <h1 className="docs-title" style={{ marginTop: 20 }}>
          Nothing at this coordinate.
        </h1>
        <p className="docs-desc">
          Return to the index, browse the documentation, or explore Vapor
          Browser.
        </p>
        <div className="cta-row">
          <Link to="/" className="btn btn-primary">
            Back to Index
          </Link>
          <Link
            to="/docs/$slug"
            params={{ slug: "getting-started" }}
            className="btn"
          >
            Read Docs
          </Link>
          <Link to="/browser" className="btn">
            Vapor Browser
          </Link>
        </div>
      </div>
    </section>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundView,
  errorComponent: AppErrorView,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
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

const studioRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/studio",
  component: StudioPage,
});

const labRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/lab",
  component: LabIndexPage,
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

const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/app",
  component: AppPage,
});

const dispatchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dispatch",
  beforeLoad: ({ location }) => {
    const hash = location.hash.replace(/^#/, "");
    throw redirect({ to: "/app", ...(hash ? { hash } : {}), replace: true });
  },
});

const updatesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/updates",
  beforeLoad: () => {
    throw redirect({ to: "/buildlog", replace: true });
  },
});

const visionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vision",
  component: VisionPage,
});

const changelogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/changelog",
  beforeLoad: () => {
    throw redirect({ to: "/buildlog", replace: true });
  },
});

const downloadRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/download",
  component: DownloadPage,
});

const buildlogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/buildlog",
  component: BuildlogPage,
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

const raRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ra",
  component: RaLandingPage,
});

const raDocsIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ra/docs",
  component: () => <RaDocPage slug="quickstart" />,
});

const raDocsSlugRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ra/docs/$slug",
  component: function RaDocSlugView() {
    const { slug } = raDocsSlugRoute.useParams();
    return <RaDocPage slug={slug} />;
  },
});

const vocabIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vocab",
  component: () => <VocabRouterView />,
});

const vocabSplatRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vocab/$",
  component: function VocabSplatView() {
    const { _splat } = vocabSplatRoute.useParams();
    return <VocabRouterView splat={_splat ?? ""} />;
  },
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  harnessRoute,
  routerRoute,
  appRoute,
  dispatchRoute,
  studioRoute,
  townRoute,
  labRoute,
  labIconsRoute,
  labRippleRoute,
  labNaniteRoute,
  labTownRoute,
  forumRoute,
  forumSlugRoute,
  browserRoute,
  vaporBrowserRoute,
  raRoute,
  raDocsIndexRoute,
  raDocsSlugRoute,
  vocabIndexRoute,
  vocabSplatRoute,
  docsIndexRoute,
  docsSlugRoute,
  blogIndexRoute,
  blogSlugRoute,
  buildlogRoute,
  updatesRoute,
  visionRoute,
  changelogRoute,
  downloadRoute,
  pricingRoute,
  privacyRoute,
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
