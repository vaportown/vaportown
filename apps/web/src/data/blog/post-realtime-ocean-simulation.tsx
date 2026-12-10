// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CodeBlock } from "../../components/CodeBlock";
import {
  DiurnalOceanLab,
  FresnelCoxMunkLab,
  OceanPipelineLab,
  WaveOctavesLab,
} from "../../components/blog/OceanTutorialLabs";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
  TufteScrollTable,
} from "../../components/blog/TuftePrimitives";
import type { BlogPostDocument, BlogPostMeta } from "./types";

const CODE_WAVE_HEIGHT = `// packages/seascape/src/water-foundation.ts: multi-octave swells + gated chop
float oceanWaveHeight(vec2 xz, float t, float detailAtten, vec2 wDir, float swellScale, float turb) {
  vec2 wCross = vec2(-wDir.y, wDir.x);
  float speedBoost = 0.82 + 0.35 * turb;
  float h = 0.0;

  // 1. Primary long-period Pacific groundswell with phase-warped trochoidal sharpening
  vec2 k1 = normalize(mix(vec2(0.95, 0.28), wDir, 0.55)) * 0.076;
  float p1 = dot(xz, k1) - t * 1.06 * speedBoost;
  float w1 = pow(0.5 + 0.5 * sin(p1 + 0.52 * sin(dot(xz, wCross) * 0.017)), 1.65);
  h += w1 * 0.96 * swellScale;

  // 2. Oblique cross-swell + 3. Mid-scale gravity waves
  vec2 k2 = normalize(wDir * 0.82 - wCross * 0.57) * 0.128;
  h += pow(0.5 + 0.5 * sin(dot(xz, k2) - t * 1.42 * speedBoost), 1.5) * 0.50 * swellScale;
  vec2 k3 = normalize(wDir * 0.88 + wCross * 0.46) * 0.235;
  h += (0.5 + 0.5 * sin(dot(xz, k3) - t * 1.95 * speedBoost)) * 0.24 * turb;

  // 4. Distance-gated high-frequency fBm chop & capillary detail (skipped at horizon!)
  if (detailAtten > 0.02) {
    vec2 warpUV = xz * 0.074 - wDir * (t * 0.34 * speedBoost);
    float warp = noise2D(warpUV * 0.65);
    float chop = fbm2(warpUV + vec2(warp * 0.95, -warp * 0.72));
    h += (chop - 0.5) * 0.48 * turb * detailAtten;
  }
  return h;
}`;

const CODE_OPTICS = `// packages/seascape/src/water-foundation.ts: rough-sea Fresnel & Cox-Munk glitter
float roughSeaFresnel(float NdotV, float sigma) {
  float ndv = max(NdotV, 0.001);
  return 0.02 + 0.98 * pow(1.0 - ndv, 5.0 * exp(-2.69 * sigma))
       / (1.0 + 22.7 * pow(sigma, 1.5));
}

vec2 coxMunkGlitterLobe(vec3 meanN, vec3 H, float sigma2) {
  float c = max(dot(meanN, H), 0.05);
  float c2 = c * c;
  float s2 = max(sigma2, 0.0015);
  float lobe = exp(-(1.0 - c2) / (c2 * s2)) / (3.14159265 * s2 * c2 * c2);
  float sheen = exp(-(1.0 - c2) / (c2 * s2 * 7.0));
  return vec2(min(lobe, 30.0), sheen);
}`;

const CODE_LOD_AA = `// Adaptive finite-difference normal step + fwidth() anti-aliased rain rings
float detailAtten = 1.0 - smoothstep(65.0, 760.0, dist);
float eps = mix(0.28, 2.6, smoothstep(48.0, 640.0, dist));

float hC = oceanWaveHeight(worldPos.xz, uTime, detailAtten, wDir, swellScale, turb);
float hX = oceanWaveHeight(worldPos.xz + vec2(eps, 0.0), uTime, detailAtten, wDir, swellScale, turb);
float hZ = oceanWaveHeight(worldPos.xz + vec2(0.0, eps), uTime, detailAtten, wDir, swellScale, turb);
vec3 N = normalize(vec3(hC - hX, eps * 0.82, hC - hZ));

// Screen-space derivative gating kills sub-pixel rain shimmer before it aliases
float ringFade = (1.0 - smoothstep(0.6, 2.8, length(fwidth(worldPos.xz)))) * uRain;`;

