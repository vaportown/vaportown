# How the characters move

[Open the character study](https://vapor.town/world/characters/). Click the cube count and choose **Blink**. Drag the divider to move between a triangle mesh and a grid of oriented cubes at the same instant. **Landing** shows the calf simulation at frame 228. Step backward and forward, then switch off **Secondary motion**.

[Inspect the belt at 256](https://vapor.town/world/characters/#m2.8.3.1.0.1.0.0.77.0.100.190.55.18.31). Choose **Form** for the blue fitting model, **Clothes** for the shirt and jeans, then **Belt**. Turn the character and check the back. The camera and frame stay fixed when you change layers. **Outfit** restores the scarf, belt, boots and jewelry.

[Inspect the crouch from the side](https://vapor.town/world/characters/#m2.8.0.1.0.1.0.0.77.0.108.1410.220.138.0). Turn Mira slightly to see both thighs. Switch between **Form**, **Clothes** and **Outfit** on frame 138. To return to this angle, click the cube count and choose **Crouch**. It keeps the selected layers.

[Open the standing scan](https://vapor.town/world/characters/?model=scan). Choose **Face** and **Split** to inspect the mesh and cubes together. For a repeatable contact, open the cube count and choose **Calf test**. Compare **Full**, **Half** and **Off** on the same frame. Then reduce **Depth** to zero to compare the response while standing. The subject link switches between the editable character and the scan.

The page has its own [HTML entry](../../apps/web/world/characters/index.html) and [client](../../apps/web/src/world/). It uses the site's static assets. It needs no account, API, room, database, or third-party asset request. Copy pose link encodes the frame, camera and appearance as bounded integers in the URL fragment. The link opens paused. It carries no model bytes. The optional query parameter `model=scan` selects the scan. Editable characters share the Mira kit. The worker fetches the small Theo offset file on first use.

## Edit your character

Click **Edit** beside the name. **Build** switches between Mira and [Theo](https://vapor.town/world/characters/#m3.8.0.1.0.1.0.0.77.0.100.330.145.18.31.jj4i000ih). Try the shoulders, chest, waist, hips, thighs and upper arms. **Form preview** shows an untextured mannequin with the same proportions. **Face** and **Hair** bring the camera closer. Try [Mira with twin buns](https://vapor.town/world/characters/#m3.10.1.1.0.1.0.0.77.0.100.-400.27.18.31.e5rkae3xg) or [Theo with curls](https://vapor.town/world/characters/#m3.10.1.1.0.1.0.0.77.0.100.-400.27.18.31.mgldi0qc1). Drag to turn the character.

**Shuffle** varies the selected character. Switch between the starting bodies to compare your two drafts. **Reset** restores the selected one. **Done** returns to the original camera, detail and clothing layers. **Remember on this device** saves only the chosen shape and colors when you choose **Done**. To remove the saved character, open it, clear the setting and choose **Done**. An explicit pose link always takes precedence. The scan has its own controls.

## Run a local copy

Use the Node version in [`.node-version`](../../.node-version). The model and WebAssembly module are checked in. A normal site build needs neither Rust nor a source model download.

```sh
npm ci --ignore-scripts
npm run build
python3 -m http.server 4173 --bind 127.0.0.1 --directory apps/web/dist/client
```

Open [the page on this computer](http://127.0.0.1:4173/world/characters/). The site’s Worker would send you to [npc.ing](https://npc.ing) instead. Run the walkthrough in another terminal at the site root. The walkthrough uses a synthetic clipboard. Set `OUT_DIR` to a temporary directory to save screenshots.

```sh
node --import tsx --test tests/pbt/world.test.ts tests/dst/world.test.ts
npx --no-install playwright-core install chromium webkit
node scripts/world/walk.mjs
node scripts/world/walk.mjs --webkit
```

The tests check the shipped Wasm, field dimensions, grid centers, motion, memory, malformed input and delivery schedules. The browser checks cover the actual page, including rapid edits, a shared frame, narrow and wide layouts, a failed worker download, retry, and rendering with WebGL unavailable.

## Rebuild both characters and the shared renderer

Mira uses the clothed MPFB sample from [TalkingHead at e3facf9](https://github.com/met4citizen/TalkingHead/blob/e3facf9551020fa19fdbc9d6abb92f223498abb6/README.md), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The same source character appears in the [NPC motion lab](https://vapor.town/npc/). The artwork here includes a new outfit, scarf, boots, hair details, eye controls, rig and scene. The site implementation follows the [repository license](../../LICENSE).

Both characters use the [MPFB base mesh, rig weights and eight shape targets](https://github.com/makehumancommunity/mpfb2/tree/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data) under the [CC0 asset license](https://github.com/makehumancommunity/mpfb2/blob/232321450cb8f1090efb30dd70465c6749dc94d6/LICENSE.md). The importer reads the data directly. Building the character requires no Blender installation.

Run these commands from the site root. Use a temporary directory for the source assets. The importer verifies SHA-256 `63c645a2a863b9972e9a9c2ed576a1de4c390b8475508e1473e69c87a3ee299c` before reading the fixed layout. The body importer verifies the hash of every reference file before use.

```sh
(
set -e
work=$(mktemp -d)
curl -fL https://raw.githubusercontent.com/met4citizen/TalkingHead/e3facf9551020fa19fdbc9d6abb92f223498abb6/avatars/mpfb.glb -o "$work/mpfb.glb"
data=https://raw.githubusercontent.com/makehumancommunity/mpfb2/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data
for file in \
  3dobjs/base.obj \
  rigs/standard/weights.mixamo.json \
  targets/macrodetails/african-female-young.target.gz \
  targets/macrodetails/asian-female-young.target.gz \
  targets/macrodetails/caucasian-female-young.target.gz \
  targets/macrodetails/african-male-young.target.gz \
  targets/macrodetails/asian-male-young.target.gz \
  targets/macrodetails/caucasian-male-young.target.gz \
  targets/breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness.target.gz \
  targets/buttocks/buttocks-volume-incr.target.gz
do
  curl -fL "$data/$file" -o "$work/${file##*/}"
done
node scripts/world/pack.mjs "$work/mpfb.glb" "$work"
rustup toolchain install 1.98.1 --profile minimal --target wasm32-unknown-unknown
PATH="$HOME/.cargo/bin:$PATH" rustup run 1.98.1 sh scripts/world/build.sh
)
```

[The importer](pack.mjs) samples the materials offline. It folds finger joints into the hands, keeps two skinning influences and stores two facial shape deltas. It stores vertex bytes in columns, encodes triangle edges as signed differences and compresses both with gzip. [The worker](../../apps/web/src/world/worker.ts) checks the input sizes and reconstructs the interleaved records. The binary has its own compression layer. Serve it as an ordinary binary file with no extra header describing that inner layer.

The fallback poster is a WebP capture of the initial frame at 696 × 608 scene pixels, with reduced motion and the header and player controls hidden. The site does not request the source GLB.

### How the outfit fits

The source omits the skin under the suit. The [body importer](body.mjs) uses texture coordinates to match the exposed triangles to the MPFB base. It restores 2,688 missing quads and fits them to 122 shared vertices around the neck, upper arms and ankles. When the shape targets combine, the importer keeps neighboring rows on their original sides of the centerline. This prevents a small overlap at the back of the pelvis. The [fitting step](fit.mjs) blends the joint influences across the shoulders and hips. Both sets of proportions are artistic choices. The original covered shape is unknown. The shirt and jeans share positions, joint weights and motion with the form. Their seams follow coordinates on the resting body, as in the [NPC lineup](../../apps/web/src/npc/fitness-look.ts).

To rebuild [training.bin](../../apps/web/public/npc/training.bin) for the NPC lineup, run the following commands inside the subshell above, after the download loop. The [lineup importer](../npc-body.mjs) reads the flat folder and the matching MPFB archive. It checks the hashes before fitting the shapes.

```sh
curl -fL https://codeload.github.com/makehumancommunity/mpfb2/zip/232321450cb8f1090efb30dd70465c6749dc94d6 -o "$work/mpfb.zip"
for file in \
  universal-female-young-maxmuscle-averageweight.target.gz \
  universal-male-young-maxmuscle-averageweight.target.gz
do
  curl -fL "$data/targets/macrodetails/$file" -o "$work/$file"
done
node scripts/npc-body.mjs "$work" "$work/mpfb.zip"
```

The importer fits four shapes to the shared skeleton and stores regional offsets for changes in build. Eyes, hair, and other attached meshes follow the nearest skin vertices. The [lineup](../../apps/web/src/npc/fitness-look.ts) combines a fitted base layer with separate garments. [Fit controls](../../apps/web/src/npc/fitness-size.ts) change the room at the bust, waist, and hips.

A belt replaces a strip of denim. The belt shares the strip's boundary and follows the pelvis, with a raised middle and a separate buckle. Boots replace the feet at matching ankle boundaries. The bracelet follows cross sections of the forearm. The scarf still has its own chain. These rules avoid two moving surfaces competing for a waistband cell. They do not solve arbitrary garment collisions.

The [portrait pass](portrait.mjs) shapes the eyes, lids and brows together and bakes local occlusion from 80 directions into the vertex colors. The [upper arm](../../apps/web/src/npc/arm.ts) uses a sampled flexor field. The arms reuse the eyelid channel in their own region of the mesh. Two values in the existing shoulder records control expansion. Two more values in the hip records drive the thigh contours with the [NPC knee bend curve](../../apps/web/src/npc/fitness-layers.ts). Each leg uses a smooth taper around its thigh bone, with up to 6 mm of displacement at the front. This artistic control does not measure muscle forces. The scan keeps its calf contact channels.

The compressed Mira asset is 257,023 bytes. Its part selector occupies one byte in each 24-byte record. The [worker](../../apps/web/src/world/worker.ts) selects complete triangles [before baking](../../apps/web/src/world/wardrobe.ts) and clears the selector for the grid level. Pose links keep the original `#m1` format for the standard outfit and cameras. `#m2` adds the waist camera option and one integer for the layers. Zero shows the form. Bit 0 selects clothing, with bits 1 through 4 for scarf, belt, boots and jewelry. The scan only accepts `#m1`.

### How a look travels

[The appearance controls](../../apps/web/src/world/look.ts) store two keys. Shape covers the body, hairstyle, face and ten sliders. Color covers skin, hair, eyes and facial hair. Multiply shape by 1,280 and add color for the final base-36 field of `#m3`. This version uses fewer than 47 bits, or six bytes in binary. The link includes the camera and other fields separately. Keep the ordering, bounds and palette sizes fixed for this version. Changing the radix would silently reinterpret saved characters.

[The worker](../../apps/web/src/world/worker.ts) selects the wardrobe and applies the chosen frame before sampling. Theo adds a 5,298-byte compressed file with signed offsets and normals for 611 chest vertices. Both bodies use one skeleton and animation. [The sculpt](../../apps/web/src/world/sculpt.ts) changes the shape at rest and transforms the normals with it. [The cuts](../../apps/web/src/world/hair.ts) use radial samples of the scalp. Only the original ponytail has its own motion chain. Other styles follow the head. Facial hair uses a pigment mask. Skin, eye and hair colors update in the renderer without changing the grid.

## Rebuild the scan

The [standing scan](../../apps/web/public/npc/HSR0081-Body-074.glb) comes from Digital Reality Lab, [HSRD-100](https://huggingface.co/datasets/digitalrealitylab/HSRD-100) (2025), pose `HSR0081-Body-074`. The scan and [derived character](../../apps/web/src/world/athlete.bin) carry the [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/) separately from the site code. The NPC conversion reoriented the LOD1 mesh, resized the texture and filled missing colors from nearby surfaces. The World conversion resamples the surface, fits colors and adds synthetic motion. Credit and changes are also in the first 512 bytes of the decompressed file.

From the site root, after the locked install, run the [offline importer](pack-scan.mjs).

```sh
node --import tsx scripts/world/pack-scan.mjs
```

It checks the source digest before using its fixed layout. The importer protects the face boundary during simplification and splits shared edges where the texture changes fastest around the eyes and mouth. Elsewhere it samples the source atlas at seven points per triangle and fits colors to the reduced surface. The importer cyclically rotates the indices of each triangle to improve compression while preserving winding. The result has 21,079 vertices and 41,999 triangles. The browser downloads 244,035 model bytes. It reads neither the 6,463,088-byte source file nor its texture atlas.

Only the standing pose was scanned. The [NPC solver](../../apps/web/src/npc/stance.ts) estimates the hip, knee and ankle positions. The offline importer samples 33 squat depths, closer together near standing where the knee angle changes quickly. The [player](../../apps/web/src/world/capture.ts) interpolates the seven transforms from a 10,560-byte table. The NPC study blends positions linearly. This viewer keeps two weights per vertex and uses dual quaternions. The mesh in **Split** is this reduced mesh. The hands, hair and clothing move with the body.

The [calf test](../../apps/web/src/world/load.ts) uses the [NPC spring model](../../apps/web/src/npc/contact.ts) at one vertex on the outer calf. A 100 ms pulse at each end of a squat drives the surface and the layer beneath it. The importer bakes their spatial weights into the two channels that Mira uses for facial expressions. Changing squat depth or pace recomputes just 7,680 bytes of response samples at 240 Hz. Changing the load scales those samples. Both renderers use the same values. With **Show rig** on, a ring follows the unloaded point and a dot follows its displaced position. The readout tracks the simulated spring depth. The coefficients are illustrative and the surface normals stay fixed in the local frame.

## What detail means

A grid step is 1.8 metres divided by the selected count. The numbers describe sample spacing in the rest pose. They do not measure anatomical accuracy. The selected grid contains occupied surface cells only.

| Steps | Body spacing | Finest spacing | Fine region | Mira cells with all accessories | Scan cells |
| ---: | ---: | ---: | --- | ---: | ---: |
| 64 | 28.13 mm | 28.13 mm | Whole figure | 3,373 | 3,010 |
| 128 | 14.06 mm | 3.52 mm | Eyes and mouth | 15,668 | 12,690 |
| 256 | 7.03 mm | 1.76 mm | Eyes and mouth | 59,189 | 45,656 |
| 512 | 3.52 mm | 1.76 mm | Eyes and mouth | 194,604 | 151,426 |
| 1,024 | 3.52 mm | 1.76 mm | Head | 291,050 | 196,595 |
| 2,048 | 3.52 mm | 0.88 mm | Face | 391,309 | 243,563 |
| 4,096 | 3.52 mm | 0.44 mm | Eyes, nose and mouth | 534,719 | 308,692 |

[Grid generation](voxel.rs) visits columns along each triangle's dominant axis and chooses one sample per occupied cell. Aligned bands limit refinement to the head. The worker rebuilds the grid when detail, shape, hairstyle or clothing layers change. Each record is 24 bytes. The displayed count excludes the cliff, triangle backing, temporary storage and framebuffers.

[The vertex shader](../../apps/web/src/world/shaders.ts) blends two dual quaternions to move each cube. A point encloses the projected box. The fragment shader intersects a ray with the box and writes the hit depth. Slight overlaps and a recessed copy of the moving mesh cover cracks at flexing joints. [The CPU renderer](paint.rs) uses the same pose and grid and a smaller drawing budget. It approximates lighting once per visible face. Pixels can differ between the two paths.

### Compare draw cost

Click the cube count and choose **Compare draw times**. The test freezes the pose, camera, grid and canvas. It warms up each draw order once, alternates which view draws first and averages 12 draws per view. The mesh draws triangles only. The voxel view draws the backing triangles and the cubes. A resolution of 256 limits sampling density and leaves the face patch finer. It does not guarantee a shorter draw time.

WebGL includes a one-pixel read to wait for completion. Rust measures drawing in the worker before pixel transfer. Both include the terrain when visible and exclude animation generation, building the grid, compositing the page and display refresh. Compare the two views within a run. Repeat the test on the intended device before choosing a distance cutoff. Closing the dialog stops sampling.

## How Mira moves

[The pose generator](pose.rs) solves two linked leg segments against ankle targets. A half-second flight follows gravity, with authored takeoff, landing and arm movement. The run stays in place. Distance constraints drive the scarf and ponytail. [Each calf](calf.rs) uses a ring of eight moving samples at each of nine heights around a fixed central spine. The two end rings stay attached. Four projection passes per tick try to preserve the signed volumes of 192 tetrahedra per leg. The skin reads a displacement field from the rings.

The worker computes 480 samples at 120 Hz when motion settings change. A fixed lead-in settles the ribbons. Seeking, frame stepping and quarter speed all sample this history. The measurements describe a stylized simulation. They do not establish physical accuracy. Build timings cover one worker run, including a changed model and the copied result when applicable. They exclude delivery, GPU upload, drawing and presentation.
