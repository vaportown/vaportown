import { CodeBlock } from "../../components/CodeBlock";
import {
  RexEcosystemMapFigure,
  RexHourglassStackFigure,
  RexSwapTimelineFigure,
} from "../../components/blog/RexFigures";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
} from "../../components/blog/TuftePrimitives";
import type { BlogPostDocument } from "./types";

const OSC_WIRE_FRAME_CODE = `ESC ] 7501 ; state=<idle|working|blocked|done|error> : app=<name>
             [: id=<id>] [: kind=<permission|question|auth>] [: progress=<0-100>]
             [: title=<base64>] [: msg=<base64>] BEL`;

const REX_CLIENT_CODE = `pub trait RexClient: Send + Sync {
    fn list_sessions(&self) -> Result<Vec<RexSessionInfo>, String>;
    fn create_session(
        &self, label: &str, cwd: &str, window_label: &str,
        pane_label: &str, task_id: &str, provider: ProviderKind,
    ) -> Result<RexSpawnResult, String>;
    fn create_window(
        &self, session_id: &str, cwd: &str, window_label: &str,
        pane_label: &str, task_id: &str, provider: ProviderKind,
    ) -> Result<RexSpawnResult, String>;
    #[allow(clippy::too_many_arguments)]
    fn split_block(
        &self, session_id: &str, window_id: &str, anchor_block_id: &str,
        direction: SplitDirection, cwd: &str, pane_label: &str,
        task_id: &str, provider: ProviderKind,
    ) -> Result<RexSpawnResult, String>;
    fn focus_block(
        &self, rex_session: &str, rex_window: Option<&str>, rex_block: Option<&str>,
    ) -> Result<FocusTaskResponse, String>;
    fn block_process(
        &self, _session_id: &str, _block_id: &str,
    ) -> Result<Option<BlockProcess>, String> {
        Ok(None)
    }
    fn rename_block(&self, _session_id: &str, _block_id: &str, _label: &str) -> Result<(), String> {
        Ok(())
    }
    fn close_block(&self, _session_id: &str, _block_id: &str) -> Result<(), String> {
        Ok(())
    }
}

pub fn rex_binary_candidates(path_var: Option<&std::ffi::OsStr>) -> Vec<PathBuf> {
    let mut candidates: Vec<PathBuf> = path_var
        .map(|paths| env::split_paths(paths).map(|dir| dir.join("rex")).collect())
        .unwrap_or_default();
    candidates.push(PathBuf::from(MACOS_REX_APP_BINARY));
    candidates
}

fn pane_command(
    task_id: &str, provider: ProviderKind, vapor_bin: &str, daemon_url: Option<&str>,
) -> Vec<String> {
    let mut command = vec![
        "--".to_string(),
        "/usr/bin/env".to_string(),
        format!("VAPOR_TASK_ID={task_id}"),
    ];
    if let Some(url) = daemon_url.map(str::trim).filter(|u| !u.is_empty()) {
        command.push(format!("VAPOR_DAEMON_URL={url}"));
    }
    command.extend([
        vapor_bin.to_string(),
        provider_cli_subcommand(provider).to_string(),
        "--task".to_string(),
        task_id.to_string(),
    ]);
    command
}`;

const ROUTING_TOML_CODE = `max_panes_per_window = 4
default_provider = "claude"

[buckets]
ci = ["ci", "test", "build", "release", "lint"]
ui = ["ui", "swift", "popover", "css", "svg"]
auth = ["auth", "login", "account", "oauth", "reset"]

[[rules]]
project = "vaportown"
prompt_contains = ["auth", "oauth", "session"]
set_window = "auth"
set_provider = "codex"`;

const OSC_SPOOF_CODE = `pub const CAPABILITY_REPLY: &str =
    "\\x1b]7501;?:states=idle,working,done,blocked,error:kinds=permission,question,auth\\x07";

fn absorb(&mut self, chunk: &[u8], answer_query: bool) {
    self.last_output = Instant::now();
    self.modes.feed(chunk);
    self.screen.feed(chunk);
    for frame in self.screen.take_status_frames() {
        match frame {
            StatusFrame::Query => {
                if answer_query {
                    let _ = self.write_bytes(CAPABILITY_REPLY.as_bytes());
                }
            }
            StatusFrame::Report(report) => {
                self.native_status = true;
                self.reported = Some(Status::from_report(&report));
            }
            StatusFrame::Clear { .. } => {
                self.native_status = true;
                self.reported = Some(Status::idle());
            }
        }
    }
}`;

const TERMINAL_REPORT_CODE = `fn forward(&self, bytes: &[u8]) {
    if !is_terminal_report(bytes) {
        let elapsed = u64::try_from(self.started.elapsed().as_millis()).unwrap_or(u64::MAX);
        self.last_typed_ms.store(elapsed.max(1), Ordering::Relaxed);
    }
    let Ok(target) = self.target.lock().map(|t| Arc::clone(&t)) else {
        return;
    };
    if let Ok(mut writer) = target.lock() {
        let _ = writer.write_all(bytes);
        let _ = writer.flush();
    };
}`;

const VT_SETTLED_SERVO_CODE = `fn settled(screen: &VtScreen) -> bool {
    screen.frame_complete() && screen.drawn_since_resize()
}

pub fn classify_claude_code(screen: &VtScreen) -> ClaudeCodeState {
    if !settled(screen) {
        return ClaudeCodeState::Unknown;
    }
    claude_code_state(
        &screen.visible_lines(),
        Some(screen.cols()),
        Some(screen.cursor()),
    )
}

impl FolderQuestion {
    #[must_use]
    pub fn next_step(&self) -> FolderStep {
        match self.selected.cmp(&self.accept) {
            std::cmp::Ordering::Equal => FolderStep::Confirm,
            std::cmp::Ordering::Less => FolderStep::MoveDown,
            std::cmp::Ordering::Greater => FolderStep::MoveUp,
        }
    }
}`;

const CLAUDE_PROBE_FLAGS_CODE = `pub const CLAUDE_USAGE_FLAGS: [&str; 15] = [
    "--setting-sources", "",
    "--safe-mode",
    "--restricted",
    "--tools", "",
    "--disallowedTools", "mcp__*",
    "--strict-mcp-config",
    "--mcp-config", r#"{"mcpServers":{}}"#,
    "--settings", r#"{"disableAllHooks":true}"#,
    "--prompt-suggestions", "false",
];

pub const CLAUDE_USAGE_ARGS: [&str; 7] = [
    "--no-session-persistence",
    "--output-format", "json",
    "--max-turns", "0",
    "-p", "/usage",
];`;

const SWAP_COMMIT_CODE = `RotationEffect::CheckOriginalBeforeStop => {
    while let Ok(PtyEvent::Output(chunk)) = active.rx.try_recv() {
        let _ = host_out.write_all(&chunk);
        let _ = host_out.flush();
        active.absorb(&chunk, false);
    }
    let still_limited =
        is_limit_state(classify(to_vt_provider(active.provider), &active.screen)).is_some();
    let transcript_advanced = rotation
        .watermark()
        .map(|wm| !stage::watermark_unchanged(wm).unwrap_or(true))
        .unwrap_or(false);

    let (next, _) = rotation.step(RotationInput::OriginalCheckResult {
        now_secs: now_secs(),
        still_limited,
        transcript_advanced,
        quota_renewed: false,
    });
    queue.extend(next);
}

RotationEffect::CommitInPlaceSwap { deliver_prompts, .. } => {
    active.kill_and_reap();
    let replacement = pending_pty
        .take()
        .ok_or_else(|| "missing replacement PTY during commit".to_string())?;
    *active = replacement;
    router.retarget(Arc::clone(&active.writer));
    let banner_line = format!("\\r\\n── Continued on {} ──\\r\\n", active.account.label);
    host_out.write_all(banner_line.as_bytes()).and_then(|()| host_out.flush())?;
    // ... emit swap notice and drain deliver_prompts into Child B
}`;

const RECEIPT_COMMANDS = `vapor pool status
vapor rex status
vapor dispatch "@vaportown tighten the PTY resize_epoch property tests"
vapor claude`;

