// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { districtAt, type District } from "./district-file";
import type { Position } from "./places";

// U.S. Census Bureau QuickFacts, Age and Sex, December 2026 snapshot.
// Columns in order: under 5, under 18, 65 and older, all in percent.
// These are citywide resident shares. Use them only to vary the cast
// inside the corresponding map extract, independently of venue or job.
function ages(under5:number,under18:number,over65:number){
  // The pedestrian rig represents unassisted walkers of school age and up.
  return {youth:(under18-under5)/(100-under5),older:over65/(100-under5)};
}
const extracts:Partial<Record<District,ReturnType<typeof ages>>>={
  // https://www.census.gov/quickfacts/fact/table/sanfranciscocitycalifornia/AGE135223
  SanFrancisco:ages(4.1,13.7,17.6),
  // https://www.census.gov/quickfacts/fact/table/newyorkcitynewyork/PST045219
  NewYork:ages(5.7,20.2,16.6),
  // https://www.census.gov/quickfacts/fact/table/sanjuanmunicipiopuertorico/HSD410224
  SanJuan:ages(2.9,13.5,25.7),
};

// Keep the default figures when there is no matching survey.
const fallback={youth:0,older:0};
export function ageMix(position?:Position) {
  const district=position && districtAt(position);
  return district && extracts[district] || fallback;
}
