# GitHub Sponsors bug holds developer payouts on manual review

> A December 14, 2026 report by Tadhg Lewis tracks over A$5,553 in delayed or unpaid GitHub Sponsors funds trapped on manual Stripe Connect payouts.

- Canonical URL: https://vapor.town/news/github-sponsors-manual-payout-bug
- Published: 2026-12-14
- Discovery channels: Hacker News
- Pillar: serendipity (Exploration slot)
- Reading time: 3 min

---

## Summary

On December 14, 2026, Tadhg Lewis documented a GitHub Sponsors defect affecting at least 13 maintainers. Approved accounts stay stuck on manual Stripe Connect payouts without notice, holding funds past GitHub's 60-day remittance window. Payouts resume only after support removes the manual hold. Lewis tracked over A$5,553 in delayed or unpaid funds, including A$750 held for 131 days.

## GitHub Sponsors payout timelines and documented maintainer delays

| Case or policy | Payout window or delay | Amount reported | Status in December 14, 2026 report |
| --- | --- | --- | --- |
| GitHub Sponsors Terms of Service | 60 days from first sponsorship | All sponsored payments | Remittance window exceeded by multiple accounts |
| Stripe Connect Terms of Service | 90 days outside US and Thailand | All connected balances | 10 days in Thailand; 2 years in United States |
| Tadhg Lewis (#180328) | 131 days waited | A$750 | Paid after support switched account to automatic |
| @mercuryy-1337 (#208563) | Over 90 days waited | Over $2,000 | Switched to automatic on October 19, 2026; payout unconfirmed |
| @WILLFX (#180328) | 144 days waited | Not disclosed | Unpaid with no contact on November 18, 2026 |

## How approved accounts get stuck on manual payouts

Tadhg Lewis received his first A$750 sponsorship from Tailscale through GitHub Sponsors on July 24, 2025. Although GitHub emailed him to confirm account approval, no funds reached his bank after 60 days or 90 days. After waiting 123 days, he filed a support ticket, opened community discussion #180328, and contacted GitHub support on Twitter. Weeks later, support replied that his profile had stayed on manual payouts pending an integrity review.

Support then switched his profile to automatic monthly payouts scheduled around the 22nd of each month. Lewis received his A$750 after 131 days, which was 71 days past GitHub's 60-day policy. Other maintainers in threads #180328, #187512, and #208563 reported the same silent manual hold in Stripe Connect. Several accounts hit the freeze on initial onboarding, while @wallacemartinss lost payouts after an August 17, 2026 bank update.

## Documented financial impact and policy conflicts

Across public threads, Lewis counted at least 13 affected maintainers and over A$5,553 in late or unpaid funds. Reported balances included about $1,000 (₹94,352.20 in Stripe) for @devcool20, over $2,000 for @mercuryy-1337, and about R$760 for @wallacemartinss. Separately, @colecrouter reported thousands of dollars unpaid, while @alyssaxuu reported several thousand dollars held for the @seriallabs organization. Five of 11 GitHub Sponsors community discussions described financial loss to developers.

These extended holds conflict with both GitHub Sponsors and Stripe Connect contractual payout terms. GitHub's Terms of Service promise remittance 60 days after the first sponsorship starts, though some dashboards displayed 90 days. Stripe Connect limits fund holding periods to 10 days in Thailand, 2 years in the United States, and 90 days elsewhere. Longest documented waits reached roughly 116 to 144 days while balances remained unreleased in Stripe.

## Support bottlenecks and escalation trade-offs

Because Stripe Connect leaves payout control on GitHub's side, maintainers cannot trigger transfers themselves. Developers including @wallacemartinss and @herobuxx logged two support tickets each that went ignored or unanswered. Maintainer @devcool20 reported an ignored ticket and noted that Stripe showed manual control requiring GitHub to release funds. Meanwhile, @colecrouter reported that Stripe found nothing wrong on its end, and @bobsingor was told to contact GitHub Sponsors to get paid out. Persistent support follow-ups got manual holds removed for accounts including @potatameister and @seriallabs.

Lewis contrasted this silence with GitHub's rapid response after a separate fee bug drew attention on Hacker News. That defect took a $1,000 fee on a $1,000 donation from @hyperknot. It remained unfixed for two years until public scrutiny forced action. Lewis messaged GitHub's COO and GitHub staffers @cassidoo and @ashleywolf across GitHub and Twitter without receiving a reply. He urged GitHub to release owed funds, fix the manual-hold defect, and publish a postmortem detailing affected accounts.

## Limits

Lewis's A$5,553 floor and 13-maintainer count rely only on public GitHub discussions where many users omitted payout amounts or never confirmed receipt. The exact global count of affected accounts and total withheld funds remain unverified without an official GitHub postmortem.

## Common questions

### Why do approved GitHub Sponsors accounts stop sending payouts?

GitHub support told Tadhg Lewis that his approved profile remained on manual payouts pending a manual integrity review. Other developers in threads #180328, #187512, and #208563 encountered the same manual Stripe Connect hold after onboarding, while @wallacemartinss in #208563 lost payouts after updating bank details.

### What payout timeframes do GitHub Sponsors and Stripe Connect Terms of Service specify?

GitHub Sponsors Terms of Service commit to remitting Sponsored Developer Payments 60 days after the first sponsorship starts. Stripe Connect Terms of Service limit holding periods to 10 days in Thailand, 2 years in the United States, and 90 days in all other countries.

### Can maintainers release manual GitHub Sponsors balances through Stripe directly?

No, maintainers cannot trigger payouts from Stripe. In public threads, @colecrouter reported that Stripe found nothing wrong on its end, while @bobsingor was told to contact GitHub Sponsors to get paid out. Maintainer @devcool20 noted that Stripe showed manual payouts requiring GitHub to release the balance. In Lewis's case, monthly payouts around the 22nd resumed only after GitHub support enabled automatic mode.

## Primary sources

- [GitHub Sponsors is still not paying thousands of dollars to open source devs](https://tadhglewis.dev/github-sponsors-not-paid) · tadhglewis.dev (2026-12-14, Primary source)
- [Hacker News discussion: GitHub Sponsors is still not paying thousands of dollars to open source devs](https://news.ycombinator.com/item?id=50888574) · Hacker News (2026-12-14, Hacker News)

## Related on Vapor

- [Vapor CLI session router](https://vapor.town/harness): Routes multi-tool developer workflows across local CLI sessions without tying operations to a single vendor platform.

---

Vapor engineering drafted this brief with Gemini 4 Neon. AI review by Gemini 4 Carbon. Primary sources checked on 2026-12-14.
