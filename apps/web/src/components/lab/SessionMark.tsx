// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { memo } from "react";
import { avatarPath, type Session } from "../../data/session-replay";

export const SessionMark = memo(function SessionMark({ id }: { id: string }) {
  return (
    <svg className="ss-avatar" viewBox="0 0 9 9" focusable="false" aria-hidden="true" shapeRendering="crispEdges">
      <path fill="currentColor" d={avatarPath(id)} />
    </svg>
  );
});

const signs = {
  working: "M3 6v4m4-8v12m4-9v6",
  ready: "M7 2a5 5 0 1 1 0 10A5 5 0 1 1 7 2Z",
  followup: "M2 5h7a3 3 0 0 1 0 6H6M5 2 2 5l3 3",
  reported: "m2 7 3 3 7-7",
  unknown: "M4.5 4.5a2.5 2.5 0 1 1 4.2 1.9L7 8v.5m0 3v.4",
  exited: "M3 3h8v8H3z",
  failed: "m3 3 8 8m0-8-8 8",
  attention: "M7 2v6m0 3v1",
  draft: "M4 12V2M4 9a7 7 0 0 0 7-7M8 2h3v3",
};

export function StateMark({ state }: { state: Session["state"] }) {
  return (
    <svg className="ss-state" viewBox="0 0 14 14" focusable="false" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
        strokeLinejoin="round" d={signs[state]} />
    </svg>
  );
}
