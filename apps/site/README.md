# The home page

Run the commands below from the repository root with the Node version in `.node-version`. The site builds from the checked-in terminal captures. You only need Vapor’s `look` program when changing what a screen shows.

## Renew the screens

Build the example at the Vapor commit in the [tour workflow](../../.github/workflows/tour.yml) with `cargo build --locked -p vapor-home --example look`. When a release changes the controls, update that commit and its tag together. Return to the site and run

```sh
node apps/site/terminal/capture.mjs /path/to/vapor/target/debug/examples/look
node apps/site/terminal/capture.mjs /path/to/vapor/target/debug/examples/look --check
npm run test:site
node apps/site/build.mjs
```

Each key in [capture.mjs](terminal/capture.mjs) names a view and supplies its inputs. The script draws each one in light and dark at 40 and 100 columns, always 26 rows high. It checks every result before writing the files. With `--check` it compares the bytes and leaves the files alone. Run this check on a candidate before updating the captures for a release.

For a new view, add a matching entry in [home.mjs](pages/home.mjs) in the same order. Give it a caption, a short description of what the screen shows, and a time for the title bar. Only the title bar clock advances through the example day. The sample data in Vapor uses a fixed time.

Focus ranges count rows from 1 and include both ends. The first list applies to 40 columns. The second applies to 100 columns, where `left` and `right` can pick out the list or its preview. Check both widths. A mission needs Right to open its details on a phone, while a wide window already shows them.

If a new sign appears, check `MONO` in [fonts.sh](fonts.sh). That script checks the width of every captured character in both font weights. When changing a font, update its version in the script, stylesheet, and preload links.

## Check the page and share card

With the [pinned browser](../../docs/engineering/journeys.md) installed and the site built, run `node apps/site/shots.mjs story`. Look in `apps/site/shots/` for the pictures and `story.json`. The check measures overflow, terminal type, and controls at 320, 360, 390, 430, 768, and 1728 pixels. It also checks 1280 pixels with reduced motion and with scripts disabled.

The static HTML pairs each caption with its own figure. [story.js](public/story.js) adds a single sticky window when the page column has 1130 pixels and the viewport is at least 660 pixels tall. A full-page screenshot shows that window once. The wide preview scrolls to the approval and waits for the rows to match. In the browser, try jumping ahead, reversing during a redraw, and searching for a session. With reduced motion or scripts off, check that every screen stays beside or below its caption.

Run `node apps/site/shots.mjs card` to regenerate `apps/site/public/og/vapor.jpg` and the previews. Check the 1200 × 630 card for a two-line headline and the full row of four answers. It shows the first seven rows of the left pane of the wide request. If the subject changes, update the shared image description in [layout.mjs](layout.mjs). Rebuild to include the new JPEG.
