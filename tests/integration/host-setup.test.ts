// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { DOC_PAGES } from "../../apps/web/src/data/docs.ts";
import { BROWSER_SETUP, CLI_QUICK_SETUP, MAC_HOST_SETUP, MAC_VERSION } from "../../apps/web/src/data/product.ts";
import { CLI_SETUP } from "../../apps/web/src/data/terminal-examples.ts";
import { buildWorkstationBootstrap } from "../../apps/web/src/data/tools/catalog.ts";

// No network, sign-ins, service, or app launch. A partial response contains
// valid shell so the test can tell if a failed transfer was executed.
const stubs = `
curl() {
  test "$1" = -fsSL && test "$2" = "https://raw.githubusercontent.com/vaportown/vapor-mac/v${MAC_VERSION}/scripts/install.sh" || return 2
  if test "$FAIL" = empty; then return 0; fi
  printf '%s\\n' 'echo "install $*"' 'test "$FAIL" != install'
  test "$FAIL" != download
}
vapor() {
  test "$PATH" = "$HOME/.local/bin:/usr/bin:/bin" || return 3
  echo "$*"
  test "$FAIL" != "$*"
}
open() { echo "open $*"; }
`;

test("Mac setup stops at the first failure and leaves the app launch to Finder", () => {
  const guide = DOC_PAGES.find((page) => page.slug === "mac-app")!;
  const setup = guide.sections.find((section) => section.terminal)!.terminal!;
  assert.deepEqual(setup.commands, [MAC_HOST_SETUP]);
  const order = [
    `install --version ${MAC_VERSION} --with-vapor --start-new-host`,
    "daemon status", "harness import", "harness status",
  ];
  for (const [source, commands] of [["host", MAC_HOST_SETUP], ["guide", setup.commands.join("\n")]] as const) {
    for (const [failure, count] of [
      ["download", 0], ["empty", 0], ["install", 1], ["daemon status", 2],
      ["harness import", 3], ["harness status", 4], ["none", 4],
    ] as const) {
      const run = spawnSync("/bin/sh", ["-c", stubs + commands], {
        env: { HOME: "/example home", PATH: "/usr/bin:/bin", FAIL: failure },
        encoding: "utf8",
      });
      assert.ifError(run.error);
      const label = `${failure}, source=${source}: ${run.stderr}`;
      assert.deepEqual(run.stdout.trim().split("\n").filter(Boolean), order.slice(0, count), label);
      assert.equal(run.status === 0, failure === "none", label);
    }
  }
});

// A preinstalled executable must never mask a broken download. Run the same
// copied commands against local stand-ins. No sign-in or service is started.
const fixture = `
curl() {
  test "$1" = -fsSL || return 2
  case "$2" in
    https://vapor.town/install.sh|https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh) app=cli ;;
    https://raw.githubusercontent.com/vaportown/vapor-browser/main/scripts/install.sh) app=browser ;;
    https://claude.ai/install.sh) app=claude ;;
    https://antigravity.google/cli/install.sh) app=agy ;;
    *) return 2 ;;
  esac
  test "$FAIL" = "$app empty" && return 0
  printf '%s\\n' "echo '$app installer'" "test \\"\\$FAIL\\" != '$app installer' || exit 1"
  printf '%s\\n' 'case "$*" in "") ;; --no-agent-rules) : ;; --open) echo "open vapor" && test "$FAIL" != "open vapor" ;; *) exit 2 ;; esac'
  test "$FAIL" != "$app download"
}
step() {
  test "$PATH" = "$HOME/.local/bin:/usr/bin:/bin" || return 3
  echo "$*"
  test "$FAIL" != "$*"
}
vapor() { step "vapor $*"; }
alias vapor-browser='step browser'
mkdir() {
  if test "$FAIL" = occupied && test "$*" = "-m 700 $HOME/.codex-seats/seat-2"; then return 1; fi
  return 0
}
npm() { step npm; }
codex() {
  if test -n "$CODEX_HOME"; then step "second login"; else step "codex login"; fi
}
claude() { step "claude $*"; }
agy() { step "agy $*"; }
`;

