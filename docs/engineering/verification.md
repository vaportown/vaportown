# Site verification

Use strict TypeScript for every change. Run the checks for the code you touch. The [browser journeys](journeys.md) cover visible results and recovery.

| Scope | Check |
| --- | --- |
| Project references | `npm run typecheck` |
| Domain and helper units | `npm run test:unit` |
| Each pure reducer, parser, serializer, validator, and database boundary | Add `fast-check` properties in `tests/pbt/`. Run `npm run test:pbt`. |
| Each stateful or concurrent workflow, including retries and webhooks | Inject faults in `tests/dst/`. Check invariants on every tick. Run `npm run test:dst` and replay a failing seed with `DST_SEED=1701 npm run test:dst`, substituting the reported seed. |
| Every SQL migration, atomic D1 query, and Worker endpoint | Add an integration test using SQLite or the Worker runtime. Run `npm run test:integration`. |
| Pages in `apps/site/`, retired addresses | `npm run test:site` |
| Anything the site serves | Run `npm run build` before `npm run test:built`. It asks the built Worker for every page and every old address. |
| Web assets and bundle limits | Run `npm run build` before `npm run budgets`. |
| Relay billing and pairing | `npm run spec:relay` checks queue and admission rules. |

## Model protocols and stable kernels

Keep proofs and models out of CRUD, styling, copy, and glue code. Model new distributed or multi-actor protocols before implementation. Prefer Quint for new protocols and use `npm run spec:tla` for the bounded TLA+ models in `specs/tla/`. Keep the state space finite and each check under 15 seconds in CI.

Reserve Lean 4 for small, stable algebraic, monetary, or security rules. Use `npm run spec:lean` to build `specs/lean/` without Mathlib. Every model must expose a CLI oracle with differential tests against the TypeScript implementation in `tests/pbt/`. Consider Flux or Kani only if the site adds a Rust or WebAssembly engine.

## The News brief

`npm run missions:editorial -- status` compares the brief on the reporting host with [the one in this repository](../../news/EDITORIAL.md). Building and checking the pages doesn’t need it.
