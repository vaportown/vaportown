import { useState } from "react";
import type { VocabTerm } from "@vaportown/contracts";
import {
  Accordion,
  BottomSheet,
  Breadcrumb,
  Callout,
  Chip,
  Drawer,
  DropdownMenu,
  EmptyState,
  Kbd,
  ModalSheet,
  NerdGlyph,
  Popover,
  ProgressBar,
  SegmentedControl,
  Skeleton,
  SplitView,
  StatusBadge,
  Stepper,
  Switch,
  Tabs,
  Tooltip,
  useToast,
} from "@vaportown/ui";

type ViewportMode = "full" | "tablet" | "phone";
type SurfaceMode = "paper" | "dark";

export interface VocabSpecimenLabProps {
  readonly term: VocabTerm;
  readonly initialBroken?: boolean;
  readonly compact?: boolean;
}

function SpecimenContent({
  term,
  broken,
}: {
  readonly term: VocabTerm;
  readonly broken: boolean;
}) {
  const toast = useToast();
  const [segment, setSegment] = useState("desktop");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(1);
  const [switchOn, setSwitchOn] = useState(true);
  const [chips, setChips] = useState<string[]>(["components", "layout", "ra"]);
  const [selectedModel, setSelectedModel] = useState("claude");
  const [moved, setMoved] = useState(false);
  const [checkA, setCheckA] = useState(true);
  const [radioVal, setRadioVal] = useState("auto");
  const [pageNum, setPageNum] = useState(2);
  const [confirmArm, setConfirmArm] = useState(false);

  switch (term.specimenKind) {
    case "popover":
      return (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <Popover
            triggerLabel="Open anchored popover"
            ariaLabel="Account routing details"
          >
            <div style={{ padding: 14, maxWidth: 260 }}>
              <strong style={{ display: "block", marginBottom: 6 }}>Quota routing</strong>
              <p style={{ margin: "0 0 10px", fontSize: 12 }}>
                Interactive content belongs in a popover with keyboard dismissal.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => toast.push({ title: "Popover action fired", tone: "ok" })}
              >
                Apply route
              </button>
            </div>
          </Popover>
          {broken ? (
            <div
              style={{
                width: 140,
                height: 36,
                overflow: "hidden",
                border: "1px solid var(--err)",
                padding: 8,
              }}
            >
              <div style={{ width: 280 }}>Clipped inline popover panel overflowed its card wrapper</div>
            </div>
          ) : (
            <span className="vv-tag">Portal escapes overflow: hidden</span>
          )}
        </div>
      );

    case "tooltip":
      return (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <Tooltip label="Press Esc or blur to dismiss hint">
            <button type="button" className="btn">
              Hover or focus button
            </button>
          </Tooltip>
          <span className="vv-tag">Short non-interactive label</span>
        </div>
      );

    case "modal-dialog":
    case "focus-trap":
      return (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setModalOpen(true)}
          >
            Open modal dialog
          </button>
          <ModalSheet
            isOpen={modalOpen}
            onOpenChange={setModalOpen}
            overlayClassName="ui-modal-overlay"
            modalClassName="ui-command-modal"
            dialogClassName="ui-command-dialog"
            ariaLabel="Confirm session rotation"
          >
            <div style={{ padding: 20 }}>
              <h3 style={{ margin: "0 0 8px" }}>Confirm session rotation</h3>
              <p style={{ margin: "0 0 16px", fontSize: 13 }}>
                Focus stays trapped inside this dialog until you confirm or press Escape.
              </p>
              <div className="cta-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setModalOpen(false)}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </ModalSheet>
        </div>
      );

    case "drawer":
      return (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setDrawerOpen(true)}
          >
            Open side drawer
          </button>
          <Drawer
            isOpen={drawerOpen}
            onOpenChange={setDrawerOpen}
            side="right"
            title="Inspector drawer"
          >
            <p style={{ margin: "0 0 12px", fontSize: 13 }}>
              Drawers keep secondary configuration anchored to a viewport edge with focus trapping.
            </p>
            <button
              type="button"
              className="btn"
              onClick={() => setDrawerOpen(false)}
            >
              Close drawer
            </button>
          </Drawer>
        </div>
      );

    case "bottom-sheet":
    case "safe-area":
      return (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setSheetOpen(true)}
          >
            Open bottom sheet
          </button>
          <BottomSheet
            isOpen={sheetOpen}
            onOpenChange={setSheetOpen}
            title="Viewport actions"
            detent="compact"
          >
            <p style={{ margin: "0 0 12px", fontSize: 13 }}>
              Respects env(safe-area-inset-bottom) so actions clear home indicators on mobile.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setSheetOpen(false)}
            >
              Done
            </button>
          </BottomSheet>
        </div>
      );

    case "segmented-control":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <SegmentedControl
            ariaLabel="Viewport target"
            value={segment}
            onChange={setSegment}
            options={[
              { value: "desktop", label: "Desktop" },
              { value: "phone", label: "Phone" },
              { value: "narrow", label: "320px" },
            ]}
          />
          <span className="vv-tag" style={{ alignSelf: "flex-start" }}>
            Active view: {segment}
          </span>
        </div>
      );

    case "combobox":
    case "defect-combobox":
      return broken ? (
        <div>
          <input
            type="text"
            role="combobox"
            aria-label="Broken model picker"
            aria-expanded="true"
            aria-controls="missing-listbox-id"
            defaultValue="claude"
            className="vv-search"
          />
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 320 }}>
          <label htmlFor="vocab-demo-combobox" style={{ fontSize: 12, fontWeight: 700 }}>
            Provider
          </label>
          <input
            id="vocab-demo-combobox"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="vocab-demo-listbox"
            aria-activedescendant={`vocab-opt-${selectedModel}`}
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="vv-search"
          />
          <ul
            id="vocab-demo-listbox"
            role="listbox"
            aria-label="Providers"
            style={{
              listStyle: "none",
              margin: 0,
              padding: 4,
              border: "1px solid var(--rule-on-light)",
              borderRadius: 8,
              background: "var(--paper)",
            }}
          >
            {[
              { value: "claude", label: "Claude Code" },
              { value: "codex", label: "Codex CLI" },
              { value: "agy", label: "Antigravity" },
            ].map((opt) => (
              <li
                key={opt.value}
                id={`vocab-opt-${opt.value}`}
                role="option"
                aria-selected={selectedModel === opt.value}
                onClick={() => setSelectedModel(opt.value)}
                style={{
                  padding: "6px 10px",
                  borderRadius: 6,
                  cursor: "pointer",
                  background: selectedModel === opt.value ? "var(--dark)" : "transparent",
                  color: selectedModel === opt.value ? "var(--ink-light)" : "var(--ink-dark)",
                  fontSize: 12.5,
                }}
              >
                {opt.label}
              </li>
            ))}
          </ul>
        </div>
      );

    case "accordion":
      return (
        <Accordion
          items={[
            {
              id: "a1",
              title: "When does an accordion beat tabs?",
              content:
                "Use an accordion when users may need to inspect more than one section vertically on narrow viewports.",
            },
            {
              id: "a2",
              title: "What keyboard keys must work?",
              content: "Space and Enter toggle each native button header; Tab moves between headers.",
            },
          ]}
        />
      );

    case "tabs":
    case "keyboard-roving":
      return (
        <Tabs
          ariaLabel="Verification layers"
          items={[
            { id: "pbt", label: "PBT", content: <p style={{ margin: 0, fontSize: 13 }}>Property-based checks across generated inputs.</p> },
            { id: "dst", label: "DST", content: <p style={{ margin: 0, fontSize: 13 }}>Seeded deterministic simulation with replay.</p> },
            { id: "ra", label: "ra lint", content: <p style={{ margin: 0, fontSize: 13 }}>Rendered Chromium layout and painted contrast checks.</p> },
          ]}
        />
      );

    case "toast":
      return (
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            toast.push({
              title: "Copied prompt",
              description: "Non-blocking status announced via aria-live.",
              tone: "ok",
            })
          }
        >
          Trigger live toast
        </button>
      );

    case "alert-banner":
      return (
        <Callout tone="warn" title="Quota window nearing limit">
          Persistent inline alert stays visible until the underlying condition resolves.
        </Callout>
      );

    case "skeleton":
    case "defect-cls":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Skeleton variant="text" lines={2} width="85%" />
          <Skeleton variant="rect" width="100%" height={56} />
        </div>
      );

    case "empty-state":
      return (
        <EmptyState
          title="No failed ra findings"
          description="Run ra look against a route to populate geometry and contrast diagnostics."
          primaryAction={{
            label: "Run sample check",
            onClick: () => toast.push({ title: "Sample check passed (0 findings)", tone: "ok" }),
          }}
        />
      );

    case "breadcrumb":
      return (
        <Breadcrumb
          maxItems={3}
          items={[
            { label: "Vapor", href: "/" },
            { label: "Vocabulary", href: "/vocab" },
            { label: "Components", href: "/vocab" },
            { label: "Breadcrumb" },
          ]}
        />
      );

    case "stepper":
      return (
        <Stepper
          currentIndex={stepIdx}
          onStepSelect={setStepIdx}
          steps={[
            { label: "Snap baseline" },
            { label: "Edit CSS" },
            { label: "ra check" },
          ]}
        />
      );

    case "chip":
      return (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          {chips.map((item) => (
            <Chip
              key={item}
              label={item}
              selected
              onRemove={() => setChips((prev) => prev.filter((c) => c !== item))}
            />
          ))}
          {chips.length === 0 ? (
            <button
              type="button"
              className="btn"
              onClick={() => setChips(["components", "layout", "ra"])}
            >
              Restore chips
            </button>
          ) : null}
        </div>
      );

    case "badge":
      return (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <StatusBadge tone="ok">enforced</StatusBadge>
          <StatusBadge tone="warn">journey-expect</StatusBadge>
          <StatusBadge tone="neutral">v0.5.0</StatusBadge>
        </div>
      );

    case "split-view":
      return (
        <SplitView
          defaultRatio={0.44}
          ariaLabel="Split workspace panes"
          left={
            <div style={{ padding: 12, fontSize: 12 }}>
              <strong>Pane A</strong>
              <p style={{ margin: "6px 0 0" }}>Uses min-width: 0 so text wraps instead of overflowing.</p>
            </div>
          }
          right={
            <div style={{ padding: 12, fontSize: 12 }}>
              <strong>Pane B</strong>
              <p style={{ margin: "6px 0 0" }}>Drag the divider or press Left and Right arrows.</p>
            </div>
          }
        />
      );

    case "dropdown-menu":
    case "command-palette":
      return (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <DropdownMenu
            triggerLabel="Actions"
            groups={[
              {
                id: "verify",
                title: "Verify",
                items: [
                  { id: "look", label: "ra look", onAction: () => toast.push({ title: "Selected ra look", tone: "ok" }) },
                  { id: "check", label: "ra check", onAction: () => toast.push({ title: "Selected ra check", tone: "ok" }) },
                ],
              },
            ]}
          />
          <span className="vv-tag">
            Shortcut <Kbd keys="⌘K" />
          </span>
        </div>
      );

    case "switch":
      return (
        <Switch
          checked={switchOn}
          onCheckedChange={setSwitchOn}
          label="Enforce reduced motion"
          description="Immediate boolean setting without a separate submit button."
        />
      );

    case "checkbox-radio":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
          <label className="vv-demo-row">
            <input
              type="checkbox"
              checked={checkA}
              onChange={(e) => setCheckA(e.target.checked)}
            />
            <span>Include mobile dark viewport (deferred form choice)</span>
          </label>
          <fieldset style={{ border: "1px solid var(--rule-on-light)", borderRadius: 8, padding: 10 }}>
            <legend style={{ fontSize: 12, fontWeight: 700 }}>Routing policy</legend>
            <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
              {["auto", "pinned"].map((opt) => (
                <label key={opt} className="vv-demo-row">
                  <input
                    type="radio"
                    name="demo-radio"
                    value={opt}
                    checked={radioVal === opt}
                    onChange={() => setRadioVal(opt)}
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      );

    case "progress-bar":
      return <ProgressBar label="ra check states verified" value={14} max={20} showValue />;

    case "pagination":
      return (
        <nav aria-label="Specimen pagination" className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          {[1, 2, 3, 4].map((n) => (
            <button
              key={n}
              type="button"
              className="vv-filter-btn"
              aria-current={pageNum === n ? "page" : undefined}
              aria-pressed={pageNum === n}
              onClick={() => setPageNum(n)}
            >
              {n}
            </button>
          ))}
        </nav>
      );

    case "destructive-guard":
      return (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn"
            onClick={() => setConfirmArm((v) => !v)}
          >
            {confirmArm ? "Click confirm to revoke token" : "Revoke host token"}
          </button>
          {confirmArm ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setConfirmArm(false);
                toast.push({ title: "Token revoked with explicit confirmation", tone: "warn" });
              }}
            >
              Confirm revoke
            </button>
          ) : null}
        </div>
      );

    case "bento-grid":
    case "subgrid":
    case "container-query":
    case "holy-grail":
    case "masonry":
      return (
        <div className="vv-demo-bento">
          <div className="vv-demo-cell vv-demo-cell-wide">
            <strong>Primary feature cell (2 cols)</strong>
            <p style={{ margin: "6px 0 0" }}>Explicit CSS Grid tracks collapse cleanly below 680px.</p>
          </div>
          <div className="vv-demo-cell">
            <strong>Metric</strong>
            <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
              0.00px
            </div>
          </div>
          <div className="vv-demo-cell">
            <strong>Status</strong>
            <div style={{ marginTop: 4 }}>
              <StatusBadge tone="ok">pass</StatusBadge>
            </div>
          </div>
          <div className="vv-demo-cell vv-demo-cell-wide">
            <strong>Secondary span</strong>
            <p style={{ margin: "6px 0 0" }}>Consistent gutter rhythm prevents uneven-gutter findings.</p>
          </div>
        </div>
      );

    case "flex-truncation":
    case "defect-spill":
      return broken ? (
        <div
          style={{
            display: "flex",
            width: 240,
            border: "1px solid var(--err)",
            padding: 8,
            gap: 8,
          }}
        >
          <span style={{ whiteSpace: "nowrap" }}>
            very-long-unbroken-session-identifier-that-spills-past-its-flex-container-box
          </span>
        </div>
      ) : (
        <div
          className="vv-demo-row"
          style={{ maxWidth: 260, border: "1px solid var(--rule-on-light)", borderRadius: 8, padding: 8 }}
        >
          <span className="vv-demo-truncate">
            very-long-unbroken-session-identifier-that-truncates-cleanly
          </span>
          <StatusBadge tone="ok">ok</StatusBadge>
        </div>
      );

    case "defect-page-scroll":
      return broken ? (
        <div
          style={{
            width: "160vw",
            padding: 12,
            border: "2px solid var(--err)",
            background: "var(--paper)",
          }}
        >
          Wide uncontained block forces horizontal page scroll (page-scroll)
        </div>
      ) : (
        <div
          style={{
            width: "100%",
            maxWidth: "100%",
            padding: 12,
            border: "1px solid var(--rule-on-light)",
            borderRadius: 8,
          }}
        >
          Contained block stays within viewport width (0px horizontal overflow).
        </div>
      );

    case "defect-cut-off":
      return broken ? (
        <div
          style={{
            width: 120,
            height: 22,
            overflow: "hidden",
            whiteSpace: "nowrap",
            border: "1px solid var(--err)",
            padding: "2px 6px",
          }}
        >
          Action button label clipped by overflow hidden
        </div>
      ) : (
        <div
          style={{
            maxWidth: 220,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            border: "1px solid var(--rule-on-light)",
            borderRadius: 8,
            padding: "6px 10px",
          }}
        >
          Intentional ellipsis truncation stays legible
        </div>
      );

    case "defect-overlap":
      return broken ? (
        <div style={{ position: "relative", height: 48 }}>
          <div style={{ lineHeight: "10px", fontSize: 15 }}>
            First line collides with the line below
          </div>
          <div style={{ marginTop: -8, fontSize: 15 }}>
            Second line paints directly on top of first line
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
          <div>First line keeps explicit line-height separation</div>
          <div>Second line sits in normal flow with zero overlap</div>
        </div>
      );

    case "defect-contrast":
    case "contrast-surface":
      return broken ? (
        <div style={{ padding: 14, borderRadius: 8, background: "#ededeb", color: "#c9c9c5" }}>
          Low-contrast caption fails WCAG AA 4.5:1 painted pixel ratio
        </div>
      ) : (
        <div
          style={{
            padding: 14,
            borderRadius: 8,
            background: "var(--paper)",
            color: "var(--ink-dark)",
            border: "1px solid var(--rule-on-light)",
          }}
        >
          Semantic ink token maintains WCAG AA contrast above 10:1 on paper.
        </div>
      );

    case "defect-small-target":
    case "touch-target":
      return broken ? (
        <div style={{ display: "flex", gap: 2 }}>
          <button
            type="button"
            style={{ width: 16, height: 16, padding: 0, fontSize: 10 }}
          >
            A
          </button>
          <button
            type="button"
            style={{ width: 16, height: 16, padding: 0, fontSize: 10 }}
          >
            B
          </button>
        </div>
      ) : (
        <div className="vv-demo-row">
          <button type="button" className="btn" style={{ minWidth: 44, minHeight: 44 }}>
            Approve
          </button>
          <button type="button" className="btn" style={{ minWidth: 44, minHeight: 44 }}>
            Dismiss
          </button>
        </div>
      );

    case "defect-covered":
    case "stacking-context":
      return broken ? (
        <div style={{ position: "relative", display: "inline-block" }}>
          <button type="button" className="btn btn-primary">
            Occluded action
          </button>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "rgba(232, 93, 42, 0.35)",
              borderRadius: 8,
            }}
          />
        </div>
      ) : (
        <div style={{ isolation: "isolate" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => toast.push({ title: "Hit test reached button center", tone: "ok" })}
          >
            Reachable isolated action
          </button>
        </div>
      );

    case "defect-no-name":
      return broken ? (
        <button type="button" className="btn" style={{ minWidth: 44, minHeight: 44 }}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      ) : (
        <button type="button" className="btn" aria-label="Close panel">
          <NerdGlyph name="close" />
        </button>
      );

    case "defect-off-center":
    case "optical-alignment":
      return broken ? (
        <div
          style={{
            display: "inline-flex",
            alignItems: "flex-start",
            gap: 8,
            padding: "8px 12px",
            border: "1px solid var(--err)",
            borderRadius: 8,
          }}
        >
          <span style={{ marginTop: -8, fontSize: 16 }}>●</span>
          <span>Misaligned icon baseline</span>
        </div>
      ) : (
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 12px",
            border: "1px solid var(--rule-on-light)",
            borderRadius: 8,
          }}
        >
          <NerdGlyph name="check" />
          <span>Optically centered icon and label</span>
        </div>
      );

    case "defect-image":
    case "aspect-ratio":
      return broken ? (
        <img
          src="/brand/vapor-mark-tile.svg"
          alt="Stretched square brand mark"
          width={240}
          height={64}
          style={{ objectFit: "fill", border: "1px solid var(--err)" }}
        />
      ) : (
        <img
          src="/brand/vapor-mark-tile.svg"
          alt="Proportion-preserving Vapor mark"
          width={64}
          height={64}
          style={{ aspectRatio: "1 / 1", objectFit: "contain" }}
        />
      );

    case "motion-easing":
    case "motion-spring":
    case "motion-stagger":
    case "motion-shared":
    case "motion-reduced":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="vv-demo-motion-track">
            <div
              className="vv-demo-motion-puck"
              data-moved={moved}
              style={{
                transitionTimingFunction:
                  term.specimenKind === "motion-spring"
                    ? "cubic-bezier(0.22, 1.28, 0.36, 1)"
                    : "cubic-bezier(0.2, 0.8, 0.2, 1)",
              }}
            />
          </div>
          <button
            type="button"
            className="btn"
            style={{ alignSelf: "flex-start" }}
            onClick={() => setMoved((v) => !v)}
          >
            Toggle motion ({moved ? "reset" : "run"})
          </button>
        </div>
      );

    case "tabular-numerals":
      return (
        <div className="vv-demo-row" style={{ gap: 20, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 11, opacity: 0.7 }}>tabular-nums</div>
            <div style={{ fontVariantNumeric: "tabular-nums", fontSize: 18, fontWeight: 700 }}>
              1,011.00 ms
              <br />
              8,888.88 ms
            </div>
          </div>
        </div>
      );

    case "surface-tokens":
    case "hairline-border":
    case "elevation":
    case "radius-nesting":
    case "focus-ring":
    case "text-wrap":
    default:
      return (
        <div
          style={{
            padding: 14,
            borderRadius: "var(--radius)",
            border: "1px solid var(--rule-on-light)",
            background: "var(--paper)",
            color: "var(--ink-dark)",
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, textWrap: "balance" }}>
            {term.term} live reference specimen
          </div>
          <p style={{ margin: "6px 0 10px", fontSize: 12.5 }}>
            Backed by /styles/vapor-foundation.css tokens and deterministic ra layout verification.
          </p>
          <div className="vv-pill-row" style={{ marginTop: 0 }}>
            {term.tokensUsed.slice(0, 4).map((tok) => (
              <code key={tok} className="vv-tag">
                {tok}
              </code>
            ))}
          </div>
        </div>
      );
  }
}

