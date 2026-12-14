// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { DOC_PAGES } from "../../apps/web/src/data/docs.ts";
import { MAC_HOST_SETUP, MAC_VERSION } from "../../apps/web/src/data/product.ts";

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
