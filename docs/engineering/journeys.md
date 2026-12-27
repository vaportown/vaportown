# Browser checks

Run commands from the root of the repository. The checks use the pinned Playwright Chromium and never an installed Chrome.

```sh
npx --no-install playwright-core install chromium
npm run build
npm run test:built
node scripts/serve-built-site.mjs -- npx --no-install vlint check
```

`scripts/serve-built-site.mjs` serves the build behind the real Worker on this computer. Its database and files start empty, and it sends no mail. With a command after `--`, it sets `VAPOR_URL`, runs the command, and stops. Without one, it runs until you stop it, on the port you name. `npm run dev` does the same on port 5173.

- `tests/built-site.test.ts` asks for each page and each old address, follows every link, and sends the form on `/pricing`.
- `scripts/site-journey.mjs` does on a phone what a person does: copy the install command, correct a message and send it with and without scripts, sign in, pair a device, and delete the account.
- `vlint check` measures each page at five widths, light and dark, and without scripts. The pages are in [vlint.config.ts](../../vlint.config.ts). To look at one, run `vlint look docs --at phone.dark` in place of `vlint check` and open the pictures that it names.
- `apps/site/tests/ripple-browser.test.mjs` checks the ripple behind the first screen, and what it costs.

[vlint.journeys.json](../../vlint.journeys.json) lists the longer walks through Vapor Music with what to look at in each. `npx --no-install vlint map --summary` prints them.

## Read a blog post

Run the site journey on a fresh build. Open Blog, follow the lead essay, and check a section link. Verify the same section with JavaScript off. Check the RSS and Atom links and compare the copyable commands to the Markdown download.

## Recover browser files

Check an old app link and download saved items from a temporary browser profile.

```sh
npm run build
npm run test:spaces
```

The replay opens the built recovery page at `/spaces/` with synthetic data. Inspect `app-file.png`, `empty.png`, and `private-backup.png` under `.vlint/walks/spaces/`. A link with a valid signature offers its original file. Damaged links and empty profiles offer no downloads.

The page reads browser storage only on request. It exports local items, app designs, edit history, favorites, and saved releases as private JSON. It skips sign-in profiles and the separate signing database. A saved release also gets its own download if its signature verifies.

The Worker returns HTTP 404 for `/api/spaces` before looking up a session. The additive D1 migration and protocol tests run against temporary databases in `npm run test:integration`.

## Contracts with released apps

- `tests/fixtures/cloud-contract-v1.json` holds the answers that released apps read. `tests/integration/cloud-contract.test.ts` checks them against the real handlers, SQLite, and typed Rust messages. The Mac app has the same bytes, so change both together. `UPDATE_CLOUD_CONTRACT=1` writes a new fixture.
- `npm run spec:relay` checks the billing queue and the pairing protocol for every order of events. `DST_SEED=1701 npm run test:dst` replays faults while pairing, revoking, and pushing.

## Searchable selectors

Use `enhanceSelect` and `@vaportown/ui/search-select.css` for selectors across the site and app. The underlying select holds the committed value. The shared picker handles fuzzy search, keyboard navigation, and the phone layout. See [FieldPicker](../../apps/web/src/routes/FieldPicker.tsx) for React and Preact.

Give the control a visible name. Pair icons with text and show what distinguishes similar options, such as the directory under a filename. Keep the full label searchable. Test typing from the trigger, a search with no matches, and two files with the same name. Arrow keys should move the highlight, Enter should choose, and Escape should return focus without changing the value. Close any private popup when its page hides.

## Styles

`apps/site/styles.css` styles every page of the site and is served as `/site.css`. The account pages add a small sheet of their own in `apps/web/src/styles`.

Vapor Music, the recovery page at `/spaces/`, and the worlds of npc.ing use an older sheet, `/styles/vapor-foundation.css`. Its address carries a version made from its contents. Run `node scripts/version-styles.mjs` after you change it.

## Typography across Vapor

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

### Where roles meet

Ask what changes when you replace one value. In “Budget · 360 fuel available,” changing the number updates a balance. Keep the whole value in interface type. In “Wake the Mission to continue,” the words explain what to do. Use reading type even at the size of a label.

| Surface | Interface | Reading | Code |
| --- | --- | --- | --- |
| Pages of the site | Heading, primary action, and version | Text, list of steps, and help with an error | Install command |
| Guides and essays | Article title, section heading, author, date, and contents | Body, list of steps, figure description, and table explanation | File path, sample, and output |
| Session, Mission, and Forum | Title, project, activity, prefix, link chip, and time | Submitted prompt, question, update, answer, and brief | Inline command, original Markdown, and exact output |
| Settings and tools | Control name, choice, counter, shortcut, and progress | Rationale, input hint, and next step | Editable source and values meant to be copied literally |

**Keep content intact when the role changes.** A prompt editor shows the source. Its submitted form renders the Markdown. “Show original” displays the source with invisible controls marked. “Copy” preserves the original text. A permission request keeps the supplied text visible for review. Keep a URL inside code literal. A link in app prose uses a chip, and the full destination remains available before opening it. Website prose keeps ordinary inline links in the surrounding family.

**Use the same role at every size.** A title that wraps stays a heading. An explanation that fits on one line stays prose. A loading placeholder, an error, and a final result can occupy the same space and have different roles. Show the status word in interface type and the recovery sentence in reading type. Scope code to the command within that sentence.

### Native implementation