interface HistoryRow {
  readonly year: string;
  readonly technique: string;
  readonly coreIdea: string;
  readonly tradeoff: string;
}

const HISTORY_ROWS: readonly HistoryRow[] = [
  {
    year: "1802",
    technique: "Gerstner Trochoidal Waves",
    coreIdea: "Water particles orbit in vertical circles, producing sharp crests and wide troughs.",
    tradeoff: "Analytic and fast, but periodic unless summed across many incommensurate directions.",
  },
  {
    year: "1954",
    technique: "Cox-Munk Slope Statistics",
    coreIdea: "Aerial sun-glitter photographs measured Gaussian sea-surface slope variance versus wind speed.",
    tradeoff: "Provides the exact microfacet slope distribution behind modern real-time ocean specular lobes.",
  },
  {
    year: "1981 / 1986",
    technique: "Max & Fournier-Reeves",
    coreIdea: "First practical computer-graphics ocean shaders combining summed wave trains and ray/mesh lighting.",
    tradeoff: "Established the classic height-field + analytical normal workflow for film and games.",
  },
  {
    year: "1999 / 2001",
    technique: "Tessendorf FFT Ocean",
    coreIdea: "Synthesize thousands of Phillips/JONSWAP wave components in frequency space via inverse 2D FFT.",
    tradeoff: "Photorealistic open-ocean spectra, requiring GPU compute passes and multi-cascade tiling.",
  },
  {
    year: "2026",
    technique: "@vaportown/seascape Hybrid",
    coreIdea: "WebGPU-Metal FFT compute + volumetric clouds paired with a zero-dependency WebGL 2 procedural shader.",
    tradeoff: "Full physical optics at 60 fps on Apple silicon WebGPU while gracefully falling back anywhere.",
  },
];

interface OptimizationRow {
  readonly bottleneck: string;
  readonly symptom: string;
  readonly fix: string;
  readonly savings: string;
}

const OPTIMIZATION_ROWS: readonly OptimizationRow[] = [
  {
    bottleneck: "Distant capillary noise",
    symptom: "Sparkling horizon moire and wasted noise ALU on sub-pixel waves",
    fix: "Gate fBm chop behind if (detailAtten > 0.02) using smoothstep(65, 760, dist)",
    savings: "Zero high-frequency noise taps across the distant 40% of ocean pixels",
  },
  {
    bottleneck: "Fixed finite-difference epsilon",
    symptom: "Noisy horizon normals that alias into white static speckles",
    fix: "Scale eps = mix(0.28, 2.6, smoothstep(48, 640, dist)) with camera distance",
    savings: "Acts as a free low-pass prefilter on surface normals near the horizon",
  },
  {
    bottleneck: "Procedural raindrop rings",
    symptom: "High-frequency ring aliasing when a pixel spans > 2 meters of ocean",
    fix: "Fade rings with length(fwidth(worldPos.xz)) screen-space footprint",
    savings: "Crisp foreground rain ripples with zero distant aliasing",
  },
  {
    bottleneck: "Cloud & wave temporal looping",
    symptom: "Visible jump cuts in Open Graph video loops when time wraps",
    fix: "Quantize swell frequencies to integer multiples of 2*PI/T and dual-phase flow-blend fBm",
    savings: "6-second 1200x630 H.264 OG videos loop with zero jump cut under 1.2 MB",
  },
];

export const POST_REALTIME_OCEAN_SIMULATION_META: BlogPostMeta = {
  slug: "realtime-ocean-simulation",
  title: "How we simulate a live Pacific ocean in WebGL 2 and WebGPU",
  dek: "From Franz Gerstner's 1802 trochoids and Cox-Munk glitter statistics to @vaportown/seascape: multi-octave swells, adaptive normals, rough-sea Fresnel, and distance-gated LOD.",
  category: "Graphics",
  publishedAt: "2026-12-09",
  readingMinutes: 14,
  indexable: true,
  highlights: [
    "Play directly with the live WebGL 2 Pacific ocean shader (Blue Hour cumulus, Golden Hour, Storm Squall, and Moonlit Bioluminescence) imported from @vaportown/seascape.",
    "Step through all five GPU passes in real time: wireframe projection, wave height field, adaptive finite-difference normals, rough-sea Fresnel, and ACES beauty.",
    "Understand why naive Schlick Fresnel breaks on wind-ruffled water, and how Cox-Munk slope variance, distance-gated fBm, and fwidth() anti-aliasing keep 60 fps crisp from foreground to horizon.",
  ],
  headings: [
    { id: "live-sandbox", label: "A live ocean built from pure math" },
    { id: "history", label: "Two centuries of wave math" },
    { id: "gpu-pipeline", label: "Inside the 4-pass fragment pipeline" },
    { id: "wave-synthesis", label: "Multi-octave swells and crest sharpening" },
    { id: "surface-optics", label: "Rough-sea Fresnel, SSS, and Cox-Munk glitter" },
    { id: "optimizations", label: "Horizon anti-aliasing and 60 fps optimizations" },
    { id: "seascape-package", label: "From homepage footer to @vaportown/seascape" },
  ],
  review: {
    author: "Vapor Engineering",
    reviewer: "Graphics & shader technical review against packages/seascape",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-09",
  },
};

