# How the characters move

[Open the character study](https://vapor.town/world/). Click the cube count and choose **Blink**. Drag the divider to move between a triangle mesh and a grid of oriented cubes at the same instant. **Landing** shows the calf simulation at frame 228. Step backward and forward, then switch off **Secondary motion**.

[Open the standing scan](https://vapor.town/world/?model=scan). Choose **Face** and **Split** to inspect the mesh and cubes together. For a repeatable contact, open the cube count and choose **Calf test**. Compare **Full**, **Half** and **Off** on the same frame. Then reduce **Depth** to zero to compare the response while standing. The subject link beside the name switches between Mira and the scan.

The page has its own [HTML entry](../../apps/web/world/index.html) and [client](../../apps/web/src/world/). It uses the site's static assets. It needs no account, API, room, database, or third-party asset request. Copy pose link encodes the frame, camera and appearance as bounded integers in the URL fragment. The link opens paused. It carries no model bytes. The optional query parameter `model=scan` selects the scan. Other model values open Mira. Only the selected character binary loads.

## Run a local copy

Use the Node version in [`.node-version`](../../.node-version). The model and WebAssembly module are checked in. A normal site build needs neither Rust nor a source model download.

```sh
npm ci --ignore-scripts
npm run build
node scripts/serve-cloud-journeys.mjs
```

Open the printed loopback address followed by `/world`. In another terminal at the site root, set `VAPOR_URL` to the printed address. The walkthrough uses a synthetic clipboard. Set `OUT_DIR` to a temporary directory to save screenshots.

```sh
node --import tsx --test tests/pbt/world.test.ts tests/dst/world.test.ts
npx --no-install playwright-core install chromium webkit
node scripts/world/walk.mjs
node scripts/world/walk.mjs --webkit
```

The tests check the shipped Wasm, field dimensions, grid centers, motion, memory, malformed input and delivery schedules. The browser checks cover the actual page, including rapid edits, a shared frame, narrow and wide layouts, a failed worker download, retry, and rendering with WebGL unavailable.

## Rebuild Mira and the shared renderer

Mira uses the clothed MPFB sample from [TalkingHead at e3facf9](https://github.com/met4citizen/TalkingHead/blob/e3facf9551020fa19fdbc9d6abb92f223498abb6/README.md), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The same source character appears in the [NPC motion lab](https://vapor.town/npc/). The artwork here includes a new outfit, scarf, boots, hair details, eye controls, rig and scene. The site implementation follows the [repository license](../../LICENSE).

Run these commands from the site root. Use a temporary directory for the upstream file. The importer verifies SHA-256 `63c645a2a863b9972e9a9c2ed576a1de4c390b8475508e1473e69c87a3ee299c` before reading the fixed layout. It accepts only this model.

```sh
work=$(mktemp -d)
curl -fL https://raw.githubusercontent.com/met4citizen/TalkingHead/e3facf9551020fa19fdbc9d6abb92f223498abb6/avatars/mpfb.glb -o "$work/mpfb.glb"
node scripts/world/pack.mjs "$work/mpfb.glb"
rustup toolchain install 1.98.1 --profile minimal --target wasm32-unknown-unknown
rustup run 1.98.1 sh scripts/world/build.sh
```

[The importer](pack.mjs) samples the materials offline. It folds finger joints into the hands, keeps the two largest skin weights, and stores two facial shape deltas. It encodes columns of byte differences and compresses them with gzip. [The worker](../../apps/web/src/world/worker.ts) checks the input sizes and reconstructs the interleaved records. The binary has its own compression layer. Serve it as an ordinary binary file with no extra header describing that inner layer.

The fallback poster is a WebP capture of the initial frame at 696 × 608 scene pixels, with reduced motion and the header and player controls hidden. The site does not request the source GLB.

## Rebuild the scan

The [standing scan](../../apps/web/public/npc/HSR0081-Body-074.glb) comes from Digital Reality Lab, [HSRD-100](https://huggingface.co/datasets/digitalrealitylab/HSRD-100) (2025), pose `HSR0081-Body-074`. The scan and [derived character](../../apps/web/src/world/athlete.bin) carry the [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/) separately from the site code. The NPC conversion reoriented the LOD1 mesh, resized the texture and filled missing colors from nearby surfaces. The World conversion resamples the surface, fits colors and adds synthetic motion. Credit and changes are also in the first 512 bytes of the decompressed file.

From the site root, after the locked install, run the [offline importer](pack-scan.mjs).

```sh
node --import tsx scripts/world/pack-scan.mjs
```

It checks the source digest before using its fixed layout. The importer protects the face boundary during simplification and splits shared edges where the texture changes fastest around the eyes and mouth. Elsewhere it samples the source atlas at seven points per triangle and fits colors to the reduced surface. The importer cyclically rotates the indices of each triangle to improve compression while preserving winding. The result has 21,079 vertices and 41,999 triangles. The browser downloads 244,066 model bytes. It reads neither the 6,463,088-byte source file nor its texture atlas.

Only the standing pose was scanned. The [NPC solver](../../apps/web/src/npc/stance.ts) estimates the hip, knee and ankle positions. The offline importer samples 33 squat depths, closer together near standing where the knee angle changes quickly. The [player](../../apps/web/src/world/capture.ts) interpolates the seven transforms from a 10,560-byte table. The NPC study blends positions linearly. This viewer keeps two weights per vertex and uses dual quaternions. The mesh in **Split** is this reduced mesh. The hands, hair and clothing move with the body.

The [calf test](../../apps/web/src/world/load.ts) uses the [NPC spring model](../../apps/web/src/npc/contact.ts) at one vertex on the outer calf. A 100 ms pulse at each end of a squat drives the surface and the layer beneath it. The importer bakes their spatial weights into the two channels that Mira uses for facial expressions. Changing squat depth or pace recomputes just 7,680 bytes of response samples at 240 Hz. Changing the load scales those samples. Both renderers use the same values. With **Show rig** on, a ring follows the unloaded point and a dot follows its displaced position. The readout tracks the simulated spring depth. The coefficients are illustrative and the surface normals stay fixed in the local frame.

## What detail means

A grid step is 1.8 metres divided by the selected count. The numbers describe sample spacing in the rest pose. They do not measure anatomical accuracy. The selected grid contains occupied surface cells only.

| Steps | Body spacing | Finest spacing | Fine region | Mira cells | Scan cells |
| ---: | ---: | ---: | --- | ---: | ---: |
| 64 | 28.13 mm | 28.13 mm | Whole figure | 3,437 | 3,010 |
| 128 | 14.06 mm | 3.52 mm | Eyes and mouth | 16,295 | 12,690 |
| 256 | 7.03 mm | 1.76 mm | Eyes and mouth | 62,681 | 45,656 |
| 512 | 3.52 mm | 1.76 mm | Eyes and mouth | 209,433 | 151,426 |
| 1,024 | 3.52 mm | 1.76 mm | Head | 305,653 | 196,595 |
| 2,048 | 3.52 mm | 0.88 mm | Face | 427,771 | 243,563 |
| 4,096 | 3.52 mm | 0.44 mm | Eyes, nose and mouth | 574,755 | 308,692 |

[Grid generation](voxel.rs) visits columns along each triangle's dominant axis and chooses one sample per occupied cell. Aligned bands limit refinement to the head. The worker rebuilds the grid when detail changes. Each record is 24 bytes. The displayed count excludes the cliff, triangle backing, temporary storage and framebuffers.

[The vertex shader](../../apps/web/src/world/shaders.ts) blends two dual quaternions to move each cube. A point encloses the projected box. The fragment shader intersects a ray with the box and writes the hit depth. Slight overlaps and a recessed copy of the moving mesh cover cracks at flexing joints. [The CPU renderer](paint.rs) uses the same pose and grid and a smaller drawing budget. It approximates lighting once per visible face. Pixels can differ between the two paths.

## How Mira moves

[The pose generator](pose.rs) solves two linked leg segments against ankle targets. A half-second flight follows gravity, with authored takeoff, landing and arm movement. The run stays in place. Distance constraints drive the scarf and ponytail. [Each calf](calf.rs) uses a ring of eight moving samples at each of nine heights around a fixed central spine. The two end rings stay attached. Four projection passes per tick try to preserve the signed volumes of 192 tetrahedra per leg. The skin reads a displacement field from the rings.

The worker computes 480 samples at 120 Hz when motion settings change. A fixed lead-in settles the ribbons. Seeking, frame stepping and quarter speed all sample this history. The measurements describe a stylized simulation. They do not establish physical accuracy. Timing rows cover one worker run, including the copied result when applicable. They exclude delivery, GPU upload, drawing and presentation.