export const REX_VAPOR_MARKDOWN_BODY = `Thursday evening is where single-account coding agent setups break. Your primary Claude Max login hits 96% weekly usage while three active tasks compete for the last 4%. Meanwhile, a second paid Claude Team seat and an untouched five-hour Codex Pro window sit idle in separate configuration folders on the same machine.

Hitting 100% stops your active pane mid-edit. Each vendor CLI binds one login per terminal process. You have to kill the stalled agent, switch folders or environment variables, start a fresh session, and re-explain twenty turns of repository context by hand.

Both common workarounds trade one problem for another. Third-party HTTP proxies either replace flat-rate $20 to $200 monthly plans with per-token bills or expose extracted OAuth tokens to account bans. Wrapping the terminal in a naive output-grep script misfires whenever an agent quotes a rate-limit error from a log file. Worse, a crashed wrapper leaves your terminal stuck in unbuffered input mode.

Running \`vapor\` in front of Claude Code, Codex, or Antigravity (\`vapor claude\`, for example) inside **Superlogical Rex** or any Mac or Linux terminal keeps your unmodified vendor CLIs and native logins intact. When an account hits a quota ceiling, Vapor boots your healthiest backup login off-screen and answers its startup folder prompt automatically. It swaps the new session into the same pane in 1.65 seconds with a 20-turn handoff file.

> **Note (Superlogical Rex):** Rex is a programmable terminal app and persistent session server built on libghostty for macOS, Linux, and iOS. Vapor tiles dispatched tasks into 2x2 Rex panes when present, and runs identically inside Ghostty, iTerm2, Kitty, tmux, and SSH.

> **Why this matters if you ship with AI:** Keep your flat-rate CLI plans, editor, and terminal without single-account quota stalls.
> - Pool Claude Code, Codex, and Antigravity logins locally with zero HTTP proxy or token extraction.
> - Swap stalled sessions in the same pane in 1.65s, carrying 20 turns and buffered keystrokes.
> - Tile 2x2 task splits in Superlogical Rex, or run inside Ghostty, iTerm2, Kitty, tmux, and SSH.

## Why waiting badges stopped being a product moat

Across 2026, more than 300 open-source and commercial wrappers appeared on awesome-agent-orchestrators trying to tame terminal coding agents. Mitchell Hashimoto and OpenAI popularized the "harness engineering" vocabulary in February 2026. Birgitta Böckeler on martinfowler.com then named this wrapper category the **outer harness**: everything around a vendor's inner CLI loop managing sessions, attention, branches, and credentials.

> **Note (Inner vs. outer harness):** An inner harness is the vendor's coding CLI loop (claude, codex, or agy) that reads files, runs tools, and edits code. An outer harness is any wrapper around that CLI managing panes, branches, alerts, or account pools.

For most of the year, outer harnesses differentiated themselves by scraping terminal spinners to draw sidebar waiting badges or forward phone alerts. Over the same stretch, Anthropic shipped claude agents and Remote Control, while OpenAI shipped codex app-server and /rc, turning mobile approval relays into built-in vendor features.

On October 27, 2026, Mitchell Hashimoto closed the terminal-badge gap as well, shipping \`OSC 7501\` ("Program Status") in Ghostty 1.4 alongside Superlogical's **Rex** (announced July 29, 2026). Any CLI inside a terminal could report structured lifecycle frames (idle, working, blocked, done, and error) through standard stdout escape sequences:

> **Note (OSC 7501 status frames):** Shipped in Ghostty 1.4 and Rex, \`OSC 7501\` is a terminal escape sequence reporting working, blocked, or idle states without spinner scraping. Outside Rex, Vapor answers the startup capability query itself so every POSIX terminal receives status frames.

\`\`\`text
${OSC_WIRE_FRAME_CODE}
\`\`\`

Other wrapper strategies hit structural trade-offs of their own:

1. **Dedicated outer-harness workspaces and relays** solved branch review and remote reachability while stopping short of subscription continuity. Native macOS Swift tools like Conductor and WebSocket workspaces like T3 Code (\`npx t3\`) deliver dedicated Git-worktree isolation and PR diff views. cmux embeds libghostty inside a native Swift/AppKit shell with Unix-socket JSON-RPC. Paseo pairs local inner CLIs with an open-source end-to-end encrypted (E2EE) relay to mobile, web, and @getpaseo/cli. Yet each spawned agent subprocess remains bound to a single signed-in account.
2. **Metered API gateways and consumer OAuth proxies** split along a sharp compliance line. Gateways like LiteLLM and OpenRouter route across ToS-compliant API keys at per-token API prices, forfeiting flat-rate CLI subscription economics. Meanwhile, proxies like Auto extracted consumer OAuth tokens into server-held stores. Those proxies ran into Anthropic's January 9 and spring 2026 enforcement waves, while hosted wrappers like Terragon shut down.

## Five layers where agent state can live

Every first-party vendor tool stops at two hard seams: its own binary and one signed-in subscription per running session. \`claude agents\` coordinates claude subprocesses under one Anthropic login. codex app-server exposes JSON-RPC state for one \`CODEX_HOME\`, and \`agy usage --json\` inspects one Google profile. None of them pools flat-rate seats across accounts or hands a stalled Claude turn to a backup login inside your active pane. Nor can they fall back to Codex when every Anthropic window is saturated.

Asking where session state executes and who holds the model credential divides the 2026 agent stack into five architectural layers:

| Layer | Representative tools | State owner | Execution locus | Credential path | Behavior at 100% quota | Where it beats Vapor |
| --- | --- | --- | --- | --- | --- | --- |
| L1 · Terminals & muxes | Superlogical Rex, Ghostty 1.4, tmux, Kitty, Zellij 0.46, tuios | PTY server + JSON or tmux layout tree | Local or SSH host | Host OS environment | Renders OSC 7501 state; no quota visibility | Zero-wrapper terminal latency and native GPU/SSH muxing |
| L2 · Inner CLIs | Claude Code, Codex CLI, Antigravity (agy), OpenCode | Vendor CLI loop + .jsonl rollouts | Local PTY process | 1 native keychain/dir or API/Copilot key | Halts composer until 5h or weekly window resets | Zero extra daemon; direct access to new vendor flags |
| L3 · GUIs & relays | Conductor, T3 Code, Paseo, Happy, cmux | App DB, worktree UI, socket RPC, or E2EE relay | Local CLI subprocess | Single-login local vendor CLI child | Displays blocked badge; manual restart | Visual Git-worktree PR diff panels (Conductor/T3) & E2EE full-stream relay (Paseo) |
| L4 · Cloud & HTTP | Devin, Factory, Cursor Cloud, LiteLLM, OpenRouter, Auto | Remote Linux VM or HTTP proxy | Cloud container or proxy | Metered API keys or extracted OAuth | Per-token overage billing or OAuth ban exposure | Unattended cloud VMs with laptop closed (Devin/Factory) & enterprise API gateways |
| L5 · Vapor | vapor CLI, vapord, Vapor.app | Loopback PoolLedger + PtySessionRunner | Local PTY (Rex or POSIX) | Isolated native CLI dirs (0 proxied bytes) | Ranks pool, boots shadow PTY, swaps inside pane | Baseline |

Figure 1 plots execution locus horizontally (0 local PTY to 10 cloud proxy) against continuity vertically (0 quota-blind to 10 pooled live swap). Rex sits at (0.90, 1.55) and first-party inner CLIs cluster between (1.25, 2.35) and (1.55, 4.05). **Vapor** occupies (0.90, 8.85): local PTY execution paired with multi-subscription continuity directly above Rex and the inner CLIs, with zero proxied HTTPS traffic.

## Building on Superlogical Rex without tight coupling

Superlogical's **Rex** (built by Mitchell Hashimoto, Jack Pearkes, Alasdair Monk, and Hector Simpson) stands on its own as a workstation and remote terminal multiplexer. It pairs libghostty GPU terminal rendering with a persistent Rex Server daemon that survives GUI restarts and SSH drops. Out of the box, Rex ships port forwarding via \`rex forward\`, remote filesystem mounts via \`rex mount\`, a native iOS client, and OSC 7501 tab badges. It exposes every workspace as a JSON layout tree: \`Server -> Session -> Window -> Layers[tiled] -> Split Tree -> Block\`.

Vapor treats Rex as a peer workspace layer when present and steps out of the way when absent. Inside \`vapord\`, every Rex interaction passes through the eight-method \`RexClient\` trait. The daemon calls it only for workspace layout, session discovery, focus, and block relabeling (dispatch, focus, projects, hosts, and rename), and never on the hot path of PTY byte monitoring or account rotation.

\`\`\`rust
${REX_CLIENT_CODE}
\`\`\`

Making that boundary dependable across developer workstations meant solving four operational edge cases between vapord, Rex.app, and long-lived Rex Server daemons:

### 1. Defending against Rex's two-binary version skew

On macOS, Rex places two \`rex\` executables on disk: one injected onto \`PATH\` by the running Rex Server when spawning child shells, and a second bundled inside the Rex.app helper directory. When Rex.app's Sparkle auto-updater installs a new build in the background before you restart your persistent Rex Server, the bundle binary speaks a newer wire protocol than the live socket. The binary lookup scans PATH directories first and falls back to \`MACOS_REX_APP_BINARY\` only when PATH lacks an executable rex.

### 2. Avoiding silent flag drops, argv leaks, and phantom server boots

Across Rex releases, older CLIs reject the \`--env\` flag and older servers accept and silently discard it without reporting an error. The pane command builder avoids the flag by placing \`/usr/bin/env VAPOR_TASK_ID=<id> vapor <provider> --task <id>\` after a bare \`--\`, which every Rex server executes verbatim. Passing only an opaque task ID keeps your prompts and repository context out of \`ps aux\` listings. Once the block boots, vapor fetches its prompt over loopback with \`GET /v1/tasks/<id>\` and reports its PID plus the \`REX_BLOCK\` variable. Every inspection query appends \`--autostart=false --timeout=2s\` so vapord never hangs on a wedged socket or boots an unwanted Rex Server.

### 3. Self-organizing 2x2 tiled splits and tracked dead-pane reclamation

\`route_dispatch\` is a pure, zero-I/O planner. From a prompt and live Rex session snapshots, it resolves the target project (\`--project\`, an \`@project\` prefix, session match, or "scratch"). It then assigns a window bucket (ci, ui, auth, or main) and enforces \`DEFAULT_MAX_PANES_PER_WINDOW = 4\`.

Four panes tile into a readable 2x2 grid using normalized \`[x, y, w, h]\` slot coordinates in thousandths of window width and height, splitting right first and then below. Before spilling a fifth task into \`<bucket>-2\`, \`mark_reusable_slots\` inspects up to eight tracked dispatch tasks already in the exited state. Only after \`rex block call -s <sess> -b <blk> process\` confirms the block process has exited does the split placement set \`replaces_anchor = true\`, split beside the finished pane, and close the dead block. Untracked shells you opened by hand are never touched or closed.

\`\`\`toml
${ROUTING_TOML_CODE}
\`\`\`

Declarative routing rules in \`~/.config/vapor/routing.toml\` reject unknown fields and match on project, working-directory prefix, prompt text, and provider to override the window or provider. For custom logic, hook plugins live in \`$VAPOR_HOME/plugins/<name>/plugin.toml\`, declared with \`mode = "hook"\` and the route_dispatch capability. vapord pipes a route-dispatch request to the plugin on stdin and parses a route override from stdout under a 1.5-second timeout. The resolved dispatch keeps the logical route intent separate from the route plan, so a spilled ui-2 window never leaks ui-2 as the bucket name into another project.

### 4. GUI-filtered click-to-focus and OSC 7501 capability spoofing

Clicking a blocked task in Vapor.app runs its focus routine to locate the live block across renamed sessions or moved tabs. It then calls \`rex focus\` and filters \`rex client ls --json\` for app clients (ignoring CLI peers). Last, it runs \`rex -C <gui_client_id> do session.select\`.

Outside Rex, nothing breaks. Running the same vapor commands in Ghostty, iTerm2, Kitty, Alacritty, tmux, or a Linux SSH shell auto-adopts the session into vapord via \`POST /v1/sessions/adopt\`. If vapord is stopped, the client falls back to a local pool store, writing atomic state snapshots via an in-memory mutex and sibling temp-file rename to \`~/.vapor/pool.json\`. Inner CLIs silence OSC 7501 output unless the host terminal answers \`ESC ] 7501 ; ? BEL\` at launch. Whenever the session runs outside Rex, the runner writes the capability reply back into the child PTY master on the terminal's behalf:

\`\`\`rust
${OSC_SPOOF_CODE}
\`\`\`

With that reply delivered on PTY stdin, Claude Code, Codex, and Antigravity emit working, idle, and blocked frames inside iTerm2, Alacritty, Kitty, tmux, and Linux SSH shells.

## Seven PTY problems between bytes and state

Wrapping an interactive coding agent inside a pseudo-terminal (PTY) connects your terminal window and the child CLI through a virtual terminal pair. That single byte pipe mixes visible text, cursor movement, window resizes, and hidden capability handshakes. Every misread escape sequence corrupts rendering, drops keystrokes, or misfires an automated action. Seven specific systems problems shaped Vapor's virtual-terminal, provider, and command-line crates.

### 1. Raw-mode staircase newlines and terminal report chatter on stdin

Ordinary shell commands wait until you press Enter before reading a line, and convert each newline into a carriage return plus line feed. Full-screen coding agents turn off that buffering by switching your terminal into **raw mode**. A raw-mode guard calls \`cfmakeraw\` on standard input. It also installs async-signal-safe handlers for termination (SIGTERM), terminal hangup (SIGHUP), and quit (SIGQUIT), guarded by a non-blocking lock so a killed wrapper always restores your shell settings.

> **Note (Terminal raw mode):** Interactive CLIs disable kernel termios line buffering and automatic carriage returns so single keystrokes arrive immediately. If a wrapper crashes without restoring normal mode, shell output steps diagonally down the screen in staircase newlines with invisible typing.

Raw mode exposes a second hazard on stdin. At startup, a child agent asks your terminal emulator what colors, mouse protocols, and keyboard extensions the window supports. Your terminal writes its answers onto the same stdin pipe as your typing.

Automatic replies include **Primary Device Attributes (DA1)** (\`\\x1b[?62;22c\`), XTVERSION, Kitty keyboard flags (CSI ? flags u), and DECRPM. Terminals also inject cursor position reports, focus events (CSI I and CSI O), SGR mouse packets, and OSC 4/10-19/52/7501 responses. All of them arrive on stdin interleaved with your keystrokes. Vapor's input router forwards those replies to the child PTY without bumping its \`last_typed_ms\` timestamp, so terminal handshakes never masquerade as typing and stall autopilot continuation:

> **Note (DA1 & capability chatter):** At startup, a CLI sends query escapes asking what features the terminal supports. The emulator writes response bytes like \`\\x1b[?62;22c\` (Primary Device Attributes, or DA1) onto stdin automatically, mixed directly alongside user keystrokes.

\`\`\`rust
${TERMINAL_REPORT_CODE}
\`\`\`

Outbound bytes carry input-mode switches that must follow the active child across swaps. A mode tracker watches child output for **DECCKM and bracketed paste** (\`\\x1b[?1h\` and \`\\x1b[?2004h\`). When DECCKM is active, automated arrow keys switch from CSI \`\\x1b[B\` to SS3 \`\\x1bOB\`. When bracketed paste is active, multi-line continuation prompts wrap inside \`\\x1b[200~...\\x1b[201~\` so embedded newlines never submit a half-pasted prompt early.

> **Note (DECCKM & bracketed paste):** Application Cursor Keys (DECCKM) switches the escape bytes sent by arrow keys. Bracketed paste wraps multi-line text in start and end markers so embedded newlines do not press Enter early. Vapor tracks both modes across swaps.

### 2. 2D structural screen geometry and column-2 cursor disambiguation

Line-oriented regex scrapers false-fire the moment an agent quotes "5-hour limit" in a commit message or reads its own test suite. Vapor's virtual screen, \`VtScreen\`, keeps a fixed 256-line scrollback ring and a 2D character grid verified for panic and bounds safety with Kani. It classifies screens by row geometry. A live folder-trust dialog must be the bottom-most block under a full-width ─ rule, and a live Claude Code composer sits between two horizontal rules above the status rows.

Idle composer placeholders also require cursor coordinates. When Claude Code displays \`❯ Try "fix lint errors"\`, it parks the terminal cursor on **column 2** (directly on the T of Try, right after the ❯ pointer). If you type those exact characters yourself, the cursor sits past the closing quote. The Claude Code classifier inspects the cursor position so a user draft is never mistaken for an empty input box.

### 3. Synchronized frames, chunk splitting, and 100-to-44-column SIGWINCH tears

Dragging a split divider narrower while an agent is drawing scrambles line wrapping before the program can re-layout its borders. Kernel PTY reads also split multi-byte UTF-8 glyphs and CSI or OSC sequences at arbitrary byte offsets, verified in the virtual-terminal crate with proptest across randomized slice sizes. Narrowing a pane from 100 columns to 44 columns sends an OS **SIGWINCH resize**, leaving clipped 44-column remnants in the grid until the child TUI redraws. The screen records a resize epoch on each resize and suspends classification until fresh glyphs arrive.

> **Note (SIGWINCH & resize tears):** SIGWINCH is the Unix signal delivered when a terminal pane changes rows or columns. Until the CLI finishes redrawing for the new width, the screen buffer holds old lines clipped or wrapped mid-word.

\`\`\`rust
${VT_SETTLED_SERVO_CODE}
\`\`\`

Even when pane dimensions stay fixed, reading a terminal grid mid-repaint catches half of an erased menu beside half of a new composer. Modern TUIs bracket each screen repaint inside **DEC Private Mode 2026** (\`\\x1b[?2026h\` to begin a frame and \`\\x1b[?2026l\` to end it). A settled check requires that no synchronized frame is open, the parser is in its ground state, no partial UTF-8 sequence is pending, and the grid has been redrawn since the last resize, while ignoring SGR-only spinner color ticks.

> **Note (DEC Mode 2026):** DEC Private Mode 2026 works like game double-buffering for terminals. A CLI sends begin-frame before erasing and redrawing rows, then end-frame when finished, letting Vapor skip half-drawn screens.

### 4. Closed-loop 1-key visual servoing across incompatible defaults

Startup workspace-trust dialogs differ across vendors in a hazardous way. Claude Code opens with its pointer ❯ on row 0 ("1. No, exit"), whereas Codex and Antigravity open with ❯ on row 0 ("Yes"). A macro that blindly sends \`\\r\` exits Claude Code; a macro that blindly sends Down plus Enter declines Codex.

The folder-question parser checks displayed paths against the canonicalized allow-list, resolving macOS symlinks between /tmp and /private/tmp and Codex middle-ellipsis shortening. The folder answerer then servos one keystroke per distinct settled reading. Under default pacing, it waits 250ms on "❯ 1. No, exit", sends \`\\x1b[B\`, waits 550ms (settle plus per-move delay) on "❯ 2. Yes, I trust this folder", and sends \`\\r\`.

### 5. Single-candidate JSONL pairing and TurnFailure hashing

Neither Claude Code nor Codex exposes an API naming which on-disk **.jsonl rollout file** belongs to a child PID. A session lookup scans regular .jsonl files modified since two seconds before the child started, under \`CLAUDE_CONFIG_DIR/projects/<slug>\` or \`CODEX_HOME/sessions/\`. It returns nothing whenever there is not exactly one candidate. When two sessions share a folder under one login, refusing ambiguity guarantees Vapor never acts on a sibling pane's conversation.

> **Note (JSONL rollouts & inodes):** Claude Code and Codex append each conversation turn as one JSON line inside a local .jsonl rollout file. Vapor records the file's Unix inode number and byte length before starting a swap to detect late writes.

On uniquely paired files, the turn-failure parsers for Claude Code and Codex read the trailing 512 KiB into a failure record tagged transient or usage-limit. Each failure ID hashes the provider, timestamp, and extra fields with SHA-256, falling back to provider and line only when a record lacks an RFC 3339 timestamp. Transient HTTP 529 overloads or sleep disconnects retry via 15s * 2^k exponential backoff, whereas usage-limit failures trigger account rotation.

### 6. Zero-turn, hook-isolated background usage probes

Accurate pre-dispatch ranking requires fresh quota readings without spending tokens or firing repository hooks. vapord polls enrolled accounts concurrently inside a Tokio JoinSet capped at an 8-second timeout. It runs \`agy usage --json\` with \`AGY_CLI_DISABLE_AUTO_UPDATE=true\`. For Codex, it calls \`account/rateLimits/read\` on the app server over stdio JSON-RPC. For Claude Code, it invokes \`claude -p /usage --max-turns 0\` with 15 isolation flags:

\`\`\`rust
${CLAUDE_PROBE_FLAGS_CODE}
\`\`\`

### 7. Off-screen shadow startup and NoStaleOriginalStop

Killing Child A when a limit notice appears flashes a blank pane, strands you if Child B is exhausted, and risks stopping a renewed session. Vapor eliminates all three failure modes by booting Child B to a ready prompt off-screen inside \`pending_pty\`.

## Rotating accounts off-screen inside one pane

When a session inside Rex block b9 hits a settled limit state, the session runner drives a TLA+ state-machine specification whose properties are NoStaleOriginalStop, KeepTypedReplacement, NoLostQueuedPrompts, and MonotonicSwapEpoch. For Codex seats with a banked reset offer, the reset-claim handler attempts inline redemption over Codex app-server JSON-RPC first so the session continues without spawning a second process.

When rotation moves to a backup seat, the pool ledger orders candidates by a deterministic **six-field rank key**. Its first three fields are a 5-hour demotion flag (5-hour usage >= 90 percent), a bucket (Spare < Unknown < Even < Short), and a reversed 128-bit spare score scaled by 10^12. Ties break on active sessions, remaining basis points, and account ID. Strict total ordering, 5-hour demotion, and bucket priority are proven in Lean 4. When a queued prompt carries an image such as \`[Image #1]\` that an account cannot accept, the allocator skips CLI adapters that lack image-attachment handoff.

> **Note (Six-field RankKey):** The rank key sorts accounts with 128-bit integers instead of floats. It demotes seats at or above 90% five-hour usage, prefers spare quota expiring soonest per active lease, and breaks ties by remaining basis points and account ID.

Under default pacing, an illustrative swap from claude:personal to claude:work completes in 1.65 seconds inside Rex block \`b9\`:

| Timestamp | Track | Runtime action and verified guard |
| --- | --- | --- |
| t = 0.00s | Child A + virtual terminal | The Claude Code classifier reads a client reset wait on a settled grid; Codex sessions try inline app-server reset redemption first. |
| t = 0.08s | vapord pool ledger | Ranks eligible seats with the six-field rank key (scaled by 10^12) and issues a fenced lease token for claude:work. |
| t = 0.18s | Disk staging | Captures a transcript watermark (path, inode, byte length) on Child A's JSONL file and writes a handoff file with owner-only (0600) permissions (20 turns + 80-line VT tail). |
| t = 0.22s | Shadow Child B | Spawns claude (CLAUDE_CONFIG_DIR set to claude:work) off-screen in the pending PTY at Child A's exact rows and columns; Child A stays visible. |
| t = 0.56s..1.46s | Off-screen folder answerer | Waits 250ms on "❯ 1. No, exit", sends \`\\x1b[B\`, waits 550ms on "❯ 2. Yes, I trust this folder", sends \`\\r\`, and is admitted. |
| t = 1.52s | Pre-stop check | Drains the active output and verifies the screen is still limited and the watermark is unchanged (NoStaleOriginalStop); retires the pending PTY without side effects if Child A wrote new bytes. |
| t = 1.65s..2.00s | In-place swap commit | Reaps Child A, promotes the pending PTY to active, retargets the input router, prints ── Continued on claude:work ── (1.65s..1.78s), increments the swap epoch, and drains queued prompts. |

Vapor captures a transcript watermark (path, inode, and byte length) on Child A's rollout file and writes \`handoff-<id>.json\` with owner-only (0600) permissions (20 turns plus an 80-line VtScreen tail). It then spawns Child B inside the pending PTY at Child A's exact rows and columns, while the replacement-admission check servos Child B's startup prompt across two settled epochs (0.56s to 1.46s under default pacing) to an empty input box. Right before commit at 1.65s, a pre-stop check enforces **NoStaleOriginalStop**:

> **Note (NoStaleOriginalStop):** Verified with TLC against the rotation specification, NoStaleOriginalStop re-checks the original session right before swap commit. Vapor stops that process only when its screen stays rate-limited and its transcript watermark has not advanced.

\`\`\`rust
${SWAP_COMMIT_CODE}
\`\`\`

If draining the active output clears the limit (or if a tracked transcript watermark advanced while Child B was booting), Vapor aborts the swap. It retires the pending PTY, removes the staged handoff file, releases the backup lease, and leaves Child A running. Otherwise, Child A is reaped, the pending PTY becomes the active session, the input router retargets the shared PTY writer, and Vapor prints \`── Continued on claude:work ──\`. The swap epoch increments, and every prompt you typed during the 1.65-second window drains into Child B (NoLostQueuedPrompts). If claude:work also reports a quota cap during replacement admission, a replacement-limited event retires the pending PTY off-screen and advances to the next candidate without blanking Rex block b9.

## What Vapor leaves to your terminal and editor

Outer harnesses bloat when they try to become your IDE, your Git client, your terminal emulator, and your cloud billing middleman at once. Vapor refuses four jobs by design:

- **Not a code editor or diff viewer.** Write code and inspect diffs in Zed, Cursor, Neovim, or GitHub pull requests where language servers and review tools belong.
- **Not a Git-worktree GUI.** If you want visual branch cards and diff panels in Conductor or T3 Code, set their agent command to \`vapor claude\` or \`vapor codex\` for pooled rotation. If you prefer tiled terminal splits, dispatch directly into Rex.
- **Not a forked terminal binary.** Vapor pairs with Superlogical Rex for libghostty GPU rendering, persistent remote sessions, \`rex forward\`, and 2x2 task splits. It runs with identical continuity guarantees inside Ghostty, iTerm2, Kitty, Alacritty, tmux, and SSH.
- **Not an HTTP model proxy.** Prompts, tool outputs, and OAuth credentials travel directly from unmodified claude, codex, and agy binaries to Anthropic, OpenAI, and Google over TLS.
- **Two rotation boundaries.** Antigravity lacks a machine-readable quota stop, so \`vapor agy\` selects your healthiest login at launch without mid-session swapping. On Claude Code and Codex, an interrupted stream restarts on the replacement account from the last saved turn.

Check pool headroom, inspect Rex state, route a task into a Rex 2x2 split, or supervise a session in any terminal:

\`\`\`sh
${RECEIPT_COMMANDS}
\`\`\``;

