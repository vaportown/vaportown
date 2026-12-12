// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { isStorefrontSafeLocation } from "../lib/storefront-safe";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  APPEARANCE_MODES,
  APPEARANCE_PALETTES,
  SiteHeader,
  ToastProvider,
  readStoredAppearance,
  setAppearancePreference,
  useGlobalShortcuts,
  useToast,
  type CommandItem,
  type HeaderNavDropdown,
  type ShortcutHandlerBinding,
} from "@vaportown/ui";
import { DOC_NAV_ITEMS, SITE_META } from "../data/doc-nav";
import { DEFAULT_SHARE_CARD_ALT, MAC_SHARE_CARD_ALT, ROUTE_PAGE_META } from "../data/route-meta";
import { applyDocumentMeta } from "../lib/page-meta";
import { StageErrorBoundary, lazyWithRetry } from "../lib/resilient-lazy";

const SeascapeWaveField = lazyWithRetry(
  () => import("./SeascapeWaveBackdrop"),
  "SeascapeWaveField",
);

const CommandMenu = lazyWithRetry(
  () => import("./SiteCommandMenu"),
  "CommandMenu",
);
const ShortcutCheatsheet = lazyWithRetry(
  () =>
    import("@vaportown/ui/ShortcutCheatsheet").then((m) => ({
      default: m.ShortcutCheatsheet,
    })),
  "ShortcutCheatsheet",
);
import { trackPageView } from "../lib/analytics";
import {
  CANONICAL_VAPOR_ICON_PARAMS,
} from "../lib/vapor-icon";
import { CoastalWorld } from "./CoastalWorld";
import { VaporIconMark } from "./VaporMark";

const INSTALL_CMD =
  "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh | sh";

