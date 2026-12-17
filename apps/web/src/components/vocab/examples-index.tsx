// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { overlayExamples } from "./OverlayExamples";
import { controlExamples } from "./ControlExamples";
import { fileExamples } from "./FileExamples";
import { layoutExamples } from "./LayoutExamples";
import { motionExamples } from "./MotionExamples";
import { surfaceExamples } from "./SurfaceExamples";
import { interactionExamples } from "./InteractionExamples";
import { defectExamples } from "./DefectExamples";

export const examples = {
  ...overlayExamples, ...controlExamples, ...fileExamples, ...layoutExamples,
  ...motionExamples, ...surfaceExamples, ...interactionExamples, ...defectExamples,
};
