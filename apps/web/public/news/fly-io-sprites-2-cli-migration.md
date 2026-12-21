# The old CLI loses access when you enable Sprites 2

> Version 2 runs only in Virginia. On Fly.io’s Free plan, even a stopped Sprite counts toward the limit of three.

- Canonical URL: https://vapor.town/news/fly-io-sprites-2-cli-migration
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-16T02:29:52.786Z (Updated 2026-12-21T00:46:58.586Z)
- Discovery channels: Hacker News
- Reading time: 1 min

---

Enabling Sprites 2 cuts off the `sprite` CLI for the whole organization, even for Sprites 1. Fly.io advises keeping workloads on version 1 if they require its SOC 2 report or EU data processing terms.

[Sprites migration guide](https://docs.fly.io/sprites/sprites-2/move-from-sprites-1) · [Sprites 2 overview](https://docs.fly.io/sprites/sprites-2/overview)

## Where new Sprites run

Fly.io made Sprites 2 generally available on December 15. A Sprite is a Linux environment that sleeps when idle by default.

Sprites 2 runs only in Virginia (`iad`). You can’t choose another region.

Organizations creating their first Sprite start on version 2. If your team already uses version 1, an admin can switch new Sprites to version 2 in the organization’s settings. Existing Sprites stay on version 1.

[Sprites 2 overview](https://docs.fly.io/sprites/sprites-2/overview) · [Fly.io release](https://community.fly.io/t/sprites-2-0-is-generally-available/29346)

## Room for the new Sprite

Moving a workload requires a new Sprite. On the Free plan, an organization can have three in total, including any it has stopped. Trying to create a fourth returns HTTP 402 with `free_plan_limit`.

Count the Sprites in the destination organization before you start. Free organizations can’t use Fly.io’s option to set up a separate Sprites 2 organization on the same bill.

[Sprites migration guide](https://docs.fly.io/sprites/sprites-2/move-from-sprites-1) · [Sprites 2 overview](https://docs.fly.io/sprites/sprites-2/overview) · [Free plan limits and errors when creating a Sprite](https://docs.fly.io/sprites/sprites-2/troubleshooting)

## Moving an existing Sprite

Before enabling version 2, switch to `fly sprites` in flyctl v0.5.34 or later. You can use it to manage the old Sprite too.

Create a new Sprite with a durable disk. An ephemeral disk resets on every cold start. To approve your SSH key in a browser, run `ssh my-org@sprites.dev` with your organization’s slug in place of `my-org`. Until then, file transfers with `scp` and remote commands can fail with `Connection closed`.

Copy your files, then reinstall packages and language runtimes on the new base image. Recreate your services and settings. The old Sprite can keep running while you test the new one.

[Sprites migration guide](https://docs.fly.io/sprites/sprites-2/move-from-sprites-1) · [Sprites 2 overview](https://docs.fly.io/sprites/sprites-2/overview)

## Limits

Checkpoints stay with the old Sprite. Make a fresh checkpoint on version 2 before you retire the original.

## Correction

December 17, 2026. The original migration advice omitted Fly.io’s restrictions on region, SOC 2 coverage, and EU data processing terms.

## Primary sources

- [Sprites migration guide](https://docs.fly.io/sprites/sprites-2/move-from-sprites-1) · Fly.io
- [Sprites 2 overview](https://docs.fly.io/sprites/sprites-2/overview) · Fly.io
- [Free plan limits and errors when creating a Sprite](https://docs.fly.io/sprites/sprites-2/troubleshooting) · Fly.io
- [Sprites 2.0 general availability](https://community.fly.io/t/sprites-2-0-is-generally-available/29346) · Fly.io · 2026-12-15

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50906969) · Hacker News · 2026-12-15

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-21.
