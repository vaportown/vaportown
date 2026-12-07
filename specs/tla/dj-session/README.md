# DJ session ownership and takeover model

Check cross-tab Web Locks ownership, mobile background-tab takeover, audio interruption release, and idempotent courier handoffs in `apps/web/music/open/dj-session.mjs`, `dj-desk.mjs`, and `app.mjs` with [Everystate v0.4.6](https://github.com/mattzcarey/everystate/releases/tag/v0.4.6).

```sh
python3 specs/tla/dj-session/check.py
```

`DjSessionOwnership.tla` models two player tabs and an agent submission courier. On mobile WebKit (Safari and Chrome on iOS), switching tabs can freeze the former owner in the background without firing `pagehide` while its Web Lock remains held, or an OS audio interruption can suspend its `AudioContext`. Each regression configuration disables one guard and checks that Everystate finds the expected counterexample.

| Disabled guard | Violated invariant | Counterexample |
| --- | --- | --- |
| `WithoutUnresponsiveTakeover.cfg` | `DeliberatePlayProducesSoundOrQueues` | A background-frozen tab holds the Web Lock, causing foreground Play to time out in silence. |
| `WithoutInterruptRelease.cfg` | `NoInterruptedLockRetention` | An interrupted `AudioContext` retains cross-tab ownership while producing no sound. |
| `WithoutEvictionFence.cfg` | `AtMostOneAudibleOwner` | A frozen tab wakes after lock takeover and resumes playback alongside the new owner. |
| `WithoutAutoDeckReplace.cfg` | `ExplicitSubmissionSupersedesAutoDeck` | Speculative ahead-of-time auto-DJ preparation rejects an explicit listener or agent submission. |

## Implementation trace conformance

Emit traces from the deterministic session simulation and check conformance with Everystate:

```sh
trace_dir=$(mktemp -d)
VAPOR_DJ_TRACE_DIR="$trace_dir" node --import tsx --test tests/dst/music-dj-session.test.ts
python3 specs/tla/dj-session/check.py --traces "$trace_dir"
```

Pass `--checker /path/to/everystate` to replay offline with a verified local copy of Everystate `0.4.6`.
