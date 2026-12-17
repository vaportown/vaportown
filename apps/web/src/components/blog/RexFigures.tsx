// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../HarnessText";
import { useState } from "react";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";

const DECISIONS = [
  {
    label: "Find the pane",
    title: "Rex",
    view: "A running terminal in a window on the host",
    next: "Reconnect to the server and check that the process is alive. A pane can outlast the client used to open it.",
    source: "https://www.superlogical.com/rex/docs/installation",
  },
  {
    label: "Choose a model",
    title: "OpenCode",
    view: "An agent session with a selected model and provider",
    next: "Inspect which model will receive the next message. Different providers can offer the same model.",
    source: "https://opencode.ai/docs/providers/",
  },
  {
    label: "Review a diff",
    title: "T3 Code",
    view: "A thread and its Git worktree",
    next: "Review the changes before asking a different agent to take the next turn in the thread.",
    source: "https://github.com/pingdotgg/t3code",
  },
  {
    label: "Delegate work",
    title: "Paseo",
    view: "Several running agents on a machine with a daemon",
    next: "Give a second agent its own worktree and ask it to investigate the failing test.",
    source: "https://github.com/getpaseo/paseo",
  },
  {
    label: "Handle a limit",
    title: "Vapor",
    view: "The running session and eligible subscriptions on its host",
    next: "Check the remaining quota. A Codex reset may be available. Otherwise Vapor can prepare a new session on another subscription.",
    source: "/docs/in-place-rotation",
  },
] as const;

