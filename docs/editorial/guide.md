# Writing about Vapor

Help someone make a decision or finish a piece of work. A reader arriving from search may have never heard of Vapor. They should understand the example without opening a source link or knowing our release history.

## Decide what to publish

1. Write the question in the reader’s words. Name what they have, what they need to decide, and what result would answer them.
2. Inventory the site, including articles, docs, comparisons, tools, product pages, redirects, and Markdown versions. Search by concept as well as title. Identify the URL that already comes closest.
3. Run Ahrefs Keywords Explorer for the market and language you intend to serve. Include problem descriptions, product names, alternatives, comparisons, and actions such as calculate, check, or convert. Inspect matching terms, parent topics, and the pages ranking for representative queries. Separate branded navigation from demand for a category. Never add volumes for variants.
4. For an established site, check Google Search Console by query and landing page. Compare complete periods where available. Inspect overlapping URLs, redirects, and pages with impressions but few clicks. Record sparse coverage and withheld queries. A missing row doesn’t establish zero demand.

```sh
node scripts/search-lift.mjs --days=28 --pages --queries --json
```

5. Keep the dated brief in private GTM research. Record market, source, query, estimated volume, difficulty when available, intent, competing URLs, choice, rejected alternatives, and how to judge the result. Keep private metrics and exports out of public files. If an API fails, try the signed-in interface. Label older evidence and unmeasured hypotheses.
6. Choose the smallest set of pages that answers distinct questions. A search estimate can guide language. It cannot prove that a feature ships or that a reader wants it.

| Reader’s next action | Destination | Example |
| --- | --- | --- |
| Fix a problem with a known command | Update the guide in place | Explain how to watch checks without authorizing a merge. |
| Understand a mechanism | Engineering article | Follow a new push that invalidates a passing build. |
| Choose an approach | Comparison | Use one review to compare a workspace, an agent, and subscription routing. |
| Get a result for their own input | Working tool with an example | Link to the cost calculator where the reader needs to vary the cache share. |
| Perform one job and understand a second | Linked pages with independent examples | Let a musician edit a score and a programmer inspect the audio clock. |

Keep an established URL when the reader’s goal stays the same. Split a series only if each installment delivers a useful result on its own. Link from the point where the next question arises. Avoid pages that swap vendor names in a template.

## What belongs on the blog

