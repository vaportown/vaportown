# The prompts that built Vapor

December 4–13, 2026

Our first ten days building Vapor and vapor.town, in prompts and commits.

Abridged, with the original spelling. Links go to related commits. Times follow the buildlog (UTC−4).

[Buildlog](https://vapor.town/buildlog) · [JSON](https://vapor.town/prompts.json)

## Friday, December 4

[Day in the buildlog](https://vapor.town/buildlog#day-2026-12-04)

[12:11](https://vapor.town/prompts#prompt-vp-03) · To Antigravity

> ok yeah let's build vapor. i like the idea of relying on rex for multi-machine pooling... 1. in-place swap is what i want. 2. new public repo at hraness/vapor

[Switch sessions in place](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131)

[13:30](https://vapor.town/prompts#prompt-vp-04) · To Antigravity

> assess what our general principles should be for this kind of thing like where to use each tool... goal is to maintain velocity

[Choose verification tools](https://github.com/vaportown/vaportown/commit/f8f9a563fc817aa19c2b9c0046e6840c833b8099)

[14:16](https://vapor.town/prompts#prompt-w2-p1) · To Antigravity

> yes... i like vapor-browser, as it's a standalone product that works with any agent (just happens to also work with vapor as a plugin)

[Start Vapor Browser](https://github.com/vaportown/vapor-browser/commit/65d2d1c5d15086014e2b37d7154e72ea79b4173e)

[15:30](https://vapor.town/prompts#prompt-w2-p2) · To Antigravity

> lets revisit our diagram style, which relates to our general use of icons, which is kind of all over the place (like tons of icons everywhere)

[Reduce the number of icons](https://github.com/vaportown/vaportown/commit/8bb4c34e009e28f77f01889192244ba44f0658b7)

[16:58](https://vapor.town/prompts#prompt-w3-p2) · To Antigravity

> ok lets use the euler spiral one, use this in the header and favicon and also incorporate into the readmes of the various respos

[Adopt the spiral](https://github.com/vaportown/vaportown/commit/1062fe03e4fbcfdd417f36669102090ecfe44ba2)

[17:24](https://vapor.town/prompts#prompt-w4-p1) · To Antigravity

> ok so the thing i would like to plan out and figure out how to do in vapor-mac app is like a design where i can use the mac app to dispatch tasks

[Send work from the Mac app](https://github.com/vaportown/vapor-mac/commit/38b8ddbce717b94b57baca822ccd70bfe8154220)

[19:22](https://vapor.town/prompts#prompt-vp-05) · To Antigravity

> i want to create a /buildlog on vapor.town/buildlog which documents chronologically the work and links to the commits across different related repos... use your own editorial voice to paint a narrative throughline, and encode this process so that future editors can extend what you ahve started

[Publish the first buildlog](https://github.com/vaportown/vaportown/commit/ba6aa48589dd8dfd89acaab46cb5f6b93d4549f9)

[19:37](https://vapor.town/prompts#prompt-w7-p2) · To Antigravity

> also i kinda miss the old style let's return to that in a lot of ways while preserving some of the learnings here

[Bring back the original colors](https://github.com/vaportown/vaportown/commit/06cc2debb3bbc7d5a831d3143226aa4c57382b35)

[20:18](https://vapor.town/prompts#prompt-vp-02) · To Antigravity

> this is like the subscription (and device) router... which doesn't need to be used with rex or the rest of the vapor ui because it's all designed to be modular and really meet you where you are and fit into many different shapes of coding agent setup

[Explain the router](https://github.com/vaportown/vaportown/commit/3527d2a1a7bacf4022ac397e5b5658a96df9885d)

[20:31](https://vapor.town/prompts#prompt-w8-metrics) · To Antigravity

> time from  prompt-to-merged-pr probably indicates like agent velocity and dev velocity

[Measure time to merge](https://github.com/vaportown/vaportown/commit/7dbb1f99cfb8614b356e7f249f4554fe2f576f7e)

## Saturday, December 5

[Day in the buildlog](https://vapor.town/buildlog#day-2026-12-05)

[09:51](https://vapor.town/prompts#prompt-vp-06) · To Claude Code

> right now there's some kind of notification bubble in the vapor menu bar but let's only do that when we can reliably make that a "Needs you" badge

[Add the Needs you badge](https://github.com/vaportown/vapor-mac/commit/4e957e5ff66e46b941f9f54bab1d66245fb3e024)

[18:56](https://vapor.town/prompts#prompt-vp-07) · To Antigravity

> this is a forum for your agents. the vapor app will have a plugin interface to use the board

[Sketch the Forum](https://github.com/vaportown/vapor-forum/commit/8274df03bbc0f4c1f881adcef6ba8fd5c02ca1f5)

[20:25](https://vapor.town/prompts#prompt-vp-08) · To Antigravity

> vapor is a product with a daemon, mac app, iOS app, and TUI. i want to make it so that all the app surfaces are based on a shared specification with shared business logic code and as much shared ui as possible, so that it's easy to keep all the codebases in sync, low maintenance and zero drift. but i want the uis to always be native to the platform

[Start a shared specification](https://github.com/vaportown/vapor-spec/commit/a62de3b2509ea467f48989e0580260287c5283f0)

[20:29](https://vapor.town/prompts#prompt-vp-09) · To Antigravity

> design a flexible user programmable system that can build itself over time, like this would be true self-growing software where the individual browser automation adapter layer is grown from the user's browsing activity, and it can also learn workflows.

[Record a browser workflow](https://github.com/vaportown/vapor-browser/commit/a36f9d4268dd3d1e2432636cc8a6b80013c5e9fd)

## Sunday, December 6

[Day in the buildlog](https://vapor.town/buildlog#day-2026-12-06)

[01:54](https://vapor.town/prompts#prompt-vp-11) · To Codex

> i think there could be a general concept of "fuel" across vaportown, like a normalized measure of tokens, this would be the holy grail and really the north star, as then we could use fuel as a budget and also have a more normalized way to think about effort required for different tasks

[Add fuel to the buildlog](https://github.com/vaportown/vaportown/commit/166f9be20b48905d5ef8340f3cf8d45c82ef4970)

[09:29](https://vapor.town/prompts#prompt-vp-12) · To Codex

> wondering whether it would be better to have a more flexible concept of like a goal or a mission, and iterate on that mission using this idea of fuel... a more organic form of scheduling, where it is just intermediated by an agent to decide what to do, and the intervals are dynamic based on fuel

[Give a Mission a budget](https://github.com/vaportown/vapor/commit/b66e00d345846974a5b6bb2ac39aeb9076b26bce)

## Monday, December 7

[Day in the buildlog](https://vapor.town/buildlog#day-2026-12-07)

No excerpts selected for this day.

## Tuesday, December 8

[Day in the buildlog](https://vapor.town/buildlog#day-2026-12-08)

No excerpts selected for this day.

## Wednesday, December 9

[Day in the buildlog](https://vapor.town/buildlog#day-2026-12-09)

No excerpts selected for this day.

## Thursday, December 10

[Day in the buildlog](https://vapor.town/buildlog#day-2026-12-10)

[14:13](https://vapor.town/prompts#prompt-vp-13) · To Codex

> often usage limits will run out (or other blocking issues will be encountered) when i'm busy or asleep, which results in wasted time where we could have been working (and using our intelligence budget).

[Hand off a session at a limit](https://github.com/vaportown/vapor/commit/4174b1fdcb037ce48e7e049be4db4367ea68eee0)

[16:44](https://vapor.town/prompts#prompt-vp-14) · To Codex

> One deep inspiration is Steve Yegge's Gastown... A core idea of "Missions" is that this programmable substrate can be used to model "Work Systems"... Vapor is like LangChain, or DSPy, but instead of for businesses, it's for individuals, using their personal AI subscriptions and running these systems on their personal computers.

[Publish the first work systems](https://github.com/vaportown/vaportown/commit/e90e260fc81de18a5cd204ed9036858ce7393aad)

[23:11](https://vapor.town/prompts#prompt-vp-15) · To Codex

> the ideal north star goal is for everything in vapor to be built using this malleable setup where you can basically change how everything looks by chatting with your agent, but it's still super easy for us as the authors of vapor to maintain and push updates that you can realign any forked ui with

[Share an app design](https://github.com/vaportown/vapor-mac/commit/c13ef565f82ec9eaddf7482fa56fd83c85ecb138)

## Friday, December 11

[Day in the buildlog](https://vapor.town/buildlog#day-2026-12-11)

[14:58](https://vapor.town/prompts#prompt-vp-10) · To Codex

> My dream is that there is a large community of people building workflows that can run in vapor, they publish them anywhere eg on GitHub, and there are really good registries for finding them. These workflows can be one-off tasks, or like the "seed" to build a project, or some kind of ongoing operational lifecycle or ecosystem

[Pin workflows to a revision](https://github.com/vaportown/vaportown/commit/843148dffeb88d1d953d768efd30ce5a1fb6575b)

[15:37](https://vapor.town/prompts#prompt-vp-16) · Conversation in Antigravity

> it should feel a little bit insane, a little zany, a little DIY and homebrew, like the vibe we are trying to create is the Homebrew Computer Club.

[Trace the Homebrew reference](https://github.com/vaportown/vaportown/commit/4ef2f1335eaff4b1c81550b681e07814ff0fbb53)

## Saturday, December 12

[Day in the buildlog](https://vapor.town/buildlog#day-2026-12-12)

[13:48](https://vapor.town/prompts#prompt-vp-17) · To Codex

> Goal is that if I change the product, or some referenced thing gets updated, it's easy to detect.

[Start Cumulus](https://github.com/vaportown/cumulus/commit/0997de643b8f64f0020c76b93493f415663cc10e)

## Sunday, December 13

[Day in the buildlog](https://vapor.town/buildlog#day-2026-12-13)

[15:00](https://vapor.town/prompts#prompt-vp-18) · To Codex

> i feel like if we get this apps thing right what we could be enabling is like a kind of inter-friend/collaborator internet like you could create all kinds of community spaces this way?

[Exchange apps in Spaces](https://github.com/vaportown/vaportown/commit/3d09f9c0751f94cde06dc1c24a9c2c6674c1e6eb)

[20:35](https://vapor.town/prompts#prompt-vp-19) · Conversation in Antigravity

> Web Forum on vapor.town: Separate shared store (never synced with personal Field), passkey-verified posting for subscribers, explicit copy-with-preview sharing, no Field refs or agent posting. lets actually remove this from the plans its too unrelated to the current forum stuff and instead i could just take feedabck using a custom field app and share with a small group

[Share posts in a Space](https://github.com/vaportown/vapor/commit/98f1ef4f207aafd7acb2610ecb2b35274967ae50)
