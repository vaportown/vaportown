# Site verification

Use strict TypeScript for every change. Run the checks for the code you touch. The [browser journeys](journeys.md) cover visible results and recovery.

| Scope | Check |
| --- | --- |
| Project references | `npm run typecheck` |
| Domain and helper units | `npm run test:unit` |
| Each pure reducer, parser, serializer, validator, and database boundary | Add `fast-check` properties in `tests/pbt/`. Run `npm run test:pbt`. |
| Each stateful or concurrent workflow, including retries and webhooks | Inject faults in `tests/dst/`. Check invariants on every tick. Run `npm run test:dst` and replay a failing seed with `DST_SEED=1701 npm run test:dst`, substituting the reported seed. |
| Every SQL migration, atomic D1 query, and Worker endpoint | Add an integration test using SQLite or the Worker runtime. Run `npm run test:integration`. |
| Web assets and bundle limits | Run `npm run build` before `npm run budgets`. |
| Relay billing and pairing | `npm run spec:relay` checks queue and admission rules. |

## Model protocols and stable kernels

Keep proofs and models out of CRUD, styling, copy, and glue code. Model new distributed or multi-actor protocols before implementation. Prefer Quint for new protocols and use `npm run spec:tla` for the bounded TLA+ models in `specs/tla/`. Keep the state space finite and each check under 15 seconds in CI.

Reserve Lean 4 for small, stable algebraic, monetary, or security rules. Use `npm run spec:lean` to build `specs/lean/` without Mathlib. Every model must expose a CLI oracle with differential tests against the TypeScript implementation in `tests/pbt/`. Consider Flux or Kani only if the site adds a Rust or WebAssembly engine.

## Editorial commands

Use [the buildlog procedure](../../buildlog/EDITORIAL.md) with `npm run buildlog:sync`, `npm run buildlog:build`, and `npm run buildlog:check`. Follow [the vision procedure](../../vision/EDITORIAL.md) for `npm run vision:sync`, `npm run vision:build`, and `npm run vision:check`. The sync commands read private sources. `npm run missions:editorial` inspects or provisions the standing Missions for these pages.