export function VocabSpecimenLab({
  term,
  initialBroken = false,
  compact = false,
}: VocabSpecimenLabProps) {
  const [broken, setBroken] = useState(initialBroken);
  const [viewport, setViewport] = useState<ViewportMode>("full");
  const [surface, setSurface] = useState<SurfaceMode>("paper");
  const primaryRa = term.raRules[0];

  return (
    <div className="vv-workbench" data-specimen-state={broken ? "broken" : "fixed"}>
      {!compact ? (
        <div className="vv-workbench-bar">
          <div className="vv-workbench-group" role="group" aria-label="Specimen state">
            <span className="vv-workbench-label">State</span>
            <button
              type="button"
              className="vv-filter-btn"
              aria-pressed={!broken}
              onClick={() => setBroken(false)}
            >
              Fixed (passes ra)
            </button>
            <button
              type="button"
              className="vv-filter-btn"
              aria-pressed={broken}
              onClick={() => setBroken(true)}
            >
              Broken (triggers ra)
            </button>
          </div>

          <div className="vv-workbench-group" role="group" aria-label="Viewport width">
            <span className="vv-workbench-label">Viewport</span>
            {(["full", "tablet", "phone"] as const).map((v) => (
              <button
                key={v}
                type="button"
                className="vv-filter-btn"
                aria-pressed={viewport === v}
                onClick={() => setViewport(v)}
              >
                {v === "full" ? "Desktop" : v === "tablet" ? "640px" : "360px"}
              </button>
            ))}
          </div>

          <div className="vv-workbench-group" role="group" aria-label="Surface theme">
            <span className="vv-workbench-label">Surface</span>
            {(["paper", "dark"] as const).map((s) => (
              <button
                key={s}
                type="button"
                className="vv-filter-btn"
                aria-pressed={surface === s}
                onClick={() => setSurface(s)}
              >
                {s === "paper" ? "Paper" : "Dark"}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="vv-stage-wrap" data-surface={surface}>
        <div
          className={`vv-stage ${surface === "dark" ? "t-dark" : "t-paper"}`}
          data-surface={surface}
          data-viewport={viewport}
        >
          <SpecimenContent term={term} broken={broken} />
        </div>
      </div>

      {primaryRa ? (
        <div className="vv-ra-diagnostic">
          <div className="vv-ra-diagnostic-head">
            <span>
              ra check · finding: <code>{primaryRa.finding}</code> ({primaryRa.status})
            </span>
            <span className={broken ? "vv-ra-status-fail" : "vv-ra-status-pass"}>
              {broken ? "FAIL (exit 1)" : "PASS (exit 0)"}
            </span>
          </div>
          <div>
            {broken
              ? primaryRa.expectedSignal
              : `No ${primaryRa.finding} findings on fixed @vaportown/ui specimen.`}
          </div>
        </div>
      ) : null}
    </div>
  );
}