export const POST_REALTIME_OCEAN_SIMULATION: BlogPostDocument = {
  ...POST_REALTIME_OCEAN_SIMULATION_META,
  renderBody: () => (
    <>
      <section aria-labelledby="live-sandbox">
        <SectionHeading id="live-sandbox">A live ocean built from pure math</SectionHeading>
        <ProseWithNote
          note={
            <MarginNote id="note-zero-textures" term="Zero video textures" number={1}>
              Every wave crest, cumulus cloud edge, and sun reflection in the sandbox below is
              evaluated live per pixel in a single GLSL ES 3.00 fragment shader importing
              primitives directly from <code>packages/seascape/src/water-foundation.ts</code>.
            </MarginNote>
          }
        >
          <p>
            Scroll to the bottom of the Vapor homepage and you will find a live Pacific seascape
            matching the local sky, cloud cover, and sea state. There are{" "}
            <MarginTerm noteId="note-zero-textures" number={1}>
              no pre-rendered MP4 loops
            </MarginTerm>
            , no baked normal maps, and no multi-megabyte environment cubemaps behind that water.
            Every frame is synthesized on the GPU from trigonometric wave trains, fractal noise,
            and physical water optics.
          </p>
          <p>
            Before we unpack the equations, start by dragging the controls below. Switch from
            Vapor&apos;s signature <strong>Blue Hour with cumulus</strong> to Golden Hour, a
            rain-lashed Storm Squall, or Moonlit Bioluminescence, and watch how the exact same
            height field transforms as the sun elevation, cloud deck, and wind roughness change.
          </p>
        </ProseWithNote>

        <DiurnalOceanLab />

        <TakeawayCard kicker="Guide roadmap" title="What this guide covers">
          <p>
            We start with the 200-year mathematical lineage behind computer-generated oceans, walk
            through every pass of the GPU shader interactively, derive the surface optics that make
            water look wet instead of plastic, and finish with the LOD and anti-aliasing
            optimizations that hold 60 fps cleanly inside a browser tab.
          </p>
        </TakeawayCard>
      </section>

      <section aria-labelledby="history">
        <SectionHeading id="history">Two centuries of wave math</SectionHeading>
        <ProseWithNote
          note={
            <MarginNote id="note-sine-waves" term="Why sine waves fail" number={2}>
              A pure cosine wave has identical crest and trough curvature. Real ocean swells have
              pinched, steep crests and broad, flat troughs because surface water moves in orbital
              trochoids rather than purely up and down.
            </MarginNote>
          }
        >
          <p>
            Real-time ocean graphics stands on three breakthroughs separated by nearly two
            centuries. In 1802, Franz Gerstner solved the exact fluid equations for deep-water
            periodic waves, showing that water particles trace circular orbits that naturally pinch
            wave peaks into sharper{" "}
            <MarginTerm noteId="note-sine-waves" number={2}>
              trochoidal crests
            </MarginTerm>
            . In 1954, oceanographers Charles Cox and Walter Munk photographed sun glitter from
            aircraft over Maui and discovered that wind speed maps directly to a Gaussian variance
            of surface micro-slopes.
          </p>
          <p>
            Four decades later, Jerry Tessendorf&apos;s landmark 1999 SIGGRAPH course united fluid
            oceanography with the Fast Fourier Transform (FFT), showing how film studios could
            synthesize thousands of JONSWAP-spectrum wave components simultaneously on a grid.
            Modern engines such as <code>@vaportown/seascape</code> combine both worlds: full
            WebGPU compute FFT cascades when Metal/WebGPU is available, paired with a compact
            procedural multi-octave shader for instant startup and universal WebGL 2 playback.
          </p>
        </ProseWithNote>

        <TufteScrollTable>
          <table>
            <caption>
              Evolution of ocean wave synthesis from analytic trochoids to hybrid GPU compute.
            </caption>
            <thead>
              <tr>
                <th scope="col">Era</th>
                <th scope="col">Method</th>
                <th scope="col">Core physical insight</th>
                <th scope="col">Engineering trade-off</th>
              </tr>
            </thead>
            <tbody>
              {HISTORY_ROWS.map((row) => (
                <tr key={row.technique}>
                  <td>{row.year}</td>
                  <td>{row.technique}</td>
                  <td>{row.coreIdea}</td>
                  <td>{row.tradeoff}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TufteScrollTable>
      </section>

      <section aria-labelledby="gpu-pipeline">
        <SectionHeading id="gpu-pipeline">Inside the 4-pass fragment pipeline</SectionHeading>
        <ProseWithNote
          note={
            <MarginNote id="note-fragment-shaders" term="Fragment shaders" number={3}>
              A GPU executes the same tiny fragment program in parallel across hundreds of
              thousands of screen pixels at once. Rather than tessellating millions of triangles
              out to the horizon, ray-plane intersection evaluates the ocean directly in screen
              space.
            </MarginNote>
          }
        >
          <p>
            How does a GPU turn two screen-filling triangles into miles of rolling swells? Each
            pixel runs a{" "}
            <MarginTerm noteId="note-fragment-shaders" number={3}>
              fragment shader
            </MarginTerm>{" "}
            that casts a perspective camera ray <code>rd</code>. If the ray points above the
            horizon, it evaluates the diurnal sky dome and layered cumulus deck. If the ray points
            below the horizon, it intersects the mean sea plane <code>y = 0</code>, refines the hit
            distance once against the wave height field, and runs four conceptual shading stages.
          </p>
          <p>
            Use the pipeline inspector below to scrub <code>uPassMode</code> from{" "}
            <code>0.0</code> to <code>4.0</code> and watch each intermediate buffer build toward
            the final image.
          </p>
        </ProseWithNote>

        <OceanPipelineLab />
      </section>

      <section aria-labelledby="wave-synthesis">
        <SectionHeading id="wave-synthesis">Multi-octave swells and crest sharpening</SectionHeading>
        <ProseWithNote
          note={
            <MarginNote id="note-phase-warped" term="Phase-warped crests" number={4}>
              Raising <code>0.5 + 0.5 * sin(p + 0.52 * sin(...))</code> to the power{" "}
              <code>1.65</code> mimics Gerstner crest sharpening in a single scalar evaluation,
              avoiding expensive Newton iterations during ray intersection.
            </MarginNote>
          }
        >
          <p>
            A single wave train looks mechanical and repetitive within half a second. To capture
            the living complexity of open Pacific water, <code>oceanWaveHeight()</code> sums four
            distinct spatial frequency bands moving at different speeds and oblique angles: a
            long-period{" "}
            <MarginTerm noteId="note-phase-warped" number={4}>
              primary groundswell
            </MarginTerm>
            , an oblique cross-swell, mid-scale wind gravity waves, and domain-warped fractional
            Brownian motion (fBm) chop.
          </p>
          <p>
            Toggle each octave below and slide the camera distance toward the horizon to see how
            the shape sharpens and how the high-frequency fBm branch smoothly shuts off past
            760 meters.
          </p>
        </ProseWithNote>

        <WaveOctavesLab />

        <CodeBlock
          title="packages/seascape/src/water-foundation.ts"
          lang="glsl"
          code={CODE_WAVE_HEIGHT}
        />
      </section>

      <section aria-labelledby="surface-optics">
        <SectionHeading id="surface-optics">
          Rough-sea Fresnel, SSS, and Cox-Munk glitter
        </SectionHeading>
        <ProseWithNote
          note={
            <MarginNote id="note-fresnel" term="Why water looks wet" number={5}>
              Pure seawater has an index of refraction near <code>1.333</code>, giving only{" "}
              <code>2%</code> mirror reflection when looking straight down (<code>F0 = 0.02</code>
              ), climbing sharply as your gaze grazes the horizon.
            </MarginNote>
          }
        >
          <p>
            Once we have a surface height field, we estimate the 3D surface normal{" "}
            <code>N</code> via central or forward finite differences. That normal drives three{" "}
            <MarginTerm noteId="note-fresnel" number={5}>
              optical phenomena
            </MarginTerm>{" "}
            that separate believable ocean water from shiny blue plastic:
          </p>
          <ul>
            <li>
              <strong>Rough-sea Fresnel:</strong> Standard Schlick Fresnel assumes an optically
              flat mirror, causing grazing waves to turn into blinding silver chrome. On a real
              wind-ruffled sea, sub-pixel wavelets tilt facets away from the horizon, damping peak
              grazing reflectance as RMS slope <code>sigma</code> increases.
            </li>
            <li>
              <strong>Subsurface scattering (SSS):</strong> When low golden-hour sunlight enters
              the back of a thin wave crest, seawater absorbs red wavelengths quickly and scatters
              luminous emerald-turquoise light straight toward the viewer.
            </li>
            <li>
              <strong>Cox-Munk glitter:</strong> Instead of a tight plastic Phong highlight, the
              sun path across the ocean is modeled as a Beckmann microfacet slope distribution
              parameterized by wind variance <code>sigma²</code>, producing a shimmering vertical
              column of glitter that widens gracefully in stronger wind.
            </li>
          </ul>
        </ProseWithNote>

        <FresnelCoxMunkLab />

        <CodeBlock
          title="packages/seascape/src/water-foundation.ts"
          lang="glsl"
          code={CODE_OPTICS}
        />
      </section>

      <section aria-labelledby="optimizations">
        <SectionHeading id="optimizations">
          Horizon anti-aliasing and 60 fps optimizations
        </SectionHeading>
        <ProseWithNote
          note={
            <MarginNote id="note-fwidth" term="Hardware derivatives" number={6}>
              GLSL&apos;s built-in <code>fwidth(worldPos.xz)</code> measures how many world meters
              fit inside a single screen pixel using the GPU&apos;s 2x2 pixel quad differences, at
              almost zero cost.
            </MarginNote>
          }
        >
          <p>
            The hardest bug in real-time water rendering is not wave physics: it is{" "}
            <strong>horizon aliasing</strong>. A pixel near the bottom of the screen covers a few
            centimeters of ocean, while a pixel one row below the horizon covers tens of meters. If
            you evaluate sharp capillary ripples or tiny raindrop rings at fixed resolution across
            the whole screen, distant pixels sample random phases every frame and erupt into
            sparkling digital noise.
          </p>
          <p>
            We eliminate horizon shimmer and reclaim GPU frame budget with three simple guards:
            distance-gated fBm branching (<code>detailAtten</code>), a distance-scaled
            finite-difference step (<code>eps</code>) that low-pass filters distant normals, and{" "}
            <MarginTerm noteId="note-fwidth" number={6}>
              <code>fwidth()</code> footprint fading
            </MarginTerm>{" "}
            on procedural raindrop impact rings.
          </p>
        </ProseWithNote>

        <CodeBlock
          title="Adaptive normal prefiltering & fwidth() AA"
          lang="glsl"
          code={CODE_LOD_AA}
        />

        <TufteScrollTable>
          <table>
            <caption>
              High-leverage GPU optimizations keeping the seascape crisp and locked at 60 fps.
            </caption>
            <thead>
              <tr>
                <th scope="col">Bottleneck</th>
                <th scope="col">Visual or perf failure</th>
                <th scope="col">Shader technique</th>
                <th scope="col">Measured impact</th>
              </tr>
            </thead>
            <tbody>
              {OPTIMIZATION_ROWS.map((row) => (
                <tr key={row.bottleneck}>
                  <td>{row.bottleneck}</td>
                  <td>{row.symptom}</td>
                  <td>{row.fix}</td>
                  <td>{row.savings}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TufteScrollTable>
      </section>

      <section aria-labelledby="seascape-package">
        <SectionHeading id="seascape-package">
          From homepage footer to @vaportown/seascape
        </SectionHeading>
        <ProseWithNote
          note={
            <MarginNote id="note-og-loops" term="Seamless OG loops" number={7}>
              The exact same shading math powers vapor.town&apos;s looping 1200x630 Open Graph
              videos by quantizing wave frequencies to integer multiples of{" "}
              <code>2*PI / 6s</code> and dual-phase flow-blending cumulus clouds so frame 179 loops
              back into frame 0 with zero jump cut.
            </MarginNote>
          }
        >
          <p>
            What started as an ambient footer experiment on <code>vapor.town</code> now lives as a
            decoupled, framework-free package: <code>@vaportown/seascape</code>. Its{" "}
            <code>OpenOceanStage</code> runs a full WebGPU-Metal compute pipeline (multi-cascade
            FFT waves, shallow-water PDE ripples, atmospheric scattering LUTs, and 3D volumetric
            cumulus bricks) on Apple silicon browsers, and drops cleanly onto the shared WebGL 2
            foundation you just explored whenever WebGPU is unavailable.
          </p>
          <p>
            Every time you share a link to <code>vapor.town</code>, its looping{" "}
            <MarginTerm noteId="note-og-loops" number={7}>
              <code>og:video</code> banner
            </MarginTerm>{" "}
            renders this exact Pacific seascape in real time: Blue Hour cumulus on the homepage,
            and deterministically hashed Pacific lighting moods on every product and engineering
            page.
          </p>
        </ProseWithNote>
      </section>
    </>
  ),
  markdownBody: `# How we simulate a live Pacific ocean in WebGL 2 and WebGPU

Scroll to the bottom of vapor.town and you will find a live Pacific seascape matching the local sky, cloud cover, and sea state. There are no pre-rendered video loops or baked normal maps behind that water: every frame is synthesized live on the GPU from trigonometric swells, fractal noise, and physical water optics.

## Two centuries of wave math

- **1802 (Gerstner Trochoids)**: Surface particles move in vertical orbits, producing sharp crests and broad troughs.
- **1954 (Cox-Munk Slope Statistics)**: Aerial sun-glitter measurements linked wind speed directly to Gaussian sea-surface slope variance.
- **1999 (Tessendorf FFT Ocean)**: Synthesizing thousands of JONSWAP/Phillips spectrum wave components via inverse 2D FFT.
- **2026 (\`@vaportown/seascape\`)**: WebGPU-Metal compute FFT + volumetric clouds paired with a zero-dependency WebGL 2 procedural shader.

## Inside the 4-pass fragment pipeline

Each ocean pixel intersects a perspective ray with the mean sea plane \`y = 0\`, refines the hit point once against \`oceanWaveHeight()\`, and builds the final frame across four stages:

1. **Projected plane & height field**: Multi-octave phase-warped swells plus distance-gated fBm chop.
2. **Adaptive finite-difference normals**: Three height samples separated by \`eps = mix(0.28, 2.6, smoothstep(48.0, 640.0, dist))\`.
3. **Rough-sea Fresnel**: \`roughSeaFresnel(NdotV, sigma)\` attenuates grazing mirror reflections as wind slope variance rises.
4. **Full beauty**: Backlit turquoise subsurface scattering, Cox-Munk Beckmann glitter, crest foam, and ACES filmic tone mapping.

## Key GLSL primitives (\`packages/seascape/src/water-foundation.ts\`)

\`\`\`glsl
${CODE_WAVE_HEIGHT}
\`\`\`

\`\`\`glsl
${CODE_OPTICS}
\`\`\`

## Horizon anti-aliasing and 60 fps optimizations

- **Distance-gated fBm chop**: Skip the capillary/fBm branch completely when \`detailAtten <= 0.02\`, eliminating distant noise ALU and horizon moire.
- **Adaptive normal step \`eps(dist)\`**: Widening the finite-difference step with distance acts as an automatic low-pass prefilter on surface normals.
- **\`fwidth()\` rain-ring anti-aliasing**: Fade procedural raindrop rings smoothly as \`length(fwidth(worldPos.xz))\` exceeds a couple meters per pixel.
- **Seamless Open Graph video loops**: Quantizing swell angular speeds to integer multiples of \`2*PI / T\` and dual-phase flow-blending cloud/chop fBm creates zero-seam 6-second 1200x630 MP4 loops under 1.2 MB.

*Interactive WebGL 2 labs (Diurnal & Weather Sandbox, 4-Pass Pipeline Inspector, Wave Octaves LOD visualizer, and Rough-Sea Fresnel & Cox-Munk plotter) are available in the HTML version at https://vapor.town/blog/realtime-ocean-simulation.*
`,
};