export const POST_REX_AND_VAPOR: BlogPostDocument = {
  slug: "rex-and-the-layer-above-the-harness",
  title: "Swapping rate-limited coding agents live in the same terminal pane",
  dek: "Terminals like Ghostty and Rex made agent status badges native, while vendor CLIs bind one login per pane. Vapor pools accounts and swaps sessions in place.",
  category: "Systems",
  publishedAt: "2026-12-06",
  readingMinutes: 16,
  indexable: true,
  headings: [
    {
      id: "thursday-night-scar",
      label: "Why waiting badges stopped being a product moat",
    },
    {
      id: "five-layers",
      label: "Five layers where agent state can live",
    },
    {
      id: "rex-loose-coupling",
      label: "Building on Superlogical Rex without tight coupling",
    },
    {
      id: "seven-pty-problems",
      label: "Seven PTY problems between bytes and state",
    },
    {
      id: "shadow-pty-rotation",
      label: "Rotating accounts off-screen inside one pane",
    },
    {
      id: "non-goals",
      label: "What Vapor leaves to your terminal and editor",
    },
  ],
  highlights: [
    "13 agent tools mapped across 5 architectural state layers",
    "8-method trait RexClient seam with zero hard Rex dependency",
    "7 PTY guards from raw-mode DA1 filtering to DEC 2026 gates",
    "Off-screen shadow-PTY rotation with 6-field Lean-proven ranking",
  ],
  review: {
    author: "Vapor Engineering",
    reviewer: "Gemini 4 Carbon adversarial systems review",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-06",
  },
  markdownBody: REX_VAPOR_MARKDOWN_BODY,
  renderBody: () => (
    <>
      <p>
        Thursday evening is where single-account coding agent setups break. Your
        primary Claude Max login hits 96% weekly usage while three active tasks
        compete for the last 4%. Meanwhile, a second paid Claude Team seat and
        an untouched five-hour Codex Pro window sit idle in separate
        configuration folders on the same machine.
      </p>

      <p>
        Hitting 100% stops your active pane mid-edit. Each vendor CLI binds one
        login per terminal process. You have to kill the stalled agent, switch
        folders or environment variables, start a fresh session, and re-explain
        twenty turns of repository context by hand.
      </p>

      <p>
        Both common workarounds trade one problem for another. Third-party HTTP
        proxies either replace flat-rate $20 to $200 monthly plans with
        per-token bills or expose extracted OAuth tokens to account bans.
        Wrapping the terminal in a naive output-grep script misfires whenever an
        agent quotes a rate-limit error from a log file. Worse, a crashed
        wrapper leaves your terminal stuck in unbuffered input mode.
      </p>

      <ProseWithNote
        note={
          <MarginNote id="mn-rex" term="Superlogical Rex" number={1}>
            Rex is a programmable terminal app and persistent session server
            built on libghostty for macOS, Linux, and iOS. Vapor
            tiles dispatched tasks into 2x2 Rex panes when present,
            and runs identically inside Ghostty, iTerm2, Kitty,{" "}
            tmux, and SSH.
          </MarginNote>
        }
      >
        <p>
          Running <code>vapor</code> in front of Claude Code, Codex, or Antigravity
          (<code>vapor claude</code>, for example) inside{" "}
          <MarginTerm noteId="mn-rex" number={1}>
            Superlogical Rex
          </MarginTerm>{" "}
          or any Mac or Linux terminal keeps your unmodified vendor CLIs and
          native logins intact. When an account hits a quota ceiling, Vapor
          boots your healthiest backup login off-screen and answers its startup
          folder prompt automatically. It swaps the new session into the same
          pane in 1.65 seconds with a 20-turn handoff file.
        </p>
      </ProseWithNote>

      <TakeawayCard
        id="rex-takeaway"
        title="Keep your flat-rate CLI plans, editor, and terminal without single-account quota stalls."
        items={[
          "Pool Claude Code, Codex, and Antigravity logins locally with zero HTTP proxy or token extraction.",
          "Swap stalled sessions in the same pane in 1.65s, carrying 20 turns and buffered keystrokes.",
          "Tile 2x2 task splits in Superlogical Rex, or run inside Ghostty, iTerm2, Kitty, tmux, and SSH.",
        ]}
      />

      <SectionHeading id="thursday-night-scar">
        Why waiting badges stopped being a product moat
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-outer-harness"
            term="Inner vs. outer harness"
            number={2}
          >
            An inner harness is the vendor&rsquo;s coding CLI loop (
            claude, codex, or agy) that
            reads files, runs tools, and edits code. An outer harness is any
            wrapper around that CLI managing panes, branches, alerts, or account
            pools.
          </MarginNote>
        }
      >
        <p>
          Across 2026, more than 300 open-source and commercial wrappers
          appeared on awesome-agent-orchestrators trying to tame
          terminal coding agents. Mitchell Hashimoto and OpenAI popularized the
          &ldquo;harness engineering&rdquo; vocabulary in February 2026.
          Birgitta Böckeler on martinfowler.com then named this
          wrapper category the{" "}
          <MarginTerm noteId="mn-outer-harness" number={2}>
            <strong>outer harness</strong>
          </MarginTerm>
          : everything around a vendor&rsquo;s inner CLI loop managing sessions,
          attention, branches, and credentials.
        </p>
      </ProseWithNote>

      <p>
        For most of the year, outer harnesses differentiated themselves by
        scraping terminal spinners to draw sidebar waiting badges or forward
        phone alerts. Over the same stretch, Anthropic shipped{" "}
        claude agents and Remote Control, while OpenAI shipped{" "}
        codex app-server and /rc, turning mobile
        approval relays into built-in vendor features.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-osc-7501"
            term="OSC 7501 status frames"
            number={3}
          >
            Shipped in Ghostty 1.4 and Rex, <code>OSC 7501</code> is a terminal
            escape sequence reporting working, blocked
            , or idle states without spinner scraping. Outside Rex,
            Vapor answers the startup capability query itself so every POSIX
            terminal receives status frames.
          </MarginNote>
        }
      >
        <p>
          On October 27, 2026, Mitchell Hashimoto closed the terminal-badge gap
          as well, shipping{" "}
          <MarginTerm noteId="mn-osc-7501" number={3}>
            <code>OSC 7501</code>
          </MarginTerm>{" "}
          (&ldquo;Program Status&rdquo;) in Ghostty 1.4 alongside
          Superlogical&rsquo;s <strong>Rex</strong> (announced July 29, 2026).
          Any CLI inside a terminal could emit structured lifecycle frames (
          idle, working, blocked,{" "}
          done, and error) through standard stdout
          escape sequences:
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="text"
        title="OSC 7501 wire frame · vapor@c5f2c86 · crates/vapor-vt/src/osc7501.rs"
        code={OSC_WIRE_FRAME_CODE}
      />

      <p>
        Other wrapper strategies hit structural trade-offs of their own.
        Dedicated outer-harness GUIs and relays solved branch review and remote
        reachability while stopping short of subscription continuity. Native
        macOS Swift tools like Conductor and WebSocket workspaces
        like T3 Code (<code>npx t3</code>) offer dedicated
        Git-worktree diff panels. cmux embeds{" "}
        libghostty inside a native Swift/AppKit app with
        Unix-socket JSON-RPC. Paseo pairs local inner CLIs with an
        open-source end-to-end encrypted (E2EE) relay to mobile, web, and{" "}
        @getpaseo/cli, yet every spawned agent process remains tied
        to one signed-in account. Meanwhile, ToS-compliant API gateways (
        LiteLLM, OpenRouter) bill per token instead of
        pooling flat-rate CLI seats. Proxies like Auto that
        extracted consumer OAuth tokens into server stores ran into
        Anthropic&rsquo;s January 9 and spring 2026 enforcement waves, alongside
        hosted shutdowns like Terragon.
      </p>

      <SectionHeading id="five-layers">
        Five layers where agent state can live
      </SectionHeading>

      <p>
        Every first-party vendor tool stops at two hard seams: its own binary
        and one signed-in subscription per running session.{" "}
        <code>claude agents</code> coordinates claude subprocesses
        under one Anthropic login. codex app-server exposes
        JSON-RPC state for one <code>CODEX_HOME</code>, and{" "}
        <code>agy usage --json</code> inspects one Google profile. None of them
        pools flat-rate seats across accounts or hands a stalled Claude turn to
        a backup login inside your active pane. Nor can they fall back to Codex
        when every Anthropic window is saturated.
      </p>

      <p>
        Asking where session state executes and who holds the model credential
        divides the 2026 agent stack into five architectural layers:
      </p>

      <ol>
        <li>
          <strong>
            L1 · Terminals and multiplexers (Superlogical Rex, Ghostty 1.4,
            tmux, Kitty, Zellij 0.46, tuios):
          </strong>{" "}
          Owns pseudo-terminal (PTY) file descriptors, GPU-rendered
          character grids, split trees, Tailscale or SSH persistence, and{" "}
          OSC 7501 tab badges. Unaware of model quotas or
          conversation transcripts.
        </li>
        <li>
          <strong>
            L2 · Vendor inner harnesses (Claude Code, Codex CLI, Antigravity,
            OpenCode):
          </strong>{" "}
          Owns the tool loop, local file edits, and .jsonl session
          rollouts. First-party CLIs bind one credential directory per PID;{" "}
          OpenCode connects via API keys, GitHub Copilot, ChatGPT
          Plus/Pro, and local models (without official Claude Max consumer
          OAuth).
        </li>
        <li>
          <strong>
            L3 · Worktree GUIs and mobile relays (Conductor, T3 Code, Paseo,
            Happy, cmux):
          </strong>{" "}
          Adds Git-worktree diff UIs (Conductor,{" "}
          T3 Code), scriptable macOS terminal chrome (
          cmux), or E2EE mobile/web relays (Paseo)
          around local inner CLIs. Each spawned agent process binds one login.
        </li>
        <li>
          <strong>
            L4 · Cloud VM sandboxes and HTTP gateways (Devin, Factory, Cursor
            Cloud, LiteLLM, OpenRouter, Auto):
          </strong>{" "}
          Moves execution into remote containers (giving up local macOS
          toolchains, Simulator.app, hardware keys, and local CLI
          seats). Or it routes HTTP traffic through metered API gateways (
          LiteLLM, OpenRouter) or consumer OAuth
          extractors (Auto).
        </li>
        <li>
          <strong>
            L5 · Loosely coupled continuity and subscription control plane
            (Vapor):
          </strong>{" "}
          Sits above Rex or any Mac or Linux terminal and unmodified vendor
          CLIs. Pools flat-rate seats via isolated native config directories (
          <code>CLAUDE_CONFIG_DIR</code>, <code>CODEX_HOME</code>, and the
          Antigravity CLI directory under ~/.gemini), tiles tasks into panes, and
          rotates exhausted sessions in place with zero HTTP proxying.
        </li>
      </ol>

      <RexEcosystemMapFigure />

      <p>
        Figure 1 plots execution locus horizontally (0 local PTY to{" "}
        10 cloud proxy) against continuity vertically (
        0 quota-blind to 10 pooled live swap). Rex
        sits at (0.90, 1.55) and first-party inner CLIs cluster
        between (1.25, 2.35) and (1.55, 4.05).{" "}
        <strong>Vapor</strong> occupies (0.90, 8.85): local PTY
        execution paired with multi-subscription continuity directly above Rex
        and the inner CLIs, with zero proxied HTTPS traffic.
      </p>

      <figure className="vb-figure" id="fig-layer-matrix">
        <div className="vb-fig-head">
          <div className="vb-fig-head-main">
            <p className="vb-fig-kicker">
              Table 1 · State ownership and failure modes across the five layers
            </p>
            <h3 className="vb-fig-title">
              Where credentials, layouts, and quota transitions terminate
            </h3>
          </div>
        </div>
        <div className="vb-fig-body">
          <div className="vb-scroll">
            <table className="vb-table" style={{ minWidth: "620px" }}>
              <thead>
                <tr>
                  <th scope="col">Layer</th>
                  <th scope="col">Representative tools</th>
                  <th scope="col">State owner</th>
                  <th scope="col">Execution locus</th>
                  <th scope="col">Credential path</th>
                  <th scope="col">Behavior at 100% quota</th>
                  <th scope="col">Where it beats Vapor</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>L1 · Terminals</strong>
                  </td>
                  <td>Rex, Ghostty 1.4, tmux, Kitty, Zellij 0.46</td>
                  <td>PTY server + JSON or tmux layout tree</td>
                  <td>Local or SSH host</td>
                  <td>Host OS environment</td>
                  <td>Renders OSC 7501 state; no quota visibility</td>
                  <td>Zero-wrapper terminal latency &amp; native GPU/SSH muxing</td>
                </tr>
                <tr>
                  <td>
                    <strong>L2 · Inner CLIs</strong>
                  </td>
                  <td>Claude Code, Codex CLI, Antigravity, OpenCode</td>
                  <td>CLI process + local .jsonl transcript</td>
                  <td>Local PTY process</td>
                  <td>1 native keychain/dir or API/Copilot key</td>
                  <td>Halts composer until 5h or weekly window resets</td>
                  <td>Zero extra daemon; direct access to new vendor flags</td>
                </tr>
                <tr>
                  <td>
                    <strong>L3 · GUIs &amp; relays</strong>
                  </td>
                  <td>Conductor, T3 Code, Paseo, Happy, cmux</td>
                  <td>Worktree UI, socket RPC, or E2EE relay</td>
                  <td>Local CLI child</td>
                  <td>Single-login vendor CLI subprocess</td>
                  <td>Displays blocked badge; manual session restart</td>
                  <td>Visual Git-worktree PR diff panels &amp; E2EE full-stream relay</td>
                </tr>
                <tr>
                  <td>
                    <strong>L4 · Cloud &amp; HTTP</strong>
                  </td>
                  <td>Devin, Factory, LiteLLM, OpenRouter, Auto</td>
                  <td>Remote Linux VM or HTTP proxy</td>
                  <td>Cloud VM / proxy</td>
                  <td>Metered API key or extracted OAuth grant</td>
                  <td>Per-token overage billing or OAuth ban exposure</td>
                  <td>Unattended cloud VMs with laptop closed &amp; API gateways</td>
                </tr>
                <tr>
                  <td>
                    <strong>L5 · Vapor</strong>
                  </td>
                  <td>vapor CLI, vapord, Vapor.app</td>
                  <td>Loopback PoolLedger + PtySessionRunner</td>
                  <td>Local PTY (Rex/POSIX)</td>
                  <td>Isolated native CLI dirs (0 proxied bytes)</td>
                  <td>Ranks pool, boots shadow PTY, swaps inside pane</td>
                  <td>Baseline</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </figure>

      <SectionHeading id="rex-loose-coupling">
        Building on Superlogical Rex without tight coupling
      </SectionHeading>

      <p>
        Superlogical&rsquo;s <strong>Rex</strong> (built by Mitchell Hashimoto,
        Jack Pearkes, Alasdair Monk, and Hector Simpson) stands on its own as a
        workstation and remote terminal multiplexer. It combines{" "}
        libghostty GPU rendering with a persistent{" "}
        Rex Server daemon that keeps sessions alive across app
        restarts, SSH drops, and Tailscale roam events. Out of the box, Rex
        provides port tunneling via <code>rex forward</code>, remote filesystem
        mounts via <code>rex mount</code>, a native iOS client, and{" "}
        OSC 7501 tab badges. It exposes every workspace as a JSON
        layout hierarchy:{" "}
        <code>
          Server -&gt; Session -&gt; Window -&gt; Layers[tiled] -&gt; Split Tree
          -&gt; Block
        </code>
        .
      </p>

      <p>
        Vapor treats Rex as a programmable workspace layer when present and
        steps out of the way when absent. Inside <code>vapord</code>, every Rex
        call passes through the eight-method <code>RexClient</code> trait. The
        daemon invokes it only for workspace layout, session discovery, focus,
        and block relabeling (dispatch, focus, projects, hosts, and rename), and
        never on the hot path of PTY byte monitoring or account rotation.
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapord/src/rex_client.rs"
        code={REX_CLIENT_CODE}
      />

      <p>
        Making that boundary dependable across developer workstations meant
        solving four operational edge cases between vapord, Rex.app, and
        long-lived Rex Server daemons:
      </p>

      <h3 id="rex-version-skew">
        1. Defending against Rex&rsquo;s two-binary version skew
      </h3>

      <p>
        On macOS, Rex places two <code>rex</code> executables on disk: one
        injected onto <code>PATH</code> by the running Rex Server when spawning
        child shells, and a second bundled inside the Rex.app helper directory.
        When Rex.app&rsquo;s Sparkle auto-updater installs a new build in the
        background before you restart your persistent Rex Server, calling the
        bundle path first triggers wire-version mismatches. The binary lookup
        scans PATH directories in order before falling back to{" "}
        <code>MACOS_REX_APP_BINARY</code>, matching the live server&rsquo;s
        protocol whenever vapor or vapord inherits a Rex environment.
      </p>

      <h3 id="rex-argv-safety">
        2. Avoiding silent flag drops, argv leaks, and phantom server boots
      </h3>

      <p>
        Across Rex versions, older CLI binaries reject the{" "}
        <code>--env</code> flag and older servers accept and silently discard it
        without returning an error. The pane command builder avoids the flag by
        passing{" "}
        <code>
          /usr/bin/env VAPOR_TASK_ID=&lt;id&gt; vapor &lt;provider&gt; --task
          &lt;id&gt;
        </code>{" "}
        after a bare <code>--</code>, which every Rex server executes verbatim.
        Passing only an opaque task ID keeps your prompts and repository context
        out of <code>ps aux</code>. Once the block boots, vapor fetches its
        prompt over loopback with{" "}
        <code>GET /v1/tasks/&lt;id&gt;</code> and reports its PID plus the{" "}
        <code>REX_BLOCK</code> variable. Every inspection query appends{" "}
        <code>--autostart=false --timeout=2s</code> so vapord never blocks on a
        hung socket or boots an unwanted Rex Server.
      </p>

      <h3 id="rex-2x2-splits">
        3. Self-organizing 2x2 tiled splits and tracked dead-pane reclamation
      </h3>

      <p>
        Task routing lives in <code>route_dispatch</code>, a pure, zero-I/O
        planner. From a prompt and live Rex session snapshots, it resolves the
        target project (<code>--project</code>, an <code>@project</code>{" "}
        prefix, session match, or &quot;scratch&quot;). It then assigns a window
        bucket (ci, ui, auth, or main) and enforces{" "}
        <code>DEFAULT_MAX_PANES_PER_WINDOW = 4</code>.
      </p>

      <p>
        Using Rex&rsquo;s normalized <code>[x, y, w, h]</code> slot rectangles
        in thousandths of window width and height, Vapor splits right and then
        below into a balanced 2x2 grid. Before spilling a fifth task into{" "}
        <code>&lt;bucket&gt;-2</code>, <code>mark_reusable_slots</code>{" "}
        inspects up to eight tracked dispatch tasks already in the exited
        state. Only after{" "}
        <code>rex block call -s &lt;sess&gt; -b &lt;blk&gt; process</code>{" "}
        confirms the block process has exited does the split placement set{" "}
        <code>replaces_anchor = true</code>, split beside the finished block,
        and close the exited pane. Untracked shells you opened by hand are left
        untouched.
      </p>

      <CodeBlock
        lang="toml"
        title="vapor@c5f2c86 · ~/.config/vapor/routing.toml (crates/vapor-core/src/routing_config.rs)"
        code={ROUTING_TOML_CODE}
      />

      <p>
        Declarative routing rules reject unknown fields, match on project,
        working-directory prefix, prompt text, and provider, and override the
        window or provider. For custom policy, hook plugins live in{" "}
        <code>$VAPOR_HOME/plugins/&lt;name&gt;/plugin.toml</code>, declared with{" "}
        <code>mode = &quot;hook&quot;</code> and the route_dispatch capability.
        vapord pipes a route-dispatch request to the plugin on stdin and parses
        a route override from stdout under a 1.5-second timeout. The resolved
        dispatch keeps the logical route intent separate from the route plan,
        so a spilled ui-2 window never leaks ui-2 as the bucket name into a
        second repository.
      </p>

      <h3 id="rex-focus-and-posix">
        4. GUI-filtered click-to-focus and OSC 7501 capability spoofing
      </h3>

      <p>
        Clicking a blocked task in Vapor.app calls its focus routine to locate
        the live block across renamed sessions or moved tabs. It then invokes{" "}
        <code>rex focus</code> and filters <code>rex client ls --json</code> for
        app clients (skipping CLI peers). Last, it runs{" "}
        <code>rex -C &lt;gui_client_id&gt; do session.select</code>.
      </p>

      <p>
        Outside Rex, you can run the same vapor commands in Ghostty, iTerm2,
        Kitty, Alacritty, tmux, or Linux SSH. The session runner auto-adopts the
        session into vapord via <code>POST /v1/sessions/adopt</code>. If vapord
        is stopped, the client falls back to a local pool store, writing atomic
        state snapshots via an in-memory mutex and temp-file rename to{" "}
        <code>~/.vapor/pool.json</code>. Inner CLIs silence OSC 7501 output
        unless the host terminal answers <code>ESC ] 7501 ; ? BEL</code> at
        launch. Whenever the session runs outside Rex, the runner writes the
        capability reply back into the child PTY master on the terminal&rsquo;s
        behalf:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor-vt/src/osc7501.rs & crates/vapor/src/swap.rs"
        code={OSC_SPOOF_CODE}
      />

      <p>
        With that reply delivered over PTY stdin, Claude Code, Codex, and
        Antigravity emit working, idle, and{" "}
        blocked frames inside iTerm2, Alacritty, Kitty,{" "}
        tmux, and Linux SSH shells.
      </p>

      <RexHourglassStackFigure />

      <SectionHeading id="seven-pty-problems">
        Seven PTY problems between bytes and state
      </SectionHeading>

      <p>
        Wrapping an interactive coding agent inside a pseudo-terminal (
        PTY) connects your terminal window and the child CLI
        through a virtual terminal pair. That single byte pipe mixes visible
        text, cursor movement, window resizes, and hidden capability handshakes. Every
        misread escape byte corrupts rendering, drops keystrokes, or misfires an
        automated action. Seven specific systems problems shaped
        Vapor&rsquo;s virtual-terminal, provider, and command-line crates.
      </p>

      <h3 id="pty-1-raw-stdin">
        1. Raw-mode staircase newlines and terminal report chatter on stdin
      </h3>

      <ProseWithNote
        note={
          <MarginNote id="mn-raw-mode" term="Terminal raw mode" number={4}>
            Interactive CLIs disable kernel termios line buffering
            and automatic carriage returns so single keystrokes arrive
            immediately. If a wrapper crashes without restoring normal mode,
            shell output steps diagonally down the screen in staircase newlines
            with invisible typing.
          </MarginNote>
        }
      >
        <p>
          Ordinary shell commands wait until you press Enter before reading a
          line, and convert each newline into a carriage return plus line feed.
          Full-screen coding agents turn off that buffering by switching your
          terminal into{" "}
          <MarginTerm noteId="mn-raw-mode" number={4}>
            raw mode
          </MarginTerm>
          . A raw-mode guard calls <code>cfmakeraw</code> on standard input. It
          also installs async-signal-safe handlers for termination (SIGTERM),
          terminal hangup (SIGHUP), and quit (SIGQUIT), guarded by a
          non-blocking lock so a killed wrapper always restores your shell
          settings.
        </p>
      </ProseWithNote>

      <p>
        Raw mode exposes a second hazard on stdin. At startup, a
        child agent asks your terminal emulator what colors, mouse protocols,
        and keyboard extensions the window supports. Your terminal writes its
        answers onto the same stdin pipe as your typing.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-da1"
            term="DA1 & capability chatter"
            number={5}
          >
            At startup, a CLI sends query escapes asking what features the
            terminal supports. The emulator writes response bytes like{" "}
            <code>\x1b[?62;22c</code> (Primary Device Attributes, or DA1) onto
            stdin automatically, mixed
            directly alongside user keystrokes.
          </MarginNote>
        }
      >
        <p>
          Automatic replies include{" "}
          <MarginTerm noteId="mn-da1" number={5}>
            Primary Device Attributes (DA1)
          </MarginTerm>{" "}
          (<code>\x1b[?62;22c</code>), XTVERSION, Kitty keyboard flags (CSI ?
          flags u), and DECRPM. Terminals also inject cursor position reports,
          focus events (CSI I and CSI O), SGR mouse packets, and OSC
          4/10-19/52/7501 responses on stdin interleaved with your keystrokes.{" "}
          Vapor&rsquo;s input router forwards those packets to the child PTY
          without bumping its <code>last_typed_ms</code> timestamp, so terminal
          handshakes never masquerade as typing and stall autopilot
          continuation:
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor/src/swap.rs (InputRouter::forward)"
        code={TERMINAL_REPORT_CODE}
      />

      <ProseWithNote
        note={
          <MarginNote
            id="mn-decckm"
            term="DECCKM & bracketed paste"
            number={6}
          >
            Application Cursor Keys (DECCKM) switches the escape
            bytes sent by arrow keys. Bracketed paste wraps multi-line text in
            start and end markers so embedded newlines do not press Enter early.
            Vapor tracks both modes across swaps.
          </MarginNote>
        }
      >
        <p>
          Outbound bytes carry input-mode switches that must follow the active
          child across swaps. A mode tracker watches child output for{" "}
          <MarginTerm noteId="mn-decckm" number={6}>
            DECCKM and bracketed paste
          </MarginTerm>{" "}
          (<code>\x1b[?1h</code> and <code>\x1b[?2004h</code>). When DECCKM is
          enabled, automated arrow keys emit SS3 <code>\x1bOB</code> instead of
          CSI <code>\x1b[B</code>. When bracketed paste is enabled, multi-line
          continuation prompts wrap inside{" "}
          <code>\x1b[200~...\x1b[201~</code> so embedded newlines never submit a
          half-pasted prompt early.
        </p>
      </ProseWithNote>

      <h3 id="pty-2-geometry">
        2. 2D structural screen geometry and column-2 cursor disambiguation
      </h3>

      <p>
        A substring regex watching stdout for &quot;5-hour limit&quot; or
        &quot;trust this folder&quot; false-fires the moment an agent quotes an
        error in a commit message or reads its own test suite. Vapor&rsquo;s
        virtual screen, <code>VtScreen</code>, keeps a fixed 256-line
        scrollback ring and a 2D character grid verified for panic and bounds
        safety with Kani. It classifies screens by row geometry. A live dialog
        must be the bottom-most block under a full-width ─ rule, and a live
        Claude Code composer sits between two horizontal rules above the status
        rows.
      </p>

      <p>
        Idle input boxes also require cursor coordinates. When Claude Code
        renders <code>❯ Try &quot;fix lint errors&quot;</code>, it parks the
        cursor at <strong>column 2</strong> (on the T of Try, immediately after
        the ❯ pointer). If you type those exact words yourself, the cursor rests
        past the closing quote. The Claude Code classifier inspects the cursor
        position so a typed draft never classifies as an empty input box.
      </p>

      <h3 id="pty-3-settled">
        3. Synchronized frames, chunk splitting, and 100-to-44-column SIGWINCH
        tears
      </h3>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-sigwinch"
            term="SIGWINCH & resize tears"
            number={7}
          >
            SIGWINCH is the Unix signal delivered when a terminal
            pane changes rows or columns. Until the CLI finishes redrawing for
            the new width, the screen buffer holds old lines clipped or wrapped
            mid-word.
          </MarginNote>
        }
      >
        <p>
          Dragging a split divider narrower while an agent is drawing scrambles
          line wrapping before the program can re-layout its borders. POSIX read
          calls also split multi-byte UTF-8 glyphs and CSI or OSC sequences
          across arbitrary byte slices, verified in the virtual-terminal crate
          with proptest across randomized chunk sizes. Narrowing a pane from 100
          columns down to 44 columns sends an OS{" "}
          <MarginTerm noteId="mn-sigwinch" number={7}>
            SIGWINCH resize
          </MarginTerm>
          , leaving clipped 44-column remnants in the grid until the child TUI
          redraws. The screen records a resize epoch on each resize and suspends
          classification until fresh glyphs arrive.
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor-vt/src/classify.rs & crates/vapor-vt/src/folder_question.rs"
        code={VT_SETTLED_SERVO_CODE}
      />

      <ProseWithNote
        note={
          <MarginNote id="mn-dec-2026" term="DEC Mode 2026" number={8}>
            DEC Private Mode 2026 works like game double-buffering for
            terminals. A CLI sends begin-frame before erasing and redrawing
            rows, then end-frame when finished, letting Vapor skip half-drawn
            screens.
          </MarginNote>
        }
      >
        <p>
          Even when pane dimensions stay fixed, reading a terminal grid
          mid-repaint catches half of an erased menu beside half of a new
          composer. Modern TUIs bracket each screen repaint inside{" "}
          <MarginTerm noteId="mn-dec-2026" number={8}>
            DEC Private Mode 2026
          </MarginTerm>{" "}
          (<code>\x1b[?2026h</code> to begin a frame and{" "}
          <code>\x1b[?2026l</code> to end it). A settled check requires that no
          synchronized frame is open, the parser is in its ground state, no
          partial UTF-8 sequence is pending, and the grid has been redrawn since
          the last resize, while ignoring SGR-only spinner color ticks.
        </p>
      </ProseWithNote>

      <h3 id="pty-4-servo">
        4. Closed-loop 1-key visual servoing across incompatible defaults
      </h3>

      <p>
        Startup workspace-trust dialogs differ across vendors in a hazardous
        way. Claude Code opens with its pointer ❯ on row 0 (&quot;1. No,
        exit&quot;), whereas Codex and Antigravity open with ❯ on row 0
        (&quot;Yes&quot;). Sending a blind <code>\r</code> exits Claude Code;
        sending a blind Down plus Enter macro declines Codex. The
        folder-question parser checks displayed paths against the canonicalized
        allow-list, resolving macOS symlinks between /tmp and /private/tmp and
        Codex middle-ellipsis shortening. Under default pacing, the folder
        answerer waits 250ms on a settled &quot;❯ 1. No, exit&quot; reading,
        sends <code>\x1b[B</code>, waits 550ms (settle plus per-move delay) on
        &quot;❯ 2. Yes, I trust this folder&quot;, and sends{" "}
        <code>\r</code>.
      </p>

      <h3 id="pty-5-jsonl">
        5. Single-candidate JSONL pairing and TurnFailure hashing
      </h3>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-jsonl-inode"
            term="JSONL rollouts & inodes"
            number={9}
          >
            Claude Code and Codex append each conversation turn as one JSON line
            inside a local .jsonl rollout file. Vapor records the
            file&rsquo;s Unix inode number and byte length before starting a
            swap to detect late writes.
          </MarginNote>
        }
      >
        <p>
          Neither Claude Code nor Codex provides a flag naming the on-disk{" "}
          <MarginTerm noteId="mn-jsonl-inode" number={9}>
            .jsonl rollout file
          </MarginTerm>{" "}
          owned by a child PID. A session lookup scans regular .jsonl files
          modified since two seconds before the child started, under{" "}
          <code>CLAUDE_CONFIG_DIR/projects/&lt;slug&gt;</code> or{" "}
          <code>CODEX_HOME/sessions/</code>. It returns nothing whenever there is
          not exactly one candidate. When two panes share a repository under one
          login, refusing ambiguity guarantees Vapor never acts on a
          neighbor&rsquo;s conversation.
        </p>
      </ProseWithNote>

      <p>
        On uniquely paired transcripts, the turn-failure parsers for Claude Code
        and Codex read the trailing 512 KiB into a failure record tagged
        transient or usage-limit. Each failure ID hashes the provider,
        timestamp, and extra fields with SHA-256, falling back to provider and
        line only when a record lacks an RFC 3339 timestamp. Transient HTTP 529
        overloads or sleep disconnects retry via 15s * 2^k exponential backoff,
        whereas usage-limit failures trigger account rotation.
      </p>

      <h3 id="pty-6-probes">
        6. Zero-turn, hook-isolated background usage probes
      </h3>

      <p>
        Accurate pre-dispatch ranking requires fresh quota headroom without
        spending tokens or firing repository side effects. vapord polls enrolled
        accounts concurrently in a Tokio JoinSet capped at an 8-second timeout.
        It runs <code>agy usage --json</code> with{" "}
        <code>AGY_CLI_DISABLE_AUTO_UPDATE=true</code>. For Codex, it calls{" "}
        <code>account/rateLimits/read</code> on the app server over stdio
        JSON-RPC. For Claude Code, it invokes{" "}
        <code>claude -p /usage --max-turns 0</code> with 15 isolation arguments:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor-providers/src/claude_usage.rs"
        code={CLAUDE_PROBE_FLAGS_CODE}
      />

      <h3 id="pty-7-shadow">
        7. Off-screen shadow startup and NoStaleOriginalStop
      </h3>

      <p>
        Killing Child A when a limit banner appears flashes a blank pane,
        strands you if Child B is out of quota, and risks stopping a renewed
        session. Vapor solves all three by keeping Child A live on screen while
        booting Child B to a ready prompt off-screen inside{" "}
        <code>pending_pty</code>.
      </p>

      <SectionHeading id="shadow-pty-rotation">
        Rotating accounts off-screen inside one pane
      </SectionHeading>

      <p>
        When a session inside Rex block b9 hits a usage limit, the session
        runner drives a TLA+ state-machine specification whose properties are
        NoStaleOriginalStop, KeepTypedReplacement, NoLostQueuedPrompts, and
        MonotonicSwapEpoch. For Codex accounts with a banked reset offer, the
        reset-claim handler attempts inline redemption over Codex app-server
        JSON-RPC first so the session continues without spawning a second
        process.
      </p>

      <ProseWithNote
        note={
          <MarginNote id="mn-fixed-rank" term="Six-field RankKey" number={10}>
            RankKey sorts accounts with 128-bit integers instead of
            floats. It demotes seats at or above 90% five-hour usage, prefers
            spare quota expiring soonest per active lease, and breaks ties by
            remaining basis points and account ID.
          </MarginNote>
        }
      >
        <p>
          When rotation moves to a backup seat, the pool ledger orders eligible
          accounts by a{" "}
          <MarginTerm noteId="mn-fixed-rank" number={10}>
            six-field lexicographic rank key
          </MarginTerm>
          . Its first three fields are a 5-hour demotion flag (5-hour usage
          &gt;= 90 percent), a bucket (Spare &lt; Unknown &lt; Even &lt; Short),
          and a reversed 128-bit spare score scaled by 10^12. Ties break on
          active sessions, remaining basis points, and account ID. Strict total
          ordering, 5-hour demotion, and bucket priority are proven in Lean 4.
          When a queued prompt carries an image such as{" "}
          <code>[Image #1]</code> that an account cannot accept, the allocator
          skips CLI adapters that lack image-attachment handoff.
        </p>
      </ProseWithNote>

      <RexSwapTimelineFigure />

      <ProseWithNote
        note={
          <MarginNote
            id="mn-no-stale-stop"
            term="NoStaleOriginalStop"
            number={11}
          >
            Verified with TLC against the rotation specification,{" "}
            NoStaleOriginalStop re-checks the original session
            right before swap commit. Vapor stops that process only when its
            screen stays rate-limited and its transcript watermark has not
            advanced.
          </MarginNote>
        }
      >
        <p>
          Vapor captures a transcript watermark (path, inode, and byte length)
          on Child A&rsquo;s rollout file and writes{" "}
          <code>handoff-&lt;id&gt;.json</code> with owner-only (0600) permissions
          (20 turns plus an 80-line VtScreen tail). It then spawns Child B
          inside the pending PTY at Child A&rsquo;s exact rows and columns,
          while the replacement-admission check servos Child B&rsquo;s startup
          prompt across two settled epochs (0.56s to 1.46s under default pacing)
          to an empty input box. Right before commit at 1.65s, a pre-stop check
          enforces{" "}
          <MarginTerm noteId="mn-no-stale-stop" number={11}>
            NoStaleOriginalStop
          </MarginTerm>
          :
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor/src/swap.rs (CheckOriginalBeforeStop & CommitInPlaceSwap)"
        code={SWAP_COMMIT_CODE}
      />

      <p>
        If draining the active output clears the limit (or if a tracked
        transcript watermark advanced while Child B was booting), Vapor aborts
        the swap. It retires the pending PTY, removes the staged handoff file,
        releases the backup lease, and leaves Child A running. Otherwise, Child
        A is reaped, the pending PTY becomes the active session, the input
        router retargets the shared PTY writer, and Vapor prints{" "}
        <code>── Continued on claude:work ──</code>. The swap epoch increments,
        and every prompt you typed during the 1.65-second window drains into
        Child B (NoLostQueuedPrompts). If claude:work also reports a limit
        during replacement admission, a replacement-limited event retires the
        pending PTY off-screen and advances to the next ranked account without
        blanking Rex block b9.
      </p>

      <SectionHeading id="non-goals">
        What Vapor leaves to your terminal and editor
      </SectionHeading>

      <p>
        Outer harnesses bloat when they try to become your IDE, your Git client,
        your terminal emulator, and your cloud billing middleman at once. Vapor
        refuses four jobs by design:
      </p>

      <ul>
        <li>
          <strong>Not a code editor or diff viewer.</strong> Write code and
          inspect diffs in Zed, Cursor, Neovim, or GitHub pull requests where
          language servers and review tools belong.
        </li>
        <li>
          <strong>Not a Git-worktree GUI.</strong> If you want visual branch
          cards and diff panels in Conductor or{" "}
          T3 Code, set their agent command to{" "}
          <code>vapor claude</code> or <code>vapor codex</code> for pooled
          rotation. If you prefer tiled terminal splits, dispatch directly into
          Rex.
        </li>
        <li>
          <strong>Not a forked terminal binary.</strong> Vapor pairs with
          Superlogical Rex for libghostty GPU rendering, persistent
          remote muxing, <code>rex forward</code>, and 2x2 task splits. It runs
          with identical continuity guarantees inside Ghostty, iTerm2, Kitty,
          Alacritty, tmux, and SSH.
        </li>
        <li>
          <strong>Not an HTTP model proxy.</strong> Prompts, tool outputs, and
          OAuth credentials travel directly from unmodified claude,{" "}
          codex, and agy binaries to Anthropic,
          OpenAI, and Google over TLS.
        </li>
        <li>
          <strong>Two rotation boundaries.</strong> Antigravity lacks a
          machine-readable quota stop, so <code>vapor agy</code> selects your
          healthiest login at launch without mid-session swapping. On Claude
          Code and Codex, an interrupted stream restarts on the replacement
          account from the last saved turn.
        </li>
      </ul>

      <p>
        Check pool headroom, inspect Rex state, route a task into a Rex 2x2
        split, or supervise a session in any terminal:
      </p>

      <CodeBlock
        lang="sh"
        title="Terminal receipt · vapor@c5f2c86"
        code={RECEIPT_COMMANDS}
      />
    </>
  ),
};
