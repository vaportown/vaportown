# How Mira moves

[Open the character study](https://vapor.town/world/). Click the cube count and choose **Blink**. Drag the divider to move between a triangle mesh and a grid of oriented cubes at the same instant. **Landing** shows the calf simulation at frame 228. Step backward and forward, then switch off **Secondary motion**.

The page has its own [HTML entry](../../apps/web/world/index.html) and [client](../../apps/web/src/world/). It uses the site's static assets. It needs no account, API, room, database, or third-party asset request. Copy pose link encodes the frame, camera and appearance as bounded integers in the URL fragment. The link opens paused. It carries no model bytes.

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

## Rebuild the assets

The only imported character is the clothed MPFB sample from [TalkingHead at e3facf9](https://github.com/met4citizen/TalkingHead/blob/e3facf9551020fa19fdbc9d6abb92f223498abb6/README.md), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The same source character appears in the [NPC motion lab](https://vapor.town/npc/). The artwork here includes a new outfit, scarf, boots, hair details, eye controls, rig and scene. The site implementation follows the [repository license](../../LICENSE).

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

## What detail means

A grid step is 1.8 metres divided by the selected count. The numbers describe sample spacing in the rest pose. They do not measure anatomical accuracy. The selected grid contains occupied surface cells only.

| Steps | Body spacing | Finest spacing | Fine region | Total cells |
| ---: | ---: | ---: | --- | ---: |
| 64 | 28.13 mm | 28.13 mm | Whole figure | 3,437 |
| 128 | 14.06 mm | 3.52 mm | Eyes and mouth | 16,295 |
| 256 | 7.03 mm | 1.76 mm | Eyes and mouth | 62,681 |
| 512 | 3.52 mm | 1.76 mm | Eyes and mouth | 209,433 |
| 1,024 | 3.52 mm | 1.76 mm | Head | 305,653 |
| 2,048 | 3.52 mm | 0.88 mm | Face | 427,771 |
| 4,096 | 3.52 mm | 0.44 mm | Eyes, nose and mouth | 574,755 |

[Grid generation](voxel.rs) visits columns along each triangle's dominant axis and chooses one sample per occupied cell. Aligned bands limit refinement to the head. The worker rebuilds the grid when detail changes. Each record is 24 bytes. The displayed count excludes the cliff, triangle backing, temporary storage and framebuffers.

[The vertex shader](../../apps/web/src/world/shaders.ts) blends two dual quaternions to move each cube. A point encloses the projected box. The fragment shader intersects a ray with the box and writes the hit depth. Slight overlaps and a recessed copy of the moving mesh cover cracks at flexing joints. [The CPU renderer](paint.rs) uses the same pose and grid and a smaller drawing budget. It approximates lighting once per visible face. Pixels can differ between the two paths.

## What moves

[The pose generator](pose.rs) solves two linked leg segments against ankle targets. A half-second flight follows gravity, with authored takeoff, landing and arm movement. The run stays in place. Distance constraints drive the scarf and ponytail. [Each calf](calf.rs) uses a ring of eight moving samples at each of nine heights around a fixed central spine. The two end rings stay attached. Four projection passes per tick try to preserve the signed volumes of 192 tetrahedra per leg. The skin reads a displacement field from the rings.

The worker computes 480 samples at 120 Hz when motion settings change. A fixed lead-in settles the ribbons. Seeking, frame stepping and quarter speed all sample this history. The measurements describe a stylized simulation. They do not establish physical accuracy. Timing rows cover one worker run, including the copied result when applicable. They exclude delivery, GPU upload, drawing and presentation.
