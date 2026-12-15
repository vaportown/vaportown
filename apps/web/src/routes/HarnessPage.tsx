// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useLocation } from "@tanstack/react-router";
import { CliContent } from "../components/CliContent";
import { TerminalTour } from "../components/TerminalTour";

export function HarnessPage() {
  const hash = useLocation({ select: location => location.hash });
  return <CliContent forgesOpen={hash === "forges"} tour={
    <div className="session-tour">
      <TerminalTour key={hash} initial={hash === "limits" ? 1 : 0} />
    </div>
  } />;
}