export function RexEcosystemMapFigure() {
  const [decision, setDecision] = useState<(typeof DECISIONS)[number]>(DECISIONS[0]);
  return (
    <figure className="vb-figure" id="fig-ecosystem-map">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <p className="vb-fig-kicker" data-type="ui">Figure 1 · One code review</p>
          <h3 className="vb-fig-title">Which decision comes next?</h3>
          <p className="vb-fig-sub">Pick a step to see one tool and the information you would look for there.</p>
        </div>
      </div>
      <div className="vb-controls" role="group" aria-label="Decisions in a code review">
        {DECISIONS.map((item) => (
          <button key={item.title} type="button" className="vb-chip"
            aria-pressed={item === decision} onClick={() => setDecision(item)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="vb-detail-card" aria-live="polite" aria-atomic="true">
        <h4><a href={decision.source}>{decision.title}</a></h4>
        <dl className="vb-kv-grid">
          <div><dt>What to inspect</dt><dd data-type="reading">{decision.view}</dd></div>
          <div><dt>Next step</dt><dd data-type="reading">{harnessText(decision.next)}</dd></div>
        </dl>
      </div>
      <figcaption className="vb-fig-cap">
        Several tools can answer more than one question. See <a href="/blog/above-the-harness">Above the harness</a> for the overlap.
      </figcaption>
    </figure>
  );
}


type StackFocus = "rex" | "all" | "auth" | "posix";

const STACK_MODES: readonly {
  readonly id: StackFocus;
  readonly label: string;
  readonly summary: string;
}[] = [
  {
    id: "all",
    label: "All paths",
    summary:
      "The CLI runs the coding client in a pseudoterminal. The daemon manages subscriptions and can dispatch a session to Rex.",
  },
  {
    id: "rex",
    label: "Managed pane",
    summary:
      "The daemon asks Rex to create or focus a pane on the host. Each window can hold four dispatched sessions.",
  },
  {
    id: "posix",
    label: "Your terminal",
    summary:
      "Launch from a shell in a terminal or over SSH. The wrapper can read the coding client’s status and handle a quota limit without Rex.",
  },
  {
    id: "auth",
    label: "Provider connection",
    summary:
      "The coding client talks directly to its model provider. Vapor chooses the subscription on the host.",
  },
];

export function RexHourglassStackFigure() {
  const [focus, setFocus] = useState<StackFocus>("all");

  const activeSummary =
    STACK_MODES.find((m) => m.id === focus)?.summary ?? STACK_MODES[0]!.summary;

  const dim = (group: Exclude<StackFocus, "all">) =>
    focus === "all" || focus === group ? 1 : 0.56;

  return (
    <figure className="vb-figure" id="fig-hourglass-stack">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <p className="vb-fig-kicker" data-type="ui">
            Figure 2 · Process boundaries
          </p>
          <h3 className="vb-fig-title">
            Where the terminal, agent, and daemon meet
          </h3>
          <p className="vb-fig-sub">
            Highlight how the coding client connects to its provider, then
            compare a managed pane with a session in your terminal.
          </p>
        </div>
      </div>

      <div
        className="vb-controls"
        role="group"
        aria-label="Highlight connections on the host"
      >
        {STACK_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            className="vb-chip"
            aria-pressed={focus === mode.id}
            onClick={() => setFocus(mode.id)}
          >
            {mode.label}
          </button>
        ))}
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <svg
            viewBox="0 0 820 496"
            width="100%"
            role="img"
            aria-label="Architectural diagram showing Vapor client views, vapord, PtySessionRunner, unmodified vendor CLIs, POSIX terminals, Superlogical Rex, and direct HTTPS OAuth paths"
            style={{ display: "block", minWidth: "660px" }}
          >
            <rect
              x="0"
              y="0"
              width="820"
              height="496"
              rx="6"
              fill="var(--vb-surface-elevated)"
              stroke="var(--vb-hairline)"
              strokeWidth="1"
            />

            {/* Band 1: Optional Client Views */}
            <g opacity={focus === "auth" ? 0.56 : 1}>
              <text
                x="24"
                y="26"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10"
                fontWeight="700"
                fill="var(--vb-muted)"
              >
                Optional client views
              </text>

              <rect
                x="24"
                y="36"
                width="174"
                height="50"
                rx="4"
                fill="var(--vb-surface-elevated)"
                stroke="var(--vb-border-strong)"
              />
              <text
                x="35"
                y="57"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="11.2"
                fontWeight="700"
                fill="var(--vb-ink)"
              >
                Vapor.app (macOS)
              </text>
              <text
                x="35"
                y="74"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.4"
                fill="var(--vb-muted)"
              >
                Quota HUD · click-to-focus
              </text>

              <rect
                x="208"
                y="36"
                width="176"
                height="50"
                rx="4"
                fill="var(--vb-surface-elevated)"
                stroke="var(--vb-border-strong)"
              />
              <text
                x="219"
                y="57"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="11.2"
                fontWeight="700"
                fill="var(--vb-ink)"
              >
                vapor TUI
              </text>
              <text
                x="219"
                y="74"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.4"
                fill="var(--vb-muted)"
              >
                Fleet monitor · pool table
              </text>

              <rect
                x="394"
                y="36"
                width="202"
                height="50"
                rx="4"
                fill="var(--vb-surface-elevated)"
                stroke="var(--vb-border-strong)"
              />
              <text
                x="405"
                y="57"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="11.2"
                fontWeight="700"
                fill="var(--vb-ink)"
              >
                vapor CLI
              </text>
              <text
                x="405"
                y="74"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="var(--vb-muted)"
              >
                dispatch · claude · codex · agy
              </text>

              <line
                x1="111"
                y1="86"
                x2="180"
                y2="114"
                stroke="var(--vb-muted)"
                strokeWidth="1.2"
              />
              <line
                x1="291"
                y1="86"
                x2="291"
                y2="114"
                stroke="var(--vb-muted)"
                strokeWidth="1.2"
              />
              <line
                x1="490"
                y1="86"
                x2="412"
                y2="114"
                stroke="var(--vb-muted)"
                strokeWidth="1.2"
              />
            </g>

            {/* Band 2: Loopback Control Plane + Offline Fallback */}
            <g opacity={focus === "auth" ? 0.56 : 1}>
              <rect
                x="64"
                y="114"
                width="396"
                height="68"
                rx="5"
                fill="var(--vb-tint-slate)"
                stroke="var(--vb-slate-ink)"
                strokeWidth="1.5"
              />
              <text
                x="78"
                y="135"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="11.5"
                fontWeight="700"
                fill="var(--vb-slate-ink)"
              >
                vapord · Loopback daemon (127.0.0.1)
              </text>
              <text
                x="78"
                y="153"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.6"
                fill="var(--vb-ink)"
              >
                Quota readings, routing, and session status
              </text>
              <text
                x="78"
                y="169"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.4"
                fill="var(--vb-muted)"
              >
                routing.toml + $VAPOR_HOME/plugins/*/plugin.toml (1.5s cap)
              </text>
            </g>

            {/* Offline fallback box */}
            <g opacity={dim("posix")}>
              <rect
                x="472"
                y="114"
                width="124"
                height="68"
                rx="5"
                fill="var(--vb-tint-neutral)"
                stroke="var(--vb-muted)"
                strokeDasharray="4 3"
              />
              <text
                x="482"
                y="135"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.2"
                fontWeight="700"
                fill="var(--vb-ink)"
              >
                LocalPoolStore
              </text>
              <text
                x="482"
                y="152"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.2"
                fill="var(--vb-muted)"
              >
                Local state
              </text>
              <text
                x="482"
                y="167"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.2"
                fill="var(--vb-muted)"
              >
                atomic snapshot
              </text>
              <line
                x1="534"
                y1="182"
                x2="446"
                y2="212"
                stroke="var(--vb-muted)"
                strokeWidth="1.2"
                strokeDasharray="4 3"
              />
            </g>

            {/* Connector vapord -> narrow waist */}
            <line
              x1="262"
              y1="182"
              x2="262"
              y2="212"
              stroke="var(--vb-slate-ink)"
              strokeWidth="1.6"
              opacity={focus === "auth" ? 0.56 : 1}
            />
            <text
              x="270"
              y="201"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="9.4"
              fill="var(--vb-slate-ink)"
              opacity={focus === "auth" ? 0.56 : 1}
            >
              LeaseToken + /v1/sessions/adopt
            </text>

            {/* Band 3: The Narrow Waist (PtySessionRunner) */}
            <g opacity={focus === "auth" ? 0.65 : 1}>
              <rect
                x="92"
                y="212"
                width="416"
                height="82"
                rx="6"
                fill="var(--vb-tint-rust)"
                stroke="var(--vb-rust-ink)"
                strokeWidth="2"
              />
              <text
                x="108"
                y="234"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="12"
                fontWeight="700"
                fill="var(--vb-rust-ink)"
              >
                Terminal session · PtySessionRunner + vapor-vt
              </text>
              <text
                x="108"
                y="253"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.6"
                fill="var(--vb-ink)"
              >
                Read complete frames and track the terminal size
              </text>
              <text
                x="108"
                y="269"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.6"
                fill="var(--vb-ink)"
              >
                Route input to the active process
              </text>
              <text
                x="108"
                y="285"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.6"
                fill="var(--vb-muted)"
              >
                Check the original before switching to the replacement
              </text>
            </g>

            {/* Band 4: Unmodified Vendor CLIs */}
            <line
              x1="300"
              y1="294"
              x2="300"
              y2="324"
              stroke="var(--vb-rust-ink)"
              strokeWidth="1.6"
            />
            <g>
              <rect
                x="48"
                y="324"
                width="500"
                height="58"
                rx="5"
                fill="var(--vb-tint-teal)"
                stroke="var(--vb-teal-ink)"
                strokeWidth="1.5"
              />
              <text
                x="64"
                y="345"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="11.2"
                fontWeight="700"
                fill="var(--vb-teal-ink)"
              >
                Coding client in a pseudoterminal
              </text>
              <text
                x="64"
                y="365"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.5"
                fill="var(--vb-ink)"
              >
                claude (CLAUDE_CONFIG_DIR) · codex (CODEX_HOME) · agy (Google)
              </text>
            </g>

            {/* Right Column: Direct OAuth & Model HTTPS Channel */}
            <g opacity={dim("auth")}>
              <rect
                x="612"
                y="36"
                width="188"
                height="346"
                rx="5"
                fill="var(--vb-surface-elevated)"
                stroke="var(--vb-teal-ink)"
                strokeWidth="1.6"
              />
              <text
                x="626"
                y="60"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.2"
                fontWeight="700"
                fill="var(--vb-teal-ink)"
              >
                Direct vendor HTTPS
              </text>
              <text
                x="626"
                y="80"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.4"
                fill="var(--vb-muted)"
              >
                From the CLI
              </text>

              <rect
                x="626"
                y="98"
                width="160"
                height="48"
                rx="4"
                fill="var(--vb-tint-teal)"
                stroke="var(--vb-teal-ink)"
              />
              <text
                x="636"
                y="119"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.2"
                fontWeight="700"
                fill="var(--vb-ink)"
              >
                Anthropic API
              </text>
              <text
                x="636"
                y="135"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="var(--vb-teal-ink)"
              >
                Native Claude OAuth
              </text>

              <rect
                x="626"
                y="162"
                width="160"
                height="48"
                rx="4"
                fill="var(--vb-tint-teal)"
                stroke="var(--vb-teal-ink)"
              />
              <text
                x="636"
                y="183"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.2"
                fontWeight="700"
                fill="var(--vb-ink)"
              >
                OpenAI / ChatGPT
              </text>
              <text
                x="636"
                y="199"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="var(--vb-teal-ink)"
              >
                Native Codex auth.json
              </text>

              <rect
                x="626"
                y="226"
                width="160"
                height="48"
                rx="4"
                fill="var(--vb-tint-teal)"
                stroke="var(--vb-teal-ink)"
              />
              <text
                x="636"
                y="247"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.2"
                fontWeight="700"
                fill="var(--vb-ink)"
              >
                Google / Gemini API
              </text>
              <text
                x="636"
                y="263"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="var(--vb-teal-ink)"
              >
                Native agy keychain
              </text>

              <text
                x="626"
                y="304"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.5"
                fontWeight="600"
                fill="var(--vb-rust-ink)"
              >
                Direct connection
              </text>
              <text
                x="626"
                y="322"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="var(--vb-muted)"
              >
                Separate sign-ins
              </text>
              <text
                x="626"
                y="338"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="var(--vb-muted)"
              >
                per profile
              </text>

              <line
                x1="548"
                y1="353"
                x2="612"
                y2="353"
                stroke="var(--vb-teal-ink)"
                strokeWidth="2"
              />
              <text
                x="580"
                y="345"
                textAnchor="middle"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.5"
                fontWeight="700"
                fill="var(--vb-teal-ink)"
              >
                TLS
              </text>
            </g>

            {/* Band 5: Terminal Seam (Left = POSIX PTY, Right = Rex) */}
            <g opacity={dim("posix")}>
              <line
                x1="186"
                y1="382"
                x2="168"
                y2="412"
                stroke="var(--vb-muted)"
                strokeWidth="1.5"
              />
              <rect
                x="24"
                y="412"
                width="292"
                height="68"
                rx="5"
                fill="var(--vb-tint-neutral)"
                stroke="var(--vb-muted)"
                strokeWidth="1.4"
              />
              <text
                x="36"
                y="433"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.6"
                fontWeight="700"
                fill="var(--vb-ink)"
              >
                Your terminal
              </text>
              <text
                x="36"
                y="450"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="var(--vb-muted)"
              >
                Ghostty · iTerm2 · Kitty · tmux · SSH
              </text>
              <text
                x="36"
                y="466"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="var(--vb-rust-ink)"
              >
                Reads status frames
              </text>
            </g>

            <g opacity={dim("rex")}>
              <line
                x1="424"
                y1="382"
                x2="458"
                y2="412"
                stroke="var(--vb-slate-ink)"
                strokeWidth="1.6"
              />
              {/* Direct layout/focus arrow from vapord to Rex */}
              <path
                d="M 460 132 L 602 132 L 602 412"
                fill="none"
                stroke="var(--vb-slate-ink)"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <text
                x="474"
                y="400"
                textAnchor="start"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.2"
                fontWeight="600"
                fill="var(--vb-slate-ink)"
              >
                trait RexClient (layout &amp; focus)
              </text>

              <rect
                x="330"
                y="412"
                width="470"
                height="68"
                rx="5"
                fill="var(--vb-tint-slate)"
                stroke="var(--vb-slate-ink)"
                strokeWidth="1.6"
              />
              <text
                x="344"
                y="433"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.6"
                fontWeight="700"
                fill="var(--vb-slate-ink)"
              >
                Superlogical Rex (libghostty + persistent Rex Server)
              </text>
              <text
                x="344"
                y="450"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="var(--vb-ink)"
              >
                Up to four panes per window
              </text>
              <text
                x="344"
                y="466"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="var(--vb-muted)"
              >
                Find the pane by its identifier
              </text>
            </g>
          </svg>
        </div>

        <div
          className="vb-detail-card"
          aria-live="polite"
          style={{ marginTop: "12px" }}
        >
          <p style={{ marginBottom: 0 }}>
            {activeSummary}
          </p>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        The wrapper runs on the same machine as the coding client. A separate
        device can display status while the host keeps the process running.
      </figcaption>
    </figure>
  );
}

interface SwapPhase {
  readonly endS: number;
  readonly title: string;
  readonly detail: string;
  readonly id: string;
  readonly windowLabel: string;
  readonly invariant: string;
  readonly chipLabel: string;
  readonly startS: number;
}

const SWAP_PHASES: readonly SwapPhase[] = [
  {
    id: "all",
    chipLabel: "Example sequence",
    windowLabel: "0.00s → 2.00s",
    startS: 0,
    endS: 2.0,
    title:
      "A Claude Code session reaches its limit",
    detail:
      "Process A stays visible while the host prepares process B. Choose a step to see where the host can abandon the switch.",
    invariant: "Only the active process receives input from the pane.",
  },
  {
    id: "detect",
    chipLabel: "1 · Limit & lease (0.00s)",
    windowLabel: "0.00s → 0.18s",
    startS: 0.0,
    endS: 0.18,
    title: "Check the quota message",
    detail: "The screen shows a limit. Vapor chooses a subscription it has not tried during this switch. A Codex session can also try a banked reset.",
    invariant: "A blocked status alone does not establish a quota limit.",
  },
  {
    id: "stage",
    chipLabel: "2 · Handoff & shadow PTY (0.18s)",
    windowLabel: "0.18s → 0.56s",
    startS: 0.18,
    endS: 0.56,
    title: "Prepare the handoff",
    detail: "Vapor saves recent context and records the position of the original transcript when available. It starts the second client in a separate pseudoterminal.",
    invariant: "The original stays attached.",
  },
  {
    id: "servo",
    chipLabel: "3 · New prompt (0.56s)",
    windowLabel: "0.56s → 1.46s",
    startS: 0.56,
    endS: 1.46,
    title: "Wait for the new prompt",
    detail: "Here the client asks about the working directory before showing its prompt. If it fails to reach a usable prompt, Vapor can try another subscription.",
    invariant: "An unfamiliar question needs a person.",
  },
  {
    id: "fence",
    chipLabel: "4 · Recheck (1.52s)",
    windowLabel: "1.52s → 1.65s",
    startS: 1.52,
    endS: 1.65,
    title: "Check for new work",
    detail: "The wrapper reads pending output from the original and checks for new transcript data. Further progress can cancel the handoff.",
    invariant: "The original must remain limited.",
  },
  {
    id: "commit",
    chipLabel: "5 · Switch (1.65s)",
    windowLabel: "1.65s → 2.00s",
    startS: 1.65,
    endS: 2.0,
    title: "Connect the replacement",
    detail: "Vapor stops the old process and redirects the pane to the prepared one. It attempts to submit the handoff when the prompt can accept it.",
    invariant: "If delivery is uncertain, inspect the pane before submitting again.",
  },
];

export function RexSwapTimelineFigure() {
  const [phaseId, setPhaseId] = useState<string>("all");

  const activePhase =
    SWAP_PHASES.find((p) => p.id === phaseId) ?? SWAP_PHASES[0]!;

  const timeLeft = 176;
  const timeRight = 804;
  const timeWidth = timeRight - timeLeft;
  const totalDurationS = 2.0;
  const tx = (t: number) => timeLeft + (t / totalDurationS) * timeWidth;

  const tracks = [
    {
      y: 70,
      title: "1. Rex pane b9",
      sub: "host_out + OSC 7501",
      segments: [
        {
          s: 0.0,
          e: 0.22,
          label: "5h cap",
          fill: "var(--vb-tint-rust)",
          stroke: "var(--vb-rust-ink)",
          ink: "var(--vb-rust-ink)",
        },
        {
          s: 0.22,
          e: 1.65,
          label: "Steady pane · OSC 7501 working (zero blank flash)",
          fill: "var(--vb-tint-neutral)",
          stroke: "var(--vb-muted)",
          ink: "var(--vb-ink)",
        },
        {
          s: 1.65,
          e: 2.0,
          label: "Banner + live B",
          fill: "var(--vb-tint-teal)",
          stroke: "var(--vb-teal-ink)",
          ink: "var(--vb-teal-ink)",
        },
      ],
    },
    {
      y: 142,
      title: "2. InputRouter",
      sub: "raw stdin + queue",
      segments: [
        {
          s: 0.0,
          e: 1.65,
          label: "Filters DA1/OSC chatter · buffers typed prompts",
          fill: "var(--vb-tint-slate)",
          stroke: "var(--vb-slate-ink)",
          ink: "var(--vb-slate-ink)",
        },
        {
          s: 1.65,
          e: 2.0,
          label: "Retarget + replay",
          fill: "var(--vb-tint-rust)",
          stroke: "var(--vb-rust-ink)",
          ink: "var(--vb-rust-ink)",
        },
      ],
    },
    {
      y: 214,
      title: "3. Child A",
      sub: "claude:personal",
      segments: [
        {
          s: 0.0,
          e: 0.24,
          label: "LimitWait",
          fill: "var(--vb-tint-rust)",
          stroke: "var(--vb-rust-ink)",
          ink: "var(--vb-rust-ink)",
        },
        {
          s: 0.24,
          e: 1.52,
          label: "Held on screen while replacement boots",
          fill: "var(--vb-tint-neutral)",
          stroke: "var(--vb-muted)",
          ink: "var(--vb-muted)",
        },
        {
          s: 1.52,
          e: 1.65,
          label: "Drain",
          fill: "var(--vb-tint-rust)",
          stroke: "var(--vb-rust-ink)",
          ink: "var(--vb-rust-ink)",
        },
      ],
    },
    {
      y: 286,
      title: "4. Shadow Child B",
      sub: "pending_pty (work)",
      segments: [
        {
          s: 0.22,
          e: 0.56,
          label: "Spawn @ TermSize",
          fill: "var(--vb-tint-slate)",
          stroke: "var(--vb-slate-ink)",
          ink: "var(--vb-slate-ink)",
        },
        {
          s: 0.56,
          e: 1.46,
          label: "Servo: \\x1b[B -> \\r (2 settled epochs)",
          fill: "var(--vb-tint-rust)",
          stroke: "var(--vb-rust-ink)",
          ink: "var(--vb-rust-ink)",
        },
        {
          s: 1.46,
          e: 1.65,
          label: "Admitted",
          fill: "var(--vb-tint-teal)",
          stroke: "var(--vb-teal-ink)",
          ink: "var(--vb-teal-ink)",
        },
        {
          s: 1.65,
          e: 2.0,
          label: "Active PTY",
          fill: "var(--vb-tint-teal)",
          stroke: "var(--vb-teal-ink)",
          ink: "var(--vb-teal-ink)",
        },
      ],
    },
    {
      y: 358,
      title: "5. vapord + disk",
      sub: "lease + watermark",
      segments: [
        {
          s: 0.04,
          e: 0.38,
          label: "RankKey + 0600",
          fill: "var(--vb-tint-slate)",
          stroke: "var(--vb-slate-ink)",
          ink: "var(--vb-slate-ink)",
        },
        {
          s: 1.52,
          e: 1.65,
          label: "Fence",
          fill: "var(--vb-tint-rust)",
          stroke: "var(--vb-rust-ink)",
          ink: "var(--vb-rust-ink)",
        },
        {
          s: 1.65,
          e: 2.0,
          label: "SwapEpoch+1",
          fill: "var(--vb-tint-teal)",
          stroke: "var(--vb-teal-ink)",
          ink: "var(--vb-teal-ink)",
        },
      ],
    },
  ] as const;

  const timeTicks = [0.0, 0.18, 0.56, 1.0, 1.46, 1.65, 2.0];

  return (
    <figure className="vb-figure" id="fig-swap-timeline">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <p className="vb-fig-kicker" data-type="ui">
            Figure 3 · Worked example
          </p>
          <h3 className="vb-fig-title">Two processes share a pane in turn</h3>
          <p className="vb-fig-sub">
            The times on this diagram are invented to show event order.
            Startup time depends on the client, its prompts, and the host.
          </p>
        </div>
      </div>

      <div
        className="vb-controls"
        role="group"
        aria-label="Inspect phases of the in-place PTY swap timeline"
      >
        {SWAP_PHASES.map((phase) => (
          <button
            key={phase.id}
            type="button"
            className="vb-chip"
            aria-pressed={phaseId === phase.id}
            onClick={() => setPhaseId(phase.id)}
          >
            {phase.chipLabel}
          </button>
        ))}
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <svg
            viewBox="0 0 832 436"
            width="100%"
            role="img"
            aria-label="Five-lane timeline from 0.00s to 2.00s showing Rex pane, InputRouter, Child A, Shadow Child B, and vapord during an in-place swap"
            style={{ display: "block", minWidth: "680px" }}
          >
            <rect
              x="0"
              y="0"
              width="832"
              height="436"
              rx="6"
              fill="var(--vb-surface-elevated)"
              stroke="var(--vb-hairline)"
              strokeWidth="1"
            />

            {/* Active phase highlight band */}
            {phaseId !== "all" && (
              <rect
                x={tx(activePhase.startS)}
                y="34"
                width={Math.max(8, tx(activePhase.endS) - tx(activePhase.startS))}
                height="368"
                fill="var(--vb-tint-rust)"
                stroke="var(--vb-rust-ink)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            )}

            {/* Top time scale */}
            <line
              x1={timeLeft}
              y1="38"
              x2={timeRight}
              y2="38"
              stroke="var(--vb-ink)"
              strokeWidth="1.2"
            />
            {timeTicks.map((tick) => {
              const x = tx(tick);
              return (
                <g key={tick}>
                  <line
                    x1={x}
                    y1="34"
                    x2={x}
                    y2="402"
                    stroke="var(--vb-hairline)"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y="25"
                    textAnchor="middle"
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize="9.6"
                    fontWeight={tick === 1.65 || tick === 0.0 ? "700" : "500"}
                    fill={tick === 1.65 ? "var(--vb-rust-ink)" : "var(--vb-muted)"}
                  >
                    {tick.toFixed(2)}s
                  </text>
                </g>
              );
            })}

            {/* Track lanes */}
            {tracks.map((track) => (
              <g key={track.title}>
                <text
                  x="16"
                  y={track.y + 15}
                  fontFamily={VAPOR_FONT_FAMILY}
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--vb-ink)"
                >
                  {track.title}
                </text>
                <text
                  x="16"
                  y={track.y + 31}
                  fontFamily={VAPOR_FONT_FAMILY}
                  fontSize="9.5"
                  fill="var(--vb-muted)"
                >
                  {track.sub}
                </text>

                <line
                  x1={timeLeft}
                  y1={track.y + 20}
                  x2={timeRight}
                  y2={track.y + 20}
                  stroke="var(--vb-border-strong)"
                  strokeWidth="1"
                />

                {track.segments.map((seg) => {
                  const sx = tx(seg.s);
                  const sw = Math.max(4, tx(seg.e) - sx);
                  const overlapsPhase =
                    phaseId === "all" ||
                    (seg.e > activePhase.startS + 0.001 &&
                      seg.s < activePhase.endS - 0.001);
                  return (
                    <g
                      key={`${track.title}-${seg.s}`}
                      opacity={overlapsPhase ? 1 : 0.56}
                    >
                      <rect
                        x={sx}
                        y={track.y + 4}
                        width={sw}
                        height="32"
                        rx="4"
                        fill={seg.fill}
                        stroke={seg.stroke}
                        strokeWidth="1.4"
                      />
                      <text
                        x={sx + sw / 2}
                        y={track.y + 24}
                        textAnchor="middle"
                        fontFamily={VAPOR_FONT_FAMILY}
                        fontSize="9.2"
                        fontWeight="600"
                        fill={seg.ink}
                      >
                        {seg.label}
                      </text>
                    </g>
                  );
                })}
              </g>
            ))}

            {/* Atomic SwapEpoch vertical fence */}
            <line
              x1={tx(1.65)}
              y1="34"
              x2={tx(1.65)}
              y2="404"
              stroke="var(--vb-rust-ink)"
              strokeWidth="1.8"
            />
            <text
              x={tx(1.65) - 6}
              y="421"
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="10"
              fontWeight="700"
              fill="var(--vb-rust-ink)"
            >
              Switch the active terminal →
            </text>
          </svg>
        </div>

        <div
          className="vb-detail-card"
          aria-live="polite"
          style={{ marginTop: "12px" }}
        >
          <div className="vb-receipt-head">
            <h4>{harnessText(activePhase.title)}</h4>
            <span className="vb-status-pill" data-tone="err">
              {activePhase.windowLabel}
            </span>
          </div>
          <p>{harnessText(activePhase.detail)}</p>
          <p style={{ marginBottom: 0 }}>
            <strong>Condition</strong> <code>{activePhase.invariant}</code>
          </p>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        The original stays attached while the replacement starts. If the
        original makes progress before the final check, the switch can be withdrawn.
      </figcaption>
    </figure>
  );
}
