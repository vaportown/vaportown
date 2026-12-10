// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import "@vaportown/mockups/styles.css";
import { MacMenuBar } from "@vaportown/mockups/mac-window";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  RexWindow,
  getScenarioById,
  getThemeById,
  useReducedMotion,
  useStageVisibility,
  type EvaluatedScene,
} from "@vaportown/mockups/2d";

export interface LiveMockupFrameProps {
  readonly scenarioId: "multi-agent-fleet" | "in-place-rotation" | "codex-reset-claim";
  readonly wallpaper?: "indigo" | "sage" | "amber";
  readonly showControls?: boolean;
  readonly startMs?: number;
  readonly initialThemeId?: string;
  readonly menuBarStatus?: string;
  readonly showDesktopChrome?: boolean;
}

export function LiveMockupFrame({
  scenarioId,
  initialThemeId = "tokyo-night",
  wallpaper = "indigo",
  showDesktopChrome = true,
  showControls = true,
  startMs = 0,
  menuBarStatus = "vapor · 3 ready",
}: LiveMockupFrameProps) {
  const scenario = useMemo(() => getScenarioById(scenarioId), [scenarioId]);
  const [themeId, setThemeId] = useState(initialThemeId);
  const [playing, setPlaying] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const visible = useStageVisibility(containerRef);
  const reducedMotion = useReducedMotion();

  const initialTimeMs = reducedMotion
    ? Math.round(scenario.durationMs * 0.58)
    : startMs;
  const timeMsRef = useRef(initialTimeMs);
  const [scene, setScene] = useState<EvaluatedScene>(() =>
    scenario.evaluate(initialTimeMs),
  );
  const sceneRevRef = useRef(scene.revisionKey);

  useEffect(() => {
    const targetTimeMs = reducedMotion
      ? Math.round(scenario.durationMs * 0.58)
      : startMs;
    timeMsRef.current = targetTimeMs;
    const nextScene = scenario.evaluate(targetTimeMs);
    if (nextScene.revisionKey !== sceneRevRef.current) {
      sceneRevRef.current = nextScene.revisionKey;
      setScene(nextScene);
    }
  }, [scenario, startMs, reducedMotion]);

  useEffect(() => {
    if (!playing || !visible || reducedMotion || scenario.durationMs <= 0) {
      return;
    }

    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(Math.max(now - last, 0), 100);
      last = now;
      timeMsRef.current = (timeMsRef.current + dt) % scenario.durationMs;
      const nextScene = scenario.evaluate(timeMsRef.current);
      if (nextScene.revisionKey !== sceneRevRef.current) {
        sceneRevRef.current = nextScene.revisionKey;
        setScene(nextScene);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, visible, reducedMotion, scenario]);

  const theme = useMemo(() => getThemeById(themeId), [themeId]);

  const windowNode = (
    <div
      className="sl-window-wrap"
      data-playing={playing && visible ? "true" : "false"}
    >
      <RexWindow scene={scene} theme={theme} />
      {playing && visible && !reducedMotion ? (
        <div className="sl-screen-overlay" aria-hidden="true">
          <span className="sl-screen-band" />
        </div>
      ) : null}
    </div>
  );

  return (
    <div ref={containerRef}>
      {showDesktopChrome ? (
        <div className="sl-desktop" data-wallpaper={wallpaper}>
          <MacMenuBar status={menuBarStatus} />
          {windowNode}
        </div>
      ) : (
        windowNode
      )}

      {showControls && (
        <div className="sl-mockup-caption-bar">
          <span className="font-mono" style={{ fontSize: 12 }}>
            {scene.phaseLabel}
          </span>
          <div className="sl-mockup-controls">
            <button
              type="button"
              className="sl-chip-btn"
              onClick={() => setPlaying((p) => !p)}
            >
              {playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              className="sl-chip-btn"
              data-active={themeId === "tokyo-night"}
              onClick={() => setThemeId("tokyo-night")}
            >
              Dark
            </button>
            <button
              type="button"
              className="sl-chip-btn"
              data-active={themeId === "catppuccin-latte"}
              onClick={() => setThemeId("catppuccin-latte")}
            >
              Light
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
