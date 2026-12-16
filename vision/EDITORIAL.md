# Editing the Vapor Manifesto

A reader should be able to trace a proposal to the founder’s words and find out which part they can use. From the website checkout with the project dependencies installed, check the public records first.

```sh
npm run vision:check
npm run buildlog:check
```

These commands need neither private transcripts nor a running host. The first follows references and compares the generated files with their sources. The second checks the [buildlog](../buildlog/EDITORIAL.md), where a reader can look up a change. Neither proves that a feature ships.

## Decide what belongs here

Read the [editorial guide](../docs/editorial/guide.md). Start each content brief with fresh Ahrefs research. For an established page, check Google Search Console by landing page and query. Keep the research in the private brief. Someone searching for a command should land on its guide. Use the manifesto to explain a design choice and give the reader a way to disagree.

1. Read the project sources in `vision/sources.json`. Check the cited passage, its revision, and its public URL. A repository revision can advance while a particular claim becomes false.
2. In `vision/prompts.json`, separate `verbatimQuote`, `agentInterpretation`, and `shippedOutcome`. Use an approved, contiguous excerpt. Keep the person’s words intact. Omit private material and skip the excerpt if an omission would change the sense. Count the original prompt separately. A reply such as “yes” needs the question that prompted it.
3. Link `linkedSourceIds` and `linkedThesisIds`. Name the result precisely. A specification records an agreement. A test records a behavior under stated conditions. A downloadable release gives people a way to try it.
4. In `vision/lineage.json`, open the original paper, software, or newsletter. Check the author, year, and passage. Explain which idea we borrowed and where the comparison ends. Avoid implying direct influence without a source.
5. Edit the proposal in `vision/manifesto.json`. Put the reader in a situation where two designs give different answers. In the drill example both rules return Thursday for a Wednesday loan. The Monday loan distinguishes them. Keep the browser and the [Python example](../apps/web/public/examples/loan_dates.py) in agreement, including a week with no open days.

## Decide what ships

Set `ledger[].status` and write the evidence in `todayDetail`. The status applies to the named capability on the named surface. Split a row when its parts need different verdicts.

| Value | Evidence to provide |
| --- | --- |
| `shipped` | A public release or working public page. Give the platform and any access limits. A feature in a test build needs an explicit qualification. |
| `specified` | The statement or decision that defines the behavior. Say which part a release has yet to implement. |
| `horizon` | An idea we want to explore. Name an unanswered question or a decision that would let us try it. |

Use the version people can install. Merging a pull request can put a change on the buildlog before it reaches the release. Check the difference again when you update the page.

## Refresh the evidence

For a source refresh, `npm run vision:sync -- --fetch` updates `lastSeenSha` in `vision/sources.json`. The script uses this checkout for the website and looks for sibling checkouts for the other projects, including `cumulus`. Pass `--src-root <path>` for a different parent directory. It tries `origin/main`, `main`, then `HEAD`. It skips a missing checkout. Check which revision it found and inspect the diff yourself.

Only scan private prompt histories in an environment where the owner has authorized that access. `npm run vision:scan-prompts -- --since <ISO-time>` prints candidates locally and may display private text. Keep that output out of logs, reviews, and public files. Review any proposed excerpt separately.

## Inspect an editorial Mission

The daily manifesto Mission is archived. Revise the essay by hand when the argument changes. A release can call for a correction to the evidence without a rewrite of the essay.

The public page preserves two example briefs. Check the selected host before assuming either runs there.

```sh
npm run missions:editorial -- status
```

The script calls `vapor doctor --json` and `vapor mission list --json`. Check the host and the full list. A missing row in the result prints as `unregistered`. To inspect a match, run `vapor mission show vaportown-vision --json` or `vapor mission show vaportown-buildlog --json`.

| Mission | Event | Estimated fuel per pass |
| --- | --- | ---: |
| `vaportown-buildlog` | `buildlog.refresh` | 40 |
| `vaportown-vision` | `vision.refresh` | 45 |

Both examples use `taste`, a daily allowance of 120 fuel, and a capacity of 240. An estimate controls admission. A pass can finish over its estimate.

Provision only when the owner requests it. `npm run missions:editorial -- setup --cwd "$PWD"` creates **both** Missions or edits the matching briefs on that host, including their working directory, instructions, event, and budget. Without `--cwd`, the script tries the primary checkout. Inspect both briefs again after setup.

When the owner requests a pass, `npm run missions:editorial -- signal vision <event-id>` signals one Mission. Use `buildlog` in place of `vision` for the other. Each event can start work, use fuel, and read local data. Keep the event ID with the request. When the answer depends on what the author meant, ask in Forum and record the question ID at the checkpoint. Verify the release independently.

## Publish the reading editions

```sh
npm run vision:build
npm run vision:check
npm run test:all
npm run build
npm run budgets
npm run verify:public
```

Read the compiled `apps/web/public/vision.md` alongside the browser version. Both use the same four source files. Check the status, surrounding context of each quote, public links, and the consequences of the example. Run the `inspect-vision` walk in [the journey guide](../docs/engineering/journeys.md#buildlog-articles-and-tools) and inspect all eleven screenshots, including the shared calendar on a phone, the script-free edition and recovery from a damaged archive. Follow the content review procedure in the [editorial guide](../docs/editorial/guide.md).
