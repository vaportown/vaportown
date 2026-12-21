# Design and browser checks

Run commands from the site root. Use `npx --no-install vlint map` for the goals, screenshots, and replay commands in [vlint.journeys.json](../../vlint.journeys.json). Provision only the locked Playwright Chromium. Report the resolved executable and version. Close the browser, contexts, and server that you started.

```sh
npx --no-install playwright-core install chromium
npx --no-install vlint map --summary
npm run build
node scripts/serve-cloud-journeys.mjs
```

In another shell, set the URLs to the printed loopback address. Replace `PORT` with its port number.

```sh
export VAPOR_URL=http://127.0.0.1:PORT
export VAPOR_JOURNEY_URL="$VAPOR_URL"
npx --no-install vlint check --url "$VAPOR_URL"
```

Run the visual check after changing shared UI, navigation, or layout. To check the published site, use `npx --no-install vlint check --url https://vapor.town`. Inspect contrast, overflow, and focus findings. The states and API mocks live in [vlint.config.ts](../../vlint.config.ts). Each journey writes its own images to `VLINT_WALK_DIR` under `.vlint/walks/`. Review the images alongside the replay log. Use the [separate preview for Music](#vapor-music). Stop each server when the checks finish.

`@vaportown/vlint` is pinned to the immutable v0.10.0 release (SHA-256 `ec0b7a8209b86efedf6f808262949e65a1e1aad1827d1804f2b66fd4052ec3c4`). Playwright is pinned to 1.65.1. Never fall back to installed Chrome.

## Paragraph rags

[Good Rag](https://goodrag.design) marks paragraphs whose right edge is uneven or that end on a single word. To check the guides, articles, and marketing pages, run it in front of the loopback build. Replace `PORT` with the port that `serve-cloud-journeys.mjs` prints:

```sh
npx --no-install good-rag 127.0.0.1:PORT
```

Open the address it prints, usually `http://localhost:4747`. The button in the corner shows how many paragraphs are marked. Check at 375 px as well as at desktop width, because most marks appear on narrow screens. For example, `/docs/missions` shows 9 marks at 1280 px and 29 at 375 px. `npm run dev` also loads the panel on the routes the dev server renders. The panel only changes the page in your browser, and production builds never include it. To keep a fix, prefer a stylesheet change such as `text-wrap: pretty`, or a shorter sentence. A per-paragraph setting needs the 83 kB Good Rag runtime on the live page.

## Read Vapor News

Run `npm run news:build` before the site build. With the loopback server and pinned Chromium from above, run `npx --no-install vlint walk read-vapor-news`. The test needs no sign-in, live feed or model. The walk uses the built archive, blocks remote requests and injects malformed data once for the retry.

Inspect the first screen, a search with no matches, a saved filter, the first supporting document and the timed TBPN link. Check the public example on a 320 px phone in dark mode. Confirm the name, date and summary match the Markdown and the page makes no request to X. The table must show each value with its column label, and the lead headline must fit above the fold.

Compare the final two phone screenshots. Opening a section link after a failed load and opening the same address without JavaScript should put the same heading below the navigation bar. The walk also reloads the link and checks the older `#primary-sources` address.

## Recover browser files

Check an old app link and download saved items from a temporary browser profile.

```sh
npm run build
npm run test:spaces
```

The replay opens the built recovery page at `/spaces/` with synthetic data. Inspect `app-file.png`, `empty.png`, and `private-backup.png` under `.vlint/walks/spaces/`. A link with a valid signature offers its original file. Damaged links and empty profiles offer no downloads.

The page reads browser storage only on request. It exports local items, app designs, edit history, favorites, and saved releases as private JSON. It skips sign-in profiles and the separate signing database. A saved release also gets its own download if its signature verifies.

The Worker returns HTTP 404 for `/api/spaces` before looking up a session. The additive D1 migration and protocol tests run against temporary databases in `npm run test:integration`.

## Billing and device pairing

Replay the built views on the loopback server with synthetic email, Stripe, and delivery responses. `enterprise-booking` covers the Enterprise and commercial licensing links, the Pro requirement, and recovery after a delivery failure.

On `/pricing`, inspect `01-pricing.png` for both ways to get started and the terms of the selected plan. In `billing-signin`, expand the features, switch to Yearly, then use Escape and Back to check focus and your saved choice. In `billing-recovery`, confirm that the free download works while prices are unavailable and that retry shows only the returned plan. These checks use the pinned headless browser with synthetic sign-in.

```sh
npx --no-install vlint check pricing pricing-canceled pricing-unavailable --url "$VAPOR_URL"
npx --no-install vlint walk enterprise-booking
npx --no-install vlint walk billing-signin
npx --no-install vlint walk billing-recovery
npx --no-install vlint walk device-recovery
```

- The canonical cloud JSON fixture is `tests/fixtures/cloud-contract-v1.json`, asserted against real HTTP handlers, SQLite, and typed Rust host messages by `tests/integration/cloud-contract.test.ts`; the Apple client consumes the same bytes. Update intentionally with `UPDATE_CLOUD_CONTRACT=1 node --import tsx --test tests/integration/cloud-contract.test.ts` and coordinate downstream copies.
- `npm run spec:relay` exhaustively checks the bounded account-DO billing queue and atomic pairing protocol. `DST_SEED=1701 npm run test:dst` replays pairing/revocation/push faults.

## Site design foundation

Each page loads `/styles/vapor-foundation.css` with a version derived from its contents. Run `node scripts/version-styles.mjs` after editing a stylesheet in `apps/web/public/styles/`. It updates the links in the HTML, React routes, and Worker fallbacks so returning browsers fetch the matching styles. The foundation defines the paper and charcoal palette, ink, rules, accent, radius, gutter, and local fonts. Map component and theme colors to its tokens. Use semantic colors for data series and instrument voices where they carry meaning.

### Typography across Vapor

Choose a role for the smallest meaningful part. In a session card, the title identifies the session, the question asks the reader to make a decision, and a command inside that question needs exact spacing. Use interface, reading, and code in that order. Keep those choices when the same question moves from the grid to the menu or the full conversation.

| Role | Default face | Use it for |
| --- | --- | --- |
| Interface | OpenMono Nerd | Page and card titles, headings, navigation, labels, tabs, buttons, form controls, shortcuts, badges, and compact statuses |
| Interface | OpenMono Nerd | Product and author names in headers, dates, version and compatibility lines, counts, prices, chart labels, table headers, and source lists |
| Reading | IBM Plex Sans | Introductions, instructions, help and recovery messages, lists of steps, definitions, quotations, and captions that explain a figure |
| Reading | IBM Plex Sans | Prompts, questions, replies, summaries, Mission briefs and results, Forum posts, and descriptions in otherwise compact cards |
| Code | OpenMono Nerd | Commands, code spans and blocks, paths, identifiers, diffs, and literal output |

Interface and code have separate settings in the app. Keep each role when someone chooses a different face. Preserve the bundled symbol font for icons. Size, weight, color, available width, and the number of words are independent of role.

- **Links and emphasis** inherit the surrounding run. A sentence can contain a bold phrase and a link in Plex Sans. A standalone action, a chip label, or a keyboard shortcut uses the interface face. A command in a heading uses code.
- **Mixed components** split where the purpose of the text changes. Pair a mono field label with a reading hint, a mono price with a plan description, and a mono chart axis with a reading caption. A list of destinations uses interface. A list of instructions uses reading.
- **Captions and titles** can both use `figcaption`. A title that identifies a code sample, such as “Start Claude Code with manual approvals,” uses interface type. A sentence explaining what the example does uses reading type. A figure with both gets a separate run for each.
- **Inputs** use interface for search, filters, names, and quantities. Use code for a draft that will render as Markdown, a file or command, an address, or source you can copy back into a tool. Use reading for a freeform comment with no markup. Keep the field label in interface and the explanation below it in reading.
- **Transcripts** use reading for incoming speech and Markdown for a saved note. A terminal transcript and a file preview preserve their original text and spacing in code. Operating system dialogs keep the system controls and type.
- **Tables** have a default role per column. Labels, numbers, and repeated headings use interface. Explanations and descriptive captions use reading. An identifier inside an explanation keeps its code face. A linked tool name stays in interface type even when its destination spans several lines.
- **Layout** preserves the type hierarchy across breakpoints. Start body copy near 1.5 to 1.7 line height. Check the longest measure, bold and italic runs, descenders, and where the final line wraps. Allow extra lines at higher text sizes. Truncate only a preview whose full text remains reachable.
- **App Markdown** uses the shared preview in rows and the document renderer in detail. Keep status prefixes separate. Show the same link destination in both views. Align a chip’s icon to the visible letters and keep the full chip interactive. Leave editors, terminal output, and approval inputs literal.

#### Where roles meet

Ask what changes when you replace one value. In “Budget · 360 fuel available,” changing the number updates a balance. Keep the whole value in interface type. In “Wake the Mission to continue,” the words explain what to do. Use reading type even at the size of a label.

| Surface | Interface | Reading | Code |
| --- | --- | --- | --- |
| Home and product pages | Hero heading, primary action, availability, and version | Lead, feature explanation, and demo narration | Install snippet |
| Pricing and sign-in | Plan, price, cadence, field label, and compact state | Plan benefits, field help, and error recovery | Customer ID or diagnostic value |
| Guides and news | Article title, section heading, author, date, and contents | Body, list of steps, figure description, and table explanation | File path, sample, and output |
| Session, Mission, and Forum | Title, project, activity, prefix, link chip, and time | Submitted prompt, question, update, answer, and brief | Inline command, original Markdown, and exact output |
| Settings and tools | Control name, choice, counter, shortcut, and progress | Rationale, input hint, and next step | Editable source and values meant to be copied literally |

**Keep content intact when the role changes.** A prompt editor shows the source. Its submitted form renders the Markdown. “Show original” displays the source with invisible controls marked. “Copy” preserves the original text. A permission request keeps the supplied text visible for review. Keep a URL inside code literal. A link in app prose uses a chip, and the full destination remains available before opening it. Website prose keeps ordinary inline links in the surrounding family.

**Use the same role at every size.** A title that wraps stays a heading. An explanation that fits on one line stays prose. A loading placeholder, an error, and a final result can occupy the same space and have different roles. Show the status word in interface type and the recovery sentence in reading type. Scope code to the command within that sentence.

#### Native implementation

Use `VaporFont.regular` or `bold` for the interface, `reading` for prose, and `code` for literal source. Resolve the selected faces again when Appearance changes. Keep the system or bundled symbol face for icons. In a native text editor, use the same source face to measure, restore, and type a draft. Search and filter inputs remain interface controls.

Use `VaporMarkdownPreview` for a compact row and `VaporMarkdown` for detail. Pass the original source, then set the line limit on the view. Supply the prefix and suffix separately so “Question” and the project name stay in interface type. Never infer a destination from a clipped address. Test a pointer down, content replacement, and pointer up, and confirm that the replaced link stays closed. Check the row action outside the chip and its assistive actions.

**Distinguish a Link field from a link in prose.** Use `MarkdownAddress` for a saved or shared address. The entire field is one destination. Preserve every character, including a final period, query, or fragment. In a note, parse sentence punctuation with the Markdown renderer. In a custom app, a pinned tab, and a Space, keep the item title in interface type, the note in reading type, and dates, tags, and authors in interface type. A tag that looks like a URL is a tag. Keep the exact Markdown and address visible in the confirmation before a person posts a copy.

#### Web implementation

Use semantic HTML first. The foundation selects reading for `p`, `blockquote`, `figcaption`, prose list containers, and `td.is-prose`. Headings, controls, navigation lists, table headings, and code start their own runs. For a nonstandard element, put `data-type="reading"`, `data-type="ui"`, or `data-type="code"` on the smallest element that owns that text.

```html
<p data-type="ui">macOS 14+ · Apple silicon</p>
<p>Run <code>vapor login</code> to pair your Mac.</p>
```

An explicit role overrides the HTML default on the same element. It does not change the role of a nested control, heading, or code span. For example, a list of steps inside a navigation panel can opt into reading. The button inside each step keeps its interface face. Use `kbd` for a shortcut and `code` for a command.

The foundation maps `--font-role` to `--font-reading`, `--font-ui`, or `--font-code`. Prefer `font-size`, `font-weight`, and `line-height` in components. End a `font` shorthand with `var(--font-role)`. An inline `font-family: inherit` can erase a nested role. Keep family assignments in the foundation.

For a table with a known schema, declare the reading columns in the component. For Markdown, pass the visible labels to `classifyProseColumns` in `apps/web/src/lib/table-columns.ts`. A model name stays a label, and a short note stays prose. When the header gives no guidance, the classifier looks for long text that can wrap. Check the same column with a short label, a long link destination, and the repeated heading on a phone.

Test interface and code with two different faces so a swapped role is visible. On Mac, use Settings → Appearance → Typefaces to change one role at a time. A change to Interface should leave a command inside a reply and the surrounding sentence untouched. Review a narrow and a wide page with scripts on and off. Check mixed runs before and after loading, including a failed request. Increase line height and letter, word, and paragraph spacing. Check that labels fit, controls stay reachable, and metadata wraps without covering the next item. Add a pair of examples in `scripts/navigation-typography.mjs` when a new component combines roles.

Keep the product inside a demo true to its own interface. Use release captures for Vapor screens and the renderer’s native graphics for terminals. The Night Ferry ticket and handoff message use IBM Plex Sans for prose. The controls use OpenMono Nerd. Use local examples and keep sign-in choices and replies on the page.

Canvas and standalone SVG use `VAPOR_FONT_FAMILY` from `@vaportown/ui/typography`. Rebuild the music desk's GPU glyph atlas from the bundled regular and bold faces with `python3 scripts/build-music-type.py` (Pillow with WOFF2 support). `npm run test:unit` checks the foundation, documents and atlas provenance. Against a fresh build with `VAPOR_URL` set, run `npm run test:navigation -- --section=typography` for rendered type coverage.

#### Harness names on the site

Keep the name in the sentence. In “Run Claude Code with your subscription,” set the sentence in reading type. Give “Claude Code” one compact chip in interface type. In a launch card, put a larger icon beside the unboxed heading and keep the command on its own line in code type.

| Context | Treatment |
| --- | --- |
| Introduction, explanation, list of steps, or reading cell | Keep the name and icon together. Let the sentence wrap on either side. Leave commas, possessives, and full stops outside the chip. |
| Heading, navigation, caption label, button, or menu choice | Use the icon and name without a second border. Scale the icon down in display headings and align it with the letters. |
| Link | Put the mark inside the link. Preserve the destination, accessible name, keyboard focus, and underline. The icon has empty alternative text. A mention on its own has no action. |
| Comparison heading, chart key, or terminal demo | Keep the product marks or legend that identify the series. Preserve the terminal’s own output. |
| Command, path, identifier, URL, search input, or original Markdown | Preserve the literal characters. Copy and search use the source string. |

Use `harnessText` on display strings. In Markdown and guides, format the text tokens after parsing links and setting code aside. Keep a mixed label inside one element in a flex row. Searchable selects use `harnessOption` for the visible label and a string for the native option. Check that the label works without images or JavaScript.

For a new client, register its product name, binary, and local mark in `apps/web/src/data/harnesses.ts`. Add its mark to the [Vapor UI brand marks](https://github.com/vaportown/vapor-ui#brand-marks), then follow the update steps at the top of `scripts/vapor-marks.mjs`: raise `VERSION`, set `ARCHIVE_SHA256`, run the script, and set `INDEX_SHA256`. Use `apps/web/src/lib/harness-names.ts` for aliases that people use in prose. Check the name against related products and command examples. The launch cards and their Markdown list use the same registry. Verify that the released CLI accepts the command before listing it.

Run `node --import tsx --test tests/pbt/harness-names-pbt.test.ts tests/pbt/compare-guides-pbt.test.ts`. On a loopback build, run `npx --no-install vlint walk navigate-vapor-town use-vapor-tools`. Inspect the home introduction, the commands under `/harness#commands`, a linked guide name, and the model picker at phone and desktop widths.

## Product controls

A label should tell someone whether a control takes an action, changes a view, or opens another page.

- Use the shared button and `--radius-action` for labeled actions. The header can use the compact size. Changing height must preserve the corner radius. Reserve a circle for an icon-only control and a pill for a status label.
- Use a link for navigation. Give the primary action the highest contrast. Keep the target and label stable between a narrow layout and a wide one.
- Use `Tabs` for alternative views in one place. Put labels on a single baseline. Mark the selected tab with a two-pixel underline and `aria-selected`. Tab enters at the selection. Left and Right wrap, Home and End reach the edges, and focus stays visible. Hidden panels must have no reachable controls.
- Keep the directly usable link and command in the HTML. Add controls such as Copy and Replay when they work. A demo must stop when hidden and respect reduced motion. Give someone who pauses a way to resume.
- Compare computed corner radii, focus order, selected state, and bounding boxes after every switch at 320 px and desktop width. Use the keyboard to enter and leave enlarged views, cancel a handoff, and recover from an empty answer. Verify the clipboard text separately from line wrapping on screen.

## Icons and contrast

1. **Semantic icon discipline (`NerdGlyph`)**:
   - Reserve `NerdGlyph` strictly for **literal functional affordances** (`copy`, `check`, `search`, `external`, `close`, `chevronDown`, `chevronRight`, `keyboard`, `code`, `eye`, `arrowRight`) and **explicit semantic states** (`info`, `warn`, `error`, `pass`).
   - Never use metaphorical or mismatched glyphs (e.g., stock-chart `graph` on system diagrams) or internal library badges (`vapor-diagrams`) in user-facing UI chrome.
2. **Vapor-native brand accents**:
   - Use `<VaporIconMark />` (canonical Euler Spiral) for brand identity (header, favicon, READMEs).
   - Use `<VaporPlume />` (single central Fresnel Clothoid stroke) sparingly as a quiet editorial fleuron (section eyebrows, diagram headers).
   - Use `<VaporWatermark />` only on widely separated panels, **never on two adjacent panels**.
3. **Optical icon scale**:
   - Single-cell OpenMono Nerd glyphs fill ~68% of the em-square. Keep the global scale at `sm` (`18px`) for compact pills/buttons, `md` (`22px`) default inline, and `lg` (`26px`) for callouts and toasts.
4. **Surface-safe contrast tokens**:
   - Never hardcode light-ink RGBA values (`rgba(242, 242, 240, ...)`) in components that can render inside `.t-paper` or `.t-light` panels. Always inherit from semantic surface tokens (`var(--muted)`, `var(--rule)`, `var(--surface-sub)`).
   - Every section/heading `#id` must clear the sticky header via the global `[id] { scroll-margin-top: var(--anchor-offset); }` convention.

## Navigation and product discovery

- Open overlays are canonical states too: `docs-menu`, `mobile-navigation`, `command-search`, and `keyboard-shortcuts`. Page-load screenshots do not verify hidden controls. Their `expect` checks measure composited computed text contrast, including nearly identical ink/background colors that painted-delta scanners can skip.
- For header changes, run `npx --no-install vlint walk navigate-vapor-town`. The journey exercises desktop Docs base/hover/keyboard rows, final-guide scrolling (including a 420px-tall browser), Escape/outside dismissal, Search empty-result recovery, native Enter on Close/options, `?`, overlapping overlays, trapped/restored mobile focus, Download, unknown/retired route recovery, and Orbit drag/defaults/wheel scrolling. It checks visible overlay text contrast and geometry at 1440, 901, 390 and 320px, including real touch/coarse-pointer contexts, and writes scoped PNG checkpoints plus failure JSON/pictures. CI runs `npm run test:navigation` against its fresh build inside the existing `Static, unit & build` check, with the lockfile's provisioned Chromium (deterministic software WebGL on Linux) and graceful browser/server cleanup. After a failure, use `node scripts/navigation-journey.mjs --section=search` for a focused rerun (other sections: `docs`, `mobile`, `recovery`, `orbit`) before rerunning the complete journey.
- The desktop Docs and mobile drawer checkpoints include fuzzy filtering, zero matches, and selecting a recovered destination by keyboard or touch. Rerun them with `node scripts/navigation-journey.mjs --section=docs` or `--section=mobile` with the same `VAPOR_URL`.
- To prove the original native-button regression remains detectable, run the same browser command with `node scripts/navigation-journey.mjs --contrast-only --legacy-menu-buttons` instead of the walk. It deliberately restores the omitted browser button defaults on real Docs rows and must fail the contrast assertion. Without `--legacy-menu-buttons`, `--contrast-only` checks the real built styles. Neither mode accepts contrast findings.
- For the Linux software-renderer path, replay `node scripts/navigation-journey.mjs --section=orbit --software-webgl` with the same external `VAPOR_URL`. Linux enables this backend by default; the flag reproduces it locally through the same pinned-browser policy. The runner closes the navigation context and browser after recovery, then uses separate fresh owned browsers for coarse and fine Orbit cases so queued GPU work cannot carry across them. CSS viewports remain 1440×1000. Navigation and native graphics use DPR 1; software Orbit uses DPR 0.5 to bound framebuffer work on the CPU renderer. The progressive preview stays visible while the stage exposes aria-busy through assembly; readiness clears only after a complete scene frame. Complete-scene readiness, Orbit captures and graphics actions use a bounded 45s software budget (15s for native graphics); navigation UI waits remain 10s. Software capture includes browser stability/readback waits, which can span several slow rendered frames. Canvas visibility, real drag/release, wheel scrolling, viewport defaults and resizing stay required. Receipts include readiness timing, CSS/framebuffer dimensions and browser identity; failures include bounded DOM diagnostics and console warnings.

- For product discovery from the home page through the CLI, Mac, Browser, and comparisons, run `npx --no-install vlint walk discover-vapor-routing`. Check the disk image, copied command, keyboard tabs, Mac views, terminal playback, and phone replies. Try cancellation and recovery at desktop width and 320 px. On the Browser page and in the homepage example, choose a ride for the lighthouse. Cancel, reopen the tab and check that your choice survived. Return the tab and inspect each ending. The recording example remains available at `/browser#teach`.

## Seascape and device artwork

For the homepage desk and ocean, run `npx --no-install vlint map navigate-vapor-town`. Serve a fresh build and run `VAPOR_URL=http://127.0.0.1:PORT npx --no-install vlint walk navigate-vapor-town`. Inspect the ocean, desktop and phone checkpoints. The walk starts with reduced motion. Check that the slider selects blue hour, a change of atmosphere preserves the time, and Escape from Ocean view restores the desk and keyboard focus. In the separate `/lab/town` experiment, the walk also checks sky and sea controls, the journal, orbit and recovery from a lost WebGL context. Use `node scripts/navigation-journey.mjs --section=orbit` against the same server for a focused replay.

Run `OUT_DIR=/tmp/seascape-bench npm run bench:seascape` for the homepage lighting presets and six [twilight atmospheres](twilight.md). Inspect the PNGs and `bench-report.json`. Use `-- --motion` with a GPU to check live playback, pause and resume. Use `-- --software-webgl` for the slower fallback. The pinned headless browser uses synthetic data. No sign-in or dedicated runner is required.

The following notes describe the island simulation.

- The island keeps the visitor's local wall-clock time and runs in real time; the time presets jump to the next real occurrence (the Moon preset may be days ahead) and the clock button returns to now. To look closely at one moment, use `npm run capture:seascape -- --out=DIR --shots=name@hour[:sea[:sky]],…` after a build: it holds the reference day (first-quarter Moon) at that hour and writes one PNG per shot; `name@+DAYS/hour` moves the lunar phase, `--clip=x,y,w,h --dpr=2` crops a region at retina scale, `--habitat-days=N` seeds a returning visitor's record so the island's accumulated things show, `--journal` opens the island journal, `--town` takes the closer view of Vapor Town (each shot's line then reports who is out, boats at sea, lamps and lit houses), `--touch --width=390 --height=844` is a phone, and a shot named `flash…` holds a lightning stroke (use the `storm` sky). `window.__VAPOR_SEASCAPE_DEBUG__.setWorldMs(ms)` holds any island instant, which is how to reach a scheduled whale, dolphin pod or ship (`seaLifeAt` in `packages/mockups/src/webgl/habitat.ts` gives the times). Vapor Town is laid out once from the island's drawn terrain (`village-plan.ts`: four contour streets, the square, quay, jetties, lots, lamps and the graph people walk) and lived by `village-sim.ts`, a deterministic discrete-event simulation: everyone is home asleep at 03:30, so the town at any instant follows from the plan and the weather since then, and a held hour shows that hour's town (`name@+2/10.5` is a Saturday market morning; a full Moon in fair weather is a festival night). `village-build.ts`, `village.ts` and `figure.ts` only draw it. The seascape's pure kernels (`seascape-sim.ts`, `habitat.ts`, `cloth-sim.ts`, `star-catalog.ts`, `circuit.ts`, `village-site.ts`, `village-sim.ts`, `village-report.ts`; `village-plan.ts` takes the terrain as a function) have no DOM or Three.js imports and are covered in `tests/pbt/` and `packages/mockups/test/`.
- Local sky and weather. By default the island's Sun, Moon and weather follow the approximate place the visitor's network implies; the one switch is `LOCAL_WEATHER_DEFAULT` in `packages/mockups/src/webgl/local-weather.ts` (`"coarse"` or `"off"`). The HUD's place button cycles approximate place → precise location (the browser asks only on that press; a refusal falls back to the approximate place and says so) → the island's own, and stores only that choice as the `weather.mode` trait in `vapor.habitat`, never a position. `GET /api/weather` (`apps/web/src/server/weather.ts`) takes the edge's coarse position or `?lat=&lon=`, snaps either to a 0.25° cell (the browser snaps first with `snapToWeatherGrid`), fetches MET Norway Locationforecast 2.0 (CC BY 4.0) as `vapor.town github.com/vaportown/vaportown`, caches per cell until the provider's `Expires`, and answers `{status:"unavailable"}` on any failure; nothing per visitor is logged or stored. Keep the attribution line in the journal, the identifying User-Agent, the per-cell cache and the upstream brake when changing it: they are the provider's terms. `local-weather.ts` checks that answer and maps it to the kernel's inputs; anything else (a stub's `{status:"ok"}`, an error) means no local weather. A forecast replaces only the `auto` sky, which then reads "Local · …"; a chosen sky preset wins, and a held hour (`?seascapeHour`, `__VAPOR_SEASCAPE_SET__`, `setWorldMs(ms, true)`) always shows the island's own sky and weather. With a place, elevations, rise and set times and the Moon's phase are real; bearings are composed (each body keeps the island's track, paced to its real day, and near the horizon takes the bearing that track has at that height), so a low Sun or Moon stands over the open water at any latitude; latitude is clamped to ±65°. Rain and snow (`precipitation.ts`, its own lazy chunk) are skipped under reduced motion. To look at a place without the network: `npm run capture:seascape -- --out=DIR --place=LAT,LON,UTC_OFFSET_MINUTES --date=YYYY-MM-DD --weather=rain --shots=name@hour:sea:auto` (kinds: clear, cloud, fog, drizzle, rain, downpour, sleet, snow, blizzard, thunder, or a JSON file in the route's shape), or `window.__VAPOR_SEASCAPE_DEBUG__.setSurroundings(place, forecast)`. Use made-up places in tests, fixtures and docs. The journey's `/api/weather` fixture is `weatherForecast` in `scripts/navigation-journey.mjs`.

For artwork changes, run `npx --no-install vlint walk inspect-device-artwork` against the same fresh loopback build. Its enlarged dispatch checkpoints show the phone grid and Mac menu bar at reading size. Run `npx --no-install vlint walk discover-vapor-routing` to check the interactive browser, the product captures and recovery after a cancelled handoff.

On the Cumulus page, choose **Split a paragraph**. Compare the download step on lines 4 and 6. Inspect `split-1440.png` and `split-320.png` and check that the copied file preserves the blank line.

The `discover-vapor-routing` walk also verifies the CLI guide as HTML and Markdown and follows the old `/app#missions` link to the Missions guide.

For the coastal workstation demo, replay `inspect-device-artwork` as above. Add `--section=coastal` to `node scripts/navigation-journey.mjs` for a focused replay of the hero's six workstation steps, full-size device views, iPhone home screen pages, reduced-motion behavior and 320px layout. The discover-vapor-routing journey records, discards and replays a demonstration in the sample staging console at `/browser#teach`. It checks that replay requires approval, a matching click and a return for each recorded action. The `orbit` section checks that the world canvas reaches the bottom edge of the footer on desktop and phone. The demo runs on synthetic data and shares its scenario and canvas renderer with the 3D desk.

## Capturing the product tour

Use the same checkout example across the three views. Ask the agent to fix the checkout button on mobile. The iPhone keyboard covers Pay. The agent checks the layout, reaches a usage limit, continues on the work subscription, and asks where Pay should go. Compare the answer on the paired phone with the inspector on Mac.

- Capture only synthetic sessions in a separate application state. Keep the active session, provider, subscription, and time consistent across the views. Export lossless WebP at the source resolution under `apps/web/public/product/tour`.
- Run `MarketingTourTests` in the Mac repository with `VAPOR_TEST_IMAGES` set to an empty output directory. It renders an 876 × 588 point window and a 396 × 516 point menu panel at 2×. Check the neutral response to a custom answer as well as the suggested answer. The iPhone checkout screens use the iOS target from the Mac repository at tag `v0.14.51` in an iPhone 16 simulator at 393 × 852 points and 3×. When replacing a capture, remeasure the controls in points. Test the reply field, decision switch, and send action at both widths.
- Capture the shared tab separately. The `ios-tab-*.webp` images come from the iPhone 16 simulator on iOS 26.5 with the viewer at [279d4eb6](https://github.com/vaportown/vapor-mac/commit/279d4eb67ce1fd72fc1eed166027e87a8a7c57be). Use the Debug `browser-tab` scenario in `IOSTabPreview.swift` and `IOSTabScreenTests.testSharedMacTabInPortraitAndLandscape`. Check that the calendar matches `ios/Fixtures/TabFixture.swift` for each time, then confirm the return and stop states.
- Capture the terminal at 104 × 24 and 52 × 24 cells. Use Vapor CLI 0.7.51 for Sessions, the question and Pool. Compare each screen with the text fallback. In the wide Sessions view, the card preview ends with an ellipsis and the detail pane shows the whole update. Confirm that Age shows the time on the current harness and starts over when checkout moves. Capture the text grid and Kitty graphics together, including repeated placements of the same provider icon. Check that Pool shows 2% left on Claude personal before the switch and 0% afterward. Select Claude work and verify that checkout appears under Active sessions. Both widths show provider icons. Only the wider capture includes the gauge showing how many subscriptions are ready.
- The client transcript and Night Ferry are local illustrations. The visitor picks a ride on the page and uses the Browser footer to return control. Keep both paths independent of live sign-ins and network requests. The phone demo keeps replies in memory and clears them on Replay.

## Vapor Music

Search `/music` by title, style, instrument, or production notes, or choose a family. Play starts at the cursor. Highlight jumps to the listening cue. Choose Notes, then Save score. Check that the file matches the score link. Copy the time during playback, retry a failed download, and switch tracks while a score loads.

The installed `vapor-music` package supplies one published arrangement per style and the archives. The site adds Open Rooms. The build renders a thumbnail for each track. The browser loads thumbnails near the viewport and fetches scores on playback. The Worker verifies each published score before redirecting `/music/s/<sha256>` to its player URL. When replacing a mix, archive its score and add the hash to `apps/web/src/data/music-demos.json`. The build rejects a missing address.

Open `/music#style-shoegaze` to read the listening guide without starting audio. The full journey plays each published mix. To hear each highlight, use the same preview and run `VAPOR_URL=http://127.0.0.1:PORT node scripts/music-journey.cjs --library`. This checks the muted master output and compares each download with the published score.

Run `VAPOR_URL=http://127.0.0.1:PORT node scripts/music-journey.cjs --guide` to pause and resume the opening example, check each name and tempo at five widths, play a score on a separate origin, and replace bar three during playback. The script also reads the style index without JavaScript.

Drag the miniature score to cue a position. Use the arrow keys to move by one bar or hold Shift to move by four. Home and End jump to the first and last bars. The player overview uses the same controls. `/music/play`, bookmarks with player settings, and any text score (`/music/v19.…`, the whole path is the score) open the player in `apps/web/music/open/`; `/music/docs` is the guide; a signed score from editions 1 to 18 (one path segment) opens the desk it was made on, `apps/web/music/musicbox/`, which also starts fresh at `/music/legacy`; `/music/transfer` imports local history. `apps/web/src/music-route.ts` decides which document answers a path. The ordinary dev and build commands prepare the versioned assets from the installed `vapor-music` package (`apps/web/music/build.mjs`); a running dev or preview server does not pick up a rebuilt asset tree, so restart it after changing music files. The roll shows effects, changes, and what autoplay writes (`open/roll.mjs`). In wide windows, Live score follows playback below the instruments in both Score and 3D roll (`open/live.mjs`). The reroll desk uses the shared searchable selectors for rhythm and harmony. The player loads CodeMirror on opening Score. The editor and its plain-text fallback share the editable text, while the editor and the agent CLI share vapor-music’s language module. The music journey checks opening position, wrapping at 320 px, keyboard completions, clickable diagnostics, fuzzy selection, touch and fallback editing. Shared generations carry their starting recipe in the optional `mix` query and listening history is local to the browser. The pure address and editor text helpers live in `open/text.mjs` with properties in `tests/pbt/music-open-pbt.test.ts`.

Replay the music journeys against a fresh build: `npm run build`, start `npm --workspace @vaportown/web run preview -- --host 127.0.0.1 --port PORT --strictPort`, then run `VAPOR_URL=http://127.0.0.1:PORT ./node_modules/.bin/vlint walk listen-to-vapor-music` (or set `VLINT_WALK_DIR` and run `node scripts/music-journey.cjs` with the same URL), and stop the server afterwards. `listen-to-vapor-music` covers a styled reroll and crossfade, renaming and reopening a shared link, compact local listening history, playback-linked notation and inline scene edits, opting into Auto-DJ track queuing and beat-matched crossfade (`#deck-bar`), `Extend score` scene continuation (`#dj-set`), autoplay off, autoplay switched on near the end, a browser language model (a stand-in) choosing the next scene, editing the score text, the guide and its skill, a link with no music in it on a phone, a player that fails to load, and a signed link. `replay-signed-vapor-music` (`scripts/music-legacy-journey.cjs`) keeps the earlier desk's coverage: signed replay, resource release, model recovery, and the field lanes. Both use the pinned Playwright Chromium from `npx --no-install playwright-core install chromium` (add `webkit` and `VAPOR_BROWSER=webkit` for the earlier desk); a runner with a preinstalled module may set `VAPOR_PLAYWRIGHT`. Inspect the checkpoint pictures in `VLINT_WALK_DIR`: a passing walk can still draw a roll that is hard to read.

For the DJ handoff and frozen-tab recovery, use the same loopback WebGL preview with `vlint walk mix-a-dj-set`. The journey uses the installed CLI, a live audio owner, a receipt tab, and a frozen background lock holder in the same browser profile. It checks musical continuity, idempotent submission, cancellation, stale-session recovery, foreground lock takeover when a background tab stops replying, and eviction fencing on wake. Check the cross-tab session TLA+ model and recorded DST traces with `VAPOR_DJ_TRACE_DIR=/tmp/dj-traces node --test tests/dst/music-dj-session.test.ts && python3 specs/tla/dj-session/check.py --traces /tmp/dj-traces`.

## Buildlog, articles, and tools

For the buildlog, run `npm run buildlog:check` against the public records. Set `VAPOR_URL` to a fresh loopback build. Run `npx --no-install vlint map inspect-buildlog` and `npx --no-install vlint walk inspect-buildlog`. Inspect all seven screenshots. The walk checks the daily measures, project filter, 24 hours per day, hour selection, sort order, parent and worker table, provider counts, and 320 px layout. The final two screenshots show an error and recovery using synthetic data. The [editing procedure](../../buildlog/EDITORIAL.md) explains the timing and coverage rules.

Keep routine editorial changes on the public records. For an owner-authorized refresh in the private environment, `npm run buildlog:sync` updates the Trail index, scoped records, and commit cache. Review the approved turn boundaries, then run `npm run buildlog:build` and `npm run buildlog:check`. CI can check the tracked records without private data.

- For the engineering blog (`/blog` and `/blog/$slug`), build with `npm run build` (which runs `prepareBlog()` and `emitStaticBlogHtmlPlugin()` to emit `public/blog/<slug>.md`, `public/blog/rss.xml`, and static OG `<head>` entries while keeping `worker_bundle_kb` and `client_index_gzip_kb` lazy-split), start `node scripts/serve-cloud-journeys.mjs`, then run `VAPOR_URL=http://127.0.0.1:PORT npx --no-install vlint walk read-vapor-blog` and inspect all ten checkpoint PNGs before stopping the server. Long essays have two captures in reading order. Compare `weekly-meter.png` with `weekly-meter-phone.png`. The walk recalculates a second interval, interrupts it with a reset, and checks the script-free explanation.
- Check each table on the page the reader opens. The blog walk and the `blog-weekly-limits` visual check in CI place a seven-column table inside widths from 256 to 1,048 px while the window stays wide. It forces a word and a price to split and requires both to be detected. The blog, landing page, glossary, and tools walks check line breaks inside table cells, repeated labels, and horizontal overflow. Verify the same columns and values in Markdown and in the script-free view.
- For [the first ten days of prompts](../../buildlog/EDITORIAL.md#the-first-ten-days-of-prompts), run `npm run prompts:check` and `npm run build`. Use `npx --no-install vlint map inspect-prompts` and `VAPOR_URL=http://127.0.0.1:PORT npx --no-install vlint walk inspect-prompts`. Follow the buildlog link, find a request, recover from a search with no results and open a saved link on a 320 px phone. Check that the excerpts and related commits remain readable without JavaScript. The walk uses pinned headless Chromium and needs no sign-in.
- For the [UI design glossary](../../apps/web/src/data/vocab/), run `npx --no-install vlint walk explore-ui-glossary` and inspect all ten checkpoints. Follow a result with Enter, go back, and reload the filtered list. At 320 px, recover from an empty section and a blocked clipboard. Run `node scripts/vocab-vlint-verify.mjs` to compare each repaired example with the finding its broken version produces. Check search, static reading pages, downloads and source links with `node --import tsx --test tests/pbt/vocab-search-pbt.test.ts tests/pbt/vocab-pbt.test.ts tests/pbt/content-pages-pbt.test.ts`.
- For interactive calculators and comparisons, run `npx --no-install vlint walk explore-vapor-tools-and-comparisons`. Inspect the desktop and 320px phone checkpoints listed by the map.
- For workflows, run `VAPOR_URL=http://127.0.0.1:PORT npx --no-install vlint walk read-work-systems`. Check the four-attempt experiment, the dependency and batch examples, step links, copy recovery and the page without JavaScript. The replay uses a synthetic clipboard and sends no commands to a host.