function runSetup(commands: string, failure: string, expected: readonly string[]) {
  const run = spawnSync("/bin/sh", ["-c", fixture + commands], {
    env: { HOME: "/example home", PATH: "/usr/bin:/bin", FAIL: failure },
    encoding: "utf8",
  });
  assert.ifError(run.error);
  const label = `${failure}: ${run.stderr}`;
  assert.deepEqual(run.stdout.trim().split("\n").filter(Boolean), expected, label);
  assert.equal(run.status === 0, failure === "none", label);
}

test("CLI setup verifies the download and service before importing any sign-ins", () => {
  const cli = ["cli installer", "vapor --version"];
  const full = [...cli, "vapor daemon install", "vapor daemon status", "vapor harness import", "vapor harness status"];
  for (const [command, order] of [
    [CLI_SETUP.install.code, cli],
    [CLI_QUICK_SETUP, ["cli installer", "open vapor"]],
    [[CLI_SETUP.install, CLI_SETUP.managed, CLI_SETUP.import].map(step => step.code).join(" &&\n"), full],
    [BROWSER_SETUP, ["browser installer", "browser service install", "browser health"]],
  ] as const) {
    for (const failure of ["empty", "download"]) {
      runSetup(command, order[0].split(" ")[0] + " " + failure, []);
    }
    order.forEach((failure, index) => runSetup(command, failure, order.slice(0, index + 1)));
    runSetup(command, "none", order);
  }
});

test("a failed installer or login stops a generated workstation script", () => {
  const { installScript } = buildWorkstationBootstrap({
    platform: "macos-arm64", harnesses: ["claude", "codex", "agy"], seatsPerHarness: 2,
    includeVaporBrowser: true, includeVaporTrail: true,
  });
  const clients = ["claude installer", "claude auth login", "npm", "codex login", "agy installer", "agy login"];
  runSetup(installScript, "claude download", []);
  runSetup(installScript, "npm", clients.slice(0, 3));
  runSetup(installScript, "agy empty", clients.slice(0, 4));
  runSetup(installScript, "agy download", clients.slice(0, 4));
  runSetup(installScript, "cli download", clients);
  const service = [...clients, "cli installer", "vapor daemon install", "vapor daemon status"];
  runSetup(installScript, "vapor daemon status", service);
  runSetup(installScript, "vapor harness import", [...service, "vapor harness import"]);
  const profiles = [...service, "vapor harness import", "vapor harness status", "claude auth login",
    "vapor harness add --id claude:seat-2 --provider claude --label seat-2 --config-dir /example home/.claude-seats/seat-2", "second login"];
  runSetup(installScript, "occupied", profiles.slice(0, -1));
  runSetup(installScript, "second login", profiles);
  const installed = [...profiles,
    "vapor harness add --id codex:seat-2 --provider codex --label seat-2 --config-dir /example home/.codex-seats/seat-2",
    "vapor harness status", "browser installer", "browser service install", "browser health"];
  runSetup(installScript, "browser download", installed.slice(0, -3));
  runSetup(installScript, "none", [...installed, "vapor trail --version", "vapor trail sync", "vapor trail status"]);
});

test("a direct link from Cargo gives the check and both Linux paths before import", () => {
  const section = DOC_PAGES.find(page => page.slug === "getting-started")?.sections.find(s => s.id === "start-service");
  assert.ok(section);
  const guide = [...(section.paragraphs ?? []), ...(section.bullets ?? [])].join("\n");
  assert.ok(guide.includes("~/.cargo/bin") && guide.includes("PATH"));
  assert.match(guide, /vapor daemon status.*HTTP \/v1\/health/s);
  assert.ok(guide.includes("`vapord --state ~/.config/vapor/pool.json`"));
  assert.ok(section.codeBlocks?.some(block => block.code === "~/.local/bin/vapord --state ~/.config/vapor/pool.json"));
});
