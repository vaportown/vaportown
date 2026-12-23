# The living island

[Drive the pickup in Northglass](https://vapor.town/world/?seed=1). Choose **Pickup**, hold W to accelerate, and steer with A and D.
Stop near dry ground to **Exit**. **Orbit** returns to the camera anywhere. **Recover** looks for a launch site.
The skiff follows water depth and current. Hold W to launch the powered glider and use R and F for altitude.
The arrow buttons steer and drive on touch screens. Turn on sound in **About**.

Open **Atlas**, then **Road crossing**. Use **Shape** to pour water over the road. Open **Inspect** to follow deliveries.
The orange diamond points to a closure. Dig a drain or use **Build** to repair the roadbed.
Dispatchers check each route every 90 ticks and wait for three passes before reopening it.

Use **Build** to attach slabs, beams, and glass to the ground or another face. Right-click to remove one piece.
The brackets change brush size. Drag with Shift to move the view without painting.
A connected span falls when it loses its last support.

Choose **Save** before leaving. The browser stores one trip per seed and map size.
Choose the same seed in **Atlas**, then **Return to save**. The worker replays the accepted edits at their original ticks.
Later saves take longer to open. **Undo** replays the trip without its last stroke.

The world is 2,048 by 256 by 2,048 voxels, and 1,024 on a side on phones. A [Rust program](core.rs) with no imports advances it 30 times a second in a web worker, and the page draws it with WebGL 2. The page needs no account, API, or third-party request.

## Visit another island

Choose a family in **Atlas** and press **Visit**. **New seed** picks another layout in that family.
The remainder after dividing the seed by eight selects the family.

| Seed | Formation |
| --- | --- |
| 1 | Northglass has long glacial inlets. |
| 2 | Ember Sound surrounds a breached caldera. |
| 3 | The Comb has parallel ridges of loose sand. |
| 4 | Lantern Keys breaks a reef into channels and lagoons. |
| 5 | Stairfall has limestone terraces. |
| 6 | Rain Crown has wet forest on high slopes. |
| 7 | The Cut has an industrial estuary. |
| 8 | Bellwater has branching delta channels. |

## What affects what

| Part | Rule |
| --- | --- |
| Water | Each pair of neighboring columns exchanges water through a pipe that gains speed from a difference in level. Water overshoots, which makes a wave. Water that comes to rest costs nothing until something disturbs it. |
| Caves | Water under a roof joins the open surfaces it touches. The highest one feeds the lowest, so tunnels fill. |
| Rivers | Springs in the mountains draw on the sea and feed streams that run back to it. Fast, shallow water moves the bed. Plants hold it. |
| Air | Wind, heat, vapor, cloud, and smoke move through cells of 32 by 16 by 32 voxels. Warm air holds more vapor. Fair and heavy weather drift over the island with the wind. |
| Sand and soil | A two-voxel surface layer exchanges sand and soil with the deeper column. Moisture, pore pressure, roots, and shaking change the slope that can stand. |
| Plants | Saplings compete for light. Flooding stresses roots, and cuts change which sectors grow back. |
| Animals | Deer graze, rest at night, and run from fire. Birds pass foot width to offspring with small variations. Habitat affects feeding and survival. Fish school. New arrivals replace a kind that gets too rare. |
| Towns | Cargo follows passable routes into depots. Crews spend stock on surveyed lots. Floods and player edits can halt work. Losing supporting piers can drop a building into loose fill. |
| Shocks | An earthquake under the sea lifts it, and the wave floods the shore. Lightning starts fires. Lava burns, then cools to rock. |

Water is counted in whole units, with 96 in a full voxel. The simulation never creates or loses any. The same seed and the same commands give the same island. Add `?seed=9` to the address for another island, `?size=1024` for a smaller one, or `?detail=1` to draw every pixel of the screen.

The waves use shallow water rules, so they cannot curl over. Ripples, grass blades, and the small voxels you see up close are drawn and have no effect on the simulation.

## How it is stored and drawn

Ground and water are layers of columns. Trees, stones, caves, and fire are 8 by 8 by 8 bricks that exist only where something stands. The worker sends the blocks and bricks that changed.

Terrain rays and instanced vehicles share one depth buffer. A ray crosses open air in large steps. Each frame looks from a slightly different place inside the pixel and joins the frames before it. When frames arrive late, the page draws fewer rays and keeps the screen's own resolution.

## Check a change

Use the stable Rust version that built the checked-in module, 1.98.1, with the `wasm32-unknown-unknown` target. Run these commands from the site root.

```sh
sh scripts/island/test.sh
sh scripts/island/test.sh --ignored --nocapture days_go_by
sh scripts/island/build.sh
node --import tsx --test tests/pbt/island*.test.ts tests/dst/island*.test.ts tests/pbt/rides.test.ts tests/dst/rides.test.ts
```

The Rust tests cover the water total through every disaster, exact replay, a pond that settles, an earthquake that floods dry land, an eruption at the volcano, fire that spreads, weather that comes in patches, and columns that reach the top of the world. `days_go_by` prints six island days.

One Rust test and one site test play the same scene and compare it with [digest.txt](digest.txt), so a change to the source needs a rebuilt module. When a change is meant to alter the island, the Rust test prints the new value to put there.

`crowd` measures what a shared world would cost a server. It adds up to 5,000 players who walk, dig, and pour, and prints the time for a tick and the data that each player would receive. The page has no server today.

```sh
sh scripts/island/test.sh --ignored --nocapture crowd
```

To walk the page, build the site and start `python3 -m http.server 4173 --bind 127.0.0.1 --directory apps/web/dist/client`. The site’s Worker would send you to [npc.ing](https://npc.ing/earth), which shows the published world. Set `OUT_DIR` to a temporary directory to save screenshots, and `GPU=metal` on a Mac to use its graphics card.

```sh
node scripts/island/walk.mjs
node scripts/island/walk.mjs --webkit
node scripts/island/crossings.mjs
```
