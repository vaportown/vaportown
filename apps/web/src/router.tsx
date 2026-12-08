import { Suspense, lazy } from "react";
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
import { HomePage } from "./routes/HomePage";

const AuthPage = lazy(() =>
  import("./routes/AuthPage").then((m) => ({ default: m.AuthPage })),
);
const BuildlogPage = lazy(() =>
  import("./routes/BuildlogPage").then((m) => ({ default: m.BuildlogPage })),
);
const BlogIndexPage = lazy(() =>
  import("./data/blog").then((m) => ({ default: m.BlogIndexRoutePage })),
);
const BlogPostPage = lazy(() =>
  import("./data/blog").then((m) => ({ default: m.BlogPostRoutePage })),
);
const DocsPage = lazy(() =>
  import("./routes/DocsPage").then((m) => ({ default: m.DocsPage })),
);
const BrowserPage = lazy(() =>
  import("./routes/BrowserPage").then((m) => ({ default: m.BrowserPage })),
);
const HarnessPage = lazy(() =>
  import("./routes/HarnessPage").then((m) => ({ default: m.HarnessPage })),
);
const StudioPage = lazy(() =>
  import("./routes/StudioPage").then((m) => ({ default: m.StudioPage })),
);
const LabIndexPage = lazy(() =>
  import("./routes/LabIndexPage").then((m) => ({ default: m.LabIndexPage })),
);
const LabIconsPage = lazy(() =>
  import("./routes/LabIconsPage").then((m) => ({ default: m.LabIconsPage })),
);
const LabRipplePage = lazy(() =>
  import("./routes/LabRipplePage").then((m) => ({ default: m.LabRipplePage })),
);
const ForumPage = lazy(() =>
  import("./routes/ForumPage").then((m) => ({ default: m.ForumPage })),
);
const ForumThreadDetailPage = lazy(() =>
  import("./routes/ForumPage").then((m) => ({
    default: m.ForumThreadDetailPage,
  })),
);
const ComparePage = lazy(() =>
  import("./routes/ComparePage").then((m) => ({ default: m.ComparePage })),
);
const CompareDetailPage = lazy(() =>
  import("./routes/CompareDetailPage").then((m) => ({
    default: m.CompareDetailPage,
  })),
);
const ToolsIndexPage = lazy(() =>
  import("./routes/ToolsPage").then((m) => ({ default: m.ToolsIndexPage })),
);
const ToolDetailPage = lazy(() =>
  import("./routes/ToolsPage").then((m) => ({ default: m.ToolDetailPage })),
);
const AppPage = lazy(() =>
  import("./routes/AppPage").then((m) => ({ default: m.AppPage })),
);
const DownloadPage = lazy(() =>
  import("./routes/DownloadPage").then((m) => ({ default: m.DownloadPage })),
);
const PricingPage = lazy(() =>
  import("./routes/PricingPage").then((m) => ({ default: m.PricingPage })),
);
const AccountPage = lazy(() =>
  import("./routes/AccountPage").then((m) => ({ default: m.AccountPage })),
);
const DevicePage = lazy(() =>
  import("./routes/DevicePage").then((m) => ({ default: m.DevicePage })),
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
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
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

const routeTree = rootRoute.addChildren([
  indexRoute,
  harnessRoute,
  routerRoute,
  appRoute,
  dispatchRoute,
  studioRoute,
  labRoute,
  labIconsRoute,
  labRippleRoute,
  forumRoute,
  forumSlugRoute,
  browserRoute,
  vaporBrowserRoute,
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
  compareRoute,
  compareSlugRoute,
  toolsIndexRoute,
  toolsSlugRoute,
  accountRoute,
  deviceRoute,
  authRoute,
  authVerifyRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
