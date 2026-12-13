// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { type WorkerEnv } from "../../apps/web/src/worker.ts";
import { createSqliteD1Shim } from "./relay-runtime.ts";
import { migration } from "./spaces.ts";

export const origin = "https://spaces.test";
export const session = (person: string) => "test-session-" + person;

export function spacesWorker() {
  const { db, d1 } = createSqliteD1Shim();
  db.exec(migration);
  const now = 1_800_000_000_000;
  const env: WorkerEnv = {
    DB: d1, AUTH_MODE: "live", APP_ORIGIN: origin, SPACES_ENABLED: "1", __clock: { nowMs: () => now },
  };
  function signIn(person: string) {
    db.prepare("INSERT INTO users VALUES (?, ?, 1, 1)").run(person, person + "@example.test");
    db.prepare("INSERT INTO sessions VALUES (?, ?, 1, ?, ?, NULL)").run(session(person), person, now - 1, now + 86_400_000);
  }
  return { db, env, signIn };
}
