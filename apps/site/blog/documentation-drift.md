# How a release change breaks two pages

Documentation

A release drops Linux. The README and installation guide both promise a Linux build. Try a change that should flag both passages and one that shouldn’t.

A pull request changes one word in a release configuration. Linux becomes FreeBSD. The README promises that the command runs on macOS and Linux. The install guide tells readers to download a Linux build.

Both pages render. Every link can return a successful response. A link checker has no reason to object to the word “Linux.”

## Give the reviewer the two sentences {#find-the-passage-outside-the-diff}

Download the [sample project](/examples/documentation-drift.zip) and open the extracted folder. It contains a platform list, two short Markdown files, and the rules that connect them. The example describes a fictional CLI.

With [Cumulus](https://github.com/vaportown/cumulus) installed, try this edit in memory from the folder containing the platform list.

```sh
cumulus probe platforms.json --before Linux --after FreeBSD --json
```

Look for `cli.platforms` in the affected list. One claim covers both sentences. Cumulus tells you which promise needs review. A maintainer has to decide whether the project dropped support for Linux or made a mistake in the release configuration.

## Narrow the rule with a control {#test-the-selector}

The same file contains a color. Change that instead.

```sh
cumulus probe platforms.json --before clay --after sand --json
```

The affected list should be empty. Watching the whole file would have sent the reviewer back to both guides for a color change. After a few such requests, the next warning becomes easier to dismiss.

## Try the edit in the other direction {#replay-the-change-locally}

An editor adds “for Arm only” to the Linux download instruction. That changes the promise without touching the release configuration. A rule that looks only at source code misses it.

Run the four examples bundled with the project.

```sh
cumulus test
```

The platform change and the narrower instruction should reopen the claim. The color change and a new heading should leave it alone. If you add a third installation guide, add one edit to its instructions that should get the reviewer’s attention.
