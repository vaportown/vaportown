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
import { BLOG_NAV_ITEMS } from "../data/blog/manifest";
import { COMPARE_NAV_ITEMS } from "../data/compare-nav";
import { DOC_NAV_ITEMS, SITE_META } from "../data/doc-nav";
import { getRaNavItemBySlug } from "../data/ra-nav";
import { DEFAULT_SHARE_CARD_ALT, MAC_SHARE_CARD_ALT, ROUTE_PAGE_META } from "../data/route-meta";
import { TOOL_NAV_ITEMS } from "../data/tool-nav";
import { applyDocumentMeta } from "../lib/page-meta";
import { StageErrorBoundary, lazyWithRetry } from "../lib/resilient-lazy";

const SeascapeWaveField = lazyWithRetry(
  () => import("./SeascapeWaveBackdrop"),
  "SeascapeWaveField",
);

const CommandMenu = lazyWithRetry(
  () => import("@vaportown/ui/CommandMenu").then((m) => ({ default: m.CommandMenu })),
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
    const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    trackPageView(cleanPath);
    let title: string | undefined;
    let description: string | undefined;
    let canonicalPath = cleanPath;
    let ogImage = "/og/vapor-default.png";
    let ogVideo: string | undefined;
    let ogAlt = DEFAULT_SHARE_CARD_ALT;
    let ogType = "website";
    let markdownHref: string | undefined;

    const routeMeta = ROUTE_PAGE_META[cleanPath];
    if (routeMeta) {
      title = routeMeta.title;
      description = routeMeta.description;
      ogImage = routeMeta.ogImage;
      ogVideo = routeMeta.ogVideo;
      ogAlt = routeMeta.ogAlt;
      ogType = cleanPath === "/buildlog" || cleanPath === "/vision" ? "article" : "website";
      markdownHref = routeMeta.markdownHref;
    } else if (cleanPath.startsWith("/blog/")) {
      const slug = cleanPath.slice("/blog/".length);
      const post = BLOG_NAV_ITEMS.find((item) => item.slug === slug);
      if (post) {
        title = `${post.title} · Vapor`;
        description = post.dek;
        ogImage = `/og/blog-${post.slug}.png`;
        if (
          post.slug === "realtime-ocean-simulation" ||
          post.slug === "electronic-music-synthesis"
        ) {
          ogVideo = `/og/blog-${post.slug}.mp4`;
        }
        ogAlt = `${post.title} (${post.category} essay on Vapor)`;
        ogType = "article";
        markdownHref = `/blog/${post.slug}.md`;
      }
    } else if (cleanPath.startsWith("/compare/")) {
      const slug = cleanPath.slice("/compare/".length);
      const cmp = COMPARE_NAV_ITEMS.find((item) => item.slug === slug);
      if (cmp) {
        title = `${cmp.title} · Vapor`;
        description = cmp.description;
        canonicalPath = cmp.path;
        ogImage = `/og/compare-${cmp.slug}.png`;
        ogAlt = `${cmp.title} comparison card on Vapor`;
        ogType = "article";
        markdownHref = cmp.mdPath;
      } else {
        title = "Comparison not found · Vapor";
        description = "Browse technical comparisons across coding agents, browsers, and terminals.";
      }
    } else if (cleanPath.startsWith("/tools/")) {
      const slug = cleanPath.slice("/tools/".length);
      const tool = TOOL_NAV_ITEMS.find((item) => item.slug === slug);
      if (tool) {
        title = `${tool.title} · Vapor`;
        description = tool.description;
        canonicalPath = tool.path;
        ogImage = `/og/tool-${tool.slug}.png`;
        ogAlt = `${tool.title} interactive calculator card on Vapor`;
        ogType = "website";
        markdownHref = tool.mdPath;
      } else {
        title = "Tool not found · Vapor";
        description = "Browse interactive coding agent calculators and tools on Vapor.";
      }
    } else if (cleanPath === "/ra/docs" || cleanPath.startsWith("/ra/docs/")) {
      const slug = cleanPath === "/ra/docs" ? "quickstart" : cleanPath.slice("/ra/docs/".length);
      const doc = getRaNavItemBySlug(slug);
      if (doc) {
        title = `${doc.searchTitle} · Vapor`;
        description = doc.description;
        canonicalPath = doc.path;
        ogImage = "/og/vapor-ra.png";
        ogAlt = `${doc.title} — ra visual linter documentation on Vapor`;
        ogType = "article";
        markdownHref = doc.mdPath;
      } else {
        title = "ra guide not found · Vapor";
        description = "Browse ra visual linter guides, findings, recipes, and CLI reference.";
      }
    } else if (cleanPath === "/docs" || cleanPath.startsWith("/docs/")) {
      const slug =
        cleanPath === "/docs" ? "getting-started" : cleanPath.slice("/docs/".length);
      const doc = DOC_NAV_ITEMS.find((item) => item.slug === slug);
      if (doc) {
        title = `${doc.title} · Vapor`;
        description = doc.description;
        canonicalPath = doc.path;
        ogImage =
          doc.slug === "vapor-browser"
            ? "/og/vapor-browser.png"
            : doc.slug === "mac-app"
              ? "/og/vapor-app.png"
              : "/og/vapor-default.png";
        ogAlt = doc.slug === "mac-app" ? MAC_SHARE_CARD_ALT : `${doc.title} documentation guide on Vapor`;
        ogType = "article";
        markdownHref = doc.mdPath;
      } else {
        title = "Guide not found · Vapor";
        description = "Browse Vapor documentation and guides.";
      }
    }

    if (title && description) {
      applyDocumentMeta({
        title,
        description,
        canonicalPath,
        ogImage,
        ...(ogVideo ? { ogVideo } : {}),
        ogAlt,
        ogType,
        ...(markdownHref ? { markdownHref } : {}),
      });
    }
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
        id: "cmd-home",
        label: "Home",
        description: "Pool AI subscriptions, rotate stalled agents in place, and share web sign-ins",
        group: "Pages",
        shortcut: "g h",
        keywords: ["home", "landing", "vapor"],
        onSelect: () => go("/"),
      },
      {
        id: "cmd-harness",
        label: "Vapor CLI (/harness)",
        description: "Rotate rate-limited agents live in the same terminal pane on Mac and Linux",
        group: "Pages",
        shortcut: "g r",
        keywords: ["cli", "harness", "router", "subscriptions", "accounts", "limit", "terminal", "linux", "vapord"],
        onSelect: () => go("/harness"),
      },
      {
        id: "cmd-app",
        label: "Vapor App (/app)",
        description: "Dispatch and unblock coding agents from the Mac menu bar, ⌘O window, and iPhone",
        group: "Pages",
        shortcut: "g a",
        keywords: ["mac", "ios", "iphone", "menu bar", "app", "dispatch", "rex", "routing.toml", "vapor.app"],
        onSelect: () => go("/app"),
      },
      {
        id: "cmd-studio",
        label: "Vapor Studio (/studio)",
        description: "Every app, CLI, browser, usage ledger, music desk, and icon study in Vapor",
        group: "Pages",
        shortcut: "g s",
        keywords: ["studio", "suite", "products", "music", "forum", "browser", "trail"],
        onSelect: () => go("/studio"),
      },
      {
        id: "cmd-forum",
        label: "Vapor Forum (/forum)",
        description: "Read project threads, check task claims, and keep a decision",
        group: "Pages",
        keywords: ["forum", "board", "agents", "claims", "questions", "decisions", "missions"],
        onSelect: () => go("/forum"),
      },
      {
        id: "cmd-music",
        label: "Vapor Music (/music)",
        description: "Play a live score, guide the ensemble, and export MIDI",
        group: "Pages",
        keywords: ["listen", "music", "score", "audio", "midi"],
        onSelect: () => go("/music"),
      },
      {
        id: "cmd-browser",
        label: "Vapor Browser (/browser)",
        description: "Share one web sign-in across every coding agent outside personal Chrome",
        group: "Pages",
        shortcut: "g w",
        keywords: ["browser", "webkit", "mcp", "profiles", "chrome", "handoff", "vapor-browser"],
        onSelect: () => go("/browser"),
      },
      {
        id: "cmd-compare",
        label: "Compare (/compare)",
        description: "Where Vapor fits next to account switchers, agent workspaces, and Chrome setups",
        group: "Pages",
        keywords: ["compare", "alternatives", "versus", "claude-swap", "conductor", "codexbar"],
        onSelect: () => go("/compare"),
      },
      {
        id: "cmd-tools",
        label: "Interactive Tools (/tools)",
        description: "Calculators for coding agent token costs, $200 plan ceilings, and MCP schema overhead",
        group: "Pages",
        keywords: ["tools", "calculator", "pricing", "claude code pricing", "cost", "mcp", "tokens", "fuel"],
        onSelect: () => go("/tools"),
      },
      {
        id: "cmd-models",
        label: "Model Token Pricing (/models)",
        description: "Four-bucket prompt-cache rates, 200K context cliffs, and subscription break-even tables",
        group: "Pages",
        keywords: ["models", "token pricing", "opus", "sonnet", "codex", "gemini", "cache"],
        onSelect: () => go("/models"),
      },
      {
        id: "cmd-templates",
        label: "AGENTS.md & SKILL.md Blueprints (/templates)",
        description: "Copy-pasteable repository instructions under 800 tokens and hook recipes",
        group: "Pages",
        keywords: ["templates", "agents.md", "claude.md", "skill.md", "hooks", "blueprints"],
        onSelect: () => go("/templates"),
      },
      {
        id: "cmd-directory",
        label: "Site Directory (/directory)",
        description: "Complete flat HTML and Markdown index of every Vapor resource",
        group: "Pages",
        keywords: ["directory", "sitemap", "index", "all pages"],
        onSelect: () => go("/directory"),
      },
      ...TOOL_NAV_ITEMS.map((tool) => ({
        id: `cmd-tool-${tool.slug}`,
        label: tool.title,
        description: `${tool.category} · ${tool.path}`,
        group: "Interactive tools",
        keywords: [tool.slug, tool.navLabel, tool.category, tool.description],
        searchOnly: true,
        onSelect: () => go(tool.path),
      })),
      ...COMPARE_NAV_ITEMS.map((cmp) => ({
        id: `cmd-cmp-${cmp.slug}`,
        label: cmp.title,
        description: `${cmp.category} · ${cmp.path}`,
        group: "Comparisons",
        keywords: [cmp.slug, cmp.navLabel, cmp.category, cmp.description],
        searchOnly: true,
        onSelect: () => go(cmp.path),
      })),
      {
        id: "cmd-buildlog",
        label: "Buildlog (/buildlog)",
        description: "Chronological multi-repo build chronicle and swimlane",
        group: "Pages",
        shortcut: "g b",
        keywords: ["buildlog", "timeline", "commits", "waves", "history", "repos"],
        onSelect: () => go("/buildlog"),
      },
      {
        id: "cmd-vision",
        label: "Vision & Manifesto (/vision)",
        description: "Licklider symbiosis, Homebrew sovereignty, malleable UI, and agent cities",
        group: "Pages",
        shortcut: "g v",
        keywords: ["vision", "manifesto", "licklider", "homebrew", "malleable", "field", "cities", "symbiosis", "hypercard"],
        onSelect: () => go("/vision"),
      },
      {
        id: "cmd-blog",
        label: "Engineering blog (/blog)",
        description: "Deep dives on verification, live terminal handoffs, agent browsers, and token economics",
        group: "Pages",
        shortcut: "g e",
        keywords: ["blog", "essays", "engineering", "writing", "tla", "rex", "browser", "trail"],
        onSelect: () => go("/blog"),
      },
      {
        id: "cmd-vocab",
        label: "Design engineering vocabulary (/vocab)",
        description: "120 UI and layout terms, 22 X vs. Y disambiguations, live @vaportown/ui specimens, and ra lint rules",
        group: "Pages",
        keywords: ["vocab", "vocabulary", "glossary", "components", "design", "ui", "ra", "prompts"],
        onSelect: () => go("/vocab"),
      },
      ...BLOG_NAV_ITEMS.filter((post) => post.indexable).map((post) => ({
        id: `cmd-blog-${post.slug}`,
        label: post.title,
        description: `${post.category} · /blog/${post.slug}`,
        group: "Engineering blog",
        keywords: [post.slug, post.category, post.dek],
        searchOnly: true,
        onSelect: () => go(`/blog/${post.slug}`),
      })),
      {
        id: "cmd-pricing",
        label: "Pricing (/pricing)",
        description: "Free on one machine; Vapor Pro for several",
        group: "Pages",
        keywords: ["pricing", "subscription", "pro"],
        onSelect: () => go("/pricing"),
      },
      {
        id: "cmd-account",
        label: "Account (/account)",
        description: "Manage billing and connected devices",
        group: "Pages",
        keywords: ["account", "billing", "pair", "device"],
        onSelect: () => go("/account"),
      },
      {
        id: "cmd-download",
        label: "Download (/download)",
        description: "Install the Mac app, the CLI, or Vapor Browser",
        group: "Pages",
        shortcut: "g i",
        keywords: ["download", "install", "dmg", "cargo"],
        onSelect: () => go("/download"),
      },
      ...DOC_NAV_ITEMS.map((doc) => ({
        id: `cmd-doc-${doc.slug}`,
        label: doc.title,
        description: `${doc.group} · ${doc.path}`,
        group: "Documentation",
        keywords: [doc.slug, doc.navLabel, doc.group, doc.description],
        searchOnly: doc.group !== "Overview",
        onSelect: () => go(doc.path),
      })),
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
                ["ra", "/ra"],
                ["Vocab", "/vocab"],
                ["Blog", "/blog"],
                ["Docs", "/docs/getting-started"],
                ["Work systems", "/systems"],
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
