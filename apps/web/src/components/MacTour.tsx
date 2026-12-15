// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { MacMenuBar } from "@vaportown/mockups/mac-window";
import type { Reply } from "./PhoneTour";
import { TOUR, TOUR_TIME } from "../data/tour";
import { EnlargeIcon, TourControls, TourZoom, useTour } from "./TourControls";
import "./session-tour.css";

const macViews = [
  {
    label: "Send a prompt", short: "Prompt", shot: "draft", caption: TOUR.dispatch,
    desktopAlt: "The checkout request is ready to send to Claude from the desktop app.",
    panelAlt: "The same prompt is ready in the Mac menu bar.",
  },
  {
    label: "Open a session", short: "Session", shot: "started", caption: TOUR.sessions,
    desktopAlt: "Fix mobile checkout opens next to four other sessions. Claude is investigating the Pay button.",
    panelAlt: "The menu bar shows the checkout fix in progress.",
  },
  {
    label: "Check usage", short: "Usage", shot: "usage", caption: TOUR.usage,
    desktopAlt: "Logins shows the remaining five-hour and weekly allowances and the next reset for each login.",
    panelAlt: "Claude personal has reached a limit. Claude work has 66% of its five-hour allowance left.",
  },
] as const;

const frames = [
  { chapter: 0, ms: 5800 },
  { chapter: 1, ms: 6200 },
  { chapter: 2, ms: 0 },
] as const;

type Surface = "desktop" | "menu";

export function MacTour({ reply }: { readonly reply?: Reply }) {
  const playback = useTour(frames, reply ? 1 : 0, !reply);
  const { stage, seek, index, pause } = playback;
  const view = reply && index === 1 ? {
    shot: reply,
    caption: "The reply you sent from iPhone is back on the Mac. Open the session to follow the fix.",
    desktopAlt: reply === "answer"
      ? "The agent moved Pay above the keyboard and is testing the fix."
      : "The agent is reviewing your reply in Fix mobile checkout.",
    panelAlt: "Fix mobile checkout is active again in the menu bar.",
  } : macViews[index]!;
  const [detail, setDetail] = useState<Surface | null>(null);
  const [compactView, setCompactView] = useState<Surface>(reply ? "desktop" : "menu");
  const title = detail === "desktop" ? "Desktop window" : "Menu bar panel";

  function shot(surface: Surface) {
    const desktop = surface === "desktop";
    return (
      <img src={"/product/tour/" + surface + "-" + view.shot + ".webp"}
        alt={desktop ? view.desktopAlt : view.panelAlt} width={desktop ? 876 : 396}
        height={desktop ? 588 : 516} loading="eager" decoding="async" />
    );
  }

  return <>
    <div className="sl-desktop tour-mac" ref={stage} data-wallpaper="indigo" data-shot="desktop-and-menu"
      data-view={index} data-compact={compactView} onFocus={pause}>
      <MacMenuBar app="Vapor" time={TOUR_TIME} activeVapor={compactView === "menu"} />
      {(["desktop", "menu"] as const).map(surface => (
        <button className={"tour-" + surface} type="button" key={surface}
          aria-label={surface === "desktop" ? "Enlarge the desktop window" : "Enlarge the menu bar panel"}
          aria-haspopup="dialog" onClick={() => { pause(); setDetail(surface); }}>
          {shot(surface)}
          <EnlargeIcon />
        </button>
      ))}
      <div className="tour-compact" role="group" aria-label="Mac window">
        <button type="button" aria-pressed={compactView === "desktop"} onClick={() => setCompactView("desktop")}>Desktop</button>
        <button type="button" aria-pressed={compactView === "menu"} onClick={() => setCompactView("menu")}>Menu bar</button>
        <button type="button" aria-label="Enlarge preview" title="Enlarge" aria-haspopup="dialog"
          onClick={() => { pause(); setDetail(compactView); }}>
          <EnlargeIcon />
        </button>
      </div>
    </div>
    <TourControls label="Mac views" chapters={macViews} current={index} select={seek} playback={playback} caption={view.caption} />
    {detail && (
      <TourZoom title={title} onClose={() => setDetail(null)}>
        {shot(detail)}
      </TourZoom>
    )}
  </>;
}
