# Write a release note

Help someone decide whether an update changes their work. Give one result they can recognize. For example, “Queue Cargo cleanup behind active builds” tells a developer when cleanup will run. The expanded note explains which builds have to share a directory.

## Pick the change

Check the public release, the preceding version, and the code or example behind the result. Confirm the publication time, supported platform, channel, and downloadable files. A merged change can precede a release. A bundled copy can differ from a standalone download. Name the edition the release covers.

Choose a new capability, a change in what someone sees, a fix with a recognizable symptom, or a change in a limit. Give a required action in the summary if an upgrade needs one. Skip internal changes, repeat announcements, prereleases, and days without a useful update. Keep changes to one workflow in one note. Link the release for the rest.

## Write the two levels

Follow the [editorial guide](guide.md), [voice](../../WRITING.md), and [style](../../STYLE.md). Keep research and private examples out of this repository.

Add a record to [entries.mjs](../../apps/site/changelog/entries.mjs). Put the newest release first within each UTC day. Check the product and version against prior entries. Each record supplies the index, release page, share card, Markdown, and RSS.

- Use the product key from the site or `cli` or `mac`. Keep the version as printed on the tag after the initial `v`. Use the GitHub release day for `released` and the day the note goes live for `published`. Set `updated` only for a substantive correction.
- Choose a permanent, lowercase slug about the reader’s goal. Use words separated by hyphens. Keep old links and publication dates when correcting a note.
- Give the outcome in the title. Keep the title plus the separator and product within 65 characters. Write a distinct, self-contained summary in 110 to 160 characters. Someone seeing only the search result should know which product changed and why it matters.
- Expand with up to 65 words. Give an example, a limit, or what to do when the outcome differs. Use inline code for an option and bold for a control. Link one useful next step in the guide. Leave installation steps and command lists there.
- Keep the collapsed row to the badge, version, title, and summary. Show a date once for each group. The badge pairs a symbol with a product name in both themes. Never rely on color to identify a product.

## Decide what to show

Use at most one piece of supporting material in the expanded note. Keep the fact in text. If removing the illustration changes nothing a reader can find, predict, or do, leave it out.

| Change | What helps | What to include |
| --- | --- | --- |
| New command, compatibility, or reliability fix | Text | Give the trigger and outcome. Show a short option only if it changes the result. |
| A control or status moved or appeared | One focused capture | Show the control and enough of its window to find it. The Browser handoff shows the profile and tab together. |
| The same action looks different | A before and after pair | Match the input, theme, crop, and scale. Label both versions in text. Stack on phones. Use one image when the old state adds nothing. |
| The order of actions matters | A short replay | Show one action and its result in six seconds or less. Prefer a still with a play control to a looping GIF. Require a static alternative, no sound, no autoplay, and keyboard controls. |
| A limit or capacity changed | One labeled value | Give the unit, scope, and what happens beyond the limit. In Chat, “Up to 32 earlier turns” applies to the current chapter. |
| An operation got faster or smaller | Two comparable values | Print the old and new values with the same units, versions, and conditions. Link reproducible inputs. Give the sample size, statistic, platform, and exclusions. Skip a measurement if the inputs differ or the result is speculative. |

The renderer supports text, one still (`image`), or an upper bound (`limit`). Add a tested presentation for a pair or replay only when the change needs it. Keep numbers in the interface face with the explanation below. Avoid decorative charts, percentages without a baseline, and counts of commits or tests.

Use public release captures with synthetic data. Review the entire file, including pixels outside the crop. A crop cannot protect private data. Put the version and source in a comment beside the record. Serve the file locally, set its dimensions, describe the visible detail in alt text, and load it lazily. Give a custom frame a scoped class in [styles.css](../../apps/site/changelog/styles.css). Keep the [first visit](../../tests/site.test.mjs) under 200 kB. Move older images to their individual pages before a growing index exceeds that budget.

## Verify both paths

Run the [page and content checks](../../AGENTS.md#before-pushing). Compare the published tag with the version, description, guide link, and any image or number on the page. Check the standalone title and preview image. Open the Markdown and RSS links and compare the product, version, and destination. Update the [claim review](../engineering/content-review.md) after checking the releases.

Try the product filter and expand a note using the keyboard. Change products, return, and follow the link to the release page. Repeat on a phone without scripts. Inspect the crop in light and dark themes. The [site journey](../../scripts/site-journey.mjs) checks the Browser example.
