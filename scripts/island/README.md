# The living island

[Open the island](https://vapor.town/world/). Choose **Earthquake** and follow the sea as it climbs a beach. Choose **Storm**, then open **Where the water is** to follow the rain into the ground. Choose **Fire**, drag across the forest, and turn the wind dial to steer the flames. Scroll in until the grass breaks into voxels.

The world is 2,048 by 256 by 2,048 voxels, and 1,024 on a side on phones. A [Rust program](core.rs) with no imports advances it 30 times a second in a web worker, and the page draws it with WebGL 2. The page needs no account, API, or third-party request.

## What affects what

| Part | Rule |
| --- | --- |
| Water | Each pair of neighboring columns exchanges water through a pipe that gains speed from a difference in level. Water overshoots, which makes a wave. Water that comes to rest costs nothing until something disturbs it. |
| Caves | Water under a roof joins the open surfaces it touches. The highest one feeds the lowest, so tunnels fill. |
| Rivers | Springs in the mountains draw on the sea and feed streams that run back to it. Fast, shallow water moves the bed. Plants hold it. |
| Air | Wind, heat, vapor, cloud, and smoke move through cells of 32 by 16 by 32 voxels. Warm air holds more vapor. Fair and heavy weather drift over the island with the wind. |
| Sand and soil | Both hold moisture. Slopes slide when they are too steep, and an earthquake loosens them. |
| Plants | Grass and trees grow only where roots find water. Fire follows dry fuel and wind. |
| Animals | Deer graze, rest at night, and run from fire. Birds flock, rest in trees, and drop seeds. Fish school. New arrivals replace a kind that gets too rare. |
| Shocks | An earthquake under the sea lifts it, and the wave floods the shore. Lightning starts fires. Lava burns, then cools to rock. |

Water is counted in whole units, with 96 in a full voxel. The simulation never creates or loses any. The same seed and the same commands give the same island. Add `?seed=9` to the address for another island, `?size=1024` for a smaller one, or `?detail=1` to draw every pixel of the screen.

The waves use shallow water rules, so they cannot curl over. Ripples, grass blades, and the small voxels you see up close are drawn and have no effect on the simulation.

## How it is stored and drawn

Ground and water are layers of columns. Trees, stones, caves, and fire are 8 by 8 by 8 bricks that exist only where something stands. The worker sends the blocks and bricks that changed.

The page has no meshes. Each pixel follows a ray through those layers, crossing open air in large steps. Each frame looks from a slightly different place inside the pixel and joins the frames before it. When frames arrive late, the page draws fewer rays and keeps the screen's own resolution.

## Check a change

Use the stable Rust version that built the checked-in module, 1.98.1, with the `wasm32-unknown-unknown` target. Run these commands from the site root.

```sh
sh scripts/island/test.sh
sh scripts/island/test.sh --ignored --nocapture days_go_by
sh scripts/island/build.sh
node --import tsx --test tests/pbt/island.test.ts tests/dst/island.test.ts
```

The Rust tests cover the water total through every disaster, exact replay, a pond that settles, an earthquake that floods dry land, an eruption at the volcano, fire that spreads, weather that comes in patches, and columns that reach the top of the world. `days_go_by` prints six island days.

One Rust test and one site test play the same scene and compare it with [digest.txt](digest.txt), so a change to the source needs a rebuilt module. When a change is meant to alter the island, the Rust test prints the new value to put there.

`crowd` measures what a shared world would cost a server. It adds up to 5,000 players who walk, dig, and pour, and prints the time for a tick and the data that each player would receive. The page has no server today.

```sh
sh scripts/island/test.sh --ignored --nocapture crowd
```

To walk the page, build the site, start `node scripts/serve-cloud-journeys.mjs`, and set `VAPOR_URL` to the address it prints. Set `OUT_DIR` to a temporary directory to save screenshots, and `GPU=metal` on a Mac to use its graphics card.

```sh
node scripts/island/walk.mjs
node scripts/island/walk.mjs --webkit
```
