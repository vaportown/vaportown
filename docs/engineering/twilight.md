# Twilight at the seaside desk

Open the [seascape](https://vapor.town/#seascape) at the bottom of the home page. Choose **Golden Hour · Coastal**. The label changes as the sun moves. Choose **Ocean view** to see the whole sky. Open the phase label again and drag the slider to hold a moment. The number beside it shows seconds into this crossing. Choose another atmosphere during playback to ease into it over eight seconds. If you pause midway, moving the slider keeps the current blend. Choose another atmosphere while paused to compare skies immediately at the same time. Press Escape to close the panel and again to bring the desk back.

One sunset and sunrise take five minutes. The six atmospheres take half an hour. Over the last minute of each sunrise the air gradually changes, and the wind carries the clouds into the next cycle. **Pause** holds the sky while the sea continues to move. With reduced motion, the whole scene holds still and the slider jumps directly to the chosen sky.

## What to look for

| Atmosphere | Seconds into a crossing | Check |
| --- | --- | --- |
| Coastal | 60–79 | The flattened disc sinks into the waterline. The glitter path follows the visible limb and fades. Look under the cloud bases for evaporating rain. |
| Clear | 71–79 | A warm surface layer can stretch or split the lower limb. Inspect at full resolution. |
| Volcanic | 112–135 | Elevated sulfate stays lit after the lower clouds darken. Compare the red horizon with Clear at the same time. |
| Ice | 19–86 | Look for a partial halo about 22° from the sun, bright spots at its sides and a pillar that can outlast the disc. |
| Pearl | 90–112 | Look for pink and green bands in nacreous ice above the darker clouds. |
| Polar | 135–165 | Silver-blue ripples catch sunlight high above a dark lower sky. The sun dips to −10.72° in this crossing. |

The [timeline](../../packages/seascape/src/twilight.ts) describes an imaginary bay. The sun sets and rises in one field of view. Weather changes over minutes and polar winter and summer follow one another. The camera opens up in twilight and uses a fixed white balance and a small chroma boost. These are choices for the scene. The island in `/lab/town` keeps its own clock and weather.

## Where the colour comes from

[The atmosphere solver](../../packages/seascape/src/twilight-atmosphere.ts) uses 15 wavelengths, 400 through 680 nm at 20 nm intervals. The solar spectrum and ozone cross sections come from [Bruneton’s reference tables](https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/demo/demo.cc.html). The [CIE 1931 two-degree observer](https://doi.org/10.25039/CIE.DS.xvudnb9b) converts spectra to XYZ. We combine these weights with the transform to linear sRGB and balance against unattenuated sunlight.

A view ray crosses 29 spherical shells between the sea and 100 km. At each segment we trace the path back to the sun, including both sides of a tangent point. Earth can block that path for the cloud base while the top is still lit. The solar radius softens the shadow. We integrate Beer attenuation in each segment for molecules, marine aerosol, ozone and a separate sulfate layer centred at 20 km. Ozone absorbs across the yellow-orange part of the spectrum. Try the test that removes ozone at blue hour.

Direct scattering uses the curved paths. Three more scattering orders use a local upward and downward flux estimate. For the first bounce, we also trace nearly horizontal rays to pick up light from beyond the local sunset. This is a small real-time approximation to the transport problem described by [Bruneton](https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/functions.glsl.html) and [Hillaire](https://doi.org/10.1111/cgf.14050). The sky has no measured radiometric calibration. [Hyperspectral twilight observations](https://pubmed.ncbi.nlm.nih.gov/41842229/) and the [WMO description of purple light](https://cloudatlas.wmo.int/en/purple-light.html) give useful comparisons for the ordering and overlap of colours.

[Particle scattering](../../packages/seascape/src/twilight-particles.ts) uses the unpolarized Lorenz–Mie solution for transparent spheres. We average 21 radii per lognormal population, weighted by scattering cross section. The two marine modes use effective radii of 0.11 and 2.1 µm, following [Smirnov and colleagues](https://journals.ametsoc.org/view/journals/atsc/59/3/1520-0469_2002_059_0501_opoaai_2.0.co_2.xml). The Ångström exponent sets their relative share. [Stratospheric haze](https://doi.org/10.1134/S0010952521020076) uses a separate population with median radius 0.1 µm and geometric standard deviation 1.6. The particle sizes, optical depths and cloud fields are synthetic.

## At the horizon

The sky calculation uses a small refractive lift for sunlight. [The disc](../../packages/seascape/src/twilight-refraction.ts) needs finer treatment. Following [Young’s analysis](https://aty.sdsu.edu/papers/CR/CRPHYS_2022__23_S1_A18_0.pdf), we conserve `n r sin(z)` on a ray from an eye 2.6 m above the sea. We tabulate the bend at 450 and 650 nm and interpolate using [air refractivity](https://emtoolbox.nist.gov/Publications/NISTIR2000-6387.pdf). The warm profile adds 2.6 K at the surface. A ray can turn before it reaches the water. Two apparent heights can then show the same point of the sun.

Each pixel near the sun integrates four vertical samples and the horizontal chord of the disc, with limb darkening. We share a centre-path extinction estimate across the disc. The apparent centre aims the reflection. The unblocked fraction of the disc and the cloud transmittance modulate its strength. The ocean uses a [Cox–Munk slope distribution](https://doi.org/10.1364/JOSA.44.000838) for unresolved glitter. Close to the camera, resolved waves already supply much of the slope variance.

## Clouds and wind

The [WebGPU](../../packages/seascape/src/cloud-lab-webgpu.ts) and [WebGL2](../../packages/mockups/src/webgl/volumetric-clouds.ts) volume traces sample the same low-cloud shapes. Wind shears the updrafts. Dry air erodes the edges and reduces the optical depth. The direct term uses the [HG plus Draine fit for water droplets](https://research.nvidia.com/labs/rtr/approximate-mie/) with a softened forward peak. A cached light field approximates self-shadowing and scattered light between lobes. Below wet cores, wind shifts streaks of [virga](https://cloudatlas.wmo.int/clouds-supplementary-features-virga.html). Their cross section decreases with the square of the fall distance, following a [simplified evaporation law](https://pmc.ncbi.nlm.nih.gov/articles/PMC11578036/).

[Upper layers](../../packages/seascape/src/twilight-shaders.ts) intersect curved shells. At each height the solver estimates the light passing from the sun to the cloud and from the cloud to the observer, using the sunward meridian for the incident path. Wind and density are procedural. Finer structures fade when they fall below a pixel.

- Altocumulus at 5.8 km forms broken rows. Cirrus at 10.5 km shears into fine strands.
- Random hexagonal prisms form the [22° halo](https://acp.copernicus.org/articles/22/15179/2022/). We approximate the bright inner edge with the minimum deflection of a 60° prism. [Nearly horizontal plates](https://journals.ametsoc.org/view/journals/atsc/76/9/jas-d-19-0031.1.xml) concentrate light in sun dogs. A spread of reflecting face normals makes the vertical pillar.
- Winter [nacreous ice](https://doi.org/10.1364/AO.54.00B140) at 22 km uses a narrow particle distribution around 1.05 µm. We rescale its angular diffraction pattern as crystals grow along a wave.
- Summer [noctilucent ice](https://doi.org/10.5194/angeo-40-407-2022) at 82 km uses a median radius of 50 nm and a vertical optical depth of 0.0001 at 550 nm. Look for gravity waves in the thin sunlit layer after the lower sky darkens.

The wind clock runs separately from the waves. The sun moves along a smooth curve through ten observations spaced 30 seconds apart. Between seconds 240 and 300, the atmosphere solver gradually takes on the next sky’s aerosol load, ozone, cloud cover and crystal alignment. The blend starts and ends with zero slope. Choosing a different atmosphere during playback starts a shorter blend from the air currently in view. Clouds keep drifting and the sun moves smoothly, even on the deeper Polar crossing. The water reflects the changing sky throughout.

## Replay and verification

Follow the [browser checks](journeys.md#seascape-and-device-artwork). The CPU solves a 17 by 5 sky table twice per second and keeps two adjacent results. The shaders interpolate the table and resolve the narrow aerosol peak separately. WebGPU reads the packet from one uniform buffer. WebGL2 keeps 62 vectors in uniforms and reads the other 130 from a single row of unfiltered 32-bit floating-point texels. The disc and its reflection move at the display rate. The clock stops offscreen. Slower devices can reduce resolution or hold a frame.

```sh
node --import tsx --test tests/pbt/twilight-pbt.test.ts
VAPOR_URL=http://127.0.0.1:PORT OUT_DIR=/tmp/twilight npm run bench:seascape -- --motion
```

Inspect `07-afterglow.png` for cloud detail and its reflection. The motion check pauses the sky, changes the browser’s motion preference, then resumes from the same point. Repeat with `--motion --webgl` to force the WebGL2 path on a GPU. Check that Day to Gold replaces the large cloud with the scattered coastal formation and leaves no WebGL errors. Check `telemetry.fps` in `bench-report.json` for stage playback. Page animation callbacks can continue even when a renderer is idle. On a GPU, replace `--motion` with `--posters` to regenerate the two stills in the output directory. Inspect the desk and the phone crop before copying the WebP files to `apps/web/public/product/`.
