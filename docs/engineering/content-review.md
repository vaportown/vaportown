# Review claims when products change

[Cumulus](https://github.com/vaportown/cumulus) links a sentence on the site to the code that makes it true. When that code changes, the sentence comes up for review. The registry covers the blog’s session switch example, Vapor Music, and the recovery page at `/spaces/`.

| File | Contents |
| --- | --- |
| `cumulus.json` | Each claim with its sources, the words to watch, and what a reviewer compares |
| `cumulus.tests.json` | Edits that must reopen a claim, and nearby edits that must not |
| `cumulus.reviews.json`, `config/public-reviews.json` | The decisions about the sources and about the published pages |
| `config/public-claims.json` | The routes where each claim must appear |
| `scripts/content-pins.mjs` | The commits of Vapor and Vapor Music that the claims are checked against |

Install the version named in `scripts/content-binary.mjs`, or set `CUMULUS_BIN` to it. CI runs `npm run content:verify` with the signed release from the pinned Cumulus action. To move to another Cumulus release, change the action’s pin, the version, and the commit in `scripts/content-pins.mjs` together.

## Find the affected passages

Stage new documents first, so that tracked patterns find them.

```sh
npm run build
npm run content:review -- --pinned affected --since origin/main --summary
npm run content:review -- --pinned --candidate check --summary
npm run --silent content:leads -- --candidate --pinned --route /blog --all
```

`--pinned` fetches the registered files from the commits in `scripts/content-pins.mjs`. Without it, the command reads checkouts of `vapor` and `vapor-music` beside this one. `--candidate` reads the latest build, and `--published` reads the index of the last complete review.

The leads are passages without a watch. A lead is a place to look and proves nothing. Never change a selector or a watch to make a warning go away.

## Renew a claim review

Read what the claim asks for in `cumulus.json`. Compare the source and the built page with it. When one observation supports the same verdict in both places, enter it once. The first command prints a private directory with `decisions.json`.

```sh
review=$(npm run --silent content:review -- --pinned --both prepare)
```

It lists claims that are due in only one place on standard error. To review a claim in both, add its ID after `prepare`. Fill in `assessment` and `evidence`. Use `supported` when the evidence matches, `contradicted` when it conflicts, and `inconclusive` when you need more. Remove undecided entries. Leave the base, IDs, and fingerprints untouched, and keep private material out of the evidence.

```sh
next=$(npm run --silent content:review -- --pinned --both record-batch "$review")
diff -u cumulus.reviews.json "$next/source.next.json"
diff -u config/public-reviews.json "$next/public.next.json"
```

Inspect the output before you replace the two files. Never redirect into a live review file. Then run `npm run content:review -- --pinned`, which checks the sources, plays the examples in temporary directories, and indexes the built pages.

For a claim that is due only in the sources, use `npm run --silent content:review -- --pinned prepare` and `record-batch` with a file on standard input. Add `--published` for one that is due only on the pages.

## Try a proposed edit

Try a change before you edit the file. Halving the tempo calculation in memory should reopen `music.tempo`.

```sh
npm run --silent content:review -- probe apps/web/music/open/tempo.mjs --stdin --json <<'JSON'
{"before":"60000 * (end - start) / (times[end] - times[start])","after":"30000 * (end - start) / (times[end] - times[start])"}
JSON
```

Use a unique literal from the file. The command exits 0 when a review would reopen, 1 when no claim responds, and 2 on an error such as an ambiguous match. Read `source` and `document` separately. The same file can supply evidence and contain a passage. Check `broken` before trusting `affected`. A quiet result can mean the selector missed the edit.

For JSON, change one field by pointer. This example previews a change to the Music team’s assessment of sample playback.

```sh
npm run --silent content:review -- --pinned probe cumulus.reviews.json --in music --stdin --json <<'JSON'
{"pointer":"/samples.playback/assessment","value":"contradicted"}
JSON
```

Expect `music.samples` in `broken`. The date alone should reopen nothing. Keep one meaningful edit and one nearby control in `cumulus.tests.json`, and run `npm run content:review -- --pinned test`.

## Start with an external change

For a release of Vapor or Vapor Music, list the claims that cite it. For a notice from someone else, use the address of the source.

```sh
npm run --silent content:review -- references --in music --registry-only
npm run --silent content:review -- references https://strudel.cc/learn/mini-notation/ --summary
```

A match ignores the part of an address after `#`. A miss exits 1, and a lookup error exits 2. Read the source and try the behavior before recording a decision.

## Check for lost coverage

Stage a renamed document before checking whether it left the registry. From the site root, compare against the pull request base. Substitute the base commit if it differs from `origin/main`. CI runs the same command on a pull request.

```sh
cumulus coverage --since origin/main --fail-on-loss --fail-on-exclusion --candidates
```

Read `added` candidates for new promises, especially in headings. A rewrite can erase the only matching term. Check `removed` candidates in the old file. Compare the two lines with the diff. A candidate leaves the exit code alone.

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

## Publish a skill

The names and publishers of the skills are in `scripts/verify-listings.mjs`. Test a project install and compare the installed `SKILL.md` with its source. For a [ClawHub release](https://docs.openclaw.ai/clawhub/publishing), confirm the publisher, license, and files with the owner. Once the version is public, run `npm run seo:listings`. It compares each `@vaportown` download with the skill on the repository’s main branch. If they differ, inspect both files before deciding whether to publish a new version.

## Check a live page in both formats

The blog, the docs, `/browser`, and `/privacy` have a Markdown edition. Request the canonical address without following a redirect.

```sh
set -eu
page=https://vapor.town/blog
out=$(mktemp -d)
curl -fsS -L --max-redirs 0 "$page.md" -o "$out/direct.md"
curl -fsS -L --max-redirs 0 -H 'Accept: text/markdown' "$page" -o "$out/negotiated.md"
diff -u "$out/direct.md" "$out/negotiated.md"
curl -fsSI -H 'Accept: text/html' "$page"
```

The two files should match, and the last answer names `Accept` in `Vary`. Confirm the deployed commit at `/api/health` before attributing a result to a release.