Use `VaporFont.regular` or `bold` for the interface, `reading` for prose, and `code` for literal source. Resolve the selected faces again when Appearance changes. Keep the system or bundled symbol face for icons. In a native text editor, use the same source face to measure, restore, and type a draft. Search and filter inputs remain interface controls.

Use `VaporMarkdownPreview` for a compact row and `VaporMarkdown` for detail. Pass the original source, then set the line limit on the view. Supply the prefix and suffix separately so “Question” and the project name stay in interface type. Never infer a destination from a clipped address. Test a pointer down, content replacement, and pointer up, and confirm that the replaced link stays closed. Check the row action outside the chip and its assistive actions.

**Distinguish a Link field from a link in prose.** Use `MarkdownAddress` for a saved or shared address. The entire field is one destination. Preserve every character, including a final period, query, or fragment. In a note, parse sentence punctuation with the Markdown renderer. In a custom app, a pinned tab, and a Space, keep the item title in interface type, the note in reading type, and dates, tags, and authors in interface type. A tag that looks like a URL is a tag. Keep the exact Markdown and address visible in the confirmation before a person posts a copy.

## Vapor Music

Search `/music` by title, style, instrument, or production notes, or choose a family. Play starts at the cursor. Highlight jumps to the listening cue. Choose Notes, then Save score. Check that the file matches the score link. Copy the time during playback, retry a failed download, and switch tracks while a score loads.

The installed `vapor-music` package supplies one published arrangement per style and the archives. The site adds Open Rooms. The build renders a thumbnail for each track. The browser loads thumbnails near the viewport and fetches scores on playback. The Worker verifies each published score before redirecting `/music/s/<sha256>` to its player URL. When replacing a mix, archive its score and add the hash to `apps/web/src/data/music-demos.json`. The build rejects a missing address.

Open `/music#style-shoegaze` to read the listening guide without starting audio. The full journey plays each published mix. To hear each highlight, run `node scripts/serve-built-site.mjs -- node scripts/music-journey.cjs --library`. This checks the muted master output and compares each download with the published score.

Run `node scripts/serve-built-site.mjs -- node scripts/music-journey.cjs --guide` to pause and resume the opening example, check each name and tempo at five widths, play a score on a separate origin, and replace bar three during playback. The script also reads the style index without JavaScript.

Drag the miniature score to cue a position. Use the arrow keys to move by one bar or hold Shift to move by four. Home and End jump to the first and last bars. The player overview uses the same controls. `/music/play`, bookmarks with player settings, and any text score (`/music/v19.…`, the whole path is the score) open the player in `apps/web/music/open/`; `/music/docs` is the guide; a signed score from editions 1 to 18 (one path segment) opens the desk it was made on, `apps/web/music/musicbox/`, which also starts fresh at `/music/legacy`; `/music/transfer` imports local history. `apps/web/src/music-route.ts` decides which document answers a path. The ordinary dev and build commands prepare the versioned assets from the installed `vapor-music` package (`apps/web/music/build.mjs`); a running dev or preview server does not pick up a rebuilt asset tree, so restart it after changing music files. The roll shows effects, changes, and what autoplay writes (`open/roll.mjs`). In wide windows, Live score follows playback below the instruments in both Score and 3D roll (`open/live.mjs`). The reroll desk uses the shared searchable selectors for rhythm and harmony. The player loads CodeMirror on opening Score. The editor and its plain-text fallback share the editable text, while the editor and the agent CLI share vapor-music’s language module. The music journey checks opening position, wrapping at 320 px, keyboard completions, clickable diagnostics, fuzzy selection, touch and fallback editing. Shared generations carry their starting recipe in the optional `mix` query and listening history is local to the browser. The pure address and editor text helpers live in `open/text.mjs` with properties in `tests/pbt/music-open-pbt.test.ts`.

Replay the music journeys against a fresh build with `node scripts/serve-built-site.mjs -- npx --no-install vlint walk listen-to-vapor-music`. `listen-to-vapor-music` covers a styled reroll and crossfade, renaming and reopening a shared link, compact local listening history, playback-linked notation and inline scene edits, opting into Auto-DJ track queuing and beat-matched crossfade (`#deck-bar`), `Extend score` scene continuation (`#dj-set`), autoplay off, autoplay switched on near the end, a browser language model (a stand-in) choosing the next scene, editing the score text, the guide and its skill, a link with no music in it on a phone, a player that fails to load, and a signed link. `replay-signed-vapor-music` (`scripts/music-legacy-journey.cjs`) keeps the earlier desk's coverage: signed replay, resource release, model recovery, and the field lanes. Both use the pinned Playwright Chromium from `npx --no-install playwright-core install chromium` (add `webkit` and `VAPOR_BROWSER=webkit` for the earlier desk); a runner with a preinstalled module may set `VAPOR_PLAYWRIGHT`. Inspect the checkpoint pictures in `VLINT_WALK_DIR`: a passing walk can still draw a roll that is hard to read.

For the DJ handoff and frozen-tab recovery, run `node scripts/serve-built-site.mjs -- npx --no-install vlint walk mix-a-dj-set`. The journey uses the installed CLI, a live audio owner, a receipt tab, and a frozen background lock holder in the same browser profile. It checks musical continuity, idempotent submission, cancellation, stale-session recovery, foreground lock takeover when a background tab stops replying, and eviction fencing on wake. Check the cross-tab session TLA+ model and recorded DST traces with `VAPOR_DJ_TRACE_DIR=/tmp/dj-traces node --test tests/dst/music-dj-session.test.ts && python3 specs/tla/dj-session/check.py --traces /tmp/dj-traces`.
