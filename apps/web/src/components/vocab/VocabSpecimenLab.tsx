// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { VocabSpecimenKind, VocabTerm } from "@vaportown/contracts";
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

const LazyCommandMenu = lazy(() =>
  import("@vaportown/ui/CommandMenu").then((m) => ({ default: m.CommandMenu })),
);

export interface VocabSpecimenLabProps {
  readonly term: VocabTerm;
  readonly initialBroken?: boolean;
  readonly compact?: boolean;
}

interface Palette {
  readonly cardBg: string;
  readonly okInk: string;
  readonly inverseInk: string;
  readonly okBg: string;
  readonly ruleStrong: string;
  readonly inverseBg: string;
  readonly accentInk: string;
  readonly errBorder: string;
  readonly ink: string;
  readonly okBorder: string;
  readonly rule: string;
  readonly errBg: string;
  readonly altBg: string;
  readonly errInk: string;
  readonly subtleBg: string;
  readonly muted: string;
}

function getPalette(surface: SurfaceMode): Palette {
  if (surface === "dark") {
    return {
      cardBg: "#121212",
      altBg: "#232323",
      subtleBg: "#2b2b2b",
      ink: "#f2f2f0",
      muted: "#b8b8b2",
      rule: "rgba(242, 242, 240, 0.16)",
      ruleStrong: "rgba(242, 242, 240, 0.34)",
      accentInk: "#ff8a5c",
      okInk: "#5ce09e",
      okBg: "rgba(47, 163, 107, 0.16)",
      okBorder: "rgba(92, 224, 158, 0.45)",
      errInk: "#ff8a7e",
      errBg: "rgba(217, 75, 61, 0.18)",
      errBorder: "rgba(255, 138, 126, 0.55)",
      inverseBg: "#f2f2f0",
      inverseInk: "#121212",
    };
  }
  return {
    cardBg: "var(--paper)",
    altBg: "var(--light)",
    subtleBg: "var(--black)",
    ink: "var(--ink-dark)",
    muted: "var(--ink-dark-muted)",
    rule: "var(--rule-on-light)",
    ruleStrong: "color-mix(in srgb, var(--ink-dark) 32%, transparent)",
    accentInk: "var(--accent)",
    okInk: "var(--ok)",
    okBg: "color-mix(in srgb, var(--ok) 12%, transparent)",
    okBorder: "color-mix(in srgb, var(--ok) 38%, transparent)",
    errInk: "var(--err)",
    errBg: "color-mix(in srgb, var(--err) 12%, transparent)",
    errBorder: "color-mix(in srgb, var(--err) 45%, transparent)",
    inverseBg: "var(--ink-dark)",
    inverseInk: "var(--paper)",
  };
}

function MiniAppChrome({
  title,
  right,
}: {
  readonly title: string;
  readonly right?: ReactNode;
}) {
  return (
    <div className="vv-mini-chrome">
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <span className="vv-mini-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span style={{ fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {title}
        </span>
      </span>
      {right ? <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{right}</span> : null}
    </div>
  );
}

/** Decorative non-text skeleton bars so background app chrome never triggers false overlap/covered findings in vlint. */
function WireframeLines({
  count = 4,
  dimmed = false,
}: {
  readonly count?: number;
  readonly dimmed?: boolean;
}) {
  const widths = ["54%", "88%", "76%", "92%", "64%", "82%"];
  return (
    <div
      aria-hidden="true"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        opacity: dimmed ? 0.55 : 1,
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
          gap: 8,
        }}
      >
        <div
          style={{
            height: 36,
            borderRadius: 6,
            background: "currentColor",
            opacity: 0.08,
          }}
        />
        <div
          style={{
            height: 36,
            borderRadius: 6,
            background: "currentColor",
            opacity: 0.08,
          }}
        />
      </div>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="vv-mini-wire-line"
          style={{ width: widths[idx % widths.length] }}
        />
      ))}
    </div>
  );
}

function SpecimenCue({
  tone,
  palette,
  children,
}: {
  readonly tone: "ok" | "err" | "neutral";
  readonly palette: Palette;
  readonly children: ReactNode;
}) {
  const bg = tone === "ok" ? palette.okBg : tone === "err" ? palette.errBg : palette.altBg;
  const color = tone === "ok" ? palette.okInk : tone === "err" ? palette.errInk : palette.ink;
  const border = tone === "ok" ? palette.okBorder : tone === "err" ? palette.errBorder : palette.rule;

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "3px 9px",
        borderRadius: 6,
        border: `1px solid ${border}`,
        background: bg,
        color,
        fontSize: 11.5,
        fontWeight: 700,
        lineHeight: 1.4,
      }}
    >
      {children}
    </span>
  );
}

function MiniActionBtn({
  palette,
  active = false,
  onClick,
  ariaLabel,
  children,
  style,
}: {
  readonly palette: Palette;
  readonly active?: boolean;
  readonly onClick: () => void;
  readonly ariaLabel?: string;
  readonly children: ReactNode;
  readonly style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={active ? true : undefined}
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        minHeight: 32,
        padding: "4px 10px",
        borderRadius: 6,
        border: `1px solid ${active ? palette.inverseBg : palette.ruleStrong}`,
        background: active ? palette.inverseBg : palette.cardBg,
        color: active ? palette.inverseInk : palette.ink,
        fontSize: 11.5,
        fontWeight: 700,
        cursor: "pointer",
        lineHeight: 1.2,
        ...style,
      }}
    >
      {children}
    </button>
  );
}

interface SpecimenProps {
  readonly surface: SurfaceMode;
  readonly term: VocabTerm;
  readonly broken: boolean;
  readonly compact: boolean;
}

/* ============================================================================
   1. Overlays & Miniature App Viewport Specimens
   ============================================================================ */

function DrawerSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [side, setSide] = useState<"right" | "left">("right");
  const [portalOpen, setPortalOpen] = useState(false);
  const [autoFailover, setAutoFailover] = useState(true);
  const [keepAlive, setKeepAlive] = useState(false);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          <MiniActionBtn
            palette={palette}
            active={previewOpen}
            onClick={() => setPreviewOpen((v) => !v)}
          >
            {previewOpen ? "Close drawer" : "Open drawer"}
          </MiniActionBtn>
          <MiniActionBtn
            palette={palette}
            onClick={() => setSide((s) => (s === "right" ? "left" : "right"))}
          >
            Edge: {side === "right" ? "Right" : "Left"}
          </MiniActionBtn>
        </div>
        <MiniActionBtn palette={palette} onClick={() => setPortalOpen(true)}>
          <span>Try live portal Drawer</span>
          <NerdGlyph name="external" size="sm" />
        </MiniActionBtn>
      </div>

      <div
        className="vv-mini-app"
        data-broken-overflow={broken ? "true" : undefined}
        style={{ minHeight: 272 }}
      >
        <MiniAppChrome
          title="vapor-router · session-04"
          right={
            broken ? (
              <SpecimenCue tone="err" palette={palette}>
                No scrim · close clipped
              </SpecimenCue>
            ) : (
              <span>{previewOpen ? `${side} edge open` : "closed"}</span>
            )
          }
        />

        <div className="vv-mini-body" style={{ minHeight: 232 }}>
          <WireframeLines count={5} dimmed={previewOpen && !broken} />

          {previewOpen && !broken ? (
            <>
              <div
                className="vv-mini-scrim"
                onClick={() => setPreviewOpen(false)}
                aria-hidden="true"
              />
              <div
                className="vv-mini-drawer"
                data-side={side}
                role="region"
                aria-label="Preview inspector drawer"
                style={{
                  borderLeft: side === "right" ? `1px solid ${palette.rule}` : "none",
                  borderRight: side === "left" ? `1px solid ${palette.rule}` : "none",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    paddingBottom: 8,
                    borderBottom: `1px solid ${palette.rule}`,
                  }}
                >
                  <strong style={{ fontSize: 12, letterSpacing: "0.04em", textTransform: "uppercase" }}>
                    Inspector
                  </strong>
                  <button
                    type="button"
                    aria-label="Close preview drawer"
                    onClick={() => setPreviewOpen(false)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minWidth: 32,
                      minHeight: 32,
                      borderRadius: 6,
                      border: `1px solid ${palette.rule}`,
                      background: "transparent",
                      color: palette.ink,
                      cursor: "pointer",
                    }}
                  >
                    <NerdGlyph name="close" size="sm" />
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      fontSize: 11.5,
                      padding: "6px 8px",
                      borderRadius: 6,
                      border: `1px solid ${palette.rule}`,
                      cursor: "pointer",
                    }}
                  >
                    <span>Auto failover</span>
                    <input
                      type="checkbox"
                      checked={autoFailover}
                      onChange={(e) => setAutoFailover(e.target.checked)}
                    />
                  </label>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      fontSize: 11.5,
                      padding: "6px 8px",
                      borderRadius: 6,
                      border: `1px solid ${palette.rule}`,
                      cursor: "pointer",
                    }}
                  >
                    <span>Pin lease epoch</span>
                    <input
                      type="checkbox"
                      checked={keepAlive}
                      onChange={(e) => setKeepAlive(e.target.checked)}
                    />
                  </label>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                  <span style={{ fontSize: 10.5, color: palette.muted }}>
                    <Kbd>Esc</Kbd> dismisses
                  </span>
                  <MiniActionBtn palette={palette} active onClick={() => setPreviewOpen(false)}>
                    Done
                  </MiniActionBtn>
                </div>
              </div>
            </>
          ) : null}

          {previewOpen && broken ? (
            <div
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                right: -28,
                width: 240,
                background: palette.cardBg,
                color: palette.ink,
                borderLeft: `2px solid ${palette.errBorder}`,
                padding: 12,
                zIndex: 3,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  paddingBottom: 6,
                  borderBottom: `1px solid ${palette.errBorder}`,
                }}
              >
                <strong style={{ fontSize: 12 }}>Unbounded drawer</strong>
                <span style={{ fontSize: 11, color: palette.errInk, fontWeight: 700 }}>
                  × clipped →
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 11.5, color: palette.muted, lineHeight: 1.45 }}>
                Drops dimmed scrim, omits focus trap, and overflows right viewport edge.
              </p>
              <SpecimenCue tone="err" palette={palette}>
                Horizontal overflow (+28px)
              </SpecimenCue>
            </div>
          ) : null}
        </div>
      </div>

      <Drawer
        isOpen={portalOpen}
        onOpenChange={setPortalOpen}
        side={side}
        title="Inspector drawer"
      >
        <p style={{ margin: "0 0 14px", fontSize: 13 }}>
          Real @vaportown/ui Drawer rendered via ModalSheet portal on the {side} edge with focus
          trapping, scroll containment, and Escape dismissal.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => setPortalOpen(false)}>
          Close drawer
        </button>
      </Drawer>
    </div>
  );
}

function ModalDialogSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const toast = useToast();
  const [previewOpen, setPreviewOpen] = useState(true);
  const [portalOpen, setPortalOpen] = useState(false);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <MiniActionBtn
          palette={palette}
          active={previewOpen}
          onClick={() => setPreviewOpen((v) => !v)}
        >
          {previewOpen ? "Hide modal" : "Show modal"}
        </MiniActionBtn>
        <MiniActionBtn palette={palette} onClick={() => setPortalOpen(true)}>
          <span>Try live portal Modal</span>
          <NerdGlyph name="external" size="sm" />
        </MiniActionBtn>
      </div>

      <div className="vv-mini-app" style={{ minHeight: 278 }}>
        <MiniAppChrome
          title="vapor.town · lease-pool"
          right={
            broken ? (
              <SpecimenCue tone="err" palette={palette}>
                No scrim · focus leaks
              </SpecimenCue>
            ) : (
              <span>aria-modal=&quot;true&quot;</span>
            )
          }
        />

        <div className="vv-mini-body" style={{ minHeight: 238 }}>
          <WireframeLines count={5} dimmed={previewOpen && !broken} />

          {previewOpen && !broken ? (
            <>
              <div
                className="vv-mini-scrim"
                onClick={() => setPreviewOpen(false)}
                aria-hidden="true"
              />
              <div className="vv-mini-modal" role="region" aria-label="Preview modal dialog">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <strong style={{ fontSize: 13 }}>Rotate active lease?</strong>
                  <Kbd>Esc</Kbd>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: palette.muted, lineHeight: 1.5 }}>
                  Hands off the live PTY session to the standby account with zero dropped bytes.
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 }}>
                  <MiniActionBtn palette={palette} onClick={() => setPreviewOpen(false)}>
                    Cancel
                  </MiniActionBtn>
                  <MiniActionBtn
                    palette={palette}
                    active
                    onClick={() => {
                      toast.push({ title: "Lease rotation confirmed", tone: "ok" });
                      setPreviewOpen(false);
                    }}
                    style={{ outline: "2px solid var(--accent)", outlineOffset: 2 }}
                  >
                    Confirm
                  </MiniActionBtn>
                </div>
              </div>
            </>
          ) : null}

          {previewOpen && broken ? (
            <div
              style={{
                position: "absolute",
                top: 14,
                left: 16,
                width: "min(290px, 88%)",
                background: palette.cardBg,
                color: palette.ink,
                border: `2px solid ${palette.errBorder}`,
                borderRadius: 6,
                padding: 12,
                zIndex: 3,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <strong style={{ fontSize: 12.5 }}>Unscoped popup div</strong>
              <p style={{ margin: 0, fontSize: 11.5, color: palette.muted }}>
                No backdrop scrim, no Escape handler, and background links stay tabbable behind it.
              </p>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <SpecimenCue tone="err" palette={palette}>
                  Missing focus trap
                </SpecimenCue>
                <MiniActionBtn palette={palette} onClick={() => setPreviewOpen(false)}>
                  OK
                </MiniActionBtn>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <ModalSheet
        isOpen={portalOpen}
        onOpenChange={setPortalOpen}
        overlayClassName="ui-modal-overlay"
        modalClassName="ui-command-modal"
        dialogClassName="ui-command-dialog"
        ariaLabel="Confirm session rotation"
      >
        <div style={{ padding: 20 }}>
          <h3 style={{ margin: "0 0 8px" }}>Confirm session rotation</h3>
          <p style={{ margin: "0 0 16px", fontSize: 13 }}>
            Focus stays trapped inside this real @vaportown/ui ModalSheet until you confirm or press
            Escape.
          </p>
          <div className="cta-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setPortalOpen(false);
                toast.push({ title: "Session rotation confirmed", tone: "ok" });
              }}
            >
              Confirm
            </button>
            <button type="button" className="btn" onClick={() => setPortalOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      </ModalSheet>
    </div>
  );
}

function FocusTrapSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [tabStep, setTabStep] = useState(0);
  const [portalOpen, setPortalOpen] = useState(false);

  const trappedStops = ["01 · Token input", "02 · Cancel", "03 · Confirm"];
  const leakedStops = ["01 · Token input", "02 · Confirm", "LEAKED · Background nav!"];
  const activeIdx = tabStep % 3;
  const leaked = broken && activeIdx === 2;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <MiniActionBtn palette={palette} active onClick={() => setTabStep((s) => s + 1)}>
            <span>Press Tab</span>
            <Kbd>⇥</Kbd>
          </MiniActionBtn>
          <SpecimenCue tone={leaked ? "err" : "ok"} palette={palette}>
            Focus: {(broken ? leakedStops : trappedStops)[activeIdx]}
          </SpecimenCue>
        </div>
        <MiniActionBtn palette={palette} onClick={() => setPortalOpen(true)}>
          <span>Try live portal trap</span>
          <NerdGlyph name="external" size="sm" />
        </MiniActionBtn>
      </div>

      <div className="vv-mini-app" style={{ minHeight: 272 }}>
        <MiniAppChrome
          title="focus-trap simulator"
          right={
            <span
              style={{
                padding: "2px 7px",
                borderRadius: 5,
                outline: leaked ? "2px solid var(--err)" : "none",
                outlineOffset: 2,
                color: leaked ? palette.errInk : palette.muted,
                fontWeight: leaked ? 700 : 400,
              }}
            >
              Background Nav
            </span>
          }
        />

        <div className="vv-mini-body" style={{ minHeight: 232 }}>
          <WireframeLines count={4} dimmed={!broken} />
          {!broken ? <div className="vv-mini-scrim" aria-hidden="true" /> : null}
          <div
            className="vv-mini-modal"
            style={{
              borderColor: leaked ? palette.errBorder : undefined,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 12.5 }}>Revoke API token</strong>
              <span style={{ fontSize: 10.5, color: palette.muted }}>
                {broken ? "untrapped" : "inert outside"}
              </span>
            </div>
            <div
              style={{
                padding: "7px 10px",
                borderRadius: 6,
                border: `1px solid ${palette.rule}`,
                background: palette.altBg,
                fontSize: 11.5,
                outline: activeIdx === 0 ? "2px solid var(--accent)" : "none",
                outlineOffset: 2,
              }}
            >
              vp_live_9481••••
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <span
                style={{
                  padding: "5px 10px",
                  borderRadius: 6,
                  border: `1px solid ${palette.rule}`,
                  fontSize: 11.5,
                  fontWeight: 700,
                  outline: !broken && activeIdx === 1 ? "2px solid var(--accent)" : "none",
                  outlineOffset: 2,
                }}
              >
                Cancel
              </span>
              <span
                style={{
                  padding: "5px 10px",
                  borderRadius: 6,
                  background: palette.inverseBg,
                  color: palette.inverseInk,
                  fontSize: 11.5,
                  fontWeight: 700,
                  outline:
                    (!broken && activeIdx === 2) || (broken && activeIdx === 1)
                      ? "2px solid var(--accent)"
                      : "none",
                  outlineOffset: 2,
                }}
              >
                Confirm
              </span>
            </div>
          </div>
        </div>
      </div>

      <ModalSheet
        isOpen={portalOpen}
        onOpenChange={setPortalOpen}
        overlayClassName="ui-modal-overlay"
        modalClassName="ui-command-modal"
        dialogClassName="ui-command-dialog"
        ariaLabel="Focus trap modal"
      >
        <div style={{ padding: 20 }}>
          <h3 style={{ margin: "0 0 8px" }}>Keyboard focus stays trapped</h3>
          <p style={{ margin: "0 0 14px", fontSize: 13 }}>
            Press <Kbd>Tab</Kbd> and <Kbd keys="shift+tab" /> repeatedly. Focus cycles inside and returns to the
            trigger on <Kbd>Esc</Kbd>.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => setPortalOpen(false)}>
            Close &amp; restore focus
          </button>
        </div>
      </ModalSheet>
    </div>
  );
}

function BottomSheetSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [detent, setDetent] = useState<"compact" | "tall">("compact");
  const [previewOpen, setPreviewOpen] = useState(true);
  const [portalOpen, setPortalOpen] = useState(false);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <MiniActionBtn
            palette={palette}
            active={previewOpen}
            onClick={() => setPreviewOpen((v) => !v)}
          >
            {previewOpen ? "Dismiss sheet" : "Open sheet"}
          </MiniActionBtn>
          <MiniActionBtn
            palette={palette}
            onClick={() => setDetent((d) => (d === "compact" ? "tall" : "compact"))}
          >
            Detent: {detent}
          </MiniActionBtn>
        </div>
        <MiniActionBtn palette={palette} onClick={() => setPortalOpen(true)}>
          <span>Try live portal Sheet</span>
          <NerdGlyph name="external" size="sm" />
        </MiniActionBtn>
      </div>

      <div
        className="vv-mini-app"
        style={{
          maxWidth: 320,
          margin: "0 auto",
          minHeight: detent === "tall" ? 330 : 292,
          borderRadius: 22,
          borderWidth: 2,
          borderColor: palette.ruleStrong,
        }}
      >
        <div
          className="vv-mini-chrome"
          style={{ justifyContent: "space-between", padding: "7px 14px", fontSize: 10.5 }}
        >
          <strong style={{ fontVariantNumeric: "tabular-nums" }}>9:41</strong>
          <span
            aria-hidden="true"
            style={{
              width: 58,
              height: 12,
              borderRadius: 999,
              background: palette.ink,
              opacity: 0.85,
            }}
          />
          <span>5G · 100%</span>
        </div>

        <div className="vv-mini-body" style={{ padding: 14, minHeight: 244 }}>
          <WireframeLines count={3} dimmed={previewOpen && !broken} />

          {previewOpen && !broken ? (
            <>
              <div
                className="vv-mini-scrim"
                onClick={() => setPreviewOpen(false)}
                aria-hidden="true"
              />
              <div
                className="vv-mini-sheet"
                style={{
                  padding: "8px 14px 10px",
                  minHeight: detent === "tall" ? 210 : 168,
                }}
              >
                <div style={{ display: "flex", justifyContent: "center", padding: "2px 0 4px" }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 36,
                      height: 4,
                      borderRadius: 999,
                      background: palette.muted,
                      opacity: 0.65,
                    }}
                  />
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <strong style={{ fontSize: 12.5 }}>Route actions</strong>
                  <MiniActionBtn
                    palette={palette}
                    ariaLabel="Close preview bottom sheet"
                    onClick={() => setPreviewOpen(false)}
                    style={{ minHeight: 28, padding: "2px 8px" }}
                  >
                    Done
                  </MiniActionBtn>
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    fontSize: 11.5,
                    color: palette.muted,
                  }}
                >
                  <div
                    style={{
                      padding: "6px 10px",
                      borderRadius: 6,
                      border: `1px solid ${palette.rule}`,
                      color: palette.ink,
                    }}
                  >
                    Switch standby subscription
                  </div>
                  {detent === "tall" ? (
                    <div
                      style={{
                        padding: "6px 10px",
                        borderRadius: 6,
                        border: `1px solid ${palette.rule}`,
                        color: palette.ink,
                      }}
                    >
                      Inspect PTY handoff latency
                    </div>
                  ) : null}
                </div>
                <div
                  style={{
                    marginTop: "auto",
                    paddingTop: 6,
                    borderTop: `1px dashed ${palette.okBorder}`,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span style={{ fontSize: 10, color: palette.okInk, fontWeight: 700 }}>
                    env(safe-area-inset-bottom) clearance
                  </span>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 96,
                      height: 4,
                      borderRadius: 999,
                      background: palette.ink,
                      opacity: 0.75,
                    }}
                  />
                </div>
              </div>
            </>
          ) : null}

          {previewOpen && broken ? (
            <div
              className="vv-mini-sheet"
              style={{
                padding: "10px 12px 0",
                borderTop: `2px solid ${palette.errBorder}`,
                borderRadius: 0,
              }}
            >
              <strong style={{ fontSize: 12 }}>No grabber · 0px safe-area</strong>
              <p style={{ margin: 0, fontSize: 11, color: palette.errInk }}>
                Primary button collides with OS home indicator.
              </p>
              <div style={{ position: "relative", paddingBottom: 2 }}>
                <div
                  style={{
                    padding: "7px 10px",
                    background: palette.inverseBg,
                    color: palette.inverseInk,
                    fontSize: 11.5,
                    fontWeight: 700,
                    textAlign: "center",
                  }}
                >
                  Confirm Action
                </div>
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: "50%",
                    bottom: 4,
                    transform: "translateX(-50%)",
                    width: 108,
                    height: 5,
                    borderRadius: 999,
                    background: "var(--err)",
                  }}
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <BottomSheet
        isOpen={portalOpen}
        onOpenChange={setPortalOpen}
        title="Viewport actions"
        detent={detent}
      >
        <p style={{ margin: "0 0 12px", fontSize: 13 }}>
          Real @vaportown/ui BottomSheet respecting env(safe-area-inset-bottom) and Escape
          dismissal.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => setPortalOpen(false)}>
          Done
        </button>
      </BottomSheet>
    </div>
  );
}

function SafeAreaSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, width: "100%" }}>
      <div
        className="vv-mini-app"
        style={{
          maxWidth: 320,
          minHeight: 280,
          borderRadius: 24,
          borderWidth: 2,
          borderColor: palette.ruleStrong,
        }}
      >
        {/* Top safe-area inset zone */}
        <div
          style={{
            padding: broken ? "4px 12px" : "8px 14px",
            background: broken ? palette.errBg : palette.okBg,
            borderBottom: `1px dashed ${broken ? palette.errBorder : palette.okBorder}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 10.5,
            fontWeight: 700,
            color: broken ? palette.errInk : palette.okInk,
          }}
        >
          <span>9:41</span>
          <span
            aria-hidden="true"
            style={{
              width: 64,
              height: 14,
              borderRadius: 999,
              background: palette.ink,
            }}
          />
          <span>{broken ? "0px pad" : "inset-top"}</span>
        </div>

        <div className="vv-mini-body" style={{ padding: 14, justifyContent: "space-between" }}>
          <div style={{ fontSize: 12, fontWeight: 700 }}>
            {broken ? "Header sits behind notch" : "Content clears Dynamic Island"}
          </div>
          <WireframeLines count={3} />
          <div
            style={{
              padding: broken ? "8px 10px 4px" : "10px 12px 18px",
              borderRadius: 10,
              border: `1px solid ${broken ? palette.errBorder : palette.okBorder}`,
              background: palette.altBg,
              position: "relative",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              <span>Save route</span>
              <span style={{ color: broken ? palette.errInk : palette.okInk, fontSize: 10.5 }}>
                {broken ? "hit by home bar" : "+ env(inset-bottom)"}
              </span>
            </div>
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "50%",
                bottom: 5,
                transform: "translateX(-50%)",
                width: 96,
                height: 4,
                borderRadius: 999,
                background: broken ? "var(--err)" : palette.ink,
                opacity: broken ? 0.95 : 0.65,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function PopoverSpecimen({ broken, surface, compact }: SpecimenProps) {
  const palette = getPalette(surface);
  const toast = useToast();
  const [open, setOpen] = useState(true);
  const [placement, setPlacement] = useState<"bottom" | "top">("bottom");
  const [strictCheck, setStrictCheck] = useState(true);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      {!compact ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <MiniActionBtn palette={palette} active={open} onClick={() => setOpen((v) => !v)}>
              {open ? "Close popover" : "Open popover"}
            </MiniActionBtn>
            <MiniActionBtn
              palette={palette}
              onClick={() => setPlacement((p) => (p === "bottom" ? "top" : "bottom"))}
            >
              Placement: {placement}
            </MiniActionBtn>
          </div>
          <Popover triggerLabel="Live portal Popover" ariaLabel="Quota routing details">
            <div style={{ padding: 6, maxWidth: 240 }}>
              <strong style={{ display: "block", marginBottom: 6 }}>Quota routing</strong>
              <p style={{ margin: "0 0 10px", fontSize: 12 }}>
                Portal escapes overflow: hidden ancestors with keyboard dismissal.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => toast.push({ title: "Popover route applied", tone: "ok" })}
              >
                Apply route
              </button>
            </div>
          </Popover>
        </div>
      ) : null}

      <div className="vv-mini-app" style={{ minHeight: 240 }}>
        <MiniAppChrome
          title="route-config"
          right={
            broken ? (
              <SpecimenCue tone="err" palette={palette}>
                overflow: hidden clip
              </SpecimenCue>
            ) : (
              <span>collision flip: {placement}</span>
            )
          }
        />

        <div
          className="vv-mini-body"
          style={{
            justifyContent: placement === "top" ? "flex-end" : "flex-start",
            alignItems: "flex-start",
            gap: 10,
            minHeight: 196,
          }}
        >
          {broken ? (
            <div
              style={{
                width: "100%",
                maxWidth: 260,
                height: 76,
                overflow: "hidden",
                border: `2px solid ${palette.errBorder}`,
                borderRadius: 8,
                padding: 10,
                background: palette.altBg,
              }}
            >
              <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 6 }}>
                Card with overflow: hidden
              </div>
              <div
                style={{
                  padding: 10,
                  borderRadius: 6,
                  border: `1px solid ${palette.ruleStrong}`,
                  background: palette.cardBg,
                  width: 240,
                }}
              >
                <strong style={{ display: "block", fontSize: 12 }}>Anchored popover</strong>
                <div style={{ fontSize: 11.5, color: palette.muted, marginTop: 4 }}>
                  Interactive Apply button sliced off by parent overflow clip
                </div>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
              {placement === "top" && open ? (
                <div
                  role="region"
                  aria-label="Preview anchored popover"
                  style={{
                    maxWidth: 270,
                    padding: 12,
                    borderRadius: 8,
                    border: `1px solid ${palette.ruleStrong}`,
                    background: palette.cardBg,
                    boxShadow: "0 10px 24px rgba(0, 0, 0, 0.16)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <strong style={{ fontSize: 12 }}>Failover policy</strong>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5 }}>
                    <input
                      type="checkbox"
                      checked={strictCheck}
                      onChange={(e) => setStrictCheck(e.target.checked)}
                    />
                    <span>Verify zero dropped frames</span>
                  </label>
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <MiniActionBtn
                      palette={palette}
                      active
                      onClick={() => toast.push({ title: "Popover policy saved", tone: "ok" })}
                    >
                      Apply
                    </MiniActionBtn>
                  </div>
                </div>
              ) : null}

              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <MiniActionBtn palette={palette} active={open} onClick={() => setOpen((v) => !v)}>
                  <span>Route settings</span>
                  <NerdGlyph name="chevronDown" size="sm" />
                </MiniActionBtn>
                <span style={{ fontSize: 11, color: palette.muted }}>
                  Interactive controls · <Kbd>Esc</Kbd> closes
                </span>
              </div>

              {placement === "bottom" && open ? (
                <div
                  role="region"
                  aria-label="Preview anchored popover"
                  style={{
                    maxWidth: 270,
                    padding: 12,
                    borderRadius: 8,
                    border: `1px solid ${palette.ruleStrong}`,
                    background: palette.cardBg,
                    boxShadow: "0 10px 24px rgba(0, 0, 0, 0.16)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <strong style={{ fontSize: 12 }}>Failover policy</strong>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5 }}>
                    <input
                      type="checkbox"
                      checked={strictCheck}
                      onChange={(e) => setStrictCheck(e.target.checked)}
                    />
                    <span>Verify zero dropped frames</span>
                  </label>
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <MiniActionBtn
                      palette={palette}
                      active
                      onClick={() => toast.push({ title: "Popover policy saved", tone: "ok" })}
                    >
                      Apply
                    </MiniActionBtn>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TooltipSpecimen({ broken, surface, compact }: SpecimenProps) {
  const palette = getPalette(surface);
  const toast = useToast();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div className="vv-mini-app" style={{ minHeight: 220 }}>
        <MiniAppChrome
          title="toolbar · hover/focus hint"
          right={
            broken ? (
              <SpecimenCue tone="err" palette={palette}>
                Interactive button trapped
              </SpecimenCue>
            ) : (
              <span>role=&quot;tooltip&quot;</span>
            )
          }
        />

        <div
          className="vv-mini-body"
          style={{
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            minHeight: 176,
          }}
        >
          {broken ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  maxWidth: 270,
                  padding: "10px 12px",
                  borderRadius: 8,
                  background: "#121212",
                  color: "#f2f2f0",
                  border: `2px solid ${palette.errBorder}`,
                  fontSize: 11.5,
                  lineHeight: 1.45,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <span>
                  Bloated 2-paragraph tooltip with a clickable action inside; it vanishes when mouse
                  moves toward the button!
                </span>
                <span
                  style={{
                    alignSelf: "flex-start",
                    padding: "3px 8px",
                    borderRadius: 4,
                    background: "var(--accent)",
                    color: "#121212",
                    fontWeight: 700,
                    fontSize: 11,
                  }}
                >
                  Unreachable CTA
                </span>
              </div>
              <MiniActionBtn palette={palette} onClick={() => undefined}>
                Rotate lease
              </MiniActionBtn>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
              <div
                role="tooltip"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "5px 10px",
                  borderRadius: 6,
                  background: "#121212",
                  color: "#f2f2f0",
                  border: "1px solid rgba(242, 242, 240, 0.18)",
                  fontSize: 11.5,
                  fontWeight: 700,
                  boxShadow: "0 6px 16px rgba(0, 0, 0, 0.2)",
                }}
              >
                <span>Rotate lease</span>
                <Kbd>R</Kbd>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <Tooltip label="Rotate lease immediately" shortcut="R" placement="top">
                  <MiniActionBtn
                    palette={palette}
                    active
                    onClick={() => toast.push({ title: "Lease rotated", tone: "ok" })}
                  >
                    <NerdGlyph name="sync" size="sm" />
                    <span>Hover or focus</span>
                  </MiniActionBtn>
                </Tooltip>
                {!compact ? (
                  <span style={{ fontSize: 11, color: palette.muted }}>
                    Short non-interactive hint
                  </span>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CommandPaletteSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState("look");
  const [portalOpen, setPortalOpen] = useState(false);

  const items = [
    { id: "look", group: "Verify", label: "Run vlint look", shortcut: "mod+l" },
    { id: "check", group: "Verify", label: "Run vlint check", shortcut: "mod+enter" },
    { id: "rotate", group: "Session", label: "Rotate active lease", shortcut: "mod+r" },
  ] as const;

  const filtered = items.filter((item) =>
    `${item.label} ${item.group}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span style={{ fontSize: 11.5, color: palette.muted }}>
          Type below to filter live commands inside the preview palette
        </span>
        <MiniActionBtn palette={palette} onClick={() => setPortalOpen(true)}>
          <span>Try live portal</span>
          <Kbd keys="mod+k" />
        </MiniActionBtn>
      </div>

      <div className="vv-mini-app" style={{ minHeight: 288 }}>
        <MiniAppChrome
          title="vapor workspace"
          right={
            broken ? (
              <SpecimenCue tone="err" palette={palette}>
                No filter · no shortcuts
              </SpecimenCue>
            ) : (
              <Kbd keys="mod+k" />
            )
          }
        />

        <div className="vv-mini-body" style={{ minHeight: 248 }}>
          <WireframeLines count={5} dimmed={!broken} />
          {!broken ? <div className="vv-mini-scrim" aria-hidden="true" /> : null}

          {broken ? (
            <div
              style={{
                position: "absolute",
                top: 16,
                left: 16,
                right: 16,
                background: palette.cardBg,
                border: `2px solid ${palette.errBorder}`,
                borderRadius: 6,
                padding: 10,
                zIndex: 3,
                display: "flex",
                flexDirection: "column",
                gap: 4,
                fontSize: 12,
              }}
            >
              <div style={{ color: palette.errInk, fontWeight: 700, fontSize: 11 }}>
                Flat unsearchable dump (missing combobox + kbd hints)
              </div>
              <div>Run vlint look</div>
              <div>Run vlint check</div>
              <div>Rotate active lease</div>
              <div>Open settings</div>
            </div>
          ) : (
            <div
              className="vv-mini-modal"
              style={{ width: "min(360px, 92%)", padding: 0, gap: 0, overflow: "hidden" }}
              role="region"
              aria-label="Preview command palette"
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 12px",
                  borderBottom: `1px solid ${palette.rule}`,
                }}
              >
                <NerdGlyph name="search" size="sm" />
                <input
                  type="text"
                  aria-label="Filter preview commands"
                  placeholder="Type a command..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: "none",
                    background: "transparent",
                    color: palette.ink,
                    fontSize: 12,
                    outline: "none",
                  }}
                />
                <Kbd>Esc</Kbd>
              </div>
              <div style={{ padding: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                {filtered.length === 0 ? (
                  <div style={{ padding: "10px 8px", fontSize: 11.5, color: palette.muted }}>
                    No commands match &ldquo;{query}&rdquo;
                  </div>
                ) : (
                  filtered.map((item) => {
                    const selected = activeId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveId(item.id);
                          toast.push({ title: item.label, tone: "ok" });
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          minHeight: 32,
                          padding: "5px 10px",
                          borderRadius: 6,
                          border: "none",
                          background: selected ? palette.inverseBg : "transparent",
                          color: selected ? palette.inverseInk : palette.ink,
                          fontSize: 12,
                          fontWeight: selected ? 700 : 400,
                          cursor: "pointer",
                          textAlign: "left",
                        }}
                      >
                        <span>
                          <span style={{ opacity: 0.7, marginRight: 6, fontSize: 10.5 }}>
                            {item.group}
                          </span>
                          {item.label}
                        </span>
                        <Kbd keys={item.shortcut} />
                      </button>
                    );
                  })
                )}
              </div>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 10,
                  padding: "6px 12px",
                  borderTop: `1px solid ${palette.rule}`,
                  fontSize: 10.5,
                  color: palette.muted,
                }}
              >
                <span>
                  <Kbd>↑</Kbd> <Kbd>↓</Kbd> navigate
                </span>
                <span>
                  <Kbd>↵</Kbd> run
                </span>
                <span>
                  <Kbd>Esc</Kbd> close
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {portalOpen ? (
        <Suspense fallback={null}>
          <LazyCommandMenu
            isOpen={portalOpen}
            onOpenChange={setPortalOpen}
            items={items.map((item) => ({
              id: item.id,
              label: item.label,
              group: item.group,
              shortcut: item.shortcut,
              onSelect: () => toast.push({ title: `Executed ${item.label}`, tone: "ok" }),
            }))}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

function DropdownMenuSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const toast = useToast();
  const [open, setOpen] = useState(true);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <MiniActionBtn palette={palette} active={open} onClick={() => setOpen((v) => !v)}>
          {open ? "Close menu" : "Open menu"}
        </MiniActionBtn>
        <DropdownMenu
          triggerLabel="Live DropdownMenu"
          groups={[
            {
              id: "verify",
              title: "Verify",
              items: [
                {
                  id: "look",
                  label: "vlint look",
                  shortcut: "mod+l",
                  onAction: () => toast.push({ title: "Selected vlint look", tone: "ok" }),
                },
                {
                  id: "check",
                  label: "vlint check",
                  shortcut: "mod+enter",
                  onAction: () => toast.push({ title: "Selected vlint check", tone: "ok" }),
                },
              ],
            },
            {
              id: "danger",
              title: "Danger",
              items: [
                {
                  id: "revoke",
                  label: "Revoke lease",
                  tone: "danger",
                  onAction: () => toast.push({ title: "Revoke armed", tone: "warn" }),
                },
              ],
            },
          ]}
        />
      </div>

      <div className="vv-mini-app" style={{ minHeight: 248 }}>
        <MiniAppChrome
          title="session-actions"
          right={
            broken ? (
              <SpecimenCue tone="err" palette={palette}>
                No groups · no divider
              </SpecimenCue>
            ) : (
              <span>role=&quot;menu&quot;</span>
            )
          }
        />

        <div className="vv-mini-body" style={{ alignItems: "flex-start", gap: 6, minHeight: 204 }}>
          <MiniActionBtn palette={palette} active={open} onClick={() => setOpen((v) => !v)}>
            <span>Actions</span>
            <NerdGlyph name="chevronDown" size="sm" />
          </MiniActionBtn>

          {open && !broken ? (
            <div
              role="region"
              aria-label="Preview dropdown menu"
              style={{
                width: "min(240px, 100%)",
                borderRadius: 8,
                border: `1px solid ${palette.ruleStrong}`,
                background: palette.cardBg,
                boxShadow: "0 12px 28px rgba(0, 0, 0, 0.16)",
                padding: 6,
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  color: palette.muted,
                  padding: "2px 8px",
                }}
              >
                Verify
              </div>
              <button
                type="button"
                onClick={() => toast.push({ title: "Ran vlint look", tone: "ok" })}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  minHeight: 32,
                  padding: "4px 8px",
                  borderRadius: 5,
                  border: "none",
                  background: palette.inverseBg,
                  color: palette.inverseInk,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <span>vlint look</span>
                <Kbd keys="mod+l" />
              </button>
              <button
                type="button"
                onClick={() => toast.push({ title: "Ran vlint check", tone: "ok" })}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  minHeight: 32,
                  padding: "4px 8px",
                  borderRadius: 5,
                  border: "none",
                  background: "transparent",
                  color: palette.ink,
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                <span>vlint check</span>
                <Kbd keys="mod+enter" />
              </button>
              <div style={{ height: 1, background: palette.rule, margin: "2px 4px" }} />
              <button
                type="button"
                onClick={() => toast.push({ title: "Destructive item separated", tone: "warn" })}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  minHeight: 32,
                  padding: "4px 8px",
                  borderRadius: 5,
                  border: "none",
                  background: "transparent",
                  color: palette.errInk,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <span>Revoke lease</span>
              </button>
            </div>
          ) : null}

          {open && broken ? (
            <div
              style={{
                width: 220,
                maxHeight: 84,
                overflow: "hidden",
                border: `2px solid ${palette.errBorder}`,
                background: palette.cardBg,
                padding: 6,
                fontSize: 12,
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <div>vlint look</div>
              <div style={{ color: palette.errInk, fontWeight: 700 }}>Delete all sessions!</div>
              <div>vlint check</div>
              <div>Clipped fourth option</div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ToastSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const toast = useToast();
  const [visible, setVisible] = useState(true);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <MiniActionBtn palette={palette} onClick={() => setVisible((v) => !v)}>
          {visible ? "Dismiss preview" : "Show preview"}
        </MiniActionBtn>
        <MiniActionBtn
          palette={palette}
          active
          onClick={() =>
            toast.push({
              title: "Copied prompt",
              description: "Non-blocking status announced via aria-live.",
              tone: "ok",
            })
          }
        >
          Trigger live toast
        </MiniActionBtn>
      </div>

      <div className="vv-mini-app" style={{ minHeight: 236 }}>
        <MiniAppChrome
          title="workspace · non-blocking feedback"
          right={
            broken ? (
              <SpecimenCue tone="err" palette={palette}>
                Blocks workspace
              </SpecimenCue>
            ) : (
              <span>aria-live=&quot;polite&quot;</span>
            )
          }
        />

        <div className="vv-mini-body" style={{ justifyContent: "space-between", minHeight: 192 }}>
          <WireframeLines count={4} dimmed={broken} />

          {visible && !broken ? (
            <div
              role="status"
              style={{
                alignSelf: "flex-end",
                maxWidth: 290,
                padding: "10px 12px",
                borderRadius: 8,
                background: "#121212",
                color: "#f2f2f0",
                border: "1px solid rgba(92, 224, 158, 0.45)",
                boxShadow: "0 12px 26px rgba(0, 0, 0, 0.25)",
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: "#5ce09e",
                  marginTop: 5,
                  flexShrink: 0,
                }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 700 }}>Copied agent prompt</div>
                <div style={{ fontSize: 11, color: "#d4d4cf", marginTop: 2 }}>
                  Workspace stays interactive while toast auto-dismisses.
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss preview toast"
                onClick={() => setVisible(false)}
                style={{
                  minWidth: 28,
                  minHeight: 28,
                  borderRadius: 5,
                  border: "none",
                  background: "transparent",
                  color: "#f2f2f0",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <NerdGlyph name="close" size="sm" />
              </button>
            </div>
          ) : null}

          {visible && broken ? (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "rgba(18, 18, 18, 0.52)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 16,
                zIndex: 3,
              }}
            >
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: 8,
                  background: "#e2e2df",
                  color: "#80807b",
                  border: "2px solid var(--err)",
                  maxWidth: 270,
                  fontSize: 12,
                }}
              >
                Blocking toast freezes the entire screen with low-contrast text and no dismiss
                control.
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   2. Components & Controls Specimens
   ============================================================================ */

function SegmentedControlSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [segment, setSegment] = useState("desktop");

  if (broken) {
    const tooMany = [
      "Desktop 1440",
      "Tablet Landscape",
      "Phone Portrait",
      "Narrow 320px",
      "Dark Paper",
      "High Contrast",
      "Reduced Motion",
    ];
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 3,
            padding: 4,
            borderRadius: 999,
            border: `2px solid ${palette.errBorder}`,
            background: palette.altBg,
            maxWidth: 340,
          }}
        >
          {tooMany.map((label, i) => (
            <span
              key={label}
              style={{
                padding: "3px 6px",
                borderRadius: 999,
                fontSize: 10.5,
                background: i === 0 ? palette.inverseBg : "transparent",
                color: i === 0 ? palette.inverseInk : palette.ink,
                whiteSpace: "nowrap",
              }}
            >
              {label}
            </span>
          ))}
        </div>
        <SpecimenCue tone="err" palette={palette}>
          7 verbose options wrap awkwardly inside a pill track (use Tabs or Combobox)
        </SpecimenCue>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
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
      <SpecimenCue tone="ok" palette={palette}>
        Active view: {segment} · roving ArrowLeft / ArrowRight
      </SpecimenCue>
    </div>
  );
}

function ComboboxSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [selectedModel, setSelectedModel] = useState("claude");
  const [query, setQuery] = useState("claude");

  // EXACT vlint `combobox` broken proof fixture (must preserve!)
  if (broken) {
    return (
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
    );
  }

  const options = [
    { value: "claude", label: "Claude Code" },
    { value: "codex", label: "Codex CLI" },
    { value: "agy", label: "Antigravity" },
  ];
  const visible = options.filter((o) =>
    `${o.value} ${o.label}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const activeOpt = visible.find((o) => o.value === selectedModel) ?? visible[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 320, width: "100%" }}>
      <label htmlFor="vocab-demo-combobox" style={{ fontSize: 12, fontWeight: 700 }}>
        Provider (type to filter)
      </label>
      <input
        id="vocab-demo-combobox"
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls="vocab-demo-listbox"
        aria-activedescendant={activeOpt ? `vocab-opt-${activeOpt.value}` : undefined}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="vv-search"
        style={{
          background: palette.cardBg,
          color: palette.ink,
          borderColor: palette.ruleStrong,
        }}
      />
      <ul
        id="vocab-demo-listbox"
        role="listbox"
        aria-label="Providers"
        style={{
          listStyle: "none",
          margin: 0,
          padding: 4,
          border: `1px solid ${palette.rule}`,
          borderRadius: 8,
          background: palette.cardBg,
        }}
      >
        {(visible.length > 0 ? visible : options).map((opt) => {
          const selected = selectedModel === opt.value;
          return (
            <li
              key={opt.value}
              id={`vocab-opt-${opt.value}`}
              role="option"
              aria-selected={selected}
              onClick={() => {
                setSelectedModel(opt.value);
                setQuery(opt.value);
              }}
              style={{
                padding: "7px 10px",
                borderRadius: 6,
                cursor: "pointer",
                background: selected ? palette.inverseBg : "transparent",
                color: selected ? palette.inverseInk : palette.ink,
                fontSize: 12.5,
                fontWeight: selected ? 700 : 400,
              }}
            >
              {opt.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TreeViewSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [openNodes, setOpenNodes] = useState<Record<string, boolean>>({
    crates: true,
    core: true,
  });
  const [selected, setSelected] = useState("rotation.rs");

  const toggle = (key: string) => setOpenNodes((prev) => ({ ...prev, [key]: !prev[key] }));

  if (broken) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 4,
          padding: 12,
          borderRadius: 8,
          border: `2px solid ${palette.errBorder}`,
          background: palette.cardBg,
          fontSize: 12.5,
          maxWidth: 300,
        }}
      >
        <div>crates</div>
        <div>vapor-core</div>
        <div>rotation.rs</div>
        <div>ledger.rs</div>
        <div>vapor-vt</div>
        <SpecimenCue tone="err" palette={palette}>
          Flat list · no indentation or disclosure cues
        </SpecimenCue>
      </div>
    );
  }

  return (
    <div
      role="tree"
      aria-label="Workspace crate tree"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        padding: 10,
        borderRadius: 8,
        border: `1px solid ${palette.rule}`,
        background: palette.cardBg,
        maxWidth: 320,
        width: "100%",
        fontSize: 12.5,
      }}
    >
      <button
        type="button"
        role="treeitem"
        aria-expanded={Boolean(openNodes.crates)}
        onClick={() => toggle("crates")}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          minHeight: 32,
          padding: "4px 8px",
          border: "none",
          borderRadius: 6,
          background: "transparent",
          color: palette.ink,
          fontWeight: 700,
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <NerdGlyph name={openNodes.crates ? "chevronDown" : "chevronRight"} size="sm" />
        <span>crates/</span>
      </button>

      {openNodes.crates ? (
        <div
          role="group"
          style={{
            marginLeft: 14,
            paddingLeft: 10,
            borderLeft: `1px solid ${palette.rule}`,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <button
            type="button"
            role="treeitem"
            aria-expanded={Boolean(openNodes.core)}
            onClick={() => toggle("core")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              minHeight: 32,
              padding: "4px 8px",
              border: "none",
              borderRadius: 6,
              background: "transparent",
              color: palette.ink,
              fontWeight: 700,
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <NerdGlyph name={openNodes.core ? "chevronDown" : "chevronRight"} size="sm" />
            <span>vapor-core/</span>
          </button>

          {openNodes.core ? (
            <div
              role="group"
              style={{
                marginLeft: 14,
                paddingLeft: 10,
                borderLeft: `1px solid ${palette.rule}`,
                display: "flex",
                flexDirection: "column",
                gap: 2,
              }}
            >
              {["rotation.rs", "ledger.rs"].map((file) => (
                <button
                  key={file}
                  type="button"
                  role="treeitem"
                  aria-selected={selected === file}
                  onClick={() => setSelected(file)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    minHeight: 32,
                    padding: "4px 8px",
                    border: "none",
                    borderRadius: 6,
                    background: selected === file ? palette.inverseBg : "transparent",
                    color: selected === file ? palette.inverseInk : palette.ink,
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <NerdGlyph name="fileCode" size="sm" />
                  <span>{file}</span>
                </button>
              ))}
            </div>
          ) : null}

          <button
            type="button"
            role="treeitem"
            aria-selected={selected === "vapor-vt"}
            onClick={() => setSelected("vapor-vt")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              minHeight: 32,
              padding: "4px 8px",
              border: "none",
              borderRadius: 6,
              background: selected === "vapor-vt" ? palette.inverseBg : "transparent",
              color: selected === "vapor-vt" ? palette.inverseInk : palette.ink,
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <NerdGlyph name="fileCode" size="sm" />
            <span>vapor-vt/</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function DataTableSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [sortAsc, setSortAsc] = useState(true);

  const rows = [
    { route: "/vocab", p95: 42, findings: 0 },
    { route: "/vocab/drawer", p95: 118, findings: 0 },
    { route: "/vocab/defects", p95: 76, findings: 0 },
  ].sort((a, b) => (sortAsc ? a.p95 - b.p95 : b.p95 - a.p95));

  if (broken) {
    return (
      <div
        style={{
          border: `2px solid ${palette.errBorder}`,
          background: palette.cardBg,
          padding: 4,
          fontSize: 11.5,
          width: "100%",
          overflowX: "auto",
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <tbody>
            <tr>
              <td style={{ padding: 2 }}>route</td>
              <td style={{ padding: 2 }}>p95</td>
              <td style={{ padding: 2 }}>status</td>
            </tr>
            {rows.map((r) => (
              <tr key={r.route}>
                <td style={{ padding: 2 }}>{r.route}</td>
                <td style={{ padding: 2, fontFamily: "sans-serif" }}>{r.p95}ms</td>
                <td style={{ padding: 2 }}>{r.findings} findings</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
      <div
        style={{
          width: "100%",
          overflowX: "auto",
          border: `1px solid ${palette.rule}`,
          borderRadius: 8,
          background: palette.cardBg,
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ background: palette.altBg, borderBottom: `1px solid ${palette.rule}` }}>
              <th style={{ padding: "8px 12px", textAlign: "left" }}>Route</th>
              <th style={{ padding: "8px 12px", textAlign: "right" }}>
                <button
                  type="button"
                  onClick={() => setSortAsc((v) => !v)}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: palette.ink,
                    fontWeight: 700,
                    cursor: "pointer",
                    minHeight: 28,
                    padding: "2px 4px",
                  }}
                >
                  p95 {sortAsc ? "↑" : "↓"}
                </button>
              </th>
              <th style={{ padding: "8px 12px", textAlign: "right" }}>Findings</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.route} style={{ borderBottom: `1px solid ${palette.rule}` }}>
                <td style={{ padding: "8px 12px", fontWeight: 700 }}>{r.route}</td>
                <td
                  style={{
                    padding: "8px 12px",
                    textAlign: "right",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {r.p95} ms
                </td>
                <td
                  style={{
                    padding: "8px 12px",
                    textAlign: "right",
                    fontVariantNumeric: "tabular-nums",
                    color: palette.okInk,
                    fontWeight: 700,
                  }}
                >
                  {r.findings}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
   3. Layout, Geometry & Positioning Specimens
   ============================================================================ */

function ContainerQuerySpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [widthPx, setWidthPx] = useState(250);
  const isWide = widthPx >= 360;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <label
          htmlFor="vv-cq-slider"
          style={{ fontSize: 11.5, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
        >
          Container width: {widthPx}px
        </label>
        <input
          id="vv-cq-slider"
          type="range"
          min={220}
          max={480}
          step={10}
          value={widthPx}
          onChange={(e) => setWidthPx(Number(e.target.value))}
          style={{ flex: "1 1 140px", maxWidth: 220 }}
        />
        <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
          {broken
            ? "Hardcoded row ignores container width"
            : isWide
              ? "@container >= 360px (horizontal)"
              : "@container < 360px (stacked)"}
        </SpecimenCue>
      </div>

      <div
        style={{
          width: `min(${widthPx}px, 100%)`,
          padding: 12,
          borderRadius: 9,
          border: `1px solid ${broken ? palette.errBorder : palette.ruleStrong}`,
          background: palette.cardBg,
          display: "flex",
          flexDirection: broken ? "row" : isWide ? "row" : "column",
          gap: 12,
          alignItems: broken || isWide ? "center" : "stretch",
          transition: "width 140ms ease",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: broken ? 110 : isWide ? 96 : "100%",
            height: broken ? 64 : isWide ? 64 : 52,
            borderRadius: 6,
            background: palette.subtleBg,
            flexShrink: 0,
            border: `1px solid ${palette.rule}`,
          }}
        />
        <div style={{ minWidth: 0, flex: 1 }}>
          <strong style={{ display: "block", fontSize: 12.5 }}>Quota Card</strong>
          <p style={{ margin: "4px 0 0", fontSize: 11.5, color: palette.muted, lineHeight: 1.45 }}>
            {broken
              ? "Crushed text column because card ignores its own container width."
              : "Reflows cleanly to its own container width independent of viewport."}
          </p>
        </div>
      </div>
    </div>
  );
}

function StickyFixedSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
      <div
        className="vv-mini-app"
        style={{ minHeight: 204, maxHeight: 216, overflowY: "auto" }}
      >
        {broken ? (
          <div style={{ position: "relative", padding: 12 }}>
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                padding: "8px 12px",
                background: palette.errBg,
                borderBottom: `2px solid ${palette.errBorder}`,
                color: palette.errInk,
                fontSize: 11.5,
                fontWeight: 700,
                zIndex: 2,
              }}
            >
              Fixed bar (position: absolute · covers row 1)
            </div>
            <div style={{ fontSize: 12, color: palette.muted, marginTop: 4 }}>
              Row 01 · Hidden underneath header bar!
            </div>
            <div style={{ fontSize: 12, marginTop: 14 }}>Row 02 · Visible item</div>
            <div style={{ fontSize: 12, marginTop: 12 }}>Row 03 · Visible item</div>
            <div style={{ fontSize: 12, marginTop: 12 }}>Row 04 · Visible item</div>
          </div>
        ) : (
          <div>
            <div
              style={{
                position: "sticky",
                top: 0,
                padding: "8px 12px",
                background: palette.altBg,
                borderBottom: `1px solid ${palette.rule}`,
                fontSize: 11.5,
                fontWeight: 700,
                zIndex: 2,
              }}
            >
              Sticky section header (scroll container ↓)
            </div>
            <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10, fontSize: 12 }}>
              <div>Row 01 · Fully visible below sticky header</div>
              <div>Row 02 · Maintains scroll-margin-top clearance</div>
              <div>Row 03 · Scrolls smoothly beneath docked header</div>
              <div>Row 04 · Zero occlusion of first item</div>
              <div>Row 05 · Scrollable list end</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ScrollSnapSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeCard, setActiveCard] = useState(0);
  const cards = [
    { id: "01", title: "Desktop 1440", metric: "0 findings" },
    { id: "02", title: "Phone 390", metric: "0 findings" },
    { id: "03", title: "Narrow 320", metric: "0 findings" },
  ];

  function jumpTo(idx: number) {
    setActiveCard(idx);
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({ left: idx * 220, behavior: "smooth" });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ display: "flex", gap: 6 }}>
          {cards.map((c, idx) => (
            <MiniActionBtn
              key={c.id}
              palette={palette}
              active={activeCard === idx && !broken}
              onClick={() => jumpTo(idx)}
            >
              {c.id}
            </MiniActionBtn>
          ))}
        </div>
        <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
          {broken ? "No snap · ragged edge sliver" : "scroll-snap-type: x mandatory"}
        </SpecimenCue>
      </div>

      <div
        ref={trackRef}
        style={{
          display: "flex",
          gap: 10,
          overflowX: "auto",
          scrollSnapType: broken ? "none" : "x mandatory",
          paddingBottom: 6,
          paddingLeft: broken ? 42 : 0,
          border: `1px solid ${broken ? palette.errBorder : palette.rule}`,
          borderRadius: 8,
          padding: 10,
          background: palette.altBg,
        }}
      >
        {cards.map((c, idx) => (
          <div
            key={c.id}
            style={{
              flex: "0 0 200px",
              scrollSnapAlign: broken ? "none" : "start",
              transform: broken && idx === 0 ? "translateX(-48px)" : "none",
              padding: 12,
              borderRadius: 8,
              border: `1px solid ${palette.ruleStrong}`,
              background: palette.cardBg,
            }}
          >
            <div style={{ fontSize: 10.5, color: palette.muted, fontWeight: 700 }}>VIEW {c.id}</div>
            <strong style={{ display: "block", fontSize: 13, marginTop: 4 }}>{c.title}</strong>
            <div style={{ fontSize: 11.5, color: palette.okInk, marginTop: 6, fontWeight: 700 }}>
              {c.metric}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BaselineGridSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [showGrid, setShowGrid] = useState(true);
  const guideColor = surface === "dark" ? "rgba(255, 138, 92, 0.22)" : "rgba(168, 56, 16, 0.18)";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <MiniActionBtn palette={palette} active={showGrid} onClick={() => setShowGrid((v) => !v)}>
          {showGrid ? "Hide 8px guides" : "Show 8px guides"}
        </MiniActionBtn>
        <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
          {broken ? "Arbitrary 13px / 7px / 19px drift" : "Locked to 8px / 24px vertical rhythm"}
        </SpecimenCue>
      </div>

      <div
        style={{
          padding: broken ? "13px 11px 19px" : "16px",
          borderRadius: 8,
          border: `1px solid ${broken ? palette.errBorder : palette.rule}`,
          backgroundColor: palette.cardBg,
          backgroundImage: showGrid
            ? `repeating-linear-gradient(to bottom, transparent 0, transparent 7px, ${guideColor} 7px, ${guideColor} 8px)`
            : "none",
        }}
      >
        <div
          style={{
            fontSize: 16,
            lineHeight: broken ? "21px" : "24px",
            fontWeight: 700,
            marginBottom: broken ? 5 : 8,
          }}
        >
          Baseline-aligned heading
        </div>
        <p
          style={{
            margin: 0,
            fontSize: 13,
            lineHeight: broken ? "19px" : "24px",
            color: palette.muted,
          }}
        >
          {broken
            ? "Odd 19px line-height and 5px gap drift off the 8px horizontal rhythm by line two."
            : "24px line-height and 8px spacing land every line cleanly on the 8px baseline grid."}
        </p>
      </div>
    </div>
  );
}

/* ============================================================================
   4. Motion & Microinteractions Specimens
   ============================================================================ */

function MotionSpecimen({ term, broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [moved, setMoved] = useState(false);
  const [reducedSim, setReducedSim] = useState(true);
  const [expanded, setExpanded] = useState(false);

  if (term.specimenKind === "motion-stagger") {
    const items = ["01 · Layout geometry", "02 · Painted contrast", "03 · Hit targets", "04 · ARIA roles"];
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <MiniActionBtn palette={palette} active onClick={() => setMoved((v) => !v)}>
            {moved ? "Reset stagger" : "Replay stagger"}
          </MiniActionBtn>
          <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
            {broken ? "260ms/item · sluggish 1,040ms wait" : "35ms/item · crisp 140ms cascade"}
          </SpecimenCue>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {items.map((label, idx) => (
            <div
              key={label}
              style={{
                padding: "8px 12px",
                borderRadius: 7,
                border: `1px solid ${palette.rule}`,
                background: palette.cardBg,
                fontSize: 12,
                fontWeight: 700,
                transform: moved ? "translateX(12px)" : "translateX(0px)",
                opacity: moved ? 1 : 0.72,
                transitionProperty: "transform, opacity",
                transitionDuration: broken ? "540ms" : "220ms",
                transitionTimingFunction: broken ? "linear" : "cubic-bezier(0.2, 0.8, 0.2, 1)",
                transitionDelay: `${idx * (broken ? 260 : 35)}ms`,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (term.specimenKind === "motion-shared") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <MiniActionBtn palette={palette} active onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Collapse detail" : "Expand shared element"}
          </MiniActionBtn>
          <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
            {broken ? "Hard unmount jump · lost spatial continuity" : "Shared card morphs smoothly"}
          </SpecimenCue>
        </div>

        <div
          style={{
            padding: expanded ? 16 : 10,
            borderRadius: expanded ? 12 : 8,
            border: `1px solid ${broken ? palette.errBorder : palette.ruleStrong}`,
            background: palette.cardBg,
            maxWidth: expanded ? "100%" : 260,
            transition: broken ? "none" : "all 240ms cubic-bezier(0.2, 0.8, 0.2, 1)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <strong style={{ fontSize: expanded ? 14 : 12.5 }}>Lease #04 · claude-pro</strong>
            <StatusBadge tone="ok">active</StatusBadge>
          </div>
          {expanded ? (
            <p style={{ margin: "10px 0 0", fontSize: 12, color: palette.muted, lineHeight: 1.5 }}>
              Same container element expands to reveal detail metadata while preserving anchor
              continuity between list and detail views.
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  if (term.specimenKind === "motion-reduced") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <MiniActionBtn palette={palette} active onClick={() => setMoved((v) => !v)}>
            {moved ? "Reset state" : "Trigger transition"}
          </MiniActionBtn>
          <MiniActionBtn
            palette={palette}
            active={reducedSim}
            onClick={() => setReducedSim((v) => !v)}
          >
            prefers-reduced-motion: {reducedSim ? "reduce" : "no-preference"}
          </MiniActionBtn>
        </div>
        <div
          className="vv-demo-motion-track"
          style={{ background: palette.cardBg, borderColor: broken ? palette.errBorder : palette.rule }}
        >
          <div
            className="vv-demo-motion-puck"
            data-moved={moved && (!reducedSim || broken)}
            style={{
              opacity: reducedSim && !broken && moved ? 0.55 : 1,
              transitionDuration: reducedSim && !broken ? "0.01ms" : "420ms",
              transitionTimingFunction: "cubic-bezier(0.2, 0.8, 0.2, 1)",
            }}
          />
        </div>
        <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
          {broken
            ? "Ignores prefers-reduced-motion and keeps large spatial travel"
            : reducedSim
              ? "Reduced motion active: replaces travel with instant opacity cue"
              : "Standard motion active: smooth 240ms compositor transform"}
        </SpecimenCue>
      </div>
    );
  }

  const isSpring = term.specimenKind === "motion-spring";
  const curvePath = broken
    ? "M 8 52 L 92 8"
    : isSpring
      ? "M 8 52 C 26 2, 46 2, 62 12 C 74 18, 82 7, 92 8"
      : "M 8 52 C 24 12, 42 8, 92 8";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
        <svg
          width={100}
          height={60}
          viewBox="0 0 100 60"
          aria-hidden="true"
          style={{
            borderRadius: 7,
            border: `1px solid ${broken ? palette.errBorder : palette.rule}`,
            background: palette.cardBg,
            flexShrink: 0,
          }}
        >
          <line x1="8" y1="52" x2="92" y2="52" stroke={palette.rule} strokeWidth="1" />
          <line x1="8" y1="8" x2="92" y2="8" stroke={palette.rule} strokeDasharray="3 3" strokeWidth="1" />
          <path
            d={curvePath}
            fill="none"
            stroke={broken ? "var(--err)" : "var(--accent)"}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>

        <div style={{ flex: "1 1 200px", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          <div
            className="vv-demo-motion-track"
            style={{ background: palette.cardBg, borderColor: broken ? palette.errBorder : palette.rule }}
          >
            <div
              className="vv-demo-motion-puck"
              data-moved={moved}
              style={{
                transitionDuration: broken ? "920ms" : isSpring ? "480ms" : "240ms",
                transitionTimingFunction: broken
                  ? "linear"
                  : isSpring
                    ? "cubic-bezier(0.22, 1.28, 0.36, 1)"
                    : "cubic-bezier(0.2, 0.8, 0.2, 1)",
              }}
            />
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <MiniActionBtn palette={palette} active onClick={() => setMoved((v) => !v)}>
              {moved ? "Reset" : "Play motion"}
            </MiniActionBtn>
            <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
              {broken
                ? "920ms linear (robotic, sluggish)"
                : isSpring
                  ? "480ms damped spring overshoot"
                  : "240ms ease-out deceleration"}
            </SpecimenCue>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   5. Typography, Surface & Craft Specimens
   ============================================================================ */

function OpticalAlignmentSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [showCrosshair, setShowCrosshair] = useState(true);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <MiniActionBtn
          palette={palette}
          active={showCrosshair}
          onClick={() => setShowCrosshair((v) => !v)}
        >
          {showCrosshair ? "Hide crosshairs" : "Show crosshairs"}
        </MiniActionBtn>
        <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
          {broken
            ? "Geometric center (0px) feels pulled left"
            : "Optically nudged (+2.5px) matches visual mass"}
        </SpecimenCue>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 18 }}>
        {/* Play triangle circle */}
        <div
          style={{
            position: "relative",
            width: 60,
            height: 60,
            borderRadius: "50%",
            border: `1.5px solid ${broken ? palette.errBorder : palette.ruleStrong}`,
            background: palette.cardBg,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {showCrosshair ? (
            <>
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: "50%",
                  width: 1,
                  background: "var(--accent)",
                  opacity: 0.55,
                }}
              />
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: "50%",
                  height: 1,
                  background: "var(--accent)",
                  opacity: 0.55,
                }}
              />
            </>
          ) : null}
          <svg
            width="22"
            height="22"
            viewBox="0 0 22 22"
            aria-hidden="true"
            style={{
              transform: broken ? "translateX(0px)" : "translateX(2.5px)",
              transition: "transform 160ms ease",
            }}
          >
            <polygon points="5,3 19,11 5,19" fill={palette.ink} />
          </svg>
        </div>

        {/* Icon + label baseline pill */}
        {broken ? (
          <div
            style={{
              display: "inline-flex",
              alignItems: "flex-start",
              gap: 8,
              padding: "8px 12px",
              border: `1px solid ${palette.errBorder}`,
              borderRadius: 8,
              background: palette.cardBg,
            }}
          >
            <span style={{ marginTop: -7, fontSize: 16 }}>●</span>
            <span style={{ fontSize: 12.5 }}>Misaligned icon baseline</span>
          </div>
        ) : (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 12px",
              border: `1px solid ${palette.rule}`,
              borderRadius: 8,
              background: palette.cardBg,
            }}
          >
            <NerdGlyph name="check" />
            <span style={{ fontSize: 12.5 }}>Optically centered icon &amp; label</span>
          </div>
        )}
      </div>
    </div>
  );
}

function TabularNumeralsSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const [running, setRunning] = useState(true);
  const [tick, setTick] = useState(1042);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setTick((v) => (v + 73) % 9987);
    }, 90);
    return () => window.clearInterval(id);
  }, [running]);

  const fmt = (n: number) => `${Math.floor(n / 100)}.${String(n % 100).padStart(2, "0")} ms`;
  const rows = [
    { label: "p50", val: fmt((tick * 3 + 111) % 9987) },
    { label: "p95", val: fmt((tick * 7 + 881) % 9987) },
    { label: "p99", val: fmt((tick * 11 + 419) % 9987) },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <MiniActionBtn palette={palette} active={running} onClick={() => setRunning((v) => !v)}>
          {running ? "Pause live timer" : "Resume live timer"}
        </MiniActionBtn>
        <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
          {broken
            ? "proportional-nums: columns jitter horizontally every tick"
            : "tabular-nums: decimal point stays rock-steady"}
        </SpecimenCue>
      </div>

      <div
        style={{
          display: "inline-flex",
          flexDirection: "column",
          gap: 6,
          padding: 14,
          borderRadius: 8,
          border: `1px solid ${broken ? palette.errBorder : palette.rule}`,
          background: palette.cardBg,
          maxWidth: 260,
        }}
      >
        {rows.map((r) => (
          <div
            key={r.label}
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 16,
            }}
          >
            <span style={{ fontSize: 11.5, color: palette.muted, fontWeight: 700 }}>{r.label}</span>
            <span
              style={{
                fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                fontVariantNumeric: broken ? "proportional-nums" : "tabular-nums",
                fontSize: 17,
                fontWeight: 700,
                paddingRight: 8,
                borderRight: `2px dashed ${broken ? palette.errBorder : palette.okBorder}`,
              }}
            >
              {r.val}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RadiusNestingSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const outerR = 16;
  const pad = 6;
  const innerR = broken ? 16 : 10;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      <div
        style={{
          maxWidth: 320,
          borderRadius: outerR,
          padding: pad,
          border: `1.5px solid ${broken ? palette.errBorder : palette.ruleStrong}`,
          background: palette.altBg,
        }}
      >
        <div
          style={{
            borderRadius: innerR,
            padding: "14px 16px",
            border: `1.5px solid ${broken ? palette.errBorder : palette.ruleStrong}`,
            background: palette.cardBg,
          }}
        >
          <strong style={{ display: "block", fontSize: 13 }}>
            {broken ? "Mismatched inner radius" : "Concentric corner geometry"}
          </strong>
          <p style={{ margin: "4px 0 0", fontSize: 12, color: palette.muted }}>
            outer={outerR}px · pad={pad}px · inner={innerR}px
          </p>
        </div>
      </div>

      <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
        {broken
          ? "16px inside 16px creates uneven corner pinch"
          : "R_inner (10px) = R_outer (16px) − padding (6px)"}
      </SpecimenCue>
    </div>
  );
}

function TextWrapSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
      <div
        style={{
          maxWidth: 276,
          padding: 14,
          borderRadius: 8,
          border: `1px solid ${broken ? palette.errBorder : palette.rule}`,
          background: palette.cardBg,
        }}
      >
        <div
          style={{
            fontSize: 16,
            lineHeight: 1.32,
            fontWeight: 700,
            textWrap: broken ? "wrap" : "balance",
          }}
        >
          Deterministic visual linting for coding agents
        </div>
        <p style={{ margin: "8px 0 0", fontSize: 11.5, color: palette.muted }}>
          {broken
            ? "Default greedy wrap leaves an unbalanced orphan widow on the last line."
            : "text-wrap: balance distributes words evenly across lines."}
        </p>
      </div>
      <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
        {broken ? "text-wrap: wrap (orphan widow)" : "text-wrap: balance (even measure)"}
      </SpecimenCue>
    </div>
  );
}

function KeyboardRovingSpecimen({ broken, surface }: SpecimenProps) {
  const palette = getPalette(surface);
  const items = ["Look", "Check", "Snap", "Diff"];
  const [activeIdx, setActiveIdx] = useState(0);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (broken) return;
    let next: number | null = null;
    if (e.key === "ArrowRight") next = (idx + 1) % items.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next !== null) {
      e.preventDefault();
      setActiveIdx(next);
      refs.current[next]?.focus();
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
      <div
        role="toolbar"
        aria-label="Roving tabindex demo"
        style={{ display: "flex", flexWrap: "wrap", gap: 8 }}
      >
        {items.map((label, idx) => {
          const isCurrent = idx === activeIdx;
          const tabIdx = broken ? 0 : isCurrent ? 0 : -1;
          return (
            <button
              key={label}
              ref={(el) => {
                refs.current[idx] = el;
              }}
              type="button"
              tabIndex={tabIdx}
              onClick={() => setActiveIdx(idx)}
              onKeyDown={(e) => onKeyDown(e, idx)}
              style={{
                display: "inline-flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 2,
                minHeight: 40,
                padding: "6px 12px",
                borderRadius: 7,
                border: `1px solid ${isCurrent ? palette.inverseBg : palette.ruleStrong}`,
                background: isCurrent ? palette.inverseBg : palette.cardBg,
                color: isCurrent ? palette.inverseInk : palette.ink,
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              <span>{label}</span>
              <span style={{ fontSize: 10, opacity: 0.8 }}>tabIndex={tabIdx}</span>
            </button>
          );
        })}
      </div>
      <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
        {broken
          ? "Every item has tabIndex=0 (4 redundant Tab stops, arrows ignored)"
          : "Single Tab stop · focus and press ← / → / Home / End"}
      </SpecimenCue>
    </div>
  );
}

/* ============================================================================
   6. Master Exhaustive Specimen Dispatcher (all 75 VocabSpecimenKinds)
   ============================================================================ */

function SpecimenContent(props: SpecimenProps) {
  const { term, broken, surface } = props;
  const palette = getPalette(surface);
  const toast = useToast();

  const [stepIdx, setStepIdx] = useState(1);
  const [switchOn, setSwitchOn] = useState(true);
  const [chips, setChips] = useState<string[]>(["components", "layout", "vlint"]);
  const [checkA, setCheckA] = useState(true);
  const [checkB, setCheckB] = useState(true);
  const [radioVal, setRadioVal] = useState("auto");
  const [pageNum, setPageNum] = useState(2);
  const [confirmArm, setConfirmArm] = useState(false);
  const [skeletonLoaded, setSkeletonLoaded] = useState(false);
  const [progressVal, setProgressVal] = useState(14);
  const [dragActive, setDragActive] = useState(false);
  const [attachedFile, setAttachedFile] = useState<string | null>(null);
  const [clsInjected, setClsInjected] = useState(false);

  const kind: VocabSpecimenKind = term.specimenKind;

  switch (kind) {
    /* --- Overlays & Mini-App Frames --- */
    case "drawer":
      return <DrawerSpecimen {...props} />;
    case "modal-dialog":
      return <ModalDialogSpecimen {...props} />;
    case "focus-trap":
      return <FocusTrapSpecimen {...props} />;
    case "bottom-sheet":
      return <BottomSheetSpecimen {...props} />;
    case "safe-area":
      return <SafeAreaSpecimen {...props} />;
    case "popover":
      return <PopoverSpecimen {...props} />;
    case "tooltip":
      return <TooltipSpecimen {...props} />;
    case "command-palette":
      return <CommandPaletteSpecimen {...props} />;
    case "dropdown-menu":
      return <DropdownMenuSpecimen {...props} />;
    case "toast":
      return <ToastSpecimen {...props} />;

    /* --- Controls, Navigation & Data --- */
    case "segmented-control":
      return <SegmentedControlSpecimen {...props} />;
    case "combobox":
    case "defect-combobox":
      return <ComboboxSpecimen {...props} />;

    case "accordion":
      return broken ? (
        <div
          style={{
            border: `2px solid ${palette.errBorder}`,
            borderRadius: 6,
            padding: 10,
            background: palette.cardBg,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 700 }}>
            When does an accordion beat tabs? (div, no chevron)
          </div>
          <div
            style={{
              height: 22,
              overflow: "hidden",
              fontSize: 12,
              color: palette.muted,
            }}
          >
            Fixed-height panel clips answer mid-sentence and cannot be toggled by keyboard Space or
            Enter.
          </div>
        </div>
      ) : (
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
      return broken ? (
        <div
          style={{
            border: `2px solid ${palette.errBorder}`,
            borderRadius: 8,
            padding: 12,
            background: palette.cardBg,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 11.5 }}>
            {["Overview", "PBT", "DST", "vlint Lint", "Tokens", "Accessibility"].map((t) => (
              <span
                key={t}
                style={{
                  padding: "3px 8px",
                  borderRadius: 4,
                  border: `1px solid ${palette.rule}`,
                }}
              >
                {t}
              </span>
            ))}
          </div>
          <div style={{ fontSize: 12, color: palette.muted }}>
            No active tab indicator or role=&quot;tablist&quot;; users cannot tell which panel is
            shown.
          </div>
        </div>
      ) : (
        <Tabs
          ariaLabel="Verification layers"
          items={[
            {
              id: "pbt",
              label: "PBT",
              content: (
                <p style={{ margin: 0, fontSize: 13 }}>
                  Property-based checks across generated inputs.
                </p>
              ),
            },
            {
              id: "dst",
              label: "DST",
              content: (
                <p style={{ margin: 0, fontSize: 13 }}>
                  Seeded deterministic simulation with replay.
                </p>
              ),
            },
            {
              id: "vlint",
              label: "vlint lint",
              content: (
                <p style={{ margin: 0, fontSize: 13 }}>
                  Rendered Chromium layout and painted contrast checks.
                </p>
              ),
            },
          ]}
        />
      );

    case "alert-banner":
      return broken ? (
        <div
          style={{
            padding: "8px 10px",
            fontSize: 12,
            color: palette.muted,
            border: `1px dashed ${palette.errBorder}`,
          }}
        >
          Quota window nearing limit. (No icon, no semantic tone, no role=&quot;alert&quot;, blends
          into body text.)
        </div>
      ) : (
        <Callout tone="warn" title="Quota window nearing limit">
          Persistent inline alert stays visible until the underlying condition resolves.
        </Callout>
      );

    case "skeleton":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <MiniActionBtn
              palette={palette}
              active={skeletonLoaded}
              onClick={() => setSkeletonLoaded((v) => !v)}
            >
              {skeletonLoaded ? "Show loading state" : "Resolve data"}
            </MiniActionBtn>
            <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
              {broken
                ? "Unreserved height jumps +86px when data arrives (CLS)"
                : "Exact 104px slot reservation (CLS: 0.000)"}
            </SpecimenCue>
          </div>
          {broken ? (
            <div
              style={{
                padding: 12,
                borderRadius: 8,
                border: `2px solid ${palette.errBorder}`,
                background: palette.cardBg,
              }}
            >
              {skeletonLoaded ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <strong>Session pool telemetry</strong>
                  <p style={{ margin: 0, fontSize: 12, color: palette.muted }}>
                    3 active subscriptions · 0 dropped bytes · p95 handoff 18ms.
                  </p>
                  <div style={{ height: 42, borderRadius: 6, background: palette.subtleBg }} />
                </div>
              ) : (
                <span style={{ fontSize: 12, color: palette.muted }}>Loading...</span>
              )}
            </div>
          ) : (
            <div
              style={{
                minHeight: 104,
                padding: 12,
                borderRadius: 8,
                border: `1px solid ${palette.rule}`,
                background: palette.cardBg,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 10,
              }}
            >
              {skeletonLoaded ? (
                <>
                  <strong style={{ fontSize: 13 }}>Session pool telemetry</strong>
                  <p style={{ margin: 0, fontSize: 12, color: palette.muted }}>
                    3 active subscriptions · 0 dropped bytes · p95 handoff 18ms.
                  </p>
                </>
              ) : (
                <>
                  <Skeleton variant="text" lines={2} width="82%" />
                  <Skeleton variant="rect" width="100%" height={36} />
                </>
              )}
            </div>
          )}
        </div>
      );

    case "empty-state":
      return broken ? (
        <div
          style={{
            minHeight: 110,
            border: `2px solid ${palette.errBorder}`,
            borderRadius: 8,
            background: palette.cardBg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 12,
            color: palette.muted,
          }}
        >
          0 items
        </div>
      ) : (
        <EmptyState
          title="No failed vlint findings"
          description="Run vlint look against a route to populate geometry and contrast diagnostics."
          primaryAction={{
            label: "Run sample check",
            onClick: () => toast.push({ title: "Sample check passed (0 findings)", tone: "ok" }),
          }}
        />
      );

    case "breadcrumb":
      return broken ? (
        <div
          style={{
            border: `2px solid ${palette.errBorder}`,
            borderRadius: 8,
            padding: 10,
            background: palette.cardBg,
            fontSize: 11.5,
            lineHeight: 1.7,
            maxWidth: 260,
          }}
        >
          Vapor / Engineering / Vocabulary / Design / Components / Navigation /{" "}
          <u>Breadcrumb (clickable self-link!)</u>
        </div>
      ) : (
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
      return broken ? (
        <div
          style={{
            display: "flex",
            gap: 4,
            border: `2px solid ${palette.errBorder}`,
            borderRadius: 8,
            padding: 10,
            background: palette.cardBg,
            fontSize: 11,
          }}
        >
          {["Step", "Step", "Step"].map((s, i) => (
            <div
              key={i}
              style={{
                flex: 1,
                padding: 4,
                background: palette.subtleBg,
                textAlign: "center",
              }}
            >
              {s}
            </div>
          ))}
        </div>
      ) : (
        <Stepper
          currentIndex={stepIdx}
          onStepSelect={setStepIdx}
          steps={[{ label: "Snap baseline" }, { label: "Edit CSS" }, { label: "vlint check" }]}
        />
      );

    case "chip":
      return broken ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {["components", "layout", "vlint"].map((item) => (
            <span
              key={item}
              style={{
                padding: "6px 12px",
                borderRadius: 6,
                background: "var(--accent)",
                color: "#121212",
                fontWeight: 700,
                fontSize: 12,
              }}
            >
              {item}
            </span>
          ))}
          <SpecimenCue tone="err" palette={palette}>
            Styled like primary CTAs with no dismiss affordance
          </SpecimenCue>
        </div>
      ) : (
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
            <MiniActionBtn
              palette={palette}
              onClick={() => setChips(["components", "layout", "vlint"])}
            >
              Restore chips
            </MiniActionBtn>
          ) : null}
        </div>
      );

    case "badge":
      return broken ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
          <span
            style={{
              padding: "8px 14px",
              borderRadius: 999,
              background: palette.inverseBg,
              color: palette.inverseInk,
              border: `2px solid ${palette.errBorder}`,
              fontSize: 12,
            }}
          >
            Click here to view all 17 enforced visual verification findings in vlint
          </span>
          <SpecimenCue tone="err" palette={palette}>
            Paragraph stuffed into a status badge
          </SpecimenCue>
        </div>
      ) : (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <StatusBadge tone="ok">enforced</StatusBadge>
          <StatusBadge tone="warn">journey-expect</StatusBadge>
          <StatusBadge tone="neutral">v0.5.0</StatusBadge>
        </div>
      );

    case "split-view":
      return broken ? (
        <div
          style={{
            display: "flex",
            border: `2px solid ${palette.errBorder}`,
            borderRadius: 8,
            background: palette.cardBg,
            overflow: "hidden",
            fontSize: 12,
          }}
        >
          <div style={{ width: "50%", padding: 10, whiteSpace: "nowrap" }}>
            unbroken-pane-a-label-crashes-across-pane-boundary
          </div>
          <div style={{ width: "50%", padding: 10, borderLeft: `1px solid ${palette.rule}` }}>
            Pane B (no resize handle)
          </div>
        </div>
      ) : (
        <SplitView
          defaultRatio={0.44}
          ariaLabel="Split workspace panes"
          left={
            <div style={{ padding: 12, fontSize: 12 }}>
              <strong>Pane A</strong>
              <p style={{ margin: "6px 0 0" }}>
                Uses min-width: 0 so text wraps instead of overflowing.
              </p>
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

    case "tree-view":
      return <TreeViewSpecimen {...props} />;
    case "data-table":
      return <DataTableSpecimen {...props} />;

    case "switch":
      return broken ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <Switch
            checked={switchOn}
            onCheckedChange={setSwitchOn}
            label="Enforce reduced motion"
            description="Confusingly paired with a separate Save button."
          />
          <MiniActionBtn
            palette={palette}
            onClick={() => toast.push({ title: "Switches should apply immediately", tone: "warn" })}
            style={{ borderColor: palette.errBorder, color: palette.errInk }}
          >
            Save switch
          </MiniActionBtn>
        </div>
      ) : (
        <Switch
          checked={switchOn}
          onCheckedChange={setSwitchOn}
          label="Enforce reduced motion"
          description="Immediate boolean setting without a separate submit button."
        />
      );

    case "checkbox-radio":
      return broken ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            padding: 12,
            borderRadius: 8,
            border: `2px solid ${palette.errBorder}`,
            background: palette.cardBg,
            fontSize: 12.5,
          }}
        >
          <div style={{ fontWeight: 700 }}>Routing policy (mutually exclusive, wrongly checkboxes!)</div>
          <label className="vv-demo-row">
            <input type="checkbox" checked={checkA} onChange={(e) => setCheckA(e.target.checked)} />
            <span>Auto failover</span>
          </label>
          <label className="vv-demo-row">
            <input type="checkbox" checked={checkB} onChange={(e) => setCheckB(e.target.checked)} />
            <span>Pinned manual account (both checked!)</span>
          </label>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
          <label className="vv-demo-row">
            <input
              type="checkbox"
              checked={checkA}
              onChange={(e) => setCheckA(e.target.checked)}
            />
            <span>Include mobile dark viewport (independent multi-select)</span>
          </label>
          <fieldset
            style={{ border: `1px solid ${palette.rule}`, borderRadius: 8, padding: 10, margin: 0 }}
          >
            <legend style={{ fontSize: 12, fontWeight: 700, padding: "0 4px" }}>
              Routing policy (exclusive radio group)
            </legend>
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
      return broken ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
          <div
            style={{
              height: 4,
              width: "100%",
              background: palette.subtleBg,
              borderRadius: 2,
              overflow: "hidden",
            }}
          >
            <div style={{ width: "62%", height: "100%", background: palette.muted }} />
          </div>
          <SpecimenCue tone="err" palette={palette}>
            Unlabelled bar · no aria-valuenow · no numeric status
          </SpecimenCue>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
          <ProgressBar label="vlint check states verified" value={progressVal} max={20} showValue />
          <div style={{ display: "flex", gap: 6 }}>
            <MiniActionBtn
              palette={palette}
              onClick={() => setProgressVal((v) => Math.max(0, v - 2))}
            >
              -2
            </MiniActionBtn>
            <MiniActionBtn
              palette={palette}
              onClick={() => setProgressVal((v) => Math.min(20, v + 2))}
            >
              +2
            </MiniActionBtn>
          </div>
        </div>
      );

    case "pagination":
      return broken ? (
        <div
          style={{
            display: "flex",
            gap: 4,
            fontSize: 11,
            padding: 8,
            border: `2px solid ${palette.errBorder}`,
            borderRadius: 6,
            background: palette.cardBg,
          }}
        >
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <span key={n} style={{ padding: "0 3px" }}>
              {n}
            </span>
          ))}
        </div>
      ) : (
        <nav aria-label="Specimen pagination" className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <MiniActionBtn
            palette={palette}
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            ariaLabel="Previous page"
          >
            ← Prev
          </MiniActionBtn>
          {[1, 2, 3, 4].map((n) => (
            <MiniActionBtn
              key={n}
              palette={palette}
              active={pageNum === n}
              onClick={() => setPageNum(n)}
            >
              {n}
            </MiniActionBtn>
          ))}
          <MiniActionBtn
            palette={palette}
            onClick={() => setPageNum((p) => Math.min(4, p + 1))}
            ariaLabel="Next page"
          >
            Next →
          </MiniActionBtn>
        </nav>
      );

    case "avatar":
      return broken ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 56,
              height: 30,
              borderRadius: "50%",
              background: palette.subtleBg,
              border: `2px solid ${palette.errBorder}`,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            BG
          </div>
          <SpecimenCue tone="err" palette={palette}>
            Squashed oval · missing aspect-ratio: 1/1
          </SpecimenCue>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ display: "inline-flex", alignItems: "center" }}>
            {[
              { initials: "CL", bg: "#141414", fg: "#f2f2f0" },
              { initials: "CX", bg: "#b33d12", fg: "#f2f2f0" },
              { initials: "AG", bg: "#165e3b", fg: "#f2f2f0" },
            ].map((av, idx) => (
              <div
                key={av.initials}
                style={{
                  position: "relative",
                  width: 38,
                  height: 38,
                  aspectRatio: "1 / 1",
                  borderRadius: "50%",
                  background: av.bg,
                  color: av.fg,
                  border: `2px solid ${palette.altBg}`,
                  marginLeft: idx === 0 ? 0 : -10,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 11.5,
                  fontWeight: 700,
                }}
              >
                {av.initials}
                {idx === 2 ? (
                  <span
                    aria-label="Online"
                    style={{
                      position: "absolute",
                      right: -1,
                      bottom: -1,
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      background: "#2fa36b",
                      border: `2px solid ${palette.altBg}`,
                    }}
                  />
                ) : null}
              </div>
            ))}
          </div>
          <span style={{ fontSize: 12, color: palette.muted }}>
            1:1 circle · ring cutout · anchored status dot
          </span>
        </div>
      );

    case "dropzone":
      return broken ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <MiniActionBtn palette={palette} onClick={() => undefined}>
            Choose
          </MiniActionBtn>
          <SpecimenCue tone="err" palette={palette}>
            No drop region, no file formats, no drag-over feedback
          </SpecimenCue>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
          <div
            style={{
              padding: 18,
              borderRadius: 10,
              border: `1.5px dashed ${dragActive ? "var(--accent)" : palette.ruleStrong}`,
              background: dragActive ? palette.altBg : palette.cardBg,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 8,
              textAlign: "center",
              transition: "border-color 140ms ease, background 140ms ease",
            }}
          >
            <strong style={{ fontSize: 12.5 }}>
              {attachedFile
                ? `Attached: ${attachedFile}`
                : dragActive
                  ? "Release to inspect trace"
                  : "Drop vlint JSON report or browse files"}
            </strong>
            <span style={{ fontSize: 11.5, color: palette.muted }}>
              Accepts .json, .har · max 5 MB
            </span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
              <MiniActionBtn
                palette={palette}
                active={dragActive}
                onClick={() => setDragActive((v) => !v)}
              >
                {dragActive ? "Leave drag state" : "Simulate drag over"}
              </MiniActionBtn>
              <MiniActionBtn
                palette={palette}
                onClick={() => setAttachedFile((f) => (f ? null : "vlint-report-04.json"))}
              >
                {attachedFile ? "Clear file" : "Attach sample"}
              </MiniActionBtn>
            </div>
          </div>
        </div>
      );

    case "card":
      return broken ? (
        <div
          style={{
            padding: 8,
            borderRadius: 16,
            border: `2px solid ${palette.errBorder}`,
            background: palette.cardBg,
            maxWidth: 320,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <div style={{ fontSize: 12 }}>
            Card with zero hierarchy, mismatched radius, and 5 competing actions
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {["Edit", "Clone", "Export", "Share", "Delete"].map((a) => (
              <span
                key={a}
                style={{
                  padding: "3px 6px",
                  borderRadius: 16,
                  border: `1px solid ${palette.rule}`,
                  fontSize: 10.5,
                }}
              >
                {a}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div
          style={{
            padding: 16,
            borderRadius: 12,
            border: `1px solid ${palette.rule}`,
            background: palette.cardBg,
            maxWidth: 340,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", color: palette.muted }}>
              Subscription Pool
            </span>
            <StatusBadge tone="ok">healthy</StatusBadge>
          </div>
          <strong style={{ fontSize: 14 }}>Claude Pro · Seat 02</strong>
          <p style={{ margin: 0, fontSize: 12, color: palette.muted, lineHeight: 1.5 }}>
            Clear visual hierarchy, restrained metadata, and one primary footer action.
          </p>
          <div
            style={{
              marginTop: 4,
              paddingTop: 10,
              borderTop: `1px solid ${palette.rule}`,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span style={{ fontSize: 11, color: palette.muted, fontVariantNumeric: "tabular-nums" }}>
              84% quota left
            </span>
            <MiniActionBtn
              palette={palette}
              onClick={() => toast.push({ title: "Opened seat inspector", tone: "ok" })}
            >
              Inspect →
            </MiniActionBtn>
          </div>
        </div>
      );

    /* --- Layout, Geometry & Positioning --- */
    case "bento-grid":
      return broken ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, width: "100%" }}>
          <div
            style={{
              width: "46%",
              height: 54,
              padding: 8,
              border: `2px solid ${palette.errBorder}`,
              background: palette.cardBg,
              fontSize: 11.5,
            }}
          >
            4px gap
          </div>
          <div
            style={{
              width: "36%",
              height: 82,
              marginLeft: 18,
              padding: 8,
              border: `2px solid ${palette.errBorder}`,
              background: palette.cardBg,
              fontSize: 11.5,
            }}
          >
            22px gap · jagged height
          </div>
          <div
            style={{
              width: "55%",
              padding: 8,
              border: `2px solid ${palette.errBorder}`,
              background: palette.cardBg,
              fontSize: 11.5,
            }}
          >
            Orphan cell leaves ragged void
          </div>
        </div>
      ) : (
        <div className="vv-demo-bento">
          <div className="vv-demo-cell vv-demo-cell-wide">
            <strong>Primary feature cell (2 cols)</strong>
            <p style={{ margin: "6px 0 0", color: palette.muted }}>
              Explicit CSS Grid tracks collapse cleanly below 680px.
            </p>
          </div>
          <div className="vv-demo-cell">
            <strong>Overflow</strong>
            <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: "tabular-nums", marginTop: 4 }}>
              0.00px
            </div>
          </div>
          <div className="vv-demo-cell">
            <strong>Status</strong>
            <div style={{ marginTop: 6 }}>
              <StatusBadge tone="ok">pass</StatusBadge>
            </div>
          </div>
          <div className="vv-demo-cell vv-demo-cell-wide">
            <strong>Secondary span</strong>
            <p style={{ margin: "6px 0 0", color: palette.muted }}>
              Consistent 10px gutter rhythm prevents uneven-gutter findings.
            </p>
          </div>
        </div>
      );

    case "holy-grail":
      return (
        <div
          style={{
            display: "grid",
            gridTemplateRows: "auto 1fr auto",
            border: `1px solid ${broken ? palette.errBorder : palette.rule}`,
            borderRadius: 8,
            overflow: "hidden",
            background: palette.cardBg,
            minHeight: 196,
            fontSize: 11.5,
          }}
        >
          <div
            style={{
              padding: "7px 10px",
              background: palette.altBg,
              borderBottom: `1px solid ${palette.rule}`,
              fontWeight: 700,
            }}
          >
            Header
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: broken ? "130px minmax(0, 1fr) 120px" : "76px minmax(0, 1fr) 82px",
              minHeight: 120,
            }}
          >
            <div style={{ padding: 8, borderRight: `1px solid ${palette.rule}`, color: palette.muted }}>
              Nav rail
            </div>
            <div style={{ padding: 8, minWidth: 0 }}>
              <strong>Main</strong>
              <div style={{ color: broken ? palette.errInk : palette.muted, marginTop: 4 }}>
                {broken ? "Crushed!" : "minmax(0, 1fr) fluid body"}
              </div>
            </div>
            <div style={{ padding: 8, borderLeft: `1px solid ${palette.rule}`, color: palette.muted }}>
              Aside
            </div>
          </div>
          <div
            style={{
              padding: "6px 10px",
              background: palette.altBg,
              borderTop: `1px solid ${palette.rule}`,
              color: palette.muted,
            }}
          >
            Footer anchored to bottom track
          </div>
        </div>
      );

    case "masonry":
      return broken ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 10,
            width: "100%",
          }}
        >
          {[42, 108, 46, 52, 48, 56].map((h, i) => (
            <div
              key={i}
              style={{
                height: h,
                padding: 8,
                borderRadius: 6,
                border: `1px solid ${palette.errBorder}`,
                background: palette.cardBg,
                fontSize: 11,
              }}
            >
              Tile {i + 1}
            </div>
          ))}
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 10,
            alignItems: "start",
            width: "100%",
          }}
        >
          {[
            [52, 74],
            [92, 44],
            [64, 62],
          ].map((col, ci) => (
            <div key={ci} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {col.map((h, ri) => (
                <div
                  key={ri}
                  style={{
                    height: h,
                    padding: 8,
                    borderRadius: 7,
                    border: `1px solid ${palette.rule}`,
                    background: palette.cardBg,
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  C{ci + 1}·{ri + 1}
                </div>
              ))}
            </div>
          ))}
        </div>
      );

    case "subgrid":
      return (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 10,
            width: "100%",
          }}
        >
          {[
            { title: "Starter", desc: "Core CLI", cta: "Free" },
            { title: "Team Verification Pro", desc: "Full vlint visual lint + multi-viewport CI checks", cta: "Run" },
            { title: "Custom", desc: "Dedicated pool", cta: "Talk" },
          ].map((card) => (
            <div
              key={card.title}
              style={{
                display: broken ? "block" : "grid",
                gridTemplateRows: broken ? undefined : "40px 1fr auto",
                gap: 8,
                padding: 10,
                borderRadius: 8,
                border: `1px solid ${broken ? palette.errBorder : palette.rule}`,
                background: palette.cardBg,
                fontSize: 11.5,
              }}
            >
              <strong style={{ display: "block", marginBottom: broken ? 4 : 0 }}>{card.title}</strong>
              <p style={{ margin: broken ? "0 0 8px" : 0, color: palette.muted, fontSize: 11 }}>
                {card.desc}
              </p>
              <span
                style={{
                  display: "inline-block",
                  padding: "4px 8px",
                  borderRadius: 5,
                  background: palette.inverseBg,
                  color: palette.inverseInk,
                  fontWeight: 700,
                  fontSize: 11,
                  justifySelf: "start",
                }}
              >
                {card.cta}
              </span>
            </div>
          ))}
        </div>
      );

    case "container-query":
      return <ContainerQuerySpecimen {...props} />;
    case "sticky-fixed":
      return <StickyFixedSpecimen {...props} />;
    case "scroll-snap":
      return <ScrollSnapSpecimen {...props} />;
    case "baseline-grid":
      return <BaselineGridSpecimen {...props} />;

    case "negative-space":
      return broken ? (
        <div
          style={{
            padding: 4,
            border: `2px solid ${palette.errBorder}`,
            background: palette.cardBg,
            fontSize: 11,
            lineHeight: 1.2,
          }}
        >
          <strong>Cramped Card Without Breathing Room</strong>
          <div>Status:OK | Latency:18ms | Seat:02 | Mode:Auto | Findings:0</div>
          <div>Everything packed wall-to-wall destroys hierarchy and scannability.</div>
        </div>
      ) : (
        <div
          style={{
            padding: 24,
            borderRadius: 10,
            border: `1px solid ${palette.rule}`,
            background: palette.cardBg,
            display: "flex",
            flexDirection: "column",
            gap: 12,
            maxWidth: 420,
          }}
        >
          <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: palette.muted }}>
            Editorial Hierarchy
          </span>
          <strong style={{ fontSize: 16, lineHeight: 1.3 }}>
            Generous margins frame the focal point
          </strong>
          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.6, color: palette.muted }}>
            Deliberate negative space separates headline, metadata, and body copy without extra
            boxes or heavy borders.
          </p>
        </div>
      );

    case "flex-truncation":
    case "defect-spill":
      // EXACT vlint `spill` broken proof fixture (must preserve!)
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
          style={{
            maxWidth: 280,
            border: `1px solid ${palette.rule}`,
            background: palette.cardBg,
            borderRadius: 8,
            padding: 10,
          }}
        >
          <span className="vv-demo-truncate" style={{ fontSize: 12.5 }}>
            very-long-unbroken-session-identifier-that-truncates-cleanly
          </span>
          <StatusBadge tone="ok">ok</StatusBadge>
        </div>
      );

    case "aspect-ratio":
    case "defect-image":
      return broken ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
          <img
            src="/brand/vapor-mark-tile.svg"
            alt="Stretched square brand mark"
            width={240}
            height={64}
            style={{ objectFit: "fill", border: "2px solid var(--err)", borderRadius: 6 }}
          />
          <SpecimenCue tone="err" palette={palette}>
            240×64 object-fit: fill stretches 1:1 mark (3.75× distortion)
          </SpecimenCue>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <img
            src="/brand/vapor-mark-tile.svg"
            alt="Proportion-preserving Vapor mark"
            width={64}
            height={64}
            style={{
              aspectRatio: "1 / 1",
              objectFit: "contain",
              borderRadius: 8,
              border: `1px solid ${palette.rule}`,
            }}
          />
          <SpecimenCue tone="ok" palette={palette}>
            aspect-ratio: 1 / 1 · object-fit: contain (natural ratio)
          </SpecimenCue>
        </div>
      );

    case "stacking-context":
    case "defect-covered":
      // EXACT vlint `covered` broken proof fixture (must preserve!)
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
        <div style={{ isolation: "isolate", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => toast.push({ title: "Hit test reached button center", tone: "ok" })}
          >
            Reachable isolated action
          </button>
          <SpecimenCue tone="ok" palette={palette}>
            isolation: isolate · elementFromPoint hits button
          </SpecimenCue>
        </div>
      );

    /* --- Motion & Microinteractions --- */
    case "motion-easing":
    case "motion-spring":
    case "motion-stagger":
    case "motion-shared":
    case "motion-reduced":
      return <MotionSpecimen {...props} />;

    /* --- Surface, Typography & Color --- */
    case "optical-alignment":
      return <OpticalAlignmentSpecimen {...props} />;
    case "tabular-numerals":
      return <TabularNumeralsSpecimen {...props} />;
    case "radius-nesting":
      return <RadiusNestingSpecimen {...props} />;
    case "text-wrap":
      return <TextWrapSpecimen {...props} />;

    case "surface-tokens":
      return broken ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
          {[
            { name: "#f9f9f9", bg: "#f9f9f9", fg: "#9a9a9a" },
            { name: "#dcdcdc", bg: "#dcdcdc", fg: "#757575" },
            { name: "#ffffff", bg: "#ffffff", fg: "#aaaaaa" },
          ].map((swatch) => (
            <div
              key={swatch.name}
              style={{
                padding: 12,
                borderRadius: 7,
                background: swatch.bg,
                color: swatch.fg,
                border: `2px solid ${palette.errBorder}`,
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              {swatch.name}
              <div style={{ fontSize: 10, marginTop: 4 }}>Hardcoded hex</div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
          {[
            { name: "--light", bg: "var(--light)", fg: "var(--ink-dark)", rule: "var(--rule-on-light)" },
            { name: "--paper", bg: "var(--paper)", fg: "var(--ink-dark)", rule: "var(--rule-on-light)" },
            { name: "--black", bg: "var(--black)", fg: "var(--ink-light)", rule: "var(--rule-on-dark)" },
          ].map((swatch) => (
            <div
              key={swatch.name}
              style={{
                padding: 12,
                borderRadius: 8,
                background: swatch.bg,
                color: swatch.fg,
                border: `1px solid ${swatch.rule}`,
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              {swatch.name}
              <div style={{ fontSize: 10.5, opacity: 0.78, marginTop: 4 }}>Semantic pair</div>
            </div>
          ))}
        </div>
      );

    case "hairline-border":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
          <div
            style={{
              padding: 14,
              borderRadius: 10,
              border: broken ? `3px solid ${palette.ink}` : `1px solid ${palette.rule}`,
              background: palette.cardBg,
            }}
          >
            <strong style={{ display: "block", fontSize: 13 }}>
              {broken ? "Heavy 3px high-contrast frame" : "Quiet 1px semantic hairline"}
            </strong>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: palette.muted }}>
              {broken
                ? "Thick opaque borders fight with typography for visual weight."
                : "14% alpha hairline separates surfaces without visual noise."}
            </p>
          </div>
        </div>
      );

    case "elevation":
      return (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
          {[
            { label: "01 · Base", shadow: "none" },
            {
              label: "02 · Raised",
              shadow: broken
                ? "0 22px 48px rgba(0, 0, 0, 0.55)"
                : "0 4px 12px rgba(0, 0, 0, 0.08)",
            },
            {
              label: "03 · Overlay",
              shadow: broken
                ? "0 30px 64px rgba(0, 0, 0, 0.72)"
                : "0 14px 32px rgba(0, 0, 0, 0.16)",
            },
          ].map((step) => (
            <div
              key={step.label}
              style={{
                padding: 12,
                borderRadius: 9,
                border: `1px solid ${broken ? palette.errBorder : palette.rule}`,
                background: palette.cardBg,
                boxShadow: step.shadow,
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              {step.label}
            </div>
          ))}
        </div>
      );

    case "focus-ring":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button
              type="button"
              style={{
                minHeight: 36,
                padding: "6px 14px",
                borderRadius: 7,
                border: `1px solid ${palette.ruleStrong}`,
                background: palette.cardBg,
                color: palette.ink,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
                outline: broken ? "none" : "2px solid var(--accent)",
                outlineOffset: broken ? 0 : 2,
              }}
            >
              {broken ? "outline: none (invisible focus)" : "Focused action (:focus-visible)"}
            </button>
          </div>
          <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
            {broken
              ? "Keyboard users cannot locate focus when outline is suppressed"
              : "2px solid var(--accent) · outline-offset: 2px"}
          </SpecimenCue>
        </div>
      );

    case "contrast-surface":
    case "defect-contrast":
      // EXACT vlint `contrast` broken proof fixture (must preserve!)
      return broken ? (
        <div style={{ padding: 14, borderRadius: 8, background: "#ededeb", color: "#c9c9c5" }}>
          Low-contrast caption fails WCAG AA 4.5:1 painted pixel ratio
        </div>
      ) : (
        <div
          style={{
            padding: 14,
            borderRadius: 8,
            background: palette.cardBg,
            color: palette.ink,
            border: `1px solid ${palette.rule}`,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <span style={{ fontSize: 13 }}>
            Semantic ink token maintains WCAG AAA contrast above 15:1.
          </span>
          <SpecimenCue tone="ok" palette={palette}>
            15.2:1 · AAA
          </SpecimenCue>
        </div>
      );

    /* --- Interaction, Affordance & Accessibility --- */
    case "affordance":
      return broken ? (
        <div
          style={{
            padding: 12,
            borderRadius: 8,
            border: `2px solid ${palette.errBorder}`,
            background: palette.cardBg,
            fontSize: 12.5,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <span>Rotate session · Export log · Clear cache</span>
          <span style={{ fontSize: 11, color: palette.errInk }}>
            Mystery-meat plain text makes it impossible to tell what is clickable
          </span>
        </div>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => toast.push({ title: "Primary action fired", tone: "ok" })}
          >
            <NerdGlyph name="sync" size="sm" />
            <span>Rotate session</span>
          </button>
          <MiniActionBtn
            palette={palette}
            onClick={() => toast.push({ title: "Secondary action fired", tone: "ok" })}
          >
            Export log
          </MiniActionBtn>
          <button
            type="button"
            disabled
            style={{
              minHeight: 32,
              padding: "4px 10px",
              borderRadius: 6,
              border: `1px dashed ${palette.rule}`,
              background: "transparent",
              color: palette.muted,
              fontSize: 11.5,
              opacity: 0.65,
              cursor: "not-allowed",
            }}
          >
            Clear cache (disabled)
          </button>
        </div>
      );

    case "touch-target":
    case "defect-small-target":
      // EXACT vlint `small-target` broken proof fixture (must preserve!)
      return broken ? (
        <div style={{ display: "flex", gap: 2 }}>
          <button type="button" style={{ width: 16, height: 16, padding: 0, fontSize: 10 }}>
            A
          </button>
          <button type="button" style={{ width: 16, height: 16, padding: 0, fontSize: 10 }}>
            B
          </button>
        </div>
      ) : (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <button type="button" className="btn" style={{ minWidth: 44, minHeight: 44 }}>
            Approve
          </button>
          <button type="button" className="btn" style={{ minWidth: 44, minHeight: 44 }}>
            Dismiss
          </button>
          <SpecimenCue tone="ok" palette={palette}>
            44×44px minimum hit area · 10px separation
          </SpecimenCue>
        </div>
      );

    case "keyboard-roving":
      return <KeyboardRovingSpecimen {...props} />;

    case "destructive-guard":
      return broken ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => toast.push({ title: "Deleted immediately with zero confirmation!", tone: "warn" })}
          >
            Delete all sessions
          </button>
          <SpecimenCue tone="err" palette={palette}>
            Unguarded 1-click destructive action
          </SpecimenCue>
        </div>
      ) : (
        <div className="vv-demo-row" style={{ flexWrap: "wrap" }}>
          <MiniActionBtn palette={palette} onClick={() => setConfirmArm((v) => !v)}>
            {confirmArm ? "Cancel revoke" : "Revoke host token"}
          </MiniActionBtn>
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
          ) : (
            <span style={{ fontSize: 11.5, color: palette.muted }}>
              Requires explicit 2nd confirmation step
            </span>
          )}
        </div>
      );

    /* --- Visual Defects & Exact vlint Proof Fixtures --- */
    case "defect-page-scroll":
      // EXACT vlint `page-scroll` broken proof fixture (must preserve!)
      return broken ? (
        <div
          style={{
            width: "160vw",
            padding: 12,
            border: "2px solid var(--err)",
            background: "var(--paper)",
            color: "#141414",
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
            border: `1px solid ${palette.rule}`,
            background: palette.cardBg,
            borderRadius: 8,
            fontSize: 13,
          }}
        >
          Contained block stays within viewport width (0px horizontal overflow).
        </div>
      );

    case "defect-cut-off":
      // EXACT vlint `cut-off` broken proof fixture (must preserve!)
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
            maxWidth: 260,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            border: `1px solid ${palette.rule}`,
            background: palette.cardBg,
            borderRadius: 8,
            padding: "8px 12px",
            fontSize: 12.5,
          }}
        >
          Intentional ellipsis truncation stays legible
        </div>
      );

    case "defect-overlap":
      // EXACT vlint `overlap` broken proof fixture (must preserve!)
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
        <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13.5 }}>
          <div>First line keeps explicit line-height separation</div>
          <div>Second line sits in normal flow with zero overlap</div>
        </div>
      );

    case "defect-no-name":
      // EXACT vlint `no-name` broken proof fixture (must preserve!)
      return broken ? (
        <button type="button" className="btn" style={{ minWidth: 44, minHeight: 44 }}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      ) : (
        <div className="vv-demo-row">
          <button
            type="button"
            className="btn"
            aria-label="Close panel"
            style={{ minWidth: 44, minHeight: 44 }}
          >
            <NerdGlyph name="close" />
          </button>
          <SpecimenCue tone="ok" palette={palette}>
            aria-label=&quot;Close panel&quot;
          </SpecimenCue>
        </div>
      );

    case "defect-off-center":
      return broken ? (
        <div
          style={{
            display: "inline-flex",
            alignItems: "flex-start",
            gap: 8,
            padding: "8px 12px",
            border: `2px solid ${palette.errBorder}`,
            borderRadius: 8,
            background: palette.cardBg,
          }}
        >
          <span style={{ marginTop: -8, fontSize: 16, color: palette.errInk }}>●</span>
          <span style={{ fontSize: 13 }}>Misaligned icon baseline (+8px vertical drift)</span>
        </div>
      ) : (
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 12px",
            border: `1px solid ${palette.rule}`,
            borderRadius: 8,
            background: palette.cardBg,
          }}
        >
          <NerdGlyph name="check" />
          <span style={{ fontSize: 13 }}>Centered icon and label (0px drift)</span>
        </div>
      );

    case "defect-uneven-gutter":
      return broken ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
          <div style={{ display: "flex", alignItems: "stretch", width: "100%" }}>
            <div
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 7,
                border: `1px solid ${palette.errBorder}`,
                background: palette.cardBg,
                fontSize: 12,
              }}
            >
              Card A
            </div>
            <div
              style={{
                width: 4,
                background: palette.errBg,
                flexShrink: 0,
              }}
            />
            <div
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 7,
                border: `1px solid ${palette.errBorder}`,
                background: palette.cardBg,
                fontSize: 12,
              }}
            >
              Card B
            </div>
            <div
              style={{
                width: 28,
                background: palette.errBg,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 9.5,
                color: palette.errInk,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              28
            </div>
            <div
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 7,
                border: `1px solid ${palette.errBorder}`,
                background: palette.cardBg,
                fontSize: 12,
              }}
            >
              Card C
            </div>
          </div>
          <SpecimenCue tone="err" palette={palette}>
            Asymmetric gutters: 4px vs 28px (uneven-gutter)
          </SpecimenCue>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
            {["Card A", "Card B", "Card C"].map((c) => (
              <div
                key={c}
                style={{
                  padding: 12,
                  borderRadius: 7,
                  border: `1px solid ${palette.rule}`,
                  background: palette.cardBg,
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {c}
              </div>
            ))}
          </div>
          <SpecimenCue tone="ok" palette={palette}>
            Symmetric 12px / 12px CSS Grid gap
          </SpecimenCue>
        </div>
      );

    case "defect-edge-sliver":
      return broken ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
          <div
            style={{
              maxWidth: 310,
              overflow: "hidden",
              border: `2px solid ${palette.errBorder}`,
              borderRadius: 8,
              padding: 10,
              background: palette.altBg,
              display: "flex",
              gap: 10,
            }}
          >
            <div
              style={{
                flex: "0 0 130px",
                padding: 10,
                borderRadius: 6,
                background: palette.cardBg,
                border: `1px solid ${palette.rule}`,
                fontSize: 12,
              }}
            >
              Card 01
            </div>
            <div
              style={{
                flex: "0 0 130px",
                padding: 10,
                borderRadius: 6,
                background: palette.cardBg,
                border: `1px solid ${palette.rule}`,
                fontSize: 12,
              }}
            >
              Card 02
            </div>
            <div
              style={{
                flex: "0 0 130px",
                padding: 10,
                borderRadius: 6,
                background: palette.errBg,
                border: `1px solid ${palette.errBorder}`,
                fontSize: 12,
              }}
            >
              14px sliver
            </div>
          </div>
          <SpecimenCue tone="err" palette={palette}>
            Card 03 sliced into a 14px edge sliver
          </SpecimenCue>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 10,
            maxWidth: 310,
            width: "100%",
          }}
        >
          {["Card 01", "Card 02"].map((c) => (
            <div
              key={c}
              style={{
                padding: 12,
                borderRadius: 8,
                background: palette.cardBg,
                border: `1px solid ${palette.rule}`,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              {c} · full fit
            </div>
          ))}
        </div>
      );

    case "defect-cls":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <MiniActionBtn
              palette={palette}
              active={clsInjected}
              onClick={() => setClsInjected((v) => !v)}
            >
              {clsInjected ? "Reset async banner" : "Simulate late banner load"}
            </MiniActionBtn>
            <SpecimenCue tone={broken ? "err" : "ok"} palette={palette}>
              {broken
                ? clsInjected
                  ? "Button jumped +52px downward (CLS: 0.24)"
                  : "Unreserved async slot above button"
                : "Reserved 44px slot (CLS: 0.000)"}
            </SpecimenCue>
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: 8,
              border: `1px solid ${broken ? palette.errBorder : palette.rule}`,
              background: palette.cardBg,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            {broken ? (
              clsInjected ? (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 6,
                    background: palette.errBg,
                    color: palette.errInk,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  Late-injected announcement shifted everything below!
                </div>
              ) : null
            ) : (
              <div
                style={{
                  minHeight: 40,
                  padding: "8px 12px",
                  borderRadius: 6,
                  background: palette.altBg,
                  fontSize: 12,
                  display: "flex",
                  alignItems: "center",
                }}
              >
                {clsInjected ? "Announcement loaded inside reserved 40px slot" : "Reserved banner slot"}
              </div>
            )}
            <MiniActionBtn
              palette={palette}
              active
              onClick={() => toast.push({ title: "Primary CTA clicked", tone: "ok" })}
              style={{ alignSelf: "flex-start" }}
            >
              Confirm deploy
            </MiniActionBtn>
          </div>
        </div>
      );

    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

/* ============================================================================
   7. Main VocabSpecimenLab Workbench
   ============================================================================ */

export function VocabSpecimenLab({
  term,
  initialBroken = false,
  compact = false,
}: VocabSpecimenLabProps) {
  const [broken, setBroken] = useState(initialBroken);
  const [viewport, setViewport] = useState<ViewportMode>("full");
  const [surface, setSurface] = useState<SurfaceMode>("paper");
  const [showAnatomy, setShowAnatomy] = useState(false);

  useEffect(() => {
    setBroken(initialBroken);
  }, [term.slug, initialBroken]);

  const primaryRa = term.raRules[0];
  const hasAnatomy = term.anatomy.length > 0;

  return (
    <div className="vv-workbench" data-specimen-state={broken ? "broken" : "fixed"}>
      {!compact ? (
        <div className="vv-workbench-bar t-paper">
          <div className="vv-workbench-group">
            <span className="vv-workbench-label">State</span>
            <SegmentedControl
              size="sm"
              ariaLabel="Specimen state"
              value={broken ? "broken" : "fixed"}
              onChange={(v) => setBroken(v === "broken")}
              options={[
                { value: "fixed", label: "Fixed" },
                { value: "broken", label: "Broken" },
              ]}
            />
          </div>

          <div className="vv-workbench-group">
            <span className="vv-workbench-label">Viewport</span>
            <SegmentedControl
              size="sm"
              ariaLabel="Viewport width"
              value={viewport}
              onChange={(v) => setViewport(v as ViewportMode)}
              options={[
                { value: "full", label: "Desktop" },
                { value: "tablet", label: "640px" },
                { value: "phone", label: "360px" },
              ]}
            />
          </div>

          <div className="vv-workbench-group">
            <span className="vv-workbench-label">Surface</span>
            <SegmentedControl
              size="sm"
              ariaLabel="Surface theme"
              value={surface}
              onChange={(v) => setSurface(v as SurfaceMode)}
              options={[
                { value: "paper", label: "Paper" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </div>

          {hasAnatomy ? (
            <button
              type="button"
              aria-pressed={showAnatomy}
              onClick={() => setShowAnatomy((v) => !v)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                minHeight: 34,
                padding: "4px 11px",
                borderRadius: 8,
                border: `1px solid ${showAnatomy ? "#141414" : "rgba(20, 20, 20, 0.2)"}`,
                background: showAnatomy ? "#141414" : "#ededeb",
                color: showAnatomy ? "#f2f2f0" : "#141414",
                fontSize: 11.5,
                fontWeight: 700,
                letterSpacing: "0.03em",
                cursor: "pointer",
              }}
            >
              <span>Anatomy</span>
              <span style={{ opacity: 0.72, fontVariantNumeric: "tabular-nums" }}>
                {term.anatomy.length}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="vv-stage-wrap" data-surface={surface}>
        <div
          className={`vv-stage ${surface === "dark" ? "t-dark" : "t-paper"}`}
          data-surface={surface}
          data-viewport={viewport}
        >
          <SpecimenContent term={term} broken={broken} surface={surface} compact={compact} />
        </div>

        {!compact && showAnatomy && hasAnatomy ? (
          <div className="vv-anatomy-strip" aria-label="Component anatomy">
            {term.anatomy.map((part, idx) => (
              <span key={part.id} className="vv-anatomy-chip" title={part.role}>
                <span
                  style={{
                    color: surface === "dark" ? "#ff8a5c" : "var(--accent)",
                    fontWeight: 700,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <span>{part.label}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {!compact && primaryRa ? (
        <div className="vv-ra-diagnostic">
          <div className="vv-ra-diagnostic-head">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: broken ? "#ff8a7e" : "#5ce09e",
                  flexShrink: 0,
                }}
              />
              <span>vlint check ·</span>
              <code
                style={{
                  color: "#f2f2f0",
                  background: "rgba(242, 242, 240, 0.14)",
                  padding: "1px 6px",
                  borderRadius: 4,
                  fontSize: 11.5,
                }}
              >
                {primaryRa.finding}
              </code>
              <span style={{ color: "#d4d4cf", fontWeight: 400 }}>({primaryRa.status})</span>
            </span>
            <span className={broken ? "vv-ra-status-fail" : "vv-ra-status-pass"}>
              {broken ? "FAIL (1 finding)" : "PASS (0 findings)"}
            </span>
          </div>
          <div style={{ color: "#e6e6e2" }}>
            {broken
              ? primaryRa.expectedSignal
              : `No ${primaryRa.finding} findings on fixed @vaportown/ui specimen.`}
          </div>
        </div>
      ) : null}
    </div>
  );
}
