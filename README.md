<p align="center">
  <a href="https://vapor.town"><img alt="Vapor’s home page: Run Claude Code, Codex, Antigravity, and OpenCode" src="apps/site/public/og/vapor.jpg" width="100%" /></a>
</p>

# vapor.town

This repository is the website of [Vapor](https://github.com/vaportown/vapor), one screen for all your coding agents. To install Vapor or report a problem with it, go to that repository.

## Find a product or guide

The [Vapor documentation](https://vapor.town/docs) covers the terminal in Rex, [browser automation](https://vapor.town/browser), [handoffs between agents](https://vapor.town/docs#work), [worktree coordination](https://vapor.town/field), [updating saved Field boards](https://vapor.town/docs/field#transfer), [token usage](https://vapor.town/trail), and [build queues on Mac](https://vapor.town/grid). The same page sources supply HTML, Markdown, the sitemap, and the text editions for agents.

For the source build, see how to [choose a default model for each client](https://vapor.town/docs#model-defaults), [use an API key or cloud account](https://vapor.town/docs#connections), [remember a connection for one client](https://vapor.town/docs#connection-defaults), or [set up team connections](https://vapor.town/docs#team-connections).

Use a [session monitor](https://vapor.town/docs#monitors) for a reminder in the current conversation. If the work should continue after you close it, [preview a mission](https://vapor.town/docs#mission-wake). See [when the manager wakes up](https://vapor.town/blog/long-running-coding-agents) and how to [wait for a GitHub Actions rerun](https://vapor.town/docs#mission-watches) while another agent reviews the docs.

## Change a page

Each page is one file in [`apps/site/pages`](apps/site/pages/). Most are Markdown. The build turns them into HTML that works without JavaScript.

Use the [pinned Node version](.node-version):

```sh
npm ci --ignore-scripts
node apps/site/build.mjs
node apps/site/serve.mjs
```

The last command prints the address of the site on your computer. Run the page tests before you send a change:

```sh
node --test tests/site.test.mjs
```

To see a page at the widths of a phone and a laptop, in light and dark, take pictures of it. They land in `apps/site/shots`.

```sh
npx playwright-core install --only-shell chromium
node apps/site/shots.mjs /docs
```

[WRITING.md](WRITING.md) and [STYLE.md](STYLE.md) have the rules for the words.

## What is where

| Folder | What it holds |
| --- | --- |
| [`apps/site`](apps/site/) | The pages, their style sheet, and the captures of Vapor’s screen |
| [`apps/web`](apps/web/) | The Cloudflare Worker that serves the pages, answers old addresses, and signs people in |
| [`packages`](packages/) | What the Worker is made of: contracts, decisions, database, and adapters |
| [Blog](apps/site/blog/) | The essays at [vapor.town/blog](https://vapor.town/blog), their Markdown copies, and feeds |
| [`specs`](specs/) | Models and proofs of the Worker’s protocols |
| [`skills`](skills/) | Skills for coding agents |

[Verification](docs/engineering/verification.md) lists the checks for each kind of change.

## License

The [MIT license](LICENSE) covers the website and relay source code. Keep the copyright and permission notices in all copies or substantial portions of the code. Third-party assets such as [marks](apps/web/public/marks/LICENSES.txt) and [fonts](apps/web/public/fonts/NERD-FONTS.md) have their own licenses.
