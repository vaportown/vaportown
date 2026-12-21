import type { Textile } from "./fitness-fabric-presets";

// Relative directions and curvature response estimated from five
// swatches. Row order is the 0° and 90° secant samples b0..b4, at
// five curvature stations, rounded to three significant digits.
// Wang et al., SIGGRAPH 2011, §3.2 and supplementary tables.
// https://jamesobrien.com/papers/Wang-DDE-2011-08/material_parameters.pdf
// These ratios modulate the calibrated grid stiffness. The reduced
// spring model does not reproduce the paper's triangle force law.
const measured={
  denim:[[64.2,60.3,60.9,62.4,19.8],[97,108,113,121,79.8]],
  ponte:[[36.3,49.6,45.7,47.4,20.7],[37.2,34.1,33.2,34.7,10.4]],
  rib:[[46.2,63.1,83.2,97.6,80.7],[32.2,37.3,38.8,39.8,30.4]],
  interlock:[[23.2,32.9,34.4,39,23.4],[14.3,7.05,14.5,24.7,19.4]],
  swim:[[60.2,56.4,69.7,55.3,34.7],[51,50.7,50.6,50,24.6]],
} as const;

// Optional numeric references survive structured cloning in the worker.
// Keep the original response's scalar properties independent of the cut.
const swatches=[measured.denim,measured.ponte,measured.rib,measured.interlock,measured.swim];
export function bendCurves(cloth:Textile) {
  const test=cloth.sample && swatches[cloth.sample-1];
  if(test) {
    const mean=(test[0][0]+test[1][0])*.5;
    return test.map(row=>Float64Array.from(row,k=>k/mean));
  }
  // For unmeasured fabrics, use a mild directional bias from the two
  // yarn stiffnesses. Thicker folds tighten as the radius decreases.
  const contrast=.37*(cloth.warp-cloth.weft)/(cloth.warp+cloth.weft);
  const tighten=Math.min(.82,cloth.thickness*216);
  return [1+contrast,1-contrast].map(gain=>
    Float64Array.from([0,.0625,.25,.5625,1],q=>gain*(1+q*tighten)));
}