Pick one technical question for a developer using Vapor, choosing a coding tool, or building similar software. [Write for a reader who has never heard of Vapor](../../STYLE.md#write-for-someone-who-lands-on-one-article). The title, summary, and first section should answer the same question.

### Choose an example that explains the answer

Write the answer in two sentences before choosing an example. Say what the reader can do and explain the fact that makes it possible. Sometimes those sentences are the opening. A reader can use a tool every day without knowing where it keeps their work.

> You can usually reopen a Claude Code conversation after switching logins. Your subscription sets the usage limit, and Claude Code saves the conversation on your computer.

What could prevent that from working? Two logins can use separate folders for their histories. Open the same project with each. Show why a session is missing from one list, where its transcript lives, and how to open it. That example teaches the reader what to try when they see an empty list.

A test file missing from a Git diff teaches a useful lesson about Git. It tells someone who hit a usage limit nothing about recovering their conversation. Cut the detour, including the invented bug that sets it up. Apply the same test to the illustration on the index and to the first command a reader can copy.

- Remove the example and read the explanation again. Which decision, prediction, or step became harder? If none did, leave the example out.
- Change one detail that affects the answer. A second request can make a cache write pay for itself. Two requests about different topics can reuse the same opening text. The topics rarely need a story.
- For engineering articles, establish why the design choice matters before introducing a test. Explain how a second process could receive an outdated request before asking readers to compare two file digests.
- Start with what someone can do in the tool they already have. Introduce Vapor when it would change their next step. Say what it does and when it can help. An article can end without mentioning it.

Keep setup in the guide, product choices on the relevant product page, and release announcements in the release notes. When two essays would use the same example to reach the same decision, revise one. Keep its address and publication date. Redirect the other only when the destination answers its question.

Fence commands with `sh` and terminal output with `text`. Put source excerpts in a block with the language name. Check the syntax colors with scripts off, then copy the commands and compare them with the Markdown edition.

## Explain Vapor through a decision

When the question involves subscription choice, describe what the developer is running and which logins they can use. Vapor chooses an eligible subscription. At a Claude Code or Codex limit, it can pass recent context to a fresh session in the same pane. State the conditions beside the promise. Distinguish launch selection, a reset on the current subscription, and a replacement process.

If a reader needs the term “harness,” define it where it matters. In Vapor it means one subscription configured on a machine. Elsewhere it can mean the software around a model.

Compare products on decisions a user can observe. OpenCode runs an agent. T3 Code provides a workspace for multiple agents. Paseo manages agents through a daemon with remote clients. Vapor overlaps with both workspaces. Compare how each connects to an agent. For example, Paseo talks to Codex through its [app-server interface](https://paseo.sh/docs/supported-providers/codex). The Vapor terminal wrapper runs Codex in a pseudoterminal and can replace the child process. Show what changes at a quota limit and what persists afterward. Never imply that Vapor controls another workspace, that a competitor lacks a feature, or that a local process runs a model locally without verifying it.

For platform claims, separate the machine running the process from the device showing its state. Distinguish a library build, a simulator run, an internal beta, and a public download. Check Rex server and client availability independently. For forge claims, distinguish tracking, reading checks, requesting a merge, withdrawing it, and confirming the outcome.

## Product overviews

Picture a developer with one project and a question. Give them a runnable command, sample output, or a product capture before asking them to learn a setting or a product name.

- Don’t build interactive toggle or quiz widgets to hide short prose or small tables behind clicks. If three outcomes or a few rows fit on screen at once, show them directly.
- Open with one result. Use the next sentence to explain what the person does. A second sentence can say what changes when a limit or a connection gets in the way.
- Follow one request across the screens. For “Fix the checkout button on mobile,” show the prompt, a subscription switch, and the question about where Pay should go. Let the reader answer on iPhone and follow the work on Mac.
- Use the product’s own controls and type in demos. Check the result against the release visitors can download. Identify illustrations, keep sample replies on the page, and give visitors a way to start over.
- Put comparisons where the choice comes up. Answer a specific question, say when the alternative fits, and link to the product’s own instructions. Keep the answer available in HTML and Markdown.
- Name the action on the control. “Download Vapor for Mac” must reach a disk image. “Copy” must give the complete command. Keep installation and recovery steps in the product and link to the full guide where someone needs a choice.
- Keep constraints next to the action they affect. Separate what ships from planned platforms. Say when a view needs a paid plan, a test build, or another app. Show how to cancel a demo and label sample data.
- Lead with a single session. Put recurring work, routing settings, and protocol details after the app overview or in the relevant guide. Use the person’s vocabulary first. “Switch subscriptions in the same pane” describes something a person can observe.
- Let each page answer its own question. Show a download on a product page, a choice of plans on the pricing page, and the next guide at the end of a guide. A site directory can carry the full list of tools.

Review the first screen on a phone with a fresh browser profile. Can a reader name the result, find the main action, and tell what it will do? Compare the same steps with scripts off and in the Markdown download. Check every shortcut against the version offered for download, including what appears before the person chooses one.

## Make the opening stand alone

Answer the question a reader brought to the page. Explain enough for them to predict the outcome of their first action. Put a command, output, or decision table where it helps them try that action or understand the result. Label invented inputs and reproduce the result. Keep resolved defects out of evergreen introductions. For an incident report, date the event, explain who was affected, describe the fix, and give the reader a way to verify current behavior.

Suppose a release drops its Linux build. The install guide sends Linux users to a file they can’t download. Start with the broken instruction. Show the sample configuration, the two affected sentences, and an unrelated edit that produces no warning. A line number in the parser helps a maintainer investigate once the reader knows what failed.

Put prerequisites before steps and expected output after them. Keep output out of copy controls. Give a read-only inspection command before any example that changes state. Check placeholders, shell quoting, permissions, and what happens on the second run.

Give each choice its own Copy button. If a reader needs a second terminal, a returned ID, or a different installer, stop the block there. Run each block in the shell the reader is likely to have, including interactive zsh on a Mac. Compare the clipboard with the displayed lines and the Markdown. On a new CLI host, copying a foreground command must leave the service manager alone. Check the narrowest view with Copy visible. Give flags and paths room to wrap at spaces. If a project offers a shorter installer address, follow its redirects and compare the bytes with the released script.

For an installer, verify what happens if the download stops halfway or the service takes time to start. Test with a disposable home and local stand-ins. Finish the download before running the script. Stop on a failed step. Keep sign-in, import, and launch out of a build-only command. Make one multiline command look like one prompt, and show the path to recovery beside it.

## Test the argument

Name the problem in the title. Read the first heading and the first instruction together. If a reader follows only that instruction, what progress will they make on the problem? Move prerequisites ahead of it and cut unrelated steps. When the answer depends on a condition, show how the reader can tell which case they are in.

### Find the strongest alternatives

1. List the steps from the reader’s starting state to the desired outcome. Search by problem, mechanism, and competing product. Include what a reader could do by hand, what the provider ships, and the closest direct alternatives. Treat names in the request as starting points.
2. Read the alternatives’ own documentation, including updates, renamed products, and platform restrictions. Look for evidence that would change the recommendation. Investigate the most similar feature before describing a difference. Use a release or a dated page to bound a claim about availability.
3. Keep a private inclusion log with the sources, test date, roles, and reasons for omissions. Explain the public scope in one or two sentences. Cover each distinct way to solve the problem. Add a product when it changes a decision or tests an important premise. Never claim to cover every product in a moving category.
4. Hold the example and criteria fixed. If two tools answer different questions, explain how they can work together. In a table, give the reader a reason to prefer each option. Include a “Better than Vapor at” column when comparing alternatives to Vapor. Distinguish a documented capability, a hands-on result, and an inference. A price requires a currency, unit, billing interval, scope, and date. An unknown belongs in the text when it changes the choice.
5. Make room for the case where Vapor adds no value. State the condition that would change your recommendation. Link to the more appropriate tool or manual procedure.

### Make the mechanism visible

- For a tutorial, provide a small input, a prediction, a command or control, and the observed result. Change one input. Explain the difference and how to recover from a plausible failure. Give the reader a way to repeat the exercise without sharing private data.
- For architecture, trace one request across boundaries. Name the process that owns each operation, the data it receives, the error it can report, and what survives a restart. Show the trade-off that forced the design, including the simpler design when it works.
- For a measurement, publish the units, denominator, sample, version, rounding, and exclusions needed to reproduce the conclusion. Label synthetic inputs at first use. Use the same signal and units in a diagram and its example. Test a known result and a control that should give a different result.
- Follow a decision to what the reader sees. A test that ranks a subscription first can’t prove it will get the next session. Check eligibility, policy, and the final selection using the same inputs. Include one case where the intermediate and final answers differ.
- Keep the target explicit when the next step can change something. Switch branches or open a second review between watching and approving a merge. Confirm which change would receive the request using a disposable fixture. Repeat the check without JavaScript and with the Markdown instructions.
- For a guide, verify the whole sequence in a fresh environment, then try it a second time. For a reference page, check each row independently against the version it claims to cover.
- In a live example, label what changes and point to the detail a reader can observe. For instance, have the reader highlight Portland, dismiss the list, and submit the form. A highlight alone tells you little about the value the form sends.
- Separate what a tool reports from what the reader must check. For a diagnostic, run a case that triggers it and a control that passes with the same tool and settings. Check both sides of any threshold. Never display a pass count unless the tool measured that state. An accessible name in the browser tree cannot establish what a particular screen reader said.
- Put an error beside the command that explains it. Compare their exact words, including underscores in terminal output. A launch can say `at limit` while a row in `vapor harness ls` says `ready`. Explain what each command measures before advising someone to change a setting.
- Open each numbered source link in the release you tested. Check the lines before and after the selection. A link can return a page and highlight the wrong function. The [Cumulus release check](../engineering/content-review.md) follows current guides. Read the dated articles and their examples separately when updating a release.
- Before describing what an index retains, check every program that writes to it. Run each with fictional data in a fresh store. Repeat after opting in to text retention, then compare the stored rows with what the reader sees in a report. Treat local storage, telemetry, sync, and exports as separate questions.
- Put a fictional private detail in a sample log. Try an unknown event, a partial line, a tool result, and a plain text export. Inspect the copied output. Tell the reader what the conversion omits and what it can leave visible.
- Parse a downloadable example with the reader’s file format, then try the application that consumes it. Include a malformed copy as a control.
- Verify each source you recommend for a skill. A registry release and a repository can share a name and contain different instructions. List the skills, install the selected one into an empty project, and compare the resulting file with the copy you read. Follow its steps on a supported release. Try a missing sign-in or an invalid ID in a disposable project before suggesting a remedy.
- Read each paragraph aloud. Replace category labels with the actor and verb. Cut any opening that could introduce six unrelated products. Check that the last paragraph helps the reader do something specific.

### Publish measurements a reader can repeat

Describe the decision before the method. Someone whose coding session stopped needs to identify the limit that stopped it. A price per million tokens can wait until they know which meter ran out.

- Give the dates, sample, units, and inclusion rule beside the first result. Count what you matched. Say when that count is unknown. A million calls in the index tells us little about a study of ten weekly windows.
- Explain how you counted overlapping groups, duplicate calls, shared resets, and missing prices. An average of three subscriptions is one observation. An unpriced request has an unknown cost.
- Put readings, projections, and outside benchmarks in separate groups. Name the unit of comparison, work one calculation from the original inputs, and round once at the end. Show what happens when an assumption changes. A difference across two dates alone cannot establish the cause.
- Publish the smallest inputs that let someone repeat the arithmetic. Leave out transcripts, machine identifiers, and billing details. Cite the rate date, source revision, and version you ran. Record any difference between that build and the public download. Keep the calculation and inputs available without JavaScript.
- In a [weekly usage study](https://aicharts.io/subscriptions), change the cost of the next few percentage points. The result should change. A reset between readings should remove the estimate. Document corrections where a reader would use the affected number.

### Design tables for the space they have

Write the question a table answers. If one column asks how much a plan costs and six more ask what you measured, what a month might cost, and how a benchmark compares, split the table. Start each row with the thing being compared. Put units in a short heading and align numbers by place value. Move a condition shared by every row into the sentence above.

Open the built page at phone, tablet, and desktop sizes. Check the width of the column inside the page, including sidebars and margin notes. Read a row aloud from the narrowest view. Each value needs its own heading when the row stacks. Keep words, prices, signs, and percentages intact. Never shrink the type or hide a column to make it fit.

Run the [browser checks](../engineering/journeys.md) and inspect the pictures. Check the script-free HTML and Markdown as well. A page can pass a horizontal overflow check while a heading breaks in the middle of a word.

Copy a command from the narrowest view and compare it with the one you ran. A wrapped line can look like a second command. Keep both hyphens with the option name. Use a shell code block for commands the reader will run. Inspect longer prompts and source examples on a phone. A continuation line should be distinguishable from a new command, and copying should preserve indentation.

Apply the same test to any instruction that depends on what someone sees. Open a control, start playback, or trigger the error before resizing. Rotate the phone with the control open. Check what the panel covers and whether the reader can reach the next action.

## Review the complete reading path

- Open primary sources. Check current releases, vendor documentation, eligibility, and dates. Inspect the implementation where a capability table hides a limit. Cite evidence beside the claim. Give each alternative a reason someone might prefer it. Treat a missing source as unknown.
- Give a reviewer the title and summary alone. Ask what they came to learn. Show the opening without navigation or links. Ask what they would do first and why. Have them point to the first unfamiliar term or unexplained step. Fix the gap where it occurs.
- Ask the reviewer which detail changes the outcome and which detail they could skip. Cut the second one. Check that the first product mention explains the product’s role in terms the reader already knows.
- Compare the headline, search result, sharing card, navigation, rendered page, Markdown, feeds, and related pages. Share a source for repeated text. Preserve URLs and useful anchors. Inspect mobile tables, copy buttons, and links in the built site.
- Download the Markdown and open it outside the site. Follow a link to a section and one to a file. Check the same links after copying the guide and in the full reference. Use absolute addresses in exported text. Leave example commands and sample Markdown intact. Check that each destination has the same heading before and after JavaScript loads.
- Run the [Cumulus and published passage checks](../engineering/content-review.md). Connect recurring claims to their sources and specify what a reviewer must compare. Record the independent reviewer and the scope of the review accurately.
- When adding a phrase to a claim, look for a shorter phrase that already catches the same line. After combining entries, compare the matched passages for that claim in source, HTML, and Markdown. A matching total can hide a lost paragraph.
- After enough data accumulates, compare two complete 28-day periods for each intended query and URL. Check whether people reach the example, guide, or tool. Investigate overlap before adding another page.
