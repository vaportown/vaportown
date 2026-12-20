// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect } from "react";
import { trackBenchmarkAction } from "./analytics";
import { SNAPSHOT, type BenchmarkAction, type Landing } from "../data/aicharts";

// One event per public selection and action during this document's lifetime.
// A calculator reset, a second keystroke, and React's effect replay are not visits.
const seen = new Set<string>();
function record(landing: Landing, action: BenchmarkAction) {
  const key = [landing.placement, landing.model, landing.other, action].join("/");
  if (seen.has(key)) return;
  seen.add(key);
  // Keep the model catalog in the comparison and calculator routes.
  void trackBenchmarkAction(action, landing, SNAPSHOT);
}

export function useBenchmarkActions(landing: Landing | undefined) {
  useEffect(() => {
    if (landing) record(landing, landing.other ? "rates_opened" : "calculator_opened");
  }, [landing]);
  return () => {
    if (landing) record(landing, landing.other ? "command_copied" : "workload_edited");
  };
}
