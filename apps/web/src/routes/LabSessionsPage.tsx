// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { LabNav } from "../components/lab/LabNav";
import { SessionBoard } from "../components/lab/SessionBoard";
import type { Replay } from "../data/session-replay";
import replay from "../data/session-map.generated.json";
import "../styles/lab.css";
import "../styles/session-board.css";

export function LabSessionsPage() {
  return (
    <>
      <LabNav active="sessions" />
      <SessionBoard replay={replay as Replay} initial="vapor-music-40" />
    </>
  );
}
