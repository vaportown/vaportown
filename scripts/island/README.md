# The living island

[Open the island](https://vapor.town/world/). Choose **Earthquake** and follow the sea as it climbs a beach. Choose **Storm**, then open **Where the water is** to follow the rain into the ground. Choose **Fire**, drag across the forest, and turn the wind dial to steer the flames.

The world is 384 by 128 by 384 voxels. A [Rust program](core.rs) with no imports advances it 30 times a second in a web worker, and the page draws it with WebGL 2. The page needs no account, API, or third-party request.

## What affects what

| Part | Rule |
| --- | --- |
| Water | Each pair of neighboring columns exchanges water through a pipe that gains speed from a difference in level. Water overshoots, which makes a wave. Deep water carries waves faster, so they steepen on a beach. |
| Pressure | Water under a roof joins the open surfaces it touches. The highest one feeds the lowest, so tunnels fill and two shafts settle at one level. |
| River | Deep water rises at a spring on the mountain and runs to the sea. Fast, shallow water moves the bed. Plants hold it. |
| Air | Wind, heat, vapor, cloud, and smoke move through cells of 8 voxels. Warm air holds more vapor. Cooled vapor becomes cloud, then rain. |
| Sand and soil | Both hold moisture. Dry sand blows into dunes. Soil falls when nothing is below it, and an earthquake makes slopes slide. |
| Plants | Grass and trees grow only where roots find water. Fire follows dry fuel and wind. |
| Animals | Deer graze, rest at night, and run from fire. Birds flock, perch in storms, and drop seeds. Fish school and follow currents. New arrivals replace a kind that gets too rare. |
| Shocks | An earthquake loosens slopes and lifts the sea offshore. Lightning starts fires and turns sand to glass. Lava burns, then cools to rock. |

Water is counted in whole units, with 96 in a full voxel. The simulation never creates or loses any. The same seed and the same commands give the same island. Add `?seed=9` to the address for another island.

The waves use shallow water rules, so they cannot curl over. Snow is a color on high ground. Animals carry no water.

## Check a change

Use the stable Rust version that built the checked-in module, 1.98.1, with the `wasm32-unknown-unknown` target. Run these commands from the site root.

```sh
sh scripts/island/test.sh
sh scripts/island/test.sh --ignored --nocapture long_run
rustup run 1.98.1 sh scripts/island/build.sh
node --import tsx --test tests/pbt/island.test.ts tests/dst/island.test.ts
```

The Rust tests cover a wave that crosses a tank and returns, two shafts joined by a tunnel, an earthquake that floods dry land, rain on a meadow, columns that reach the top of the world, exact replay, and the water total through every disaster. `long_run` prints four island days. CI runs them on every pull request.

One Rust test and one site test play the same scene and compare it with [digest.txt](digest.txt), so a change to the source needs a rebuilt module. When a change is meant to alter the island, the Rust test prints the new value to put there.

To walk the page, build the site, start `node scripts/serve-cloud-journeys.mjs`, and set `VAPOR_URL` to the address it prints. Set `OUT_DIR` to a temporary directory to save screenshots.

```sh
node scripts/island/walk.mjs
node scripts/island/walk.mjs --webkit
```
