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

Run `npm run buildlog:check` and `npm run vision:check` on the public files. After editing a source, regenerate the corresponding page with `npm run buildlog:build` or `npm run vision:build` and check again. Read the [buildlog](../../buildlog/EDITORIAL.md) and [manifesto](../../vision/EDITORIAL.md) procedures before refreshing the sources. The buildlog sync and the prompt scan can read private data.

Use `npm run missions:editorial -- status` to inspect the example briefs on a configured host. The [setup procedure](../../vision/EDITORIAL.md#inspect-an-editorial-mission) can change both briefs. It is separate from building or verifying the public pages.
