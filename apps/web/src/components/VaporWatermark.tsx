// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useMemo } from "react";
import { CANONICAL_VAPOR_ICON_PARAMS } from "../lib/vapor-icon";
import { prepareMark, VaporIconMark } from "./VaporMark";

const params = {
  ...CANONICAL_VAPOR_ICON_PARAMS,
  seed: 11,
  flow: 1.02,
  spread: 1,
  thickness: 4.4,
  cutout: 3.1,
};

export function VaporWatermark() {
  const mark = useMemo(() => prepareMark(params), []);
  return (
    <div className="vapor-watermark" aria-hidden="true">
      <VaporIconMark rendered={mark} size={270} />
    </div>
  );
}
