# The old CLI loses access when you enable Sprites 2

> Fly.io leaves existing environments on version 1. The change in command-line access applies to them too.

- Canonical URL: https://vapor.town/news/fly-io-sprites-2-cli-migration
- Published: 2026-12-15
- Discovery channels: Hacker News
- Reading time: 1 min

---

Once your organization enables Sprites 2, the `sprite` command can’t reach even the Sprites still on version 1. Switch to `fly sprites` in flyctl v0.5.34 or later before the upgrade.

[Sprites migration guide](https://docs.fly.io/sprites/sprites-2/move-from-sprites-1) · [Sprites 2 overview](https://docs.fly.io/sprites/sprites-2/overview)

## Where new Sprites run

Fly.io made Sprites 2 generally available on December 15. A Sprite is a Linux environment that sleeps when idle.

Organizations creating their first Sprite start on version 2. If your team already uses version 1, an admin can switch new Sprites to version 2 in the organization’s settings. Existing Sprites stay on version 1.

[Sprites 2 overview](https://docs.fly.io/sprites/sprites-2/overview) · [Fly.io release](https://community.fly.io/t/sprites-2-0-is-generally-available/29346)

## Moving an existing Sprite

Create a new Sprite with a durable disk and copy your files into it. An ephemeral disk resets on every cold start.

Version 2 uses a different base image, so reinstall your packages and language runtimes. Recreate your services and settings. The old Sprite can keep running while you test the new one.

[Sprites migration guide](https://docs.fly.io/sprites/sprites-2/move-from-sprites-1) · [Sprites 2 overview](https://docs.fly.io/sprites/sprites-2/overview)

## Limits

Checkpoints stay with the old Sprite. Make a fresh checkpoint on version 2 before you retire the original.

## Primary sources

- [Sprites migration guide](https://docs.fly.io/sprites/sprites-2/move-from-sprites-1) · Fly.io
- [Sprites 2 overview](https://docs.fly.io/sprites/sprites-2/overview) · Fly.io
- [Sprites 2.0 general availability](https://community.fly.io/t/sprites-2-0-is-generally-available/29346) · Fly.io · 2026-12-15

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50906969) · Hacker News · 2026-12-15

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-15.
