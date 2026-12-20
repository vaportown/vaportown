# Review claims when products change

## Find releases since the last review

Run this manual check from the site checkout after installing dependencies. It compares the latest immutable GitHub releases with the tags and commits in `scripts/content-pins.mjs`. The reset guide cites the archived plugin to explain overrides. Use `--in reset` to compare its source commits. Verify the built-in flow against the Vapor and Mac releases. It needs no credentials or sibling checkouts.

```sh
npm run content:upstream
npm run build
npm run --silent content:upstream -- --in trail --json
```

For a different release or README commit, use the [verified native Cumulus CLI](https://github.com/vaportown/cumulus) at the site's pinned version. Matching releases and unchanged guide text need no build. Build the site and rerun the check when a release or shared section changes.

Choose `vapor`, `browser`, `mac`, `trail`, `music`, `vlint`, `reset`, `spec`, or `cumulus` to inspect one product. The vapor-spec query reports the locked spec and checks its README separately.

Use `--in vapor` to check the general CLI examples, the newer OpenCode commands and the shared README. Use `--in vapor-opencode` for just the CLI release behind the OpenCode guide. When the general examples catch up, move those selectors to `vapor` and remove the extra pin.

Use `--in trail` to see the Trail version shipped with the reviewed CLI (`trail`, marked `bundled`), the independent release (`trail-standalone`), and the README (`trail-guide`). Use `--in vapor` to check for a change to the bundled version. Keep calculator examples tied to the rate table in the CLI release.

Cumulus compares the registered files at both commits in a temporary directory. It uses `affected --changes-only` to isolate changes and reports reviews due at the pinned release separately. This preview never replaces the verified index. A missing route or failed selection at the pinned release stops the comparison. Read the affected claims and the version references, including install commands whose selectors stayed true. Keep dated examples accurate to their release. Use `--json` for every document and extracted line.

Exit 0 means the selected releases, shared text, and installer agree with the pins, bundle, or lockfile. Exit 1 means a release, shared passage, or installer source differs. Exit 2 means the check could not finish, even if another product changed. Review failures before updating any pins or copy.

Read a shared source once, then check what each guide says about it. In `Shared` lines, `mac.install[30]` points to `claims["mac.install"].sources[30]` in `cumulus.json`. The index starts at zero. Under a claim, several indices can have the same problem in one file. The number in parentheses counts passages. The example favors a current Markdown guide.

Use `--json` to see the exact selections in `sources`. Each `uses` entry maps a claim ID to its indices. The `claims` list keeps the reasons and passages for every affected claim, including those that depend on another claim. A shared source never shares a review decision.

The release report groups current download instructions, pinned source citations, and other versions by route. The JSON `versionLeads` entries keep every extracted location, the `kind` of reference, whether it matches the reviewed tag (`pinned`), and its `scope`. Treat history and feed copies separately.

For each link to a file at the current CLI tag, put its exact `url` and repository `path` on the source that supports the passage. Watch the link text in both formats. For a section link, watch the heading with `line` or `range.start`. Choose a unique heading made of ASCII words and spaces outside lists and quotes. For numbered lines, select one distinctive `line` inside the excerpt and add a document case that shifts the first line by one.

Review `changed`, `ambiguous`, and `missing` citations first. Locate the behavior in the new release and select the lines again. A `moved` citation has one match for the complete excerpt in the same file. Read the surrounding code before using the suggested link. The JSON `citations` list keeps the original `url` and gives a `fragment` and `suggestedUrl` only for these moves. The preview leaves the guides and pins untouched. `npm run content:verify` checks that the published link and the watched line agree at the pin.

Replay one example from the affected guide against the release. Check the path from the option the user supplies through the behavior they observe. Inspect the release diff for changes beyond selected lines, especially defaults, precedence, and newly added clients. Add a narrow source for a miss and replay both commits. Keep one unrelated edit as a control. In site copy, watch the sentence or put a `// claim[id]` marker on its definition. A shared constant’s bare name also matches imports.

## Update a developer guide

Edit the product README first. Keep the setup request in one `text` fence under `### Ask your agent`. The site uses these parts of each README.

| Product | Shared text |
| --- | --- |
| Cumulus and vlint | Introduction, prerequisites, commands, expected results, comparison table, and setup prompt |
| vapor-spec | Title and setup prompt |
| Vapor CLI, Vapor for Mac, Vapor Browser, Vapor Trail, and Vapor Music | Setup prompt under `## Install` |
| Project skills | Setup prompt under `## Install an agent skill` in [this repository](../../README.md#install-an-agent-skill) |

Check the release and README together, or select only the README.

```sh
npm run content:upstream -- --in cumulus
npm run content:upstream -- --in cumulus-guide
```

If `cumulus-guide` reports `unchanged`, keep the guide pin even if the commit changed. A missing or ambiguous section stops the check. Inspect the heading and its contents before updating the reader.

For a wording change, update the guide commit in `scripts/content-pins.mjs` and leave the release and spec pins in place. If a command needs an unreleased feature, wait for the release.

```sh
npm run content:guides
git diff -- apps/web/src/data/tool-guides.json
npm run build
npm run content:verify
```

Inspect the generated text, try the commands on the supported platforms, and check the page with and without JavaScript. If the README structure changed, update the section reader and its tests. The build uses the committed JSON offline. The content check fetches the pinned sources and rejects any difference.

## Verify a published skill

Keep the repository, skill name, and ClawHub publisher in the [skill catalog](../../apps/web/src/data/agent-skills.ts). It supplies the [install guide](https://vapor.town/docs/clawhub-and-agent-skills-browser-automation#choose-a-skill) and the listing check. Keep historical entries outside the guide in [the listing targets](../../config/seo-targets.json).

Test a project install and compare the installed `SKILL.md` with its source. [Skills.sh](https://www.skills.sh/docs/faq) discovers skills through installs. A missing page can return HTTP 200. The check matches the name and repository in the page metadata.

For a [ClawHub release](https://docs.openclaw.ai/clawhub/publishing), confirm the publisher, license, and files with the owner. Preview the upload and check the source commit. Once the version is public, run the read-only check.

```sh
npm run seo:listings
```

The check compares each `@vaportown` download with the skill on the repository’s main branch. If they differ, inspect both files before deciding whether to publish a new version. Other publishers can ship different instructions.

## Check for lost coverage

Stage a renamed document before checking whether it left the registry. From the site root, compare against the pull request base with Cumulus 0.16 or later. Substitute the base commit if it differs from `origin/main`.

```sh
cumulus coverage --since origin/main --fail-on-loss --fail-on-exclusion --candidates
```

Read `added` candidates for new promises, especially in headings. A rewrite can erase the only matching term. Check `removed` candidates in the old file. Compare the two lines with the diff. A candidate leaves the exit code alone. [Try a heading change](https://vapor.town/cumulus#unmarked-heading).

With `--fail-on-loss`, a gap exits 1. Read both locations and compare repeated matches with the diff. Move the marker with the text or give the new passage its own claim.

With `--fail-on-exclusion`, the check also exits 1 if a document leaves the registry but keeps its path in Git. It catches a move outside the registry when one staged deletion and one addition have identical file contents. Register the destination and repeat the check.

Use `--json` to inspect `unregistered` even on success. An edit staged with a move or multiple identical files can prevent a unique match. Check deletions and moves to registered paths against the diff. A rewrite can also hide a lost passage.

For generated pages, save the last verified index before rebuilding. The directory comparison checks passages offline and has no Git index for detecting exclusions.

```sh
previous=$(mktemp -d)
cp -R apps/web/dist/cumulus "$previous/index"
npm run build
npm run --silent content:review -- --candidate coverage --against "$previous/index" --candidates --json
```

The comparison exits 0 by default. Add `--fail-on-loss` to fail on gaps in the build. Input errors exit 2.

## Try a proposed edit

Use the pinned Cumulus release to try a change before you edit the file. This example replaces the Mac host setup command with a different install command in memory. It should reopen `mac.install`.

```sh
npm run --silent content:review -- probe apps/web/src/data/comparisons.ts --stdin --json <<'JSON'
{"before":"code: MAC_HOST_SETUP,","after":"code: INSTALL.mac,"}
JSON
```

Use a unique literal from the file. The command exits 0 when a review would reopen, 1 when no claim responds, and 2 on an error such as an ambiguous match. Read `source` and `document` separately. The same file can supply evidence and contain a passage. Check `broken` before trusting `affected`. A quiet result can mean the selector missed the edit.

For JSON, change one field by pointer. This example previews a change to the Music team’s assessment of sample playback. Use the pinned release to test the site even without a Music checkout.

```sh
npm run --silent content:review -- --pinned probe cumulus.reviews.json --in music --stdin --json <<'JSON'
{"pointer":"/samples.playback/assessment","value":"contradicted"}
JSON
```

Expect `music.samples` in `broken`. Try `/samples.playback/date` with `"2000-01-01"` as the value. The date alone should reopen nothing. A changed fingerprint asks for another review, even if the producer supports its latest result. Read the new evidence and run the example before updating the site.

Use `--in vapor` with a path relative to Vapor to try an upstream change. Add `--pinned` before `probe` to fetch only the named repository at the release in the site registry. To try a published passage, use `--candidate` after building or `--published` for the last verified index. Use standard input from a private file for sensitive text so the arguments and shell history omit the passage.

Keep one meaningful edit and one nearby control in `cumulus.tests.json`. Confirm the result with an edit in a disposable copy and run the full checks before recording a decision.

## Start with an external change

For an upstream release, use the repository alias from `scripts/content-pins.mjs`. With Cumulus 0.9 or later, the first command needs only the source registry. It lists direct sources and dependent claims even when a source has no URL. A null `occurrences` field means Cumulus skipped the documents. Omit `--registry-only` to see the passages.

```sh
npm run --silent content:review -- references --in vapor --registry-only --json
npm run content:review -- references --in vapor --summary
npm run content:upstream -- --in vapor
```

The first two commands list candidates. The last compares the releases and needs a build if the pin changed. The comparison also loads any other parents needed to evaluate those candidates. Use `--candidate` or `--published` for a passage lookup after the build. Both options require a scan and conflict with `--registry-only`. A registry lookup cannot renew a review.

For a provider notice, use the source URL from the registry, including its query string. Cumulus reads the local documents offline. The first command below finds `pricing.personal-tiers` and its dependent `pricing.planner`. Omit `--summary` to read the passages. After `npm run build` use `--candidate` for the rendered pages.

```sh
url='https://support.google.com/googleone/answer/16286513?hl=en'
npm run --silent content:review -- references "$url" --summary
npm run --silent content:review -- --candidate references "$url" --json
npm run --silent content:review -- --published references --graph --json
```

A resource match ignores the fragment. Use `--exact` for a specific anchor. A miss exits 1 and prints `[]` with `--json`. A lookup error exits 2. For multiple notices, filter the graph in order. Keep a claim if a direct citation matches or a parent in `via` was kept. Keep all the cited paths, including repeated passages in feeds. Verify the official source and the product behavior before recording a decision.

### Check for links outside the registry

Run `npm run build`, then scan the HTML and Markdown from that build. The command uses the local Cumulus binary at the site’s pinned version. It reads the claim graph once and never visits the linked sites.

```sh
npm run --silent content:links -- --route /docs/llms-txt-guide
npm run --silent content:links -- --url https://developers.openai.com/api/docs/bots
npm run --silent content:links -- --gaps --limit 12 --json
```

`here` means a claim that cites the resource, or depends on a citation, occurs somewhere in the same file. Read the passage to see whether that claim covers the link. `elsewhere` means a related claim occurs only in other files or has no published passage. `unregistered` means the graph has no source for this resource. `--gaps` shows the latter two groups. An empty result exits 1. An input or build error exits 2.

Start with a claim a reader acts on. Follow a provider’s instructions for an install step, a price, or a crawler rule. Keep the source URL with the selector, and add a case for the wording a reader sees. Leave navigation and illustrative links out of the registry.

The number beside a link counts external HTTP links in reading order in that file. The scan excludes menus inside `nav`, footers, loopback URLs, and URLs with credentials. A fragment shares its resource with other anchors on the page. Query strings, casing, and escapes must match. `--limit` counts resources. Use `--route` for a specific page or `--all` to include historical, alias, and reference pages.

## Find the affected passages

Use the [native Cumulus CLI](https://github.com/vaportown/cumulus) at the version in `apps/web/src/data/product.ts`. Stage new documents so tracked patterns can find them. Run from the site root. For `references`, `--pinned` checks the local binary version only. For other commands, the `--pinned` option fetches registered files from the release commits, the reset helper source commit, and the Vapor Spec lock. It needs network access.

```sh
npm run build
npm run content:review -- --pinned affected --since origin/main --summary
npm run content:review -- --pinned candidates --uncovered
npm run content:review -- --pinned --candidate check --summary
npm run --silent content:leads -- --candidate --pinned --limit 12
```

Omit `--summary` to see the passages. The leads preview reads the latest build in a temporary directory. Its JSON output lists pending claim IDs separately from unwatched passages. Missing watches and broken selectors fail the preview. A candidate is a lead. Verify it against the appropriate release or service. A missing selector or a broken command needs a fix before a review can pass.

To inspect an unreleased change, omit `--pinned`. This uses sibling checkouts of `cumulus`, `vapor-spec`, `vlint`, `vapor`, `vapor-browser`, `vapor-mac`, `vapor-trail`, `vapor-plugin-claude-reset`, and `vapor-music`. Add `--in vlint` to compare vlint with its own base revision. Set `CUMULUS_BIN` to a local build to try the Rust CLI offline. Use the pinned versions for publication.

Both Trail names point to `../vapor-trail` for local queries. A single checkout can miss files or test inputs from the other release. Run `npm run content:review -- --pinned test` to replay every case. Use `--pinned` for full checks, or bind `trail` and `trail-standalone` to separate release checkouts with the native CLI.

Put `// claim[tools.cumulus]` above a TypeScript summary or use a unique quote for text you cannot mark. Watch repeated instructions with `mentions`. Use `terms` for phrases that merit a search. Add the routes that must retain each watch to `config/public-claims.json`. Check HTML, Markdown, metadata, and feeds together. Use fresh Ahrefs and Search Console research for marketing edits and keep the analysis in the private GTM repository.

## Renew a claim review

Inspect each instruction in `cumulus.json`. Build the site and compare both the source and the rendered passages with the release in `scripts/content-pins.mjs`.

When the same observation supports the same verdict in both places, enter it once. This command prints a private directory containing `decisions.json`.

```sh
review=$(npm run --silent content:review -- --pinned --both prepare)
```

By default the worksheet includes claims due in both places. The command lists claims due in only one place on standard error. To review a specific claim in both, add its ID after `prepare`.

Fill in `assessment` and `evidence` in `"$review/decisions.json"`. Use `supported` when the evidence matches, `contradicted` when it conflicts, and `inconclusive` when you need more evidence. Remove undecided entries from `decisions`. Each fingerprint covers the source and the published passage. Leave the base, IDs, and fingerprints untouched. Keep private material out of the evidence.

```sh
next=$(npm run --silent content:review -- --pinned --both record-batch "$review")
diff -u cumulus.reviews.json "$next/source.next.json"
diff -u config/public-reviews.json "$next/public.next.json"
```

Cumulus checks each decision against both original sets of passages and both review files. If either check fails, the command returns no proposed files. Rebuild after a source change and review the new passages.

### Review the two versions separately

Use the individual commands when only one version needs review or the evidence differs. Fill in each worksheet before running the corresponding `record-batch` command.

```sh
review=$(mktemp -d)
npm run --silent content:review -- --pinned prepare > "$review/source.json"
npm run --silent content:review -- --pinned --published prepare > "$review/public.json"
```

```sh
npm run --silent content:review -- --pinned record-batch < "$review/source.json" > "$review/source.next.json"
npm run --silent content:review -- --pinned --published record-batch < "$review/public.json" > "$review/public.next.json"
```

Inspect each successful output before replacing the corresponding review file. Never redirect into a live review file. Run `npm run content:review -- --pinned` after saving the decisions.

## Inspect published passages

```sh
npm run content:review -- --pinned
npm run --silent content:leads -- --limit 12
npm run --silent content:leads -- --route /docs/cloud-relay --json
```

The full review checks source evidence, runs product examples in temporary directories, and indexes the built pages. Leads group unwatched passages by the check they need. Read the surrounding text before following a removal lead. A command in a policy example may describe what the policy blocks. Use `--all` to include historical pages, aliases, feeds, and references. Use `--published` for queries on the last successful inventory or `--candidate` for the latest build while reviews are due. Published `prepare`, `record`, and `record-batch` always read the latest build.

Read `apps/web/dist/cumulus/passages.jsonl` outside the public directory. Each record gives the document, text, watches, and signals for a passage. `extractedLine` counts HTML passages or Markdown lines. `line` addresses the generated text file. A Music asset uses its version and relative path for review. The `document` in the index keeps the full URL path, including the current build hash. Blank lines keep unrelated edits out of a passage’s fingerprint.

`coverage.json` lists the documents for each claim and counts unassigned signals. `config/public-claims.json` names the routes where each topic must appear. A missing sitemap document or a dropped watch on one of these routes fails review. Rebuild after copy edits and rerun the review when you change sources or watches.

CI runs `npm run content:verify` with the signed release installed by the pinned Cumulus action. It fetches the registered files at pinned release commits and the spec commit in `.spec/lock.json`. Review the source pins in `scripts/content-pins.mjs` when upgrading a release. For Cumulus, update the action pin, source commit, and product version together, verify the Homebrew formula, and replay the article’s color and platform edits against the released CLI.

After changing the extractor or the watch rules, run `npm run content:exercise` against a fresh build with current reviews. It tests one edit per published passage, including passages without a watch. The expected set includes each literal match before or after the edit and all dependent claims. Run `npm run content:exercise -- --on-disk` for a second check that rewrites sample files in a temporary directory and compares full scans. Both checks leave the published files and review evidence untouched.

Before publishing a monthly price, run `npm run content:plans` after the build. This separate live check reads the public billing endpoint. If the amount, currency, or interval differs from `config/public-plans.json`, review every listed passage. Update the snapshot and watch phrases with the copy. An unavailable plan leaves the review open.

Before updating the browser comparison, run `npm run content:browser`. It verifies the immutable ZIP against GitHub’s signed release and compares its digest and unpacked byte count with `apps/web/src/data/browser-archive.json`. Update the release URL in `cumulus.json` with the snapshot and source pin.

From the site root, query published passages for a change in Vapor Browser or export a claim for retrieval.

```sh
npm run content:review -- --published affected --in browser --since origin/main
npm run --silent content:review -- --published chunks browser.commands
```

HTML table rows keep the label, amount, and unit together. Choose a plan name or another stable phrase to watch the row. The content check compares the model, setup, and calculator tables with their Markdown twins. For a third-party price, open the linked provider page and check the region, billing period, unit, and review date. A URL records where to look. Cumulus runs offline.

When a page links to a Markdown guide, the review compares the claim IDs on passages with the same visible text. A link can split a phrase, as in `install [the CLI](/download)`. Watch a phrase that survives both renderings, or add a second spelling. Keep the link in the guide so a destination change reopens its review. Check passages with different wording separately.

The workstation example has two checks. The site compares the complete script in HTML, Markdown, and `llms-full.txt` with the generator so a missing or reordered step fails the build check. Cumulus tracks individual commands so a platform note can change without sending every command in the block back for review. When you change a generator, test a source edit and a `"kind": "document"` edit separately. The first checks the source selector. The second checks which words Cumulus watches in the file. Probe the built pages to check what readers see.

The generated registry uses literal `mentions` from the source registry. Add specific phrases where the same instructions recur. A watch without any published match fails review. Treat unmatched signals as leads. Inspect client-only interactions in the browser and compare the visible result with the static inventory. The inventory excludes private data, script contents, and text painted into images or videos.

## Check a live page in both formats

Request the canonical URL without following a redirect. The static asset router can redirect a page before the Worker sees the Accept header. Check the generated `assets.run_worker_first` routes and the Worker together.

```sh
set -eu
page=https://vapor.town/vapor-spec
out=$(mktemp -d)
curl -fsSI -H 'Accept: text/html' "$page"
curl -fsS -L --max-redirs 0 "$page.md" -o "$out/direct.md"
curl -fsS -L --max-redirs 0 -H 'Accept: text/markdown' "$page" -o "$out/negotiated.md"
diff -u "$out/direct.md" "$out/negotiated.md"
curl -fsSI -H 'Accept: text/markdown' "$page"
```

Expect 200 and `Vary: Accept` on both responses. The first includes an alternate link to `/vapor-spec.md`. The last returns `text/markdown`. The two files should match. Confirm the deployed commit at `/api/health` before attributing a result to a release.