function AppShellInner({ children }: { readonly children: ReactNode }) {
  const { pathname, hash } = useRouterState({
    select: (s) => ({
      pathname: s.location.pathname,
      hash: s.location.hash,
    }),
  });
  const navigate = useNavigate();
  const toast = useToast();
  const footerContent = useRef<HTMLDivElement>(null);
  const showCoastalWorld = pathname === "/";

  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    trackPageView(cleanPath);

    const commitMeta = (opts: {
      title?: string | undefined;
      description?: string | undefined;
      canonicalPath?: string | undefined;
      ogImage?: string | undefined;
      ogVideo?: string | undefined;
      ogAlt?: string | undefined;
      ogType?: string | undefined;
      markdownHref?: string | undefined;
    }) => {
      if (cancelled || !opts.title || !opts.description) return;
      applyDocumentMeta({
        title: opts.title,
        description: opts.description,
        canonicalPath: opts.canonicalPath ?? cleanPath,
        ogImage: opts.ogImage ?? "/og/vapor-default.png",
        ...(opts.ogVideo ? { ogVideo: opts.ogVideo } : {}),
        ogAlt: opts.ogAlt ?? DEFAULT_SHARE_CARD_ALT,
        ogType: opts.ogType ?? "website",
        ...(opts.markdownHref ? { markdownHref: opts.markdownHref } : {}),
      });
    };

    const routeMeta = ROUTE_PAGE_META[cleanPath];
    if (routeMeta) {
      commitMeta({
        title: routeMeta.title,
        description: routeMeta.description,
        ogImage: routeMeta.ogImage,
        ogVideo: routeMeta.ogVideo,
        ogAlt: routeMeta.ogAlt,
        ogType: cleanPath === "/buildlog" || cleanPath === "/vision" ? "article" : "website",
        markdownHref: routeMeta.markdownHref,
      });
    } else if (cleanPath.startsWith("/blog/")) {
      const slug = cleanPath.slice("/blog/".length);
      void import("../data/blog/manifest").then(({ BLOG_NAV_ITEMS }) => {
        const post = BLOG_NAV_ITEMS.find((item) => item.slug === slug);
        if (!post) return;
        commitMeta({
          title: `${post.title} · Vapor`,
          description: post.dek,
          ogImage: `/og/blog-${post.slug}.png`,
          ogVideo:
            post.slug === "realtime-ocean-simulation" ||
            post.slug === "electronic-music-synthesis"
              ? `/og/blog-${post.slug}.mp4`
              : undefined,
          ogAlt: `${post.title} (${post.category} essay on Vapor)`,
          ogType: "article",
          markdownHref: `/blog/${post.slug}.md`,
        });
      });
    } else if (cleanPath.startsWith("/compare/")) {
      const slug = cleanPath.slice("/compare/".length);
      void import("../data/compare-nav").then(({ COMPARE_NAV_ITEMS }) => {
        const cmp = COMPARE_NAV_ITEMS.find((item) => item.slug === slug);
        if (cmp) {
          commitMeta({
            title: `${cmp.title} · Vapor`,
            description: cmp.description,
            canonicalPath: cmp.path,
            ogImage: `/og/compare-${cmp.slug}.png`,
            ogAlt: `${cmp.title} comparison card on Vapor`,
            ogType: "article",
            markdownHref: cmp.mdPath,
          });
        } else {
          commitMeta({
            title: "Comparison not found · Vapor",
            description: "Browse technical comparisons across coding agents, browsers, and terminals.",
          });
        }
      });
    } else if (cleanPath.startsWith("/tools/")) {
      const slug = cleanPath.slice("/tools/".length);
      void import("../data/tool-nav").then(({ TOOL_NAV_ITEMS }) => {
        const tool = TOOL_NAV_ITEMS.find((item) => item.slug === slug);
        if (tool) {
          commitMeta({
            title: `${tool.title} · Vapor`,
            description: tool.description,
            canonicalPath: tool.path,
            ogImage: `/og/tool-${tool.slug}.png`,
            ogAlt: `${tool.title} interactive calculator card on Vapor`,
            ogType: "website",
            markdownHref: tool.mdPath,
          });
        } else {
          commitMeta({
            title: "Tool not found · Vapor",
            description: "Browse interactive coding agent calculators and tools on Vapor.",
          });
        }
      });
    } else if (cleanPath === "/vlint/docs" || cleanPath.startsWith("/vlint/docs/")) {
      const slug = cleanPath === "/vlint/docs" ? "quickstart" : cleanPath.slice("/vlint/docs/".length);
      void import("../data/vlint-nav").then(({ getVlintNavItemBySlug }) => {
        const doc = getVlintNavItemBySlug(slug);
        if (doc) {
          commitMeta({
            title: `${doc.searchTitle} · Vapor`,
            description: doc.description,
            canonicalPath: doc.path,
            ogImage: "/og/vapor-vlint.png",
            ogAlt: `${doc.title} · vlint visual linter documentation on Vapor`,
            ogType: "article",
            markdownHref: doc.mdPath,
          });
        } else {
          commitMeta({
            title: "vlint guide not found · Vapor",
            description: "Browse vlint visual linter guides, findings, recipes, and CLI reference.",
          });
        }
      });
    } else if (cleanPath === "/docs" || cleanPath.startsWith("/docs/")) {
      const slug =
        cleanPath === "/docs" ? "getting-started" : cleanPath.slice("/docs/".length);
      const doc = DOC_NAV_ITEMS.find((item) => item.slug === slug);
      if (doc) {
        commitMeta({
          title: `${doc.title} · Vapor`,
          description: doc.description,
          canonicalPath: doc.path,
          ogImage:
            doc.slug === "vapor-browser"
              ? "/og/vapor-browser.png"
              : doc.slug === "mac-app"
                ? "/og/vapor-app.png"
                : "/og/vapor-default.png",
          ogAlt: doc.slug === "mac-app" ? MAC_SHARE_CARD_ALT : `${doc.title} documentation guide on Vapor`,
          ogType: "article",
          markdownHref: doc.mdPath,
        });
      } else {
        commitMeta({
          title: "Guide not found · Vapor",
          description: "Browse Vapor documentation and guides.",
        });
      }
    }

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  // Site-wide anchor autoscroll convention:
  // Handles initial load with #hash, cross-route /page#hash navigation, and hashchange.
  useEffect(() => {
    const scrollToTarget = (rawHash: string) => {
      const cleanId = decodeURIComponent(rawHash.replace(/^#/, ""));
      if (!cleanId) return false;
      const el = document.getElementById(cleanId);
      if (!el) return false;
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      el.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
      return true;
    };

    const activeHash = hash || window.location.hash;
    let rafId = 0;
    let timerId = 0;

    if (activeHash) {
      rafId = window.requestAnimationFrame(() => {
        if (!scrollToTarget(activeHash)) {
          timerId = window.setTimeout(() => {
            scrollToTarget(activeHash);
          }, 120);
        }
      });
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }

    const onHashChange = () => {
      if (window.location.hash) {
        scrollToTarget(window.location.hash);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [pathname, hash]);

  function go(href: string) {
    if (
      href === "/music" ||
      href.startsWith("/music/") ||
      href.startsWith("http://") ||
      href.startsWith("https://") ||
      href.endsWith(".md") ||
      href.endsWith(".txt") ||
      href.endsWith(".xml") ||
      href.startsWith("/api/")
    ) {
      window.location.assign(href);
      return;
    }
    const [rawPath, rawHash] = href.split("#");
    const targetPath = rawPath || pathname;
    if (rawHash) {
      void navigate({ to: targetPath, hash: rawHash });
      return;
    }
    void navigate({ to: targetPath });
  }

  async function copyText(text: string, title: string, description?: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.push({ title, description, tone: "ok" });
    } catch {
      toast.push({
        title: "Clipboard unavailable",
        description: "Copy manually from the terminal block.",
        tone: "warn",
      });
    }
  }

  const shortcutBindings: readonly ShortcutHandlerBinding[] = useMemo(
    () => [
      {
        id: "open-command-palette",
        keys: "mod+k",
        label: "Open command palette",
        group: "Global",
        allowInInput: true,
        onTrigger: () => setCmdOpen((open) => !open),
      },
      {
        id: "quick-search",
        keys: "/",
        label: "Quick search",
        group: "Global",
        onTrigger: () => setCmdOpen(true),
      },
      {
        id: "open-shortcuts",
        keys: "?",
        label: "Show keyboard shortcuts",
        group: "Global",
        onTrigger: () => setShortcutsOpen((open) => !open),
      },
      {
        id: "go-home",
        keys: "g h",
        label: "Go to index",
        group: "Navigation",
        onTrigger: () => go("/"),
      },
      {
        id: "go-docs",
        keys: "g d",
        label: "Go to documentation",
        group: "Navigation",
        onTrigger: () => go("/docs/getting-started"),
      },
      {
        id: "go-buildlog",
        keys: "g b",
        label: "Go to buildlog",
        group: "Navigation",
        onTrigger: () => go("/buildlog"),
      },
      {
        id: "go-vision",
        keys: "g v",
        label: "Go to vision manifesto",
        group: "Navigation",
        onTrigger: () => go("/vision"),
      },
      {
        id: "go-blog",
        keys: "g e",
        label: "Go to engineering blog",
        group: "Navigation",
        onTrigger: () => go("/blog"),
      },
      {
        id: "go-harness",
        keys: "g r",
        label: "Go to the CLI",
        group: "Navigation",
        onTrigger: () => go("/harness"),
      },
      {
        id: "go-app",
        keys: "g a",
        label: "Go to the app",
        group: "Navigation",
        onTrigger: () => go("/app"),
      },
      {
        id: "go-browser",
        keys: "g w",
        label: "Go to Vapor Browser",
        group: "Navigation",
        onTrigger: () => go("/browser"),
      },
      {
        id: "go-studio",
        keys: "g s",
        label: "Go to Vapor Studio",
        group: "Navigation",
        onTrigger: () => go("/studio"),
      },
      {
        id: "go-download",
        keys: "g i",
        label: "Go to download",
        group: "Navigation",
        onTrigger: () => go("/download"),
      },
    ],
    [],
  );

  useGlobalShortcuts(shortcutBindings);

  const dropdowns: readonly HeaderNavDropdown[] = useMemo(
    () => [
      {
        id: "docs-dd",
        label: "Docs",
        active: pathname === "/docs" || pathname.startsWith("/docs/"),
        groups: [
          {
            id: "vapor-docs",
            title: "Documentation",
            items: DOC_NAV_ITEMS.map((doc) => ({
              id: `doc-${doc.slug}`,
              label: doc.navLabel,
              description: doc.group,
              href: doc.path,
            })),
          },
          {
            id: "machine-docs",
            title: "Machine-readable & chronicles",
            items: [
              {
                id: "vision-manifesto",
                label: "Vision & manifesto",
                description: "Symbiosis, malleable UI, and cities of intelligence",
                href: "/vision",
              },
              {
                id: "llms-txt",
                label: "/llms.txt",
                description: "Index of all raw Markdown pages",
                href: "/llms.txt",
              },
            ],
          },
        ],
      },
    ],
    [pathname],
  );

  const commandItems: readonly CommandItem[] = useMemo(
    () => [
      {
        id: "cmd-copy-install",
        label: "Copy Vapor install command",
        description: INSTALL_CMD,
        group: "Actions",
        glyph: "copy",
        keywords: ["curl", "install", "cli", "setup"],
        onSelect: () =>
          void copyText(
            INSTALL_CMD,
            "Install command copied",
            "Run in macOS ARM64 or Linux shell.",
          ),
      },
      {
        id: "cmd-shortcuts",
        label: "Show keyboard shortcuts",
        description: "Global keybindings and Vim chords",
        group: "Actions",
        glyph: "keyboard",
        shortcut: "?",
        keywords: ["keys", "hotkeys", "help"],
        onSelect: () => setShortcutsOpen(true),
      },
      ...APPEARANCE_PALETTES.map((item) => ({
        id: `cmd-theme-${item.id}`,
        label: `Theme: ${item.label}`,
        description: `Switch site color theme to ${item.label}`,
        group: "Appearance",
        keywords: ["theme", "palette", "color", "syntax", item.id, item.label.toLowerCase()],
        searchOnly: true,
        onSelect: () => {
          const current = readStoredAppearance();
          setAppearancePreference({ palette: item.id, mode: current.mode });
        },
      })),
      ...APPEARANCE_MODES.map((item) => ({
        id: `cmd-mode-${item.id}`,
        label: `Appearance: ${item.label}`,
        description: `Switch site appearance to ${item.label} mode`,
        group: "Appearance",
        keywords: ["appearance", "mode", "light", "dark", "system", item.id],
        searchOnly: true,
        onSelect: () => {
          const current = readStoredAppearance();
          setAppearancePreference({ palette: current.palette, mode: item.id });
        },
      })),
      {
        id: "cmd-github",
        label: "Open github.com/vaportown/vapor",
        description: "Source code, CLI releases, and plugins",
        group: "Endpoints",
        glyph: "external",
        keywords: ["git", "source", "rust"],
        onSelect: () =>
          window.open(SITE_META.repoUrl, "_blank", "noopener,noreferrer"),
      },
    ],
    [],
  );

  return (
    <>
      <SiteHeader
        brandName="Vapor"
        brandMark={
          <VaporIconMark params={CANONICAL_VAPOR_ICON_PARAMS} size={26} />
        }
        onBrandClick={() => go("/")}
        links={[
          {
            id: "nav-app",
            label: "App",
            href: "/app",
            active: pathname === "/app",
          },
          {
            id: "nav-cli",
            label: "CLI",
            href: "/harness",
            active: pathname === "/harness",
          },
          {
            id: "nav-browser",
            label: "Browser",
            href: "/browser",
            active: pathname === "/browser",
          },
          {
            id: "nav-studio",
            label: "Studio",
            href: "/studio",
            active: pathname === "/studio" || pathname === "/forum",
          },
          {
            id: "nav-blog",
            label: "Blog",
            href: "/blog",
            active: pathname === "/blog" || pathname.startsWith("/blog/"),
          },
          {
            id: "nav-pricing",
            label: "Pricing",
            href: "/pricing",
            active: pathname === "/pricing",
          },
        ]}
        dropdowns={dropdowns}
        onNavigate={go}
        onOpenCommandPalette={() => setCmdOpen(true)}
        mobileActions={[{ id: "download", label: "Download", href: "/download" }]}
        auxContent={
          <button
            type="button"
            className="sl-pill-cta"
            onClick={() => go("/download")}
          >
            <span>Download</span>
          </button>
        }
      />

      <main>{children}</main>

      <footer className="sl-footer-wrap" data-world={showCoastalWorld || undefined}>
        <div className="sl-footer-content" ref={footerContent}>
          <div className="sl-footer-bar">
            <span className="sl-footer-brand">
              <VaporIconMark params={CANONICAL_VAPOR_ICON_PARAMS} size={20} />
              <span>Vapor · © 2026 XTE Industries LLC</span>
            </span>
            <nav className="sl-footer-links" aria-label="Footer navigation">
              {([
                ["Studio", "/studio"],
                ["Developer tools", "/developers"],
                ["Vocab", "/vocab"],
                ["Blog", "/blog"],
                ["Docs", "/docs/getting-started"],
                ["Workflows", "/workflows"],
                ["Tools", "/tools"],
                ["Compare", "/compare"],
                ["Directory", "/directory"],
                ["Vision", "/vision"],
                ["Buildlog", "/buildlog"],
                ["Pricing", "/pricing"],
                ["Privacy", "/privacy"],
                ["Account", "/account"],
              ] as const).map(([label, href]) => (
                <a
                  key={href}
                  href={href}
                  onClick={(event) => {
                    event.preventDefault();
                    go(href);
                  }}
                >
                  {label}
                </a>
              ))}
              <a href={SITE_META.repoUrl} target="_blank" rel="noreferrer">
                GitHub ↗
              </a>
            </nav>
          </div>
        </div>
        {showCoastalWorld && <CoastalWorld footer={footerContent} />}
      </footer>

      {cmdOpen && (
        <Suspense fallback={null}>
          <CommandMenu
            isOpen={cmdOpen}
            onOpenChange={setCmdOpen}
            items={commandItems}
            go={go}
          />
        </Suspense>
      )}

      {shortcutsOpen && (
        <Suspense fallback={null}>
          <ShortcutCheatsheet
            isOpen={shortcutsOpen}
            onOpenChange={setShortcutsOpen}
            bindings={shortcutBindings}
          />
        </Suspense>
      )}
    </>
  );
}

export function AppShell({ children }: { readonly children: ReactNode }) {
  // Pairing opened from Vapor for iOS shows only the pairing flow: no site
  // navigation, so no route to pricing, prices, or upgrade links.
  const storefrontSafe = useRouterState({
    select: (s) => isStorefrontSafeLocation(s.location.pathname, s.location.searchStr),
  });
  return (
    <ToastProvider>
      <StageErrorBoundary name="SeascapeWaveField" fallback={null}>
        <Suspense fallback={null}>
          <SeascapeWaveField />
        </Suspense>
      </StageErrorBoundary>
      {storefrontSafe ? <main>{children}</main> : <AppShellInner>{children}</AppShellInner>}
    </ToastProvider>
  );
}
