# Can two coding agents share a browser login?

Vapor Browser

Two tabs can use the same signed-in identity. Try a storage test, then choose a separate browser profile, a temporary tab, or Playwright authentication.

You ask one agent to invite a new teammate and a second to check that the teammate can’t see billing. Both agents open the same site. The first signs in as an administrator. The second reports that the new teammate can see the invoices.

Before you file a bug, check the name above those invoices. Two tabs in one browser profile can send the same login cookie. Both agents may have tested the administrator.

## Try the two roles without a password {#experiment}

A site can store a preference in [`localStorage`](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage). Pages at the same origin in the same profile normally share it. Put the team name `red` in one tab and read it from the other. That tests the storage arrangement without putting a credential in a script.

We ran this on a Mac with [Vapor Browser 0.14.0](https://github.com/vaportown/vapor-browser/releases/tag/v0.14.0), its [CLI connected](/docs/vapor-browser#commands), and Python 3. Both tabs open the same public page. Each gets its own temporary profile.

```sh
(
  set -e
  open_demo() {
    vapor-browser open https://vapor.town/docs --ephemeral |
      python3 -c 'import json, sys; print(json.load(sys.stdin)["tabId"])'
  }
  a=$(open_demo)
  b=$(open_demo)
  vapor-browser wait "$a" --selector h1
  vapor-browser wait "$b" --selector h1
  vapor-browser eval "$a" 'localStorage.setItem("demo-team", "red")'
  vapor-browser eval "$a" 'localStorage.getItem("demo-team")'
  vapor-browser eval "$b" 'localStorage.getItem("demo-team")'
  vapor-browser close "$a"
  vapor-browser close "$b"
)
```

Read the two `getItem` results. The first says `"red"`. The second says `null`. If the first also says `null`, the test tells you nothing about isolation. Check that the same page loaded in both tabs and that the first write succeeded.

In a shared profile, the second tab can read `"red"` too. That’s useful if one agent searches a dashboard and another follows a link from it. For the invoice test, give each role a separate profile. Check the site’s own identity display in each one. A storage test can’t tell you which user the server authorized.

## Where should the sign-in live? {#choice}

For a regression test in CI, [Playwright browser contexts](https://playwright.dev/docs/browser-contexts) let one test open an administrator’s page and a teammate’s page in isolation. Playwright documents how to [save authentication state for each role](https://playwright.dev/docs/auth). Keep those files out of Git. A copy can let someone act as the test user.

For two agents running shell commands, [agent-browser sessions](https://agent-browser.dev/sessions) can isolate browser state under separate names. Provide a name per role so both commands don’t use the default session.

For a recurring job where you need to complete sign-in yourself, [Vapor Browser](/browser) lets you take over the same WebKit tab on your Mac. Pick a named profile for each role you plan to reuse. The profile belongs to the browser. Changing from Claude Code to Codex leaves the site login in that profile.

A profile keeps site data separate. Local programs connected to Browser can use the profiles, so only connect software you trust. When a site needs verification, take over the tab yourself. Before the agent sends the invitation, have it check the organization, the signed-in user, and the address on the form again.
