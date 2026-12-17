// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { DiurnalOceanLab, FresnelLab, OceanPipelineLab, WaveOctavesLab } from "../../components/blog/OceanTutorialLabs";
import { essay } from "./essay";
import { REALTIME_OCEAN_SIMULATION_ARTICLE } from "./manifest";

const opening = `Why does the brightest strip of light on the ocean break into a hundred little pieces?

Each patch of water acts like a tilted mirror. Only a few patches face the right way to send the sun toward your eye. A small ripple can turn one of those patches away without moving the crest beneath it very far.

You can see both effects in the same wave. Freeze the water, move the sun, then inspect the direction that each patch faces.`;

export const POST_REALTIME_OCEAN_SIMULATION = essay(REALTIME_OCEAN_SIMULATION_ARTICLE, "2026-12-13", opening, [
  {
    id: "live-sandbox",
    label: "Move the sun over a frozen wave",
    note: {
      term: "Frozen time",
      anchor: "Pausing holds the shader’s clock. It keeps drawing the frame when you change a setting.",
      text: "Changing wind while paused changes the phase of the waves at the same instant. Changing the sun leaves the wave equations alone.",
    },
    body: `In the WebGL 2 view below, choose **Golden hour** and press **Pause**. Find a bright spot in the lower half of the view. Move **Sun height** upward while keeping the wind fixed. The pattern of crests stays in place. The highlights change.

For a second experiment, leave the sun alone and raise **Wind and chop**. That changes the height function and the way the surface spreads its reflections. The bright spots move for a different reason.

The presets change several settings together. They’re useful for finding a scene. To isolate an effect, work with a single slider. The rain control also darkens the sky to model a storm.`,
    figure: DiurnalOceanLab,
  },
  {
    id: "history",
    label: "Two ways to describe the same patch of sea",
    body: `In 1954, Charles Cox and Walter Munk used [photographs of glitter on the sea](https://doi.org/10.1364/JOSA.44.000838) to estimate how often the surface tilted at different angles. A renderer can ask the question in reverse. Given a distribution of slopes, where should the glitter appear?

For nearby waves, the shader can calculate a height at each point and look at how it changes across a few centimeters or meters. For ripples smaller than a pixel, finding every crest would be expensive and unreliable. A distribution describes how much reflected light to expect from the whole patch.

That division helps explain why a photograph can show a broad path of light all the way to the horizon, even where you can’t pick out a single ripple.`,
  },
  {
    id: "gpu-pipeline",
    label: "Follow a ray from the camera to the water",
    note: {
      term: "Diagnostic views",
      anchor: "The five buttons expose values from one fragment shader. They let you inspect the same point at the same time.",
      text: "A fragment shader calculates a color for a sample on the screen. The slider blends diagnostic colors within the same draw call.",
    },
    body: `The grid below shows where a ray from each pixel meets the approximate surface. The camera sits 10.8 scene units above a level plane. A ray with a vertical component of −0.2 would travel 54 units before reaching that plane.

Suppose the wave at that point is one unit high. Aiming at the higher surface gives a distance of 49. The shader moves 65% of the way from the first estimate to the second, ending at **50.75**. It samples the water there.

\`\`\`glsl
float tPlane = -ro.y / rd.y;
float tRef = (h0 - ro.y) / rd.y;
dist = clamp(mix(tPlane, tRef, 0.65), 2.0, 1200.0);
\`\`\`

That shortcut has a price. The height may be different at the corrected point. A steep wave could even intersect the ray more than once. The shader takes one correction and moves on to lighting.

Pause this second view, select **Height**, and find a gold crest. Select **Normals**. The colors on either side of that crest differ because the two slopes face different directions. Switch to **Final color** and look for a highlight on one side.`,
    figure: OceanPipelineLab,
  },
  {
    id: "wave-synthesis",
    label: "Build a crest from several waves",
    note: {
      term: "Profile",
      anchor: "The sketch exaggerates height and uses a one-dimensional sum of sines to make the components visible.",
      text: "The shader uses two horizontal coordinates, several directions, and noise for the shortest waves. The sketch shares its distance settings.",
    },
    body: `A traveling sine wave needs a direction, a spacing, and a speed. In this [height function](https://github.com/vaportown/vaportown/blob/main/packages/seascape/src/water-foundation.ts), the leading term advances by 0.076 radians per unit along its direction before a sideways variation bends the crest. A complete turn takes about 83 units. The next two components take about 49 and 27.

To sharpen the crest, the code shifts the sine into the range from zero to one and raises it to a power. Try \`0.5 ** 1.65\` in a browser console. A point halfway up the original wave drops to about 0.32. The top stays at one. The shoulders fall away and leave a narrower crest.

Turn off **Cross swell**, **Wind waves**, and **Chop** in the sketch. Add each back separately. The long wave sets the overall shape. A small, steep ripple can add very little height and nevertheless change a reflection.`,
    figure: WaveOctavesLab,
  },
  {
    id: "surface-optics",
    label: "Turn three heights into a reflection",
    note: {
      term: "Fresnel reflection",
      anchor: "Water viewed at a shallow angle reflects more sky than water viewed from directly above.",
      text: "These percentages describe one blend in the shader. The final pixel also contains concentrated sunlight, foam, and atmospheric effects.",
    },
    body: `The shader samples the height at the point and a short distance away along each horizontal axis. The differences tell it which way the surface tilts. It turns those differences into a unit vector called the normal.

\`\`\`glsl
vec3 N = normalize(vec3(hC - hX, eps * 0.82, hC - hZ));
\`\`\`

Here \`eps\` is the spacing between samples. Multiplying the middle component by 0.82 makes a given slope look steeper. Change it to one in the [demo source](https://github.com/vaportown/vaportown/blob/main/apps/web/src/components/blog/OceanTutorialLabs.tsx) to remove that adjustment.

Next, the angle between the normal and the viewer controls how much reflected sky to mix into the water. The plot reproduces the shader’s approximation. At **2°** above the surface, the smooth curve gives 84.05%. At roughness 0.11 it gives 48.97%.

Move the angle to **30°**. The order reverses. The rough estimate is 6.07% and the smooth one is 5.06%. Roughness changes the shape of the curve. Dimming every reflection by the same factor would miss that reversal.`,
    figure: FresnelLab,
  },
  {
    id: "optimizations",
    label: "Spend less work where the waves get smaller",
    body: `Near the horizon a single pixel can cover many ripples. A sample that lands on a crest in one frame might land in a trough in the next. That flicker can look like a surface made of sparks.

Return to the [wave profile](#wave-synthesis) and move the distance from 15 to 820 meters. Two controls inside the shader act at different distances.

| Change | Near | Far | Effect |
| --- | --- | --- | --- |
| Spacing between height samples | 0.28 m through 48 m | 2.6 m from 640 m | Estimates the slope across a wider patch |
| Weight of short waves | 1 through 65 m | 0 from 760 m | Fades the chop and skips its noise calculations when the weight falls to 0.02 or less |

The long swell remains. This is a choice about which details survive at a distance. To measure its speed on a device, compare frame times at the same pixel dimensions, scene time, and settings. The two sliders alone can’t tell you a frame rate.`,
  },
  {
    id: "seascape-package",
    label: "When to use WebGL 2 or WebGPU",
    body: `A few explicit waves are convenient when you want to change one coefficient and see the result. [GPU Gems](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models) walks through this approach from a different starting point, displacing geometry and adding smaller waves for surface detail.

For a larger range of wavelengths, a renderer can describe energy across frequencies and use an inverse fast Fourier transform to recover waves on a grid. The [WebGPU renderer](https://github.com/vaportown/vaportown/blob/main/packages/seascape/src/webgpu-metal-ocean.ts) computes three scales with horizontal and vertical dispatches. It also computes the clouds separately and feeds those results into the scene.

The algorithm and the graphics API are separate choices. The package also has a [WebGL 2 implementation of a spectral ocean](https://github.com/vaportown/vaportown/blob/main/packages/seascape/src/ocean-fft-gpu.ts). The two canvases in this article use WebGL 2 and explicit waves so you can inspect the math in one shader.

Neither approach in this demonstration predicts how water breaks against a particular shore. For the broken strip of sunlight, the important part is much smaller. Two neighboring patches on the same crest can face different pieces of sky.`,
  },
]);
