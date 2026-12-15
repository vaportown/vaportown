// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useState } from "react";
import { Tabs } from "@vaportown/ui";
import { TOUR } from "../data/tour";
import { MacTour } from "./MacTour";
import { PhoneTour, type Reply } from "./PhoneTour";
import { TerminalTour } from "./TerminalTour";

type Device = "mac" | "terminal" | "phone";

function fromHash(device: Device) {
  switch (window.location.hash) {
    case "#ios": return "phone";
    case "#limits":
    case "#resets": return "terminal";
    case "#menu":
    case "#tour": return "mac";
    default: return device;
  }
}

export function SessionTour({ initial = "mac" }: { readonly initial?: Device }) {
  const [device, select] = useState<string>(() => fromHash(initial));
  const [reply, setReply] = useState<Reply>();
  useEffect(() => {
    const navigate = () => select(fromHash(initial));
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, [initial]);
  return (
    <Tabs ariaLabel="App tour" className="session-tour" selectedKey={device} onSelectionChange={select}
      items={[
        { id: "mac", anchorId: "tour", label: "Mac app", content: <MacTour reply={reply} /> },
        { id: "terminal", label: "Terminal", content: <TerminalTour key={window.location.hash} initial={window.location.hash === "#limits" ? 1 : 0} /> },
        {
          id: "phone", label: "iPhone", keepMounted: true,
          content: <>
            <PhoneTour onReply={setReply} onViewMac={() => select("mac")} />
            <p className="ps-note">{TOUR.phone}</p>
          </>,
        },
      ]}
    />
  );
}
