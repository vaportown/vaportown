# Building Vapor

> Live multi-slice velocity across nine Vapor repositories from Dec 4 through Dec 13, 2026: tokens, changed lines, pull requests, prompts, and hourly traffic.

The first indexed commit belongs to the terminal router on December 4. Over the next ten days, nine repositories took shape: Rust session routing, Mac and iPhone apps, a WebKit agent browser, diagrams, generative music, an agent forum, Vapor Trail usage measurement, and vapor.town. The record shows how the operator steered the agents, from rapid exchanges on the first day to longer agent runs later, set off by one-word approvals as often as by long written briefs, and which decisions became checks later changes had to pass.

- **Canonical URL**: https://vapor.town/buildlog
- **JSON Feed**: https://vapor.town/buildlog.json
- **Commits**: 1145 across 9 repositories (5.3 commits/hr)
- **Chapters**: 51 strategic waves (1145/1145 commits covered)
- **Diff Volume**: +2,658,940 / -509,555 across 16,636 file changes
- **Updated**: 2026-12-13T15:42:00Z

## How the work is steered

### Choose the checks

Fault tests exercised session swaps. Formal checks covered a small set of core behaviors.

> where to use each tool... goal is to maintain velocity

### Ask for another pass

The second audit found room to lower the web client’s gzip ceiling. Later changes had to fit inside it.

> do all of them and then audit again

### Spend the wait

While releases ran, the operator asked agents to inspect CI across the repositories. Cache and job-scope changes followed.

> while we wait can we audit ci

### Pick one reference

One choice settled the mark for the website header, favicon and repository guides.

> ok lets use the euler spiral one

### Ask how failure looks

The resulting doctor command reported daemon, pool and plugin state. Native scenarios gave reviewers failures they could replay.

> make sure we have amazing observability

A short follow-up carries earlier context. The useful instruction identifies the next decision and keeps the result available to later work.

## Daily Velocity

Multi-slice velocity across 9 repositories over 10 local calendar days. Verification architecture and CI ratchets live in [How we verify agent-written code across five layers](https://vapor.town/blog/formal-verification-and-testing).

| Day | Commits | Merged PRs | Changed lines (+ / -) | Prompts | Trail tokens | API fuel | Active hours |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Day 1 (2026-12-04) | 168 | 154 | 263,651 (+223,016 / -40,635) | 161 | 1,231,590,451 | $339.33 | 12/24 |
| Day 2 (2026-12-05) | 72 | 71 | 228,975 (+207,452 / -21,523) | 68 | 1,346,576,549 | $677.23 | 12/24 |
| Day 3 (2026-12-06) | 95 | 94 | 879,982 (+855,664 / -24,318) | 29 | 2,893,321,612 | $1411.56 | 11/24 |
| Day 4 (2026-12-07) | 87 | 87 | 222,294 (+181,836 / -40,458) | 58 | 1,270,458,947 | $583.08 | 21/24 |
| Day 5 (2026-12-08) | 90 | 90 | 153,281 (+140,532 / -12,749) | 83 | 645,692,235 | $277.58 | 22/24 |
| Day 6 (2026-12-09) | 149 | 149 | 243,466 (+217,270 / -26,196) | 222 | 1,189,425,949 | $477.88 | 23/24 |
| Day 7 (2026-12-10) | 151 | 151 | 220,981 (+188,633 / -32,348) | 121 | 1,645,440,465 | $640.37 | 20/24 |
| Day 8 (2026-12-11) | 143 | 143 | 259,874 (+210,662 / -49,212) | 65 | 1,046,725,142 | $485.91 | 22/24 |
| Day 9 (2026-12-12) | 92 | 92 | 148,941 (+114,345 / -34,596) | 119 | 8,392,773,874 | $4375.65 | 18/24 |
| Day 10 (2026-12-13) | 98 | 98 | 547,050 (+319,530 / -227,520) | 28 | 246,149,733 | $117.55 | 12/24 |

## Traffic by Project and Day

| Project | 2026-12-04 | 2026-12-05 | 2026-12-06 | 2026-12-07 | 2026-12-08 | 2026-12-09 | 2026-12-10 | 2026-12-11 | 2026-12-12 | 2026-12-13 | Total lines | Total PRs |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| vaportown | 156,597 (60c / 58 PR) | 74,145 (25c / 25 PR) | 82,654 (30c / 30 PR) | 134,967 (33c / 33 PR) | 14,799 (15c / 15 PR) | 86,430 (31c / 31 PR) | 29,906 (14c / 14 PR) | 188,644 (34c / 34 PR) | 55,853 (24c / 24 PR) | 484,956 (23c / 23 PR) | 1,308,951 | 287 |
| vapor-mac | 18,846 (20c / 19 PR) | 26,260 (15c / 15 PR) | 717,578 (7c / 7 PR) | 20,641 (23c / 23 PR) | 34,644 (25c / 25 PR) | 40,510 (35c / 35 PR) | 49,958 (58c / 58 PR) | 12,176 (42c / 42 PR) | 21,989 (21c / 21 PR) | 21,198 (30c / 30 PR) | 963,800 | 275 |
| vapor | 49,818 (38c / 32 PR) | 23,477 (6c / 6 PR) | 58,407 (29c / 29 PR) | 17,901 (21c / 21 PR) | 89,462 (31c / 31 PR) | 95,866 (66c / 66 PR) | 104,114 (62c / 62 PR) | 54,878 (46c / 46 PR) | 32,756 (36c / 36 PR) | 30,065 (33c / 33 PR) | 556,744 | 362 |
| vapor-browser | 14,078 (22c / 21 PR) | 92,205 (10c / 10 PR) | 7,081 (7c / 7 PR) | 11,604 (2c / 2 PR) | 4,252 (4c / 4 PR) | 19,869 (10c / 10 PR) | 4,773 (3c / 3 PR) | 29 (1c / 1 PR) | 33,192 (4c / 4 PR) | 3,228 (5c / 5 PR) | 190,311 | 67 |
| vapor-trail | 0 | 0 | 7,050 (6c / 5 PR) | 26,069 (5c / 5 PR) | 2,956 (6c / 6 PR) | 149 (4c / 4 PR) | 31,555 (11c / 11 PR) | 2,639 (14c / 14 PR) | 364 (2c / 2 PR) | 3,537 (3c / 3 PR) | 74,319 | 50 |
| vapor-music | 15,229 (3c / 2 PR) | 11,514 (7c / 7 PR) | 4,992 (6c / 6 PR) | 0 | 7,162 (8c / 8 PR) | 608 (1c / 1 PR) | 0 | 1,467 (3c / 3 PR) | 4,354 (3c / 3 PR) | 318 (1c / 1 PR) | 45,644 | 31 |
| vapor-forum | 0 | 1,028 (4c / 3 PR) | 1,105 (5c / 5 PR) | 11,112 (3c / 3 PR) | 6 (1c / 1 PR) | 5 (1c / 1 PR) | 0 | 37 (2c / 2 PR) | 339 (1c / 1 PR) | 843 (2c / 2 PR) | 14,475 | 18 |
| vapor-diagrams | 3,830 (9c / 8 PR) | 205 (2c / 2 PR) | 579 (3c / 3 PR) | 0 | 0 | 29 (1c / 1 PR) | 675 (3c / 3 PR) | 4 (1c / 1 PR) | 94 (1c / 1 PR) | 2,905 (1c / 1 PR) | 8,321 | 20 |
| vapor-plugin-claude-reset | 5,253 (16c / 14 PR) | 141 (3c / 3 PR) | 536 (2c / 2 PR) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5,930 | 19 |

## Hourly Traffic by Day

### Day 1 (2026-12-04)

| Hour | Commits | PRs | Changed lines | Prompts | Trail tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 12:00 | 4 | 0 | 17,589 | 8 | 14,565,629 |
| 13:00 | 6 | 1 | 24,166 | 16 | 29,367,113 |
| 14:00 | 10 | 8 | 21,777 | 15 | 50,745,843 |
| 15:00 | 14 | 13 | 15,884 | 11 | 46,141,599 |
| 16:00 | 20 | 19 | 25,379 | 19 | 72,461,965 |
| 17:00 | 18 | 18 | 27,603 | 13 | 47,849,479 |
| 18:00 | 29 | 29 | 26,281 | 11 | 66,527,322 |
| 19:00 | 30 | 30 | 30,063 | 25 | 83,072,771 |
| 20:00 | 8 | 7 | 26,384 | 12 | 377,111,930 |
| 21:00 | 10 | 10 | 21,336 | 7 | 237,772,977 |
| 22:00 | 12 | 12 | 16,949 | 16 | 109,765,484 |
| 23:00 | 7 | 7 | 10,240 | 8 | 96,208,339 |

### Day 2 (2026-12-05)

| Hour | Commits | PRs | Changed lines | Prompts | Trail tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 00:00 | 7 | 7 | 11,741 | 13 | 222,972,950 |
| 01:00 | 2 | 2 | 1,424 | 2 | 12,541,903 |
| 09:00 | 7 | 7 | 2,203 | 8 | 213,307,698 |
| 10:00 | 5 | 5 | 7,648 | 7 | 322,049,008 |
| 11:00 | 5 | 5 | 28,040 | 0 | 0 |
| 12:00 | 10 | 10 | 18,732 | 3 | 125,143,041 |
| 13:00 | 2 | 2 | 944 | 0 | 0 |
| 18:00 | 2 | 2 | 86 | 6 | 71,451,475 |
| 19:00 | 13 | 12 | 29,230 | 7 | 194,764,447 |
| 20:00 | 10 | 10 | 11,288 | 14 | 102,667,030 |
| 21:00 | 5 | 5 | 30,056 | 3 | 4,982,298 |
| 23:00 | 4 | 4 | 87,583 | 5 | 76,696,699 |

### Day 3 (2026-12-06)

| Hour | Commits | PRs | Changed lines | Prompts | Trail tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 00:00 | 10 | 10 | 24,809 | 3 | 95,934,245 |
| 01:00 | 15 | 15 | 22,633 | 2 | 12,526,150 |
| 02:00 | 19 | 18 | 20,986 | 6 | 308,859,285 |
| 03:00 | 19 | 19 | 31,661 | 2 | 23,031,448 |
| 04:00 | 8 | 8 | 6,520 | 0 | 0 |
| 06:00 | 1 | 1 | 714,991 | 0 | 0 |
| 09:00 | 8 | 8 | 9,921 | 10 | 375,006,439 |
| 10:00 | 6 | 6 | 4,597 | 1 | 1,734,669 |
| 21:00 | 4 | 4 | 12,642 | 5 | 2,076,229,376 |
| 22:00 | 4 | 4 | 13,265 | 0 | 0 |
| 23:00 | 1 | 1 | 17,957 | 0 | 0 |

### Day 4 (2026-12-07)

| Hour | Commits | PRs | Changed lines | Prompts | Trail tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 00:00 | 1 | 1 | 65 | 0 | 0 |
| 03:00 | 3 | 3 | 678 | 0 | 0 |
| 04:00 | 4 | 4 | 1,295 | 0 | 0 |
| 05:00 | 2 | 2 | 581 | 0 | 0 |
| 06:00 | 1 | 1 | 146 | 0 | 0 |
| 08:00 | 1 | 1 | 859 | 0 | 0 |
| 09:00 | 1 | 1 | 269 | 0 | 0 |
| 10:00 | 2 | 2 | 56 | 5 | 155,180,769 |
| 11:00 | 3 | 3 | 9,982 | 2 | 38,068,397 |
| 12:00 | 4 | 4 | 2,439 | 6 | 60,959,957 |
| 13:00 | 4 | 4 | 11,490 | 0 | 0 |
| 14:00 | 3 | 3 | 183 | 0 | 0 |
| 15:00 | 1 | 1 | 23 | 0 | 0 |
| 16:00 | 1 | 1 | 16 | 0 | 0 |
| 17:00 | 4 | 4 | 762 | 11 | 460,042,528 |
| 18:00 | 6 | 6 | 10,767 | 0 | 0 |
| 19:00 | 8 | 8 | 2,697 | 8 | 57,761,582 |
| 20:00 | 6 | 6 | 7,316 | 10 | 124,878,866 |
| 21:00 | 13 | 13 | 22,190 | 9 | 121,690,229 |
| 22:00 | 15 | 15 | 143,932 | 5 | 160,202,529 |
| 23:00 | 4 | 4 | 6,548 | 2 | 91,674,090 |

### Day 5 (2026-12-08)

| Hour | Commits | PRs | Changed lines | Prompts | Trail tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 00:00 | 9 | 9 | 7,435 | 0 | 0 |
| 01:00 | 6 | 6 | 7,636 | 0 | 0 |
| 02:00 | 1 | 1 | 83 | 0 | 0 |
| 03:00 | 0 | 0 | 0 | 1 | 414,823 |
| 06:00 | 2 | 2 | 7,175 | 0 | 0 |
| 07:00 | 1 | 1 | 128 | 0 | 0 |
| 08:00 | 1 | 1 | 3,393 | 0 | 0 |
| 09:00 | 1 | 1 | 75 | 1 | 16,648,458 |
| 10:00 | 10 | 10 | 9,815 | 21 | 71,057,585 |
| 11:00 | 0 | 0 | 0 | 4 | 196,353 |
| 12:00 | 1 | 1 | 96 | 0 | 0 |
| 13:00 | 1 | 1 | 8,183 | 3 | 96,317,686 |
| 14:00 | 5 | 5 | 4,184 | 16 | 94,890,937 |
| 15:00 | 5 | 5 | 16,073 | 0 | 0 |
| 16:00 | 7 | 7 | 23,932 | 9 | 127,403,031 |
| 17:00 | 5 | 5 | 7,691 | 1 | 15,584,836 |
| 18:00 | 5 | 5 | 10,339 | 0 | 0 |
| 19:00 | 1 | 1 | 16 | 3 | 43,456,523 |
| 20:00 | 3 | 3 | 11,853 | 1 | 1,031,002 |
| 21:00 | 16 | 16 | 18,009 | 15 | 176,881,482 |
| 22:00 | 6 | 6 | 11,831 | 8 | 1,809,519 |
| 23:00 | 4 | 4 | 5,334 | 0 | 0 |

### Day 6 (2026-12-09)

| Hour | Commits | PRs | Changed lines | Prompts | Trail tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 00:00 | 3 | 3 | 1,013 | 15 | 20,756,636 |
| 01:00 | 6 | 6 | 10,698 | 0 | 0 |
| 02:00 | 4 | 4 | 5,512 | 0 | 0 |
| 03:00 | 2 | 2 | 516 | 0 | 0 |
| 04:00 | 1 | 1 | 28 | 0 | 0 |
| 05:00 | 5 | 5 | 11,796 | 0 | 0 |
| 06:00 | 1 | 1 | 237 | 0 | 0 |
| 08:00 | 0 | 0 | 0 | 14 | 124,308,130 |
| 09:00 | 8 | 8 | 3,345 | 17 | 75,996,863 |
| 10:00 | 10 | 10 | 12,995 | 0 | 0 |
| 11:00 | 3 | 3 | 1,320 | 0 | 0 |
| 12:00 | 4 | 4 | 4,026 | 2 | 6,425,080 |
| 13:00 | 7 | 7 | 2,016 | 12 | 101,358,685 |
| 14:00 | 10 | 10 | 15,909 | 17 | 121,560,087 |
| 15:00 | 12 | 12 | 24,245 | 1 | 160,020 |
| 16:00 | 9 | 9 | 32,301 | 2 | 6,533,335 |
| 17:00 | 5 | 5 | 1,010 | 11 | 135,876,900 |
| 18:00 | 9 | 9 | 23,806 | 7 | 94,654,793 |
| 19:00 | 6 | 6 | 17,672 | 16 | 69,414,922 |
| 20:00 | 15 | 15 | 17,785 | 16 | 60,565,863 |
| 21:00 | 10 | 10 | 40,997 | 10 | 133,861,979 |
| 22:00 | 15 | 15 | 12,131 | 74 | 149,941,837 |
| 23:00 | 4 | 4 | 4,108 | 8 | 88,010,819 |

### Day 7 (2026-12-10)

| Hour | Commits | PRs | Changed lines | Prompts | Trail tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 00:00 | 4 | 4 | 5,760 | 4 | 9,578,810 |
| 01:00 | 2 | 2 | 3,171 | 1 | 187,198 |
| 02:00 | 2 | 2 | 7,607 | 0 | 0 |
| 03:00 | 1 | 1 | 8,157 | 0 | 0 |
| 04:00 | 3 | 3 | 3,779 | 0 | 0 |
| 08:00 | 12 | 12 | 81,079 | 38 | 524,877,752 |
| 09:00 | 8 | 8 | 3,941 | 9 | 59,461,086 |
| 10:00 | 8 | 8 | 9,747 | 3 | 35,069,005 |
| 11:00 | 9 | 9 | 5,859 | 0 | 0 |
| 12:00 | 9 | 9 | 8,059 | 0 | 0 |
| 13:00 | 10 | 10 | 38,372 | 3 | 14,590,946 |
| 14:00 | 14 | 14 | 9,633 | 24 | 162,685,339 |
| 15:00 | 14 | 14 | 7,127 | 0 | 0 |
| 16:00 | 11 | 11 | 9,544 | 5 | 63,795,157 |
| 17:00 | 14 | 14 | 4,479 | 11 | 221,251,536 |
| 18:00 | 6 | 6 | 2,481 | 0 | 0 |
| 19:00 | 11 | 11 | 4,216 | 0 | 0 |
| 20:00 | 7 | 7 | 6,866 | 0 | 0 |
| 22:00 | 0 | 0 | 0 | 8 | 233,160,957 |
| 23:00 | 6 | 6 | 1,104 | 15 | 320,782,679 |

### Day 8 (2026-12-11)

| Hour | Commits | PRs | Changed lines | Prompts | Trail tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 00:00 | 10 | 10 | 4,345 | 3 | 16,310,284 |
| 01:00 | 11 | 11 | 5,624 | 0 | 0 |
| 02:00 | 6 | 6 | 2,626 | 8 | 1,072,187 |
| 03:00 | 6 | 6 | 5,018 | 0 | 0 |
| 04:00 | 4 | 4 | 228 | 0 | 0 |
| 05:00 | 4 | 4 | 6,160 | 12 | 95,215,179 |
| 06:00 | 3 | 3 | 5,858 | 0 | 0 |
| 08:00 | 0 | 0 | 0 | 1 | 162,351,474 |
| 09:00 | 9 | 9 | 161,283 | 9 | 55,744,724 |
| 10:00 | 8 | 8 | 5,948 | 4 | 63,222,760 |
| 11:00 | 4 | 4 | 6,705 | 0 | 0 |
| 12:00 | 1 | 1 | 2,208 | 0 | 0 |
| 13:00 | 4 | 4 | 4,071 | 7 | 169,745,188 |
| 14:00 | 7 | 7 | 2,837 | 6 | 50,422,667 |
| 15:00 | 5 | 5 | 10,239 | 3 | 51,838,891 |
| 16:00 | 15 | 15 | 12,337 | 1 | 67,147,462 |
| 17:00 | 6 | 6 | 6,571 | 3 | 253,291,145 |
| 18:00 | 9 | 9 | 5,735 | 1 | 3,825,564 |
| 19:00 | 6 | 6 | 4,060 | 3 | 30,526,680 |
| 20:00 | 13 | 13 | 3,431 | 4 | 26,010,937 |
| 21:00 | 6 | 6 | 728 | 0 | 0 |
| 22:00 | 6 | 6 | 3,862 | 0 | 0 |

### Day 9 (2026-12-12)

| Hour | Commits | PRs | Changed lines | Prompts | Trail tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 00:00 | 0 | 0 | 0 | 9 | 71,595,687 |
| 01:00 | 7 | 7 | 6,207 | 9 | 894,998,815 |
| 02:00 | 8 | 8 | 2,024 | 17 | 341,498,974 |
| 03:00 | 8 | 8 | 6,535 | 4 | 20,039,131 |
| 04:00 | 6 | 6 | 4,318 | 2 | 8,816,796 |
| 05:00 | 3 | 3 | 540 | 2 | 12,811,025 |
| 06:00 | 5 | 5 | 7,562 | 3 | 8,726,746 |
| 09:00 | 2 | 2 | 580 | 25 | 765,682,630 |
| 10:00 | 8 | 8 | 7,128 | 6 | 40,914,112 |
| 13:00 | 1 | 1 | 348 | 10 | 126,979,093 |
| 14:00 | 10 | 10 | 4,687 | 4 | 76,938,218 |
| 15:00 | 2 | 2 | 2,589 | 0 | 0 |
| 18:00 | 1 | 1 | 2,874 | 8 | 3,882,766,131 |
| 19:00 | 5 | 5 | 7,719 | 9 | 285,620,830 |
| 20:00 | 8 | 8 | 35,026 | 2 | 97,672,080 |
| 21:00 | 6 | 6 | 12,163 | 5 | 801,112,118 |
| 22:00 | 7 | 7 | 9,955 | 4 | 956,601,488 |
| 23:00 | 5 | 5 | 38,686 | 0 | 0 |

### Day 10 (2026-12-13)

| Hour | Commits | PRs | Changed lines | Prompts | Trail tokens |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 00:00 | 6 | 6 | 2,414 | 0 | 0 |
| 01:00 | 7 | 7 | 31,594 | 0 | 0 |
| 02:00 | 5 | 5 | 8,445 | 0 | 0 |
| 03:00 | 8 | 8 | 7,582 | 0 | 0 |
| 04:00 | 7 | 7 | 24,016 | 0 | 0 |
| 05:00 | 6 | 6 | 3,847 | 0 | 0 |
| 06:00 | 8 | 8 | 31,331 | 0 | 0 |
| 07:00 | 11 | 11 | 13,511 | 0 | 0 |
| 08:00 | 10 | 10 | 5,068 | 0 | 0 |
| 09:00 | 7 | 7 | 266,550 | 7 | 47,154,137 |
| 10:00 | 14 | 14 | 142,452 | 16 | 189,551,591 |
| 11:00 | 9 | 9 | 10,240 | 5 | 9,444,005 |

## 01. Start with a session that survives a swap

**Strategy:** The router had to switch subscriptions while the terminal session stayed open.

_Window: 2026-12-04T12:28:40-04:00 → 2026-12-04T14:07:59-04:00 · 12 commits across vapor, vaportown, vapor-plugin-claude-reset_

The first commits fixed the contract between the terminal and its providers. Simulations could then test a lost connection or an account swap while other work proceeded on the website and the provider plugin.

### Operator Prompts

> "ok yeah let's build vapor. i like the idea of relying on rex for multi-machine pooling... 1. in-place swap is what i want. 2. new public repo at hraness/vapor" — _12:11 (77w prompt excerpt · Define the task)_

> "assess what our general principles should be for this kind of thing like where to use each tool... goal is to maintain velocity" — _13:30 (104w prompt excerpt · Choose the checks)_

### Key Inflection Points

- **Frozen contracts & Kani/TLA+/Lean 4 core** ([vapor@65a4184](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31)): Establishes vapor-core, vapor-vt, multi-provider adapters, and bounded formal models in one foundational wave.
- **Deterministic simulation & in-place PTY swap** ([vapor@55df16d](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131)): Pairs vapor-sim (DST + TLA+ trace checking) with vapord and live account rotation inside running terminal sessions.
- **Fullstack Cloudflare Worker web surface** ([vaportown@d8bc9f3](https://github.com/vaportown/vaportown/commit/d8bc9f3c8dfc584490e357cc5c1ffcabd8233eae)): Brings up vapor.town with Swiss-grid docs, auth state machine, and Lean-vs-TS differential testing.
- **Native usage probers & plugin seam** ([vapor#1](https://github.com/vaportown/vapor/pull/1)): Adds native Claude/Codex probers, Codex auto-reset claiming, and the external lifecycle hook boundary.

### Commits

- `2026-12-04T12:28:40-04:00` **vapor** [`849ebed`](https://github.com/vaportown/vapor/commit/849ebed10b8ba67ddbf7aad361658f989d840691) — Wave 0: scaffold vapor workspace, frozen contracts, and tiered CI
- `2026-12-04T12:41:54-04:00` **vapor** [`65a4184`](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31) — Wave 1: vapor-core, vapor-vt (+Kani), vapor-providers (Claude/Codex/Agy), TLA+ specs, Lean 4 proofs
- `2026-12-04T12:50:49-04:00` **vapor** [`55df16d`](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131) — Wave 2: vapor-sim (DST + TLA+ trace check), vapord (HTTP/WS/UDS), vapor CLI (in-place PTY swap)
- `2026-12-04T12:57:08-04:00` **vaportown** [`7db0f52`](https://github.com/vaportown/vaportown/commit/7db0f52f809c49c282bc397604b220bc281d5c80) — chore: scaffold Wave 0 workspace, frozen contracts, and FSL-1.1-MIT license
- `2026-12-04T13:08:41-04:00` **vaportown** [`d8bc9f3`](https://github.com/vaportown/vaportown/commit/d8bc9f3c8dfc584490e357cc5c1ffcabd8233eae) — feat: implement Wave 1 fullstack Cloudflare Worker, Swiss-grid docs, auth, TLA+/Lean 4/DST/PBT verification, and CI
- `2026-12-04T13:21:18-04:00` **vapor** [`296cadc`](https://github.com/vaportown/vapor/commit/296cadc23d1f30592dcad78edf08570113536785) — Wave 3: SOTA hybrid Ratatui + tiny-skia Kitty Graphics TUI, full profile importer, usage prober, release CI
- `2026-12-04T13:22:31-04:00` **vaportown** [`1be6430`](https://github.com/vaportown/vaportown/commit/1be64304abfffba310951fcf8f9cf3f66f875581) — fix(ci): pin exact SHA-256 for tla2tools.jar v1.8.0 (#1) ([PR #1](https://github.com/vaportown/vaportown/pull/1))
- `2026-12-04T13:26:12-04:00` **vapor** [`657ef12`](https://github.com/vaportown/vapor/commit/657ef1245e75571fc3467087f475000567b40e4c) — Remove legacy diocles references; make vapor pool import discover standard Claude/Codex/Antigravity sign-ins
- `2026-12-04T13:40:08-04:00` **vapor** [`45ae6cc`](https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17) — Add AGENTS.md verification policy, vapor-tui PBT suite, DST TUI chaos tests, and OSC 8 sanitization fix
- `2026-12-04T13:57:55-04:00` **vapor-plugin-claude-reset** [`ace46f0`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/ace46f0e60bd9cd6f4978c52ad9157556dad7011) — Initial implementation of vapor-plugin-claude-reset
- `2026-12-04T14:00:25-04:00` **vaportown** [`f8f9a56`](https://github.com/vaportown/vaportown/commit/f8f9a563fc817aa19c2b9c0046e6840c833b8099) — chore: encode 5% verification policy in AGENTS.md and add boundary PBT + Worker HTTP integration tests (#2) ([PR #2](https://github.com/vaportown/vaportown/pull/2))
- `2026-12-04T14:07:59-04:00` **vapor** [`1495d76`](https://github.com/vaportown/vapor/commit/1495d768469c04f8b70c10454158737bd79db1c5) — Add native Claude/Codex probers, Codex auto-reset claiming, and lifecycle plugin seam (#1) ([PR #1](https://github.com/vaportown/vapor/pull/1))

## 02. Give the browser its own home

**Strategy:** Any agent could use the browser through the same interface.

_Window: 2026-12-04T14:12:44-04:00 → 2026-12-04T15:56:44-04:00 · 22 commits across vapor-plugin-claude-reset, vapor-browser, vaportown, vapor, vapor-diagrams_

The WebKit browser became a standalone tool. Two more extractions followed. Diagrams moved to a small SVG library, and recurring website elements moved into shared components.

### Operator Prompts

> "yes... i like vapor-browser, as it's a standalone product that works with any agent (just happens to also work with vapor as a plugin)" — _14:16 (113w prompt excerpt · Keep it standalone)_

> "lets revisit our diagram style, which relates to our general use of icons, which is kind of all over the place (like tons of icons everywhere)" — _15:30 (119w prompt excerpt · Simplify the visuals)_

### Key Inflection Points

- **Standalone WKWebView browser daemon** ([vapor-browser@65d2d1c](https://github.com/vaportown/vapor-browser/commit/65d2d1c5d15086014e2b37d7154e72ea79b4173e)): Launches vapor-browser with an MCP server, 9-agent config, TLA+ protocol model, and deterministic simulation.
- **Zero-dependency inline SVG engine** ([vapor-diagrams@3c76ca8](https://github.com/vaportown/vapor-diagrams/commit/3c76ca8ee66dd570f6f9972a5364ed510542b763)): Extracts vapor-diagrams with OpenMono Nerd dual-mode icons and replaces Mermaid across the suite.
- **Shared @vaportown/ui design system** ([vaportown#6](https://github.com/vaportown/vaportown/pull/6)): Ships React Aria primitives, sticky navigation, Cmd+K command palette, keyboard chords, and /lab.
- **Fleet-wide Tufte/Alexander clarity pass** ([vaportown#8](https://github.com/vaportown/vaportown/pull/8)): Drops decorative grid/box chartjunk, standardizes sparse semantic icons, and simplifies homepage copy.

### Commits

- `2026-12-04T14:12:44-04:00` **vapor-plugin-claude-reset** [`ed1c325`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/ed1c325ddf300e45d33520a0e8705191775fed55) — Remove personal path/URL references ahead of public visibility
- `2026-12-04T14:27:38-04:00` **vapor-browser** [`65d2d1c`](https://github.com/vaportown/vapor-browser/commit/65d2d1c5d15086014e2b37d7154e72ea79b4173e) — Initial implementation of vapor-browser: macOS WKWebView daemon, MCP server, 9-agent config, TLA+ specs, and DST
- `2026-12-04T14:29:25-04:00` **vapor-plugin-claude-reset** [`2125cd6`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/2125cd6e0035d991ec04fe74f2c2537c99b1ffb8) — Add TLA+ formal spec, trace validator, 100-seed DST suite, MIT license, and GitHub Actions CI (#1) ([PR #1](https://github.com/vaportown/vapor-plugin-claude-reset/pull/1))
- `2026-12-04T14:33:28-04:00` **vaportown** [`a201467`](https://github.com/vaportown/vaportown/commit/a2014676ed1a5ef0f6edde466eabd7a3d22f0b0c) — feat(web): OpenMono Nerd monospace design, Shiki + Pele Mermaid renderer, and hraness/vapor docs (#3) ([PR #3](https://github.com/vaportown/vaportown/pull/3))
- `2026-12-04T14:42:14-04:00` **vaportown** [`0c31a15`](https://github.com/vaportown/vaportown/commit/0c31a154ea6d676e72c4342efa4762ddc1cfdf4f) — feat(analytics): production-only, cookieless PostHog integration (#4) ([PR #4](https://github.com/vaportown/vaportown/pull/4))
- `2026-12-04T14:44:30-04:00` **vapor** [`03f8c16`](https://github.com/vaportown/vapor/commit/03f8c1656e2c06c437fb349801ffcf66e4d4a1e7) — Editorial README overhaul and code-generated Vapor Town architecture SVGs (#2) ([PR #2](https://github.com/vaportown/vapor/pull/2))
- `2026-12-04T14:44:39-04:00` **vapor-browser** [`cc92a0d`](https://github.com/vaportown/vapor-browser/commit/cc92a0de439715cc346485054eab5af1ea72227e) — Editorial README overhaul and code-generated Vapor Town architecture SVGs (#1) ([PR #1](https://github.com/vaportown/vapor-browser/pull/1))
- `2026-12-04T14:44:50-04:00` **vapor-plugin-claude-reset** [`1ffdfa9`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/1ffdfa91442ab3b48b97d957b107364f1427607e) — Editorial README overhaul and code-generated Vapor Town architecture SVGs (#2) ([PR #2](https://github.com/vaportown/vapor-plugin-claude-reset/pull/2))
- `2026-12-04T15:13:06-04:00` **vapor-diagrams** [`3c76ca8`](https://github.com/vaportown/vapor-diagrams/commit/3c76ca8ee66dd570f6f9972a5364ed510542b763) — Initial implementation of vapor-diagrams: zero-dep TypeScript SVG engine, OpenMono Nerd dual-mode icons, catalog, CLI, and tests
- `2026-12-04T15:15:14-04:00` **vaportown** [`24cfcd4`](https://github.com/vaportown/vaportown/commit/24cfcd4f4b0ce335b29f6ee82d3a7e504f714534) — feat(ui): shared @vaportown/ui React Aria design system, sticky nav, Cmd+K palette, shortcuts, and /lab (#6) ([PR #6](https://github.com/vaportown/vaportown/pull/6))
- `2026-12-04T15:16:00-04:00` **vapor** [`fe4eb43`](https://github.com/vaportown/vapor/commit/fe4eb43dd026f9f9e1af9365c8ddcb7bd2d08dd6) — Generate architecture SVGs from shared vapor-diagrams (#3) ([PR #3](https://github.com/vaportown/vapor/pull/3))
- `2026-12-04T15:16:04-04:00` **vapor-browser** [`84c1787`](https://github.com/vaportown/vapor-browser/commit/84c1787224aa18323d5f7bdca031af1533101ad2) — Generate architecture SVGs from shared vapor-diagrams (#2) ([PR #2](https://github.com/vaportown/vapor-browser/pull/2))
- `2026-12-04T15:16:10-04:00` **vapor-plugin-claude-reset** [`84a0fe2`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/84a0fe2d32b137e31148809730e5f1d59e54e1f6) — Generate architecture SVGs from shared vapor-diagrams (#3) ([PR #3](https://github.com/vaportown/vapor-plugin-claude-reset/pull/3))
- `2026-12-04T15:20:12-04:00` **vaportown** [`8df095a`](https://github.com/vaportown/vaportown/commit/8df095a2e956f7041a3c672c2d63666f9e6e3649) — fix(ui): export ./src/index.ts directly so production deploy vite build needs no prebuilt dist (#7) ([PR #7](https://github.com/vaportown/vaportown/pull/7))
- `2026-12-04T15:20:23-04:00` **vaportown** [`a442a53`](https://github.com/vaportown/vaportown/commit/a442a537fa8b0c0013f6652039a5f1d3c2848420) — Replace pele/Mermaid with vapor-diagrams (OpenMono Nerd inline SVGs) (#5) ([PR #5](https://github.com/vaportown/vaportown/pull/5))
- `2026-12-04T15:43:47-04:00` **vapor-diagrams** [`091a797`](https://github.com/vaportown/vapor-diagrams/commit/091a797640aa91ef6223617707e74576039a5474) — feat: Tufte/Alexander diagram clarity pass — drop grid/box chartjunk, 20px sparse card icons (#1) ([PR #1](https://github.com/vaportown/vapor-diagrams/pull/1))
- `2026-12-04T15:44:09-04:00` **vapor-browser** [`9a6d409`](https://github.com/vaportown/vapor-browser/commit/9a6d409d104d0cc28832b25e98a52e9592529140) — v1.1: CLI-first skill, scoped snapshots, error diagnostics, hybrid vision, auto-start daemon, and paper-cut fixes (#3) ([PR #3](https://github.com/vaportown/vapor-browser/pull/3))
- `2026-12-04T15:44:14-04:00` **vapor** [`dc555ca`](https://github.com/vaportown/vapor/commit/dc555cabec1c20bb20f6a0320d246d948c7e55bb) — docs(diagrams): regenerate architecture SVGs with Tufte/Alexander clarity pass (#4) ([PR #4](https://github.com/vaportown/vapor/pull/4))
- `2026-12-04T15:46:13-04:00` **vapor-plugin-claude-reset** [`fe3ad65`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/fe3ad65989ff34f8e7f0cdf38b527d32487f6ab2) — docs(diagrams): regenerate architecture SVGs with Tufte/Alexander clarity pass (#4) ([PR #4](https://github.com/vaportown/vapor-plugin-claude-reset/pull/4))
- `2026-12-04T15:46:53-04:00` **vapor-browser** [`17ad4da`](https://github.com/vaportown/vapor-browser/commit/17ad4da276177618eea9023196f59b58f0cc14cd) — docs(diagrams): regenerate architecture SVGs with Tufte/Alexander clarity pass (#4) ([PR #4](https://github.com/vaportown/vapor-browser/pull/4))
- `2026-12-04T15:47:10-04:00` **vaportown** [`8bb4c34`](https://github.com/vaportown/vaportown/commit/8bb4c34e009e28f77f01889192244ba44f0658b7) — feat(design): Alexander/Tufte clarity pass, optical NerdGlyph scale, sparse semantic icons, and cleaner vapor-diagrams (#8) ([PR #8](https://github.com/vaportown/vaportown/pull/8))
- `2026-12-04T15:56:44-04:00` **vaportown** [`22eb6db`](https://github.com/vaportown/vaportown/commit/22eb6dbedce08bebafcc395a84ab7955b827b662) — feat(web): product-first primary diagram, plain-English language pass, and homepage cleanup (#9) ([PR #9](https://github.com/vaportown/vaportown/pull/9))

## 03. Make the native tools installable

**Strategy:** Signing, notarization and updates gave the Mac tools a path onto someone else’s machine.

_Window: 2026-12-04T16:08:03-04:00 → 2026-12-04T17:14:33-04:00 · 29 commits across vapor-browser, vaportown, vapor-plugin-claude-reset, vapor, vapor-mac, vapor-diagrams_

The Mac companion first appears in this wave. While release work ran, the operator asked for a CI audit and chose the Euler spiral that later appeared in the site header, favicon and repository guides.

### Operator Prompts

> "while we wait can we audit ci and make sure it's as efficient as possible really need to keep an eye on ci speed across all vapor repos" — _16:28 (41w prompt excerpt · Audit while waiting)_

> "ok lets use the euler spiral one, use this in the header and favicon and also incorporate into the readmes of the various respos" — _16:58 (69w prompt excerpt · Choose the mark)_

### Key Inflection Points

- **Signed, notarized macOS releases & Sparkle 2** ([vapor-browser#10](https://github.com/vaportown/vapor-browser/pull/10)): Migrates native Swift apps to zero-Xcode curl installers, Apple notarization, and shared Sparkle 2 auto-updates.
- **Birth of Vapor.app (vapor-mac)** ([vapor-mac#1](https://github.com/vaportown/vapor-mac/pull/1)): Ships the initial macOS 14+ menu bar companion, .app bundler, installer, and Linux-first Swift CI.
- **Canonical Euler Spiral brand adoption** ([vaportown#18](https://github.com/vaportown/vaportown/pull/18)): Locks in the Fresnel Clothoid Euler Spiral mark and propagates it to headers, favicons, and all repo READMEs.
- **Deterministic 2D & WebGL mockup engine** ([vaportown#11](https://github.com/vaportown/vaportown/pull/11)): Introduces @vaportown/mockups with CAD MacBook geometry, glass caustics, and exact TUI parity.

### Commits

- `2026-12-04T16:08:03-04:00` **vapor-browser** [`8f29d7d`](https://github.com/vaportown/vapor-browser/commit/8f29d7d8cb5c01252b76f2c5dda1bbc1cb6a0328) — v1.2: idle tab reaper, LRU cap, memory pressure monitor, persisted profiles, --ephemeral, LaunchAgent service, and .app bundle packaging (#5) ([PR #5](https://github.com/vaportown/vapor-browser/pull/5))
- `2026-12-04T16:09:24-04:00` **vaportown** [`a01a260`](https://github.com/vaportown/vaportown/commit/a01a26093d3016b7c63b9c7d01ee9950cd18403b) — feat(web): add procedural Chinese calligraphy cloud icon studio to /lab (#10) ([PR #10](https://github.com/vaportown/vaportown/pull/10))
- `2026-12-04T16:10:18-04:00` **vaportown** [`db51ab1`](https://github.com/vaportown/vaportown/commit/db51ab1a9070c791dad1e7295046d24e01439f71) — feat(mockups): deterministic 2D + WebGL 3D Rex & Claude/Codex/Agy/Vapor TUI mockup engine (#11) ([PR #11](https://github.com/vaportown/vaportown/pull/11))
- `2026-12-04T16:15:51-04:00` **vapor-browser** [`a159cb3`](https://github.com/vaportown/vapor-browser/commit/a159cb3ba8428cfd395ab6a45b6ece024a08c03a) — Add version-driven signed/notarized GitHub Releases and zero-Xcode curl installer (#6) ([PR #6](https://github.com/vaportown/vapor-browser/pull/6))
- `2026-12-04T16:15:56-04:00` **vapor-plugin-claude-reset** [`6535e2d`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/6535e2d0ba7f6daff2010c606f7420ae87cd8111) — Add VaporClaudeReset.app bundle, version-driven signed/notarized GitHub Releases, and zero-Xcode curl installer (#5) ([PR #5](https://github.com/vaportown/vapor-plugin-claude-reset/pull/5))
- `2026-12-04T16:23:25-04:00` **vapor-browser** [`22a2315`](https://github.com/vaportown/vapor-browser/commit/22a23156d5cd5d0114ab69a88d3888614a19307e) — Fix release.yml: check signing/notary secrets in run env instead of step if (#7) ([PR #7](https://github.com/vaportown/vapor-browser/pull/7))
- `2026-12-04T16:27:32-04:00` **vapor-browser** [`411b985`](https://github.com/vaportown/vapor-browser/commit/411b985f0d015b768a5631fa97826c215a3d1504) — Support Individual Apple notary API keys (optional issuer ID) (#8) ([PR #8](https://github.com/vaportown/vapor-browser/pull/8))
- `2026-12-04T16:27:48-04:00` **vapor-plugin-claude-reset** [`e3c625d`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/e3c625d1835d6fcf7f5f9911f4e8df970f2b7077) — Support Individual Apple notary API keys (optional issuer ID) (#6) ([PR #6](https://github.com/vaportown/vapor-plugin-claude-reset/pull/6))
- `2026-12-04T16:28:03-04:00` **vaportown** [`a08cd03`](https://github.com/vaportown/vaportown/commit/a08cd033fc59c3aba2d5f90dc87f88cc4509a1cc) — feat(mockups): macOS Liquid Glass Rex window, exact vapor-tui parity, daytime MacBook Pro 14" 3D, and glasslight dispersive caustics (#12) ([PR #12](https://github.com/vaportown/vaportown/pull/12))
- `2026-12-04T16:29:15-04:00` **vaportown** [`d2ea38d`](https://github.com/vaportown/vaportown/commit/d2ea38d369d2d01f3da448ba1b55b09b1da96cb9) — feat(web): monochrome 3-wisp rising incense icon studio, simplified /lab, and site-wide anchor scroll (#13) ([PR #13](https://github.com/vaportown/vaportown/pull/13))
- `2026-12-04T16:35:13-04:00` **vapor** [`061cca1`](https://github.com/vaportown/vapor/commit/061cca165332cc000533cb79625dd27f2ffdb215) — chore(ci): cache Kani/Lean/TLA+, cancel stale PR runs, ignore docs/**, and speed up local dev links (#5) ([PR #5](https://github.com/vaportown/vapor/pull/5))
- `2026-12-04T16:35:30-04:00` **vapor-browser** [`7fb28e3`](https://github.com/vaportown/vapor-browser/commit/7fb28e34e3e2bf83eccae948642b0998cbcf771c) — chore(ci): cache SwiftPM .build & tla2tools.jar, cancel stale PR runs, ignore docs/** (#9) ([PR #9](https://github.com/vaportown/vapor-browser/pull/9))
- `2026-12-04T16:35:38-04:00` **vaportown** [`57307a6`](https://github.com/vaportown/vaportown/commit/57307a6008b69733fa16f5f6b2c42da7db02f8cf) — chore(ci): path-gate Lean/TLA+ on PRs and cache elan + tla2tools.jar (#14) ([PR #14](https://github.com/vaportown/vaportown/pull/14))
- `2026-12-04T16:35:48-04:00` **vapor-plugin-claude-reset** [`5a25475`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/5a2547591d6658a2278426c2b2c7147dcf947707) — chore(ci): cache SwiftPM .build & tla2tools.jar, cancel stale PR runs, ignore docs/** (#7) ([PR #7](https://github.com/vaportown/vapor-plugin-claude-reset/pull/7))
- `2026-12-04T16:39:02-04:00` **vaportown** [`9c95534`](https://github.com/vaportown/vaportown/commit/9c9553441d93c31a0ba36897139471911190a047) — feat(web): refine calligraphy icon to unified C-infinity smooth 3-wisp cradle (#15) ([PR #15](https://github.com/vaportown/vaportown/pull/15))
- `2026-12-04T16:47:48-04:00` **vaportown** [`8b4da0f`](https://github.com/vaportown/vaportown/commit/8b4da0fd7bfafbc3ffc7c3917d8e2603e2e4747d) — feat(web): mathematically balanced unison calligraphy marks (C2 Vesica, Fresnel Clothoid, Golden Plume, Helix) (#16) ([PR #16](https://github.com/vaportown/vaportown/pull/16))
- `2026-12-04T16:48:10-04:00` **vapor-mac** [`f1df721`](https://github.com/vaportown/vapor-mac/commit/f1df721f2fb8cc4927b68bf3256de2d4556664a8) — Initial commit
- `2026-12-04T16:48:23-04:00` **vaportown** [`dd9a16f`](https://github.com/vaportown/vaportown/commit/dd9a16f07ac517da1e415f23ebe900dbf0aecdaf) — fix(mockups): 1:1 macOS Rex fidelity, OrbitControls drag, glare-free screen, visible water + afternoon side caustics (#17) ([PR #17](https://github.com/vaportown/vaportown/pull/17))
- `2026-12-04T16:52:34-04:00` **vapor-diagrams** [`b9d0558`](https://github.com/vaportown/vapor-diagrams/commit/b9d05586ae6bfc72c1baf77b76e14a850c9631ed) — feat: add vapor-mac architecture diagram spec and SVGs (#2) ([PR #2](https://github.com/vaportown/vapor-diagrams/pull/2))
- `2026-12-04T16:57:51-04:00` **vapor-plugin-claude-reset** [`8526571`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/8526571d2ff6b181a7a0d535b9c504d3ea3f6a13) — chore(release): migrate to shared macos-swiftpm-release workflow (v0.1.1) (#8) ([PR #8](https://github.com/vaportown/vapor-plugin-claude-reset/pull/8))
- `2026-12-04T17:01:28-04:00` **vapor** [`dfb8901`](https://github.com/vaportown/vapor/commit/dfb89018e74006e47f6b73e6c4d7edf184a59021) — feat: add race-free account APIs, vapor daemon LaunchAgent CLI, and v1 golden fixtures (#6) ([PR #6](https://github.com/vaportown/vapor/pull/6))
- `2026-12-04T17:02:41-04:00` **vaportown** [`1062fe0`](https://github.com/vaportown/vaportown/commit/1062fe03e4fbcfdd417f36669102090ecfe44ba2) — feat(brand): adopt Euler Spiral icon in header, favicon, /brand SVGs, and README (#18) ([PR #18](https://github.com/vaportown/vaportown/pull/18))
- `2026-12-04T17:03:22-04:00` **vapor** [`f4fa0a2`](https://github.com/vaportown/vapor/commit/f4fa0a2860de7c19f8ea3436b42f62e887ace387) — docs(readme): add canonical Vapor Euler Spiral icon header (#7) ([PR #7](https://github.com/vaportown/vapor/pull/7))
- `2026-12-04T17:03:33-04:00` **vapor-browser** [`6d0a064`](https://github.com/vaportown/vapor-browser/commit/6d0a064c3f3081a4ff7183e873186cf2bc790f9d) — docs(readme): add canonical Vapor Euler Spiral icon header (#11) ([PR #11](https://github.com/vaportown/vapor-browser/pull/11))
- `2026-12-04T17:03:43-04:00` **vapor-plugin-claude-reset** [`0929e48`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/0929e48b4ba4d1ae3e4dc55f125e8aa2b5974d03) — docs(readme): add canonical Vapor Euler Spiral icon header (#9) ([PR #9](https://github.com/vaportown/vapor-plugin-claude-reset/pull/9))
- `2026-12-04T17:03:56-04:00` **vapor-diagrams** [`60ab54b`](https://github.com/vaportown/vapor-diagrams/commit/60ab54bcdfb254348049438da4b3da31865c62d1) — docs(readme): add canonical Vapor Euler Spiral icon header (#3) ([PR #3](https://github.com/vaportown/vapor-diagrams/pull/3))
- `2026-12-04T17:10:50-04:00` **vaportown** [`3404a25`](https://github.com/vaportown/vaportown/commit/3404a2598051c06520b36b780ed23a4c35b70075) — feat(mockups): ultrarealistic glasslight physics, CAD MacBook Pro 14", cozy desk & dappled tree-window light (#19) ([PR #19](https://github.com/vaportown/vaportown/pull/19))
- `2026-12-04T17:12:28-04:00` **vapor-mac** [`eb57a43`](https://github.com/vaportown/vapor-mac/commit/eb57a437e4147086f5a395d3c7942d263c5f9b4a) — feat: initial Vapor for macOS v0.1.0 app, bundler, installer, and Linux-first CI (#1) ([PR #1](https://github.com/vaportown/vapor-mac/pull/1))
- `2026-12-04T17:14:33-04:00` **vapor-browser** [`c7f2500`](https://github.com/vaportown/vapor-browser/commit/c7f250008f9bb4d3630583e9682eb26d126ec427) — feat: add Sparkle 2 auto-updates and migrate to shared macOS release workflow (#10) ([PR #10](https://github.com/vaportown/vapor-browser/pull/10))

## 04. Put task dispatch on the Mac

**Strategy:** The Mac app gained a way to choose where a task runs.

_Window: 2026-12-04T17:22:34-04:00 → 2026-12-04T18:04:45-04:00 · 13 commits across vapor-mac, vaportown, vapor, vapor-diagrams_

A person could now dispatch a task from the menu bar. The CLI, diagrams and site adopted the same distinction: dispatch selects the machine, while routing keeps an interactive session alive as its subscription changes.

### Operator Prompts

> "ok so the thing i would like to plan out and figure out how to do in vapor-mac app is like a design where i can use the mac app to dispatch tasks" — _17:24 (220w prompt excerpt · Design the task flow)_

> "hmm we should never have the vapors appear right next to each other like this... also i wonder whether we can use like a single plume decoratively" — _17:37 (45w prompt excerpt · Use fewer marks)_

### Key Inflection Points

- **v0.2 self-organizing Rex task dispatch** ([vapor#8](https://github.com/vaportown/vapor/pull/8)): Routes prompts into Rex sessions, windows, and calm 2-pane splits while emitting live working/waiting/done state.
- **Vapor.app v0.2.0 quick dispatch & TaskReducer** ([vapor-mac#4](https://github.com/vaportown/vapor-mac/pull/4)): Adds native Cmd+Shift+V task dispatch UI and a pure TaskReducer to the macOS menu bar app.
- **Public surface restraint** ([vaportown#27](https://github.com/vaportown/vaportown/pull/27)): Removes internal formal-method and verification prose from vapor.town so the site stays strictly product-first.
- **Codified iconography & contrast contract** ([vaportown#23](https://github.com/vaportown/vaportown/pull/23)): Audits optical glyph scale, fixes light-mode badge contrast, and locks semantic icon rules into AGENTS.md.

### Commits

- `2026-12-04T17:22:34-04:00` **vapor-mac** [`0d3327e`](https://github.com/vaportown/vapor-mac/commit/0d3327e1c83776d4d3e4ada968763879fddec169) — feat(brand): add Euler Spiral AppIcon.icns, menu-bar template icon, and README mark (#3) ([PR #3](https://github.com/vaportown/vapor-mac/pull/3))
- `2026-12-04T17:30:39-04:00` **vaportown** [`c9e9505`](https://github.com/vaportown/vaportown/commit/c9e950546673f389a40457334b760eef0d99a334) — feat(web): borderless 30px header mark and muted procedural Euler Spiral panel watermarks (#20) ([PR #20](https://github.com/vaportown/vaportown/pull/20))
- `2026-12-04T17:33:02-04:00` **vaportown** [`fd9f904`](https://github.com/vaportown/vaportown/commit/fd9f904e4cd3cedb66839c4134e25372cd6dadc5) — feat(mockups): lab-only mockups, 1:1 character-cell TUIs, ultra-thin MacBook Air, and California MCM cabin room (#21) ([PR #21](https://github.com/vaportown/vaportown/pull/21))
- `2026-12-04T17:40:40-04:00` **vaportown** [`af96cf7`](https://github.com/vaportown/vaportown/commit/af96cf76bcd42028cf1b160e276d2848cf143280) — feat(web): remove adjacent FAQ watermark and add restrained single-plume fleuron ornament (#22) ([PR #22](https://github.com/vaportown/vaportown/pull/22))
- `2026-12-04T17:46:35-04:00` **vaportown** [`a189abc`](https://github.com/vaportown/vaportown/commit/a189abc33bbddd4ed413ed77c120f5047b746e29) — fix(ui): audit iconography, upgrade optical glyph scale, fix light-mode badge contrast, and codify icon rules (#23) ([PR #23](https://github.com/vaportown/vaportown/pull/23))
- `2026-12-04T17:50:03-04:00` **vaportown** [`0f26984`](https://github.com/vaportown/vaportown/commit/0f2698493125dd9d179a48cde1f9fc93e769cf03) — feat(mockups): real 3D wind-tree shadow dapples, plaster/stone/Persian rug, ocean deck Easter egg & volumetric vapor (#24) ([PR #24](https://github.com/vaportown/vaportown/pull/24))
- `2026-12-04T17:51:59-04:00` **vaportown** [`c376afe`](https://github.com/vaportown/vaportown/commit/c376afeb95032cf7d994f1cd66e58838fb5d0029) — feat(web): align vapor.town & docs with v0.2 Rex task dispatch, standalone router mode, and macOS download (#25) ([PR #25](https://github.com/vaportown/vaportown/pull/25))
- `2026-12-04T17:52:02-04:00` **vapor** [`489c637`](https://github.com/vaportown/vapor/commit/489c63786e34d653b2086dc14625c863ab0b1c6f) — docs(readme): describe v0.2 Rex task dispatch, standalone router mode, and vapor-mac companion (#9) ([PR #9](https://github.com/vaportown/vapor/pull/9))
- `2026-12-04T17:52:46-04:00` **vapor-diagrams** [`fd7dd74`](https://github.com/vaportown/vapor-diagrams/commit/fd7dd74422e62f7e0d7fd2cfe72666264af371d5) — feat(catalog): update vapor and vapor-mac diagrams for v0.2 dispatch & Rex pairing (#4) ([PR #4](https://github.com/vaportown/vapor-diagrams/pull/4))
- `2026-12-04T18:01:10-04:00` **vapor** [`6551726`](https://github.com/vaportown/vapor/commit/65517266af9f85e6493d320ac76b2774dfea1cdd) — feat: v0.2 self-organizing Rex task dispatch (#8) ([PR #8](https://github.com/vaportown/vapor/pull/8))
- `2026-12-04T18:01:36-04:00` **vaportown** [`2950d35`](https://github.com/vaportown/vaportown/commit/2950d3590debf5d08c4128048206b0d52e139359) — chore(web): remove internal verification docs and formal-method copy from website surfaces (#27) ([PR #27](https://github.com/vaportown/vaportown/pull/27))
- `2026-12-04T18:03:56-04:00` **vapor-mac** [`38b8ddb`](https://github.com/vaportown/vapor-mac/commit/38b8ddbce717b94b57baca822ccd70bfe8154220) — feat: v0.2.0 self-organizing task dispatch UI, Cmd+Shift+V hotkey, and TaskReducer (#4) ([PR #4](https://github.com/vaportown/vapor-mac/pull/4))
- `2026-12-04T18:04:45-04:00` **vaportown** [`db9cba7`](https://github.com/vaportown/vaportown/commit/db9cba749059a046d594c647a8e46e9b0c3943ec) — feat(mockups): open coastal sunset pavilion, clear solar disk, detailed islands, 7-tree grove, left sunset glass & prominent vapor (#28) ([PR #28](https://github.com/vaportown/vaportown/pull/28))

## 05. Lower the ceilings

**Strategy:** Once an audit found spare capacity, the next pass wrote smaller limits into CI.

_Window: 2026-12-04T18:10:45-04:00 → 2026-12-04T18:44:56-04:00 · 21 commits across vaportown, vapor, vapor-mac, vapor-browser, vapor-plugin-claude-reset, vapor-diagrams_

The website split its routes and syntax grammars. Native projects measured test time and reducer latency. With an upper limit in the repository, the next contributor would see a failing check if a change crossed it.

### Operator Prompts

> "yes lets do it, let's also consider security concerns and dependabot and stuff like this and whether we can really reduce any unnecessary dependencies" — _18:07 (29w prompt excerpt · Audit dependencies)_

> "let's do all 5 of these, do all of them and then audit again and propose mroe — yes do all of wave 2" — _18:25 (curated conversation excerpt · Approve the next wave)_

### Key Inflection Points

- **Six-repo budgets & supply-chain sweep** ([vapor#10](https://github.com/vaportown/vapor/pull/10)): Installs budgets.json, SHA-pinned Actions, zero-I/O boundary gates, and Dependabot cooldowns fleet-wide.
- **43% main web bundle reduction** ([vaportown#40](https://github.com/vaportown/vaportown/pull/40)): Lazy-splits routes, Shiki grammars, doc-nav metadata, and modals on vapor.town and ratchets budgets.json.
- **Scope-gated formal & macOS CI** ([vapor#22](https://github.com/vaportown/vapor/pull/22)): Deduplicates cargo test, path-gates Kani/TLA+/Lean/macOS jobs, and adds hot-path runtime budgets.
- **Vapor.app v0.3.0 & PoolReducer latency gate** ([vapor-mac#10](https://github.com/vaportown/vapor-mac/pull/10)): Adds 1-click Vapor Browser companion UX, editorial Activity log, and CI-enforced reducer microsecond budgets.

### Commits

- `2026-12-04T18:10:45-04:00` **vaportown** [`caf5840`](https://github.com/vaportown/vaportown/commit/caf58402057dc926a570003b72587fe6f2862697) — chore(ci): add ratcheting budgets.json, dependency-boundary checks, and Dependabot cooldown (#29) ([PR #29](https://github.com/vaportown/vaportown/pull/29))
- `2026-12-04T18:13:25-04:00` **vapor** [`1f734b1`](https://github.com/vaportown/vapor/commit/1f734b17880010cb84b2e0562cd03eb54c219495) — chore(ci): SHA-pin actions, enforce zero-I/O crate boundaries, add budgets.json & Dependabot cooldown (#10) ([PR #10](https://github.com/vaportown/vapor/pull/10))
- `2026-12-04T18:15:51-04:00` **vapor-mac** [`7afc2c6`](https://github.com/vaportown/vapor-mac/commit/7afc2c64825ead9b1724e65aa1946c2570bdd2e5) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#6) ([PR #6](https://github.com/vaportown/vapor-mac/pull/6))
- `2026-12-04T18:16:03-04:00` **vapor-browser** [`b54f59c`](https://github.com/vaportown/vapor-browser/commit/b54f59cb8cc344e5262d85262d6a457036bbde11) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#12) ([PR #12](https://github.com/vaportown/vapor-browser/pull/12))
- `2026-12-04T18:16:14-04:00` **vapor-plugin-claude-reset** [`5dcef58`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/5dcef580053e3501f1affae31e4d62b931690fe5) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#10) ([PR #10](https://github.com/vaportown/vapor-plugin-claude-reset/pull/10))
- `2026-12-04T18:17:10-04:00` **vapor-diagrams** [`944d22e`](https://github.com/vaportown/vapor-diagrams/commit/944d22e5fad931e8e340cebbc4370169e25ff1c0) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#5) ([PR #5](https://github.com/vaportown/vapor-diagrams/pull/5))
- `2026-12-04T18:18:57-04:00` **vapor-mac** [`45bce1f`](https://github.com/vaportown/vapor-mac/commit/45bce1f5649b287ec480ccff820abf32d034380a) — fix: load MenuBarIcon safely without fatal Bundle.module in signed .app (v0.2.1) (#5) ([PR #5](https://github.com/vaportown/vapor-mac/pull/5))
- `2026-12-04T18:24:33-04:00` **vaportown** [`00e55d4`](https://github.com/vaportown/vaportown/commit/00e55d47d533a33b004926c83135d79dd284d063) — feat(mockups): true-scale 360° California coastal island, platform/stairs/dock, 3 tree species, rocks/moss/pebbles & adaptive LOD (#39) ([PR #39](https://github.com/vaportown/vaportown/pull/39))
- `2026-12-04T18:24:50-04:00` **vapor** [`91a57d7`](https://github.com/vaportown/vapor/commit/91a57d7cde810e44bfa65d5fbe90a204e66526e3) — fix(daemon): set EnvironmentVariables PATH in LaunchAgent plist (#21) ([PR #21](https://github.com/vaportown/vapor/pull/21))
- `2026-12-04T18:27:54-04:00` **vaportown** [`ec8b678`](https://github.com/vaportown/vaportown/commit/ec8b678c1ea615d21384b45296ba789f13f24b8d) — perf(web): lazy-split routes and Shiki grammars (-43% main bundle gzip) & ratchet budgets (#40) ([PR #40](https://github.com/vaportown/vaportown/pull/40))
- `2026-12-04T18:31:32-04:00` **vapor** [`b0be31a`](https://github.com/vaportown/vapor/commit/b0be31a5b94c6c5af4f860c9d2db4f1956910b96) — perf(ci): scope-gate Kani/TLA+/Lean/macOS jobs, deduplicate cargo test, and add hot-path budgets (#22) ([PR #22](https://github.com/vaportown/vapor/pull/22))
- `2026-12-04T18:32:16-04:00` **vapor-browser** [`9d6102d`](https://github.com/vaportown/vapor-browser/commit/9d6102d10d76a86b92fabe536c50ca3152281c80) — perf(ci): path-gate macOS Swift and TLA+ jobs on PRs (#15) ([PR #15](https://github.com/vaportown/vapor-browser/pull/15))
- `2026-12-04T18:32:20-04:00` **vapor-plugin-claude-reset** [`4da2f7e`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/4da2f7ea7d9058b44d3ad18d18edf64b93df9452) — perf(ci): path-gate macOS Swift and TLA+ jobs on PRs (#13) ([PR #13](https://github.com/vaportown/vapor-plugin-claude-reset/pull/13))
- `2026-12-04T18:33:01-04:00` **vapor** [`f3ae198`](https://github.com/vaportown/vapor/commit/f3ae198b1943dec1bd413c47642ec8689ef97636) — fix: unwrap agy usage command.data envelope and accept mcp plugin manifests (#23) ([PR #23](https://github.com/vaportown/vapor/pull/23))
- `2026-12-04T18:34:35-04:00` **vapor-mac** [`be88d34`](https://github.com/vaportown/vapor-mac/commit/be88d342f9c318f50ed8a7d640b9d103b9e74363) — feat: v0.3.0 Vapor Browser companion UX, 1-click install, and editorial Activity log (#10) ([PR #10](https://github.com/vaportown/vapor-mac/pull/10))
- `2026-12-04T18:37:02-04:00` **vaportown** [`80db285`](https://github.com/vaportown/vaportown/commit/80db28588dfb44e7a2389be4ec4eeeda56c8d059) — perf(web): split doc-nav metadata from full docs prose and lazy-mount modals (#41) ([PR #41](https://github.com/vaportown/vaportown/pull/41))
- `2026-12-04T18:39:19-04:00` **vapor** [`1187132`](https://github.com/vaportown/vapor/commit/1187132ed7527dde16f624f5fdbe34f67a066119) — feat(core): add route_dispatch proptest, cargo-deny policy, and ratchet budgets (#24) ([PR #24](https://github.com/vaportown/vapor/pull/24))
- `2026-12-04T18:40:15-04:00` **vapor** [`51877de`](https://github.com/vaportown/vapor/commit/51877dec592ca9f2704fada08abe7e8480f3be47) — fix(antigravity): parse nested buckets inside agy usage groups (#25) ([PR #25](https://github.com/vaportown/vapor/pull/25))
- `2026-12-04T18:41:19-04:00` **vapor-mac** [`05be6e0`](https://github.com/vaportown/vapor-mac/commit/05be6e0da86aa8ae3c29ed17004a14377cd93d5b) — perf(core): enforce PoolReducer hot-path latency budget in CI (#11) ([PR #11](https://github.com/vaportown/vapor-mac/pull/11))
- `2026-12-04T18:44:24-04:00` **vaportown** [`a031c23`](https://github.com/vaportown/vaportown/commit/a031c231ddc186eba51a68b4f3106bf747c58302) — feat(mockups): strip clutter, triplanar rocks, fine foliage, organic grass, half-res volumetric vapor & GPU frame budgeting (#42) ([PR #42](https://github.com/vaportown/vaportown/pull/42))
- `2026-12-04T18:44:56-04:00` **vapor** [`966e292`](https://github.com/vaportown/vapor/commit/966e2924c9dfae3e4cd11b05315c5eca3661d2b2) — fix(ci): pre-compile before timing workspace_test_ms and deflake debug dst_100_seeds_fast (#26) ([PR #26](https://github.com/vaportown/vapor/pull/26))

## 06. Make failures reproducible

**Strategy:** A doctor command exposed daemon, pool and plugin state in one place.

_Window: 2026-12-04T18:55:09-04:00 → 2026-12-04T19:18:56-04:00 · 14 commits across vapor-mac, vapor, vapor-browser, vaportown, vapor-diagrams_

The operator wanted a quick route from a symptom on screen to a reproducible case. Native scenario drivers and a test harness captured the states reviewers needed to replay.

### Operator Prompts

> "are you sure we have dogfooded sufficiently, also make sure we have amazing observability so that improving the running app while i use it is extremely fast" — _18:52 (88w prompt excerpt · Make failures visible)_

> "propose more ... yes let's do it all of it" — _19:12 (curated conversation excerpt · Ask what remains)_

### Key Inflection Points

- **Full-stack vapor doctor [--json]** ([vapor#28](https://github.com/vaportown/vapor/pull/28)): Gives both humans and coding agents a single machine-readable health check across daemon, pool, and plugins.
- **Vapor.app v0.3.1 dogfood harness** ([vapor-mac#13](https://github.com/vaportown/vapor-mac/pull/13)): Adds live observability, a scenario driver, and an agent-desktop dogfood harness alongside a 50us reducer budget.
- **SVG XSS safety invariants** ([vapor-diagrams#8](https://github.com/vaportown/vapor-diagrams/pull/8)): Proves vapor-diagrams escapes untrusted labels and enforces strict TypeScript hygiene in CI.
- **Thin LTO & fleet verify-repo gates** ([vapor#31](https://github.com/vaportown/vapor/pull/31)): Enables LTO + symbol stripping, denies yanked crates, and adds workflow-pinning/purity gates to native repos.

### Commits

- `2026-12-04T18:55:09-04:00` **vapor-mac** [`1b10790`](https://github.com/vaportown/vapor-mac/commit/1b10790ceb0bdf63e191780f8d6431e2d6561bfe) — perf(ci): deduplicate Linux swift test and ratchet reducer_event_us_p99 to 50us (#12) ([PR #12](https://github.com/vaportown/vapor-mac/pull/12))
- `2026-12-04T18:58:04-04:00` **vapor** [`51b1bde`](https://github.com/vaportown/vapor/commit/51b1bde89e9bc5fed318b52dddbe1d8a18b9f3e4) — perf(ci): prune unused deps, enforce cargo-deny, and ratchet budgets (#27) ([PR #27](https://github.com/vaportown/vapor/pull/27))
- `2026-12-04T18:58:56-04:00` **vapor-browser** [`490b3f4`](https://github.com/vaportown/vapor-browser/commit/490b3f4c597f1a31dd7970c798385766294d60cf) — feat(ci): add code-enforced Swift test-time budget gate (#16) ([PR #16](https://github.com/vaportown/vapor-browser/pull/16))
- `2026-12-04T18:59:56-04:00` **vapor** [`c075f5c`](https://github.com/vaportown/vapor/commit/c075f5c0b75ccca877a7d966cda2763d105842eb) — feat(cli): add vapor doctor [--json] full-stack observability command (#28) ([PR #28](https://github.com/vaportown/vapor/pull/28))
- `2026-12-04T19:01:13-04:00` **vapor-mac** [`c540614`](https://github.com/vaportown/vapor-mac/commit/c540614f5ed7d567da78522bf82fb76533d0dd94) — feat: v0.3.1 live observability, scenario driver, and agent-desktop dogfood harness (#13) ([PR #13](https://github.com/vaportown/vapor-mac/pull/13))
- `2026-12-04T19:03:22-04:00` **vaportown** [`c1c8838`](https://github.com/vaportown/vaportown/commit/c1c883885deb914bc315e786b4b10ea861dd8d0c) — perf(web): split VaporMark & UI subpath lazy chunks and ratchet budgets (#43) ([PR #43](https://github.com/vaportown/vaportown/pull/43))
- `2026-12-04T19:03:54-04:00` **vapor-diagrams** [`a55537c`](https://github.com/vaportown/vapor-diagrams/commit/a55537ce21492fe2a5f834de18377f311bedb004) — feat(test): add SVG XSS safety invariants and ratchet budgets (#8) ([PR #8](https://github.com/vaportown/vapor-diagrams/pull/8))
- `2026-12-04T19:06:44-04:00` **vapor** [`b09d170`](https://github.com/vaportown/vapor/commit/b09d170e35fd812bfcdf491b32b5c92285eea3f6) — fix(deny): allow local workspace path dependencies in cargo-deny bans (#29) ([PR #29](https://github.com/vaportown/vapor/pull/29))
- `2026-12-04T19:06:48-04:00` **vapor-diagrams** [`31705f3`](https://github.com/vaportown/vapor-diagrams/commit/31705f3c40b5afdc0879e1111d16865f5ab628b7) — fix(ci): resolve @types/node for strict tsc and remove nonexistent edges field (#9) ([PR #9](https://github.com/vaportown/vapor-diagrams/pull/9))
- `2026-12-04T19:09:49-04:00` **vapor** [`024b88a`](https://github.com/vaportown/vapor/commit/024b88ad5498369e38ecaa8c827b8247e93ed212) — fix(cargo): specify explicit version on workspace path dependencies for cargo-deny (#30) ([PR #30](https://github.com/vaportown/vapor/pull/30))
- `2026-12-04T19:15:29-04:00` **vaportown** [`35e21b4`](https://github.com/vaportown/vaportown/commit/35e21b4b184ea55c02f010a370baf6263f86fca0) — fix(mockups): depth-safe fog, full-width curated vista, organic pine islands, zero-jank incremental load & locked zoom (#44) ([PR #44](https://github.com/vaportown/vaportown/pull/44))
- `2026-12-04T19:18:46-04:00` **vapor** [`e45226a`](https://github.com/vaportown/vapor/commit/e45226ae20364ff973b7ae1b2c7166e8306273fc) — perf(release): enable thin LTO + symbol stripping and deny yanked crates (#31) ([PR #31](https://github.com/vaportown/vapor/pull/31))
- `2026-12-04T19:18:51-04:00` **vapor-mac** [`2fc8467`](https://github.com/vaportown/vapor-mac/commit/2fc846769d7a69f321737716b8e20523f93ccafa) — feat(ci): add verify-repo hygiene/purity gate, pin release checkout, and ratchet budgets (#14) ([PR #14](https://github.com/vaportown/vapor-mac/pull/14))
- `2026-12-04T19:18:56-04:00` **vapor-browser** [`153a582`](https://github.com/vaportown/vapor-browser/commit/153a5824bdd4b3bdf715361243f6ef78999f8c73) — feat(ci): add verify-repo workflow pinning/hygiene gate and pin release checkout (#17) ([PR #17](https://github.com/vaportown/vapor-browser/pull/17))

## 07. Keep the palette, cut the dependency

**Strategy:** The operator asked for the old visual style back and named what to preserve.

_Window: 2026-12-04T19:29:31-04:00 → 2026-12-04T19:53:54-04:00 · 15 commits across vaportown, vapor, vapor-mac, vapor-browser, vapor-diagrams, vapor-plugin-claude-reset_

The site kept its shared surfaces, replaced a large UI dependency with smaller accessible controls and gained replayable visual checks. The first buildlog linked those decisions to commits.

### Operator Prompts

> "i want to create a /buildlog on vapor.town/buildlog which documents chronologically the work and links to the commits across different related repos... use your own editorial voice to paint a narrative throughline" — _19:22 (160w prompt excerpt · Document the work)_

> "also i kinda miss the old style let's return to that in a lot of ways while preserving some of the learnings here" — _19:37 (23w prompt excerpt · Preserve what worked)_

### Key Inflection Points

- **Zero-dep WAI-ARIA (-33% JS, -82% modules)** ([vaportown#45](https://github.com/vaportown/vaportown/pull/45)): Replaces react-aria-components with bespoke accessible primitives, dropping main client gzip to 125 kB.
- **Vapor.app v0.4.0 → v0.5.0 Rex-native UI** ([vapor-mac#17](https://github.com/vaportown/vapor-mac/pull/17)): Ships obsidian FloatingPanel, headless Retina snapshot harness, matte charcoal UI, and bundled OpenMono Nerd.
- **Recursive /buildlog launch** ([vaportown#47](https://github.com/vaportown/vaportown/pull/47)): Ships the watermark-cached multi-repo buildlog, SVG swimlane, and editorial playbook to vapor.town/buildlog.
- **Swiss-grid synthesis & ra visual QA** ([vaportown#49](https://github.com/vaportown/vaportown/pull/49)): Restores Vapor's industrial palette while keeping new editorial surfaces and adds ra visual journey config.

### Commits

- `2026-12-04T19:29:31-04:00` **vaportown** [`c9fc4ed`](https://github.com/vaportown/vaportown/commit/c9fc4ed62b56f273d8802ef552d5349540345bf8) — feat(web): adopt Superlogical editorial design language, 2D landing mockups, and blog/vision/changelog/download surfaces (#46) ([PR #46](https://github.com/vaportown/vaportown/pull/46))
- `2026-12-04T19:29:50-04:00` **vaportown** [`9e02c83`](https://github.com/vaportown/vaportown/commit/9e02c8386fc65c572bc89906fae38d82db955fff) — perf(ui): replace react-aria-components with zero-dep WAI-ARIA primitives (-33% JS bundle, -82% modules) (#45) ([PR #45](https://github.com/vaportown/vaportown/pull/45))
- `2026-12-04T19:29:57-04:00` **vapor** [`b29915d`](https://github.com/vaportown/vapor/commit/b29915d22a55d00809e20e1b8e876e245cf4b880) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#32) ([PR #32](https://github.com/vaportown/vapor/pull/32))
- `2026-12-04T19:30:03-04:00` **vapor-mac** [`a4dad25`](https://github.com/vaportown/vapor-mac/commit/a4dad2537846adcba1f88b745771980686065ae2) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#16) ([PR #16](https://github.com/vaportown/vapor-mac/pull/16))
- `2026-12-04T19:30:08-04:00` **vapor-browser** [`ac3fad6`](https://github.com/vaportown/vapor-browser/commit/ac3fad6c7043d6640ecd41e87669f8047cba11d4) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#18) ([PR #18](https://github.com/vaportown/vapor-browser/pull/18))
- `2026-12-04T19:30:13-04:00` **vapor-diagrams** [`01d5eca`](https://github.com/vaportown/vapor-diagrams/commit/01d5eca0f702cfca876a1e7f773130b79afc281c) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#10) ([PR #10](https://github.com/vaportown/vapor-diagrams/pull/10))
- `2026-12-04T19:30:18-04:00` **vapor-plugin-claude-reset** [`0ac709a`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/0ac709a29f4f79035151d112c6e838ad9edb960a) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#14) ([PR #14](https://github.com/vaportown/vapor-plugin-claude-reset/pull/14))
- `2026-12-04T19:34:17-04:00` **vapor-mac** [`d1944c9`](https://github.com/vaportown/vapor-mac/commit/d1944c9a48a4a249caad6cc89ecb916c0ebefe7b) — feat: v0.4.0 custom obsidian FloatingPanel macOS UI and headless Retina snapshot harness (#15) ([PR #15](https://github.com/vaportown/vapor-mac/pull/15))
- `2026-12-04T19:35:54-04:00` **vaportown** [`ba6aa48`](https://github.com/vaportown/vaportown/commit/ba6aa48589dd8dfd89acaab46cb5f6b93d4549f9) — feat(buildlog): add /buildlog multi-repo chronicle, incremental cache pipeline, and editorial playbook (#47) ([PR #47](https://github.com/vaportown/vaportown/pull/47))
- `2026-12-04T19:40:02-04:00` **vaportown** [`db13948`](https://github.com/vaportown/vaportown/commit/db139488c08e2bc248bff03d8aacec532b4bc69b) — feat(mockups): tight head-on centered framing, 5-tier needle-textured pines, dual-flank islands & merino felt mat (#48) ([PR #48](https://github.com/vaportown/vaportown/pull/48))
- `2026-12-04T19:43:24-04:00` **vaportown** [`06cc2de`](https://github.com/vaportown/vaportown/commit/06cc2debb3bbc7d5a831d3143226aa4c57382b35) — fix(web): restore Vapor Swiss-grid palette/header, fix 2D mockup CSS loading, and visually verify landing (#49) ([PR #49](https://github.com/vaportown/vaportown/pull/49))
- `2026-12-04T19:44:40-04:00` **vapor-plugin-claude-reset** [`6dfb138`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/6dfb1382550f2b987e755cd5e4f4e38e0c6883ba) — feat(ci): add verify-repo hygiene gate, Swift test budget gate, and pin release checkout (#15) ([PR #15](https://github.com/vaportown/vapor-plugin-claude-reset/pull/15))
- `2026-12-04T19:48:23-04:00` **vapor** [`a39078f`](https://github.com/vaportown/vapor/commit/a39078fe20cc4ab09e6d249728acdf5267d14d07) — perf(ci): enforce stripped release binary size budgets for vapor and vapord (#33) ([PR #33](https://github.com/vaportown/vapor/pull/33))
- `2026-12-04T19:48:33-04:00` **vaportown** [`5e77767`](https://github.com/vaportown/vaportown/commit/5e7776798521144bb1423eca17410eadec632f84) — feat(qa): add ra visual/journey config for vapor.town surfaces (#50) ([PR #50](https://github.com/vaportown/vaportown/pull/50))
- `2026-12-04T19:53:54-04:00` **vapor-mac** [`9f8bc3b`](https://github.com/vaportown/vapor-mac/commit/9f8bc3b61b259fb2ec5e6e5d8a087607d818b18e) — feat: v0.5.0 Rex-native matte charcoal UI and bundled OpenMono Nerd font (#17) ([PR #17](https://github.com/vaportown/vapor-mac/pull/17))

## 08. Give each product a front door

**Strategy:** Browser, Router and Dispatch each got a page explaining what a visitor could do.

_Window: 2026-12-04T19:59:05-04:00 → 2026-12-04T20:59:59-04:00 · 13 commits across vapor-browser, vaportown, vapor, vapor-plugin-claude-reset, vapor-music_

Music added a playable surface. As the suite spread across product pages, the operator asked a new question about the build itself: how long did a request take to show up as a merged change?

### Operator Prompts

> "time from  prompt-to-merged-pr probably indicates like agent velocity and dev velocity" — _20:31 (109w prompt excerpt · Measure the pace)_

### Key Inflection Points

- **Explain the Router and Dispatch** ([vaportown#54](https://github.com/vaportown/vaportown/pull/54)): Dedicated product pages connect the subscription router and self-organizing task dispatcher to the homepage.
- **Bring active projects forward** ([vapor#35](https://github.com/vaportown/vapor/pull/35)): vapord orders projects by active Rex session, then recent modification time.
- **Close visual QA findings** ([vaportown#52](https://github.com/vaportown/vaportown/pull/52)): Fixes narrow-screen glyph overlap and code-comment contrast.
- **Launch Vapor Music** ([vaportown#57](https://github.com/vaportown/vaportown/pull/57)): Adds the full-screen score instrument and a local history importer.

### Commits

- `2026-12-04T19:59:05-04:00` **vapor-browser** [`d6baa09`](https://github.com/vaportown/vapor-browser/commit/d6baa0926ea3826addde1dd0eacfdff6553234ac) — feat: add macOS app icon and high-legibility human handoff footer (v0.3.0) (#19) ([PR #19](https://github.com/vaportown/vapor-browser/pull/19))
- `2026-12-04T19:59:18-04:00` **vaportown** [`2e9f8d5`](https://github.com/vaportown/vaportown/commit/2e9f8d59be0a34c2eeec4725454f19becc0c1514) — feat(web): add /browser landing page, highlight Vapor.app & modes of use, and strip non-production surface links (#51) ([PR #51](https://github.com/vaportown/vaportown/pull/51))
- `2026-12-04T19:59:26-04:00` **vapor** [`b6d2dab`](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57) — perf(budgets): ratchet binary size, dispatch p99, and VT throughput ceilings (#34) ([PR #34](https://github.com/vaportown/vapor/pull/34))
- `2026-12-04T19:59:54-04:00` **vapor-browser** [`8283ba1`](https://github.com/vaportown/vapor-browser/commit/8283ba141cfe80db5538fa92c42b488200029de8) — perf(budgets): ratchet swift_test_ms ceiling from 15s to 6s (#20) ([PR #20](https://github.com/vaportown/vapor-browser/pull/20))
- `2026-12-04T19:59:58-04:00` **vapor-plugin-claude-reset** [`a8bb7d5`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/a8bb7d53771a169f5181f9e22096d89b97e26222) — perf(budgets): ratchet swift_test_ms ceiling from 15s to 6s (#16) ([PR #16](https://github.com/vaportown/vapor-plugin-claude-reset/pull/16))
- `2026-12-04T20:02:03-04:00` **vaportown** [`dbeecdd`](https://github.com/vaportown/vaportown/commit/dbeecddf8869b6dff5c255c53eada06a60041cad) — fix(ui): resolve ra check glyph overlap on mobile and code comment WCAG contrast (#52) ([PR #52](https://github.com/vaportown/vaportown/pull/52))
- `2026-12-04T20:03:04-04:00` **vaportown** [`159472c`](https://github.com/vaportown/vaportown/commit/159472c0c8e2c017acf02d4a9f96fa124e8f9fd0) — feat(buildlog): add multi-granularity code velocity charts, agy prompt telemetry, and operator habits (#53) ([PR #53](https://github.com/vaportown/vaportown/pull/53))
- `2026-12-04T20:25:28-04:00` **vapor-music** [`5af8194`](https://github.com/vaportown/vapor-music/commit/5af81941fa528d95dcc0143c5a26fc26a093c350) — Initialize the Vapor Music repository
- `2026-12-04T20:26:15-04:00` **vapor** [`14aa083`](https://github.com/vaportown/vapor/commit/14aa08395fa4f3e5e2c1131a1ce8957f2ee326c5) — feat(vapord): sort GET /v1/projects by active Rex session then recent mtime (#35) ([PR #35](https://github.com/vaportown/vapor/pull/35))
- `2026-12-04T20:26:49-04:00` **vaportown** [`3527d2a`](https://github.com/vaportown/vaportown/commit/3527d2a1a7bacf4022ac397e5b5658a96df9885d) — feat(web): add /router and /dispatch landing pages and unifying homepage narrative (#54) ([PR #54](https://github.com/vaportown/vaportown/pull/54))
- `2026-12-04T20:27:09-04:00` **vaportown** [`d44d22f`](https://github.com/vaportown/vaportown/commit/d44d22f0f3881f5b4542ba8ee0cd97265b50cab3) — feat(web): mount full-width 3D hero above Meet Vapor with mobile-safe top-right orbit toggle (#55) ([PR #55](https://github.com/vaportown/vaportown/pull/55))
- `2026-12-04T20:53:53-04:00` **vapor-music** [`c92586e`](https://github.com/vaportown/vapor-music/commit/c92586e57e771b04c6fbbe0c88ad899d124d9e88) — Publish portable Vapor Music score and sound engines (#1) ([PR #1](https://github.com/vaportown/vapor-music/pull/1))
- `2026-12-04T20:59:59-04:00` **vaportown** [`bf31406`](https://github.com/vaportown/vaportown/commit/bf314061deef4ed95fafd799ee93d1d427d04c5d) — Launch Vapor Music at /music (#57) ([PR #57](https://github.com/vaportown/vaportown/pull/57))

## 09. Check the measuring tools

**Strategy:** The buildlog began pairing requests with merge receipts. Its own reader then needed a repair.

_Window: 2026-12-04T21:11:17-04:00 → 2026-12-04T21:56:53-04:00 · 10 commits across vaportown, vapor-mac, vapor, vapor-music_

Security analysis caught a slow extraction pattern in the transcript reader. A bounded scan replaced it. The same pass brought native quota and usage information into view.

### Key Inflection Points

- **Inspectable delivery metrics** ([vaportown#60](https://github.com/vaportown/vaportown/pull/60)): Pairs observed human turns with exact public merge receipts and retains the attribution denominator.
- **A bounded transcript reader** ([vaportown#62](https://github.com/vaportown/vaportown/pull/62)): Replaces a backtracking-prone extraction pattern with linear marker scans and an adversarial regression.
- **Initialize native Codex usage** ([vapor#37](https://github.com/vaportown/vapor/pull/37)): Repairs provider usage connection setup at the native boundary.
- **Keep quotas in sight** ([vapor-mac#19](https://github.com/vaportown/vapor-mac/pull/19)): Retains visible account capacity during active work.

### Commits

- `2026-12-04T21:11:17-04:00` **vaportown** [`9eab394`](https://github.com/vaportown/vaportown/commit/9eab3944d9bcf6ee564cbb83a2fe228fcbc3d9fb) — Keep listening-history imports local on the production CDN (#59) ([PR #59](https://github.com/vaportown/vaportown/pull/59))
- `2026-12-04T21:20:52-04:00` **vapor-mac** [`cc10601`](https://github.com/vaportown/vapor-mac/commit/cc106015f933d6611ae0373c55342776589aa10a) — feat: unify Home with task dispatch and live account usage (#18) ([PR #18](https://github.com/vaportown/vapor-mac/pull/18))
- `2026-12-04T21:22:52-04:00` **vapor** [`906027a`](https://github.com/vaportown/vapor/commit/906027ad511c2240efb62b1425f9c8e9cc920c8c) — feat: add declarative routing and bounded capability hooks (#36) ([PR #36](https://github.com/vaportown/vapor/pull/36))
- `2026-12-04T21:24:17-04:00` **vaportown** [`7dbb1f9`](https://github.com/vaportown/vaportown/commit/7dbb1f99cfb8614b356e7f249f4554fe2f576f7e) — Make buildlog delivery and prompting metrics inspectable (#60) ([PR #60](https://github.com/vaportown/vaportown/pull/60))
- `2026-12-04T21:31:52-04:00` **vaportown** [`197b6b2`](https://github.com/vaportown/vaportown/commit/197b6b2be8d9be14b1de9d3d2e5e751540a96f42) — fix(buildlog): scan request markers without regex backtracking (#62) ([PR #62](https://github.com/vaportown/vaportown/pull/62))
- `2026-12-04T21:37:55-04:00` **vapor** [`ea0be6c`](https://github.com/vaportown/vapor/commit/ea0be6cf8b4424e2973df9aa52358c7b48c044c0) — fix(providers): initialize native Codex usage connections (#37) ([PR #37](https://github.com/vaportown/vapor/pull/37))
- `2026-12-04T21:42:48-04:00` **vapor-mac** [`1d9051c`](https://github.com/vaportown/vapor-mac/commit/1d9051ca894428a8f6b23048ab03bec9b4514d25) — fix: keep account quotas visible during active work (v0.6.1) (#19) ([PR #19](https://github.com/vaportown/vapor-mac/pull/19))
- `2026-12-04T21:43:35-04:00` **vapor-music** [`d55812e`](https://github.com/vaportown/vapor-music/commit/d55812edcc4a5479363ec42b99781ce41c94dd58) — Open the musical palette with six forms, strummed guitars and live grain delay (#2) ([PR #2](https://github.com/vaportown/vapor-music/pull/2))
- `2026-12-04T21:46:08-04:00` **vapor** [`3cf1e45`](https://github.com/vaportown/vapor/commit/3cf1e459b91eff255030f49ad18ca90d6faddb75) — fix(release): qualify native archives and publish v0.1.1 (#38) ([PR #38](https://github.com/vaportown/vapor/pull/38))
- `2026-12-04T21:56:53-04:00` **vaportown** [`69d8b97`](https://github.com/vaportown/vaportown/commit/69d8b97ad31d618afa6ae4d75e335a67ea218203) — Play the expanded Vapor Music edition and show its texture changes (#63) ([PR #63](https://github.com/vaportown/vaportown/pull/63))

## 10. Pair hosts through Cloud Relay

**Strategy:** Remote hosts needed authenticated pairing, and the native apps needed custom GPU-composited controls instead of stock macOS menus.

_Window: 2026-12-04T22:05:57-04:00 → 2026-12-05T01:08:26-04:00 · 28 commits across vapor, vaportown, vapor-mac, vapor-browser, vapor-music_

Vapor Pro billing, passkey device pairing, and Durable Object Cloud Relay linked remote machines to the pool daemon. In the same late-night pass, Vapor.app bundled the browser and quota-reset helpers, replaced stock AppKit popovers with custom CALayer controls and obsidian meters, and turned /buildlog into a multi-provider visual essay.

### Key Inflection Points

- **Vapor Pro billing & Cloud Relay** ([vaportown#56](https://github.com/vaportown/vaportown/pull/56)): Adds passkey sign-in, device pairing, Durable Object relay queues, and push alerts on vapor.town.
- **Authenticated multi-host daemon linking** ([vapor#41](https://github.com/vaportown/vapor/pull/41)): Connects vapord across machines over Cloud Relay with host-scoped lease and usage sync.
- **Obsidian design system & bundled helpers** ([vapor-mac#25](https://github.com/vaportown/vapor-mac/pull/25)): Bundles VaporBrowser and VaporClaudeReset inside Vapor.app alongside custom CALayer menus, OpenMono glyphs, and precision meters.
- **Multi-provider visual essay & token reconciliation** ([vaportown#70](https://github.com/vaportown/vaportown/pull/70)): Rebuilds /buildlog around shared provider scales, hourly code volume, and verified parent/worker token ledgers.

### Commits

- `2026-12-04T22:05:57-04:00` **vapor** [`2ea04f5`](https://github.com/vaportown/vapor/commit/2ea04f55e355c66a3e95f7b487c17a1619f38f0f) — fix(install): atomically replace running CLI executables (#40) ([PR #40](https://github.com/vaportown/vapor/pull/40))
- `2026-12-04T22:08:17-04:00` **vaportown** [`14d4bca`](https://github.com/vaportown/vaportown/commit/14d4bca99d146a70a572892968d5e4a96dd63011) — Fix routing examples, mobile readability, and replay coverage (#61) ([PR #61](https://github.com/vaportown/vaportown/pull/61))
- `2026-12-04T22:20:11-04:00` **vapor** [`bc0bab1`](https://github.com/vaportown/vapor/commit/bc0bab130af535fd037d84311cc0548baa2f434d) — fix(routing): clean up timed-out hooks for v0.1.2 (#39) ([PR #39](https://github.com/vaportown/vapor/pull/39))
- `2026-12-04T22:26:13-04:00` **vaportown** [`448a300`](https://github.com/vaportown/vaportown/commit/448a300e30667e42547ffbaf384f12eb6609cf79) — Add Vapor Pro billing, device pairing, Cloud Relay and push alerts (#56) ([PR #56](https://github.com/vaportown/vaportown/pull/56))
- `2026-12-04T22:27:37-04:00` **vaportown** [`4c5a4e9`](https://github.com/vaportown/vaportown/commit/4c5a4e90bbc4920099bf728a618579680214f1f0) — docs: correct pool inspection command (#64) ([PR #64](https://github.com/vaportown/vaportown/pull/64))
- `2026-12-04T22:28:26-04:00` **vapor-mac** [`11868fa`](https://github.com/vaportown/vapor-mac/commit/11868fa96482c07282c84aae7134db0b2754550a) — feat(ui): custom Rex-native menus and GPU-composited smooth scrolling (#21) ([PR #21](https://github.com/vaportown/vapor-mac/pull/21))
- `2026-12-04T22:28:35-04:00` **vapor-browser** [`ae1636a`](https://github.com/vaportown/vapor-browser/commit/ae1636a03ea8c8df0bd4bad403ec31b750dec669) — feat(ui): GPU-composited CALayer handoff controls and native UI standard (#21) ([PR #21](https://github.com/vaportown/vapor-browser/pull/21))
- `2026-12-04T22:29:33-04:00` **vaportown** [`44e34bc`](https://github.com/vaportown/vaportown/commit/44e34bc15763fc1f27d01b94bb1e789a2ae38d53) — Improve terminal mockup status text contrast (#65) ([PR #65](https://github.com/vaportown/vaportown/pull/65))
- `2026-12-04T22:43:38-04:00` **vapor-mac** [`d3c1ea5`](https://github.com/vaportown/vapor-mac/commit/d3c1ea51f602cb0f3aadb6b354e8af608890096c) — chore(release): bump VaporMacVersion to v0.6.2 (build 10) (#22) ([PR #22](https://github.com/vaportown/vapor-mac/pull/22))
- `2026-12-04T22:49:55-04:00` **vaportown** [`ec95d6c`](https://github.com/vaportown/vaportown/commit/ec95d6c70d82561785922b64f3ff17305345559d) — fix(deploy): bind production email and verify deployed revision (#66) ([PR #66](https://github.com/vaportown/vaportown/pull/66))
- `2026-12-04T22:50:04-04:00` **vaportown** [`e20d597`](https://github.com/vaportown/vaportown/commit/e20d5977fb2b2d939b30fafae94af7d39953ee17) — Turn the buildlog into a multi-provider visual essay (#67) ([PR #67](https://github.com/vaportown/vaportown/pull/67))
- `2026-12-04T22:58:26-04:00` **vapor-mac** [`f12a823`](https://github.com/vaportown/vapor-mac/commit/f12a823627bcda2c48075e3f943570f50f7939d2) — feat(builtins): bundle VaporBrowser & VaporClaudeReset and auto-configure claim-reset (v0.6.3) (#23) ([PR #23](https://github.com/vaportown/vapor-mac/pull/23))
- `2026-12-04T23:19:18-04:00` **vapor** [`d43b8ec`](https://github.com/vaportown/vapor/commit/d43b8ece1396592f29d71415d6e868e36665accf) — Add authenticated multi-host Cloud Relay and native host linking (#41) ([PR #41](https://github.com/vaportown/vapor/pull/41))
- `2026-12-04T23:27:26-04:00` **vapor-browser** [`e805859`](https://github.com/vaportown/vapor-browser/commit/e805859aad235d757dcd59ee26e47652316ca612) — Fix handoff footer covering the browser page (#22) ([PR #22](https://github.com/vaportown/vapor-browser/pull/22))
- `2026-12-04T23:30:12-04:00` **vapor** [`7c45293`](https://github.com/vaportown/vapor/commit/7c45293fe012e660540c1dcbf56e693ea3e98196) — release: bump workspace to 0.2.0 (#42) ([PR #42](https://github.com/vaportown/vapor/pull/42))
- `2026-12-04T23:33:15-04:00` **vaportown** [`92afda9`](https://github.com/vaportown/vaportown/commit/92afda911bcd5025783e2cd5fa918e685f47e646) — Lead the buildlog with strategy, prompting, and compounding checks (#69) ([PR #69](https://github.com/vaportown/vaportown/pull/69))
- `2026-12-04T23:36:53-04:00` **vapor-browser** [`06b8b99`](https://github.com/vaportown/vapor-browser/commit/06b8b9988cca12c917dce3b2c0ded7cb4544a238) — fix(server): exit non-zero on NWListener bind failure instead of hanging (#23) ([PR #23](https://github.com/vaportown/vapor-browser/pull/23))
- `2026-12-04T23:37:52-04:00` **vapor-mac** [`7e477c2`](https://github.com/vaportown/vapor-mac/commit/7e477c2762a5c14b223b6fb5ffd78d625957723e) — feat(ux): actionable recovery banners, self-healing plugins, and expanded agent journeys (v0.6.4) (#24) ([PR #24](https://github.com/vaportown/vapor-mac/pull/24))
- `2026-12-04T23:55:50-04:00` **vaportown** [`3c57ef1`](https://github.com/vaportown/vaportown/commit/3c57ef1dbaf3e17285024b19ea456a0e15b86f0c) — Simplify navigation and verify open states and desktop Orbit (#68) ([PR #68](https://github.com/vaportown/vaportown/pull/68))
- `2026-12-05T00:05:23-04:00` **vapor-mac** [`7de34b1`](https://github.com/vaportown/vapor-mac/commit/7de34b1852d811d70fa1521fbb01f846953cfb7a) — feat(design): v0.7.0 vapor.town obsidian design system, OpenMono glyphs, precision meters & keycaps (#25) ([PR #25](https://github.com/vaportown/vapor-mac/pull/25))
- `2026-12-05T00:15:24-04:00` **vapor-music** [`e31dd23`](https://github.com/vaportown/vapor-music/commit/e31dd2334254c89eefd3b58ea813d838ed80230b) — Vapor Music 1.2.0: develop motifs, shape the mix and expose field sounds (#3) ([PR #3](https://github.com/vaportown/vapor-music/pull/3))
- `2026-12-05T00:18:34-04:00` **vaportown** [`a9833d9`](https://github.com/vaportown/vaportown/commit/a9833d975327e959c17174ec7580692c0d2c5854) — Show the build in time and reconcile its agent usage (#70) ([PR #70](https://github.com/vaportown/vaportown/pull/70))
- `2026-12-05T00:24:19-04:00` **vaportown** [`14b6560`](https://github.com/vaportown/vaportown/commit/14b65608c592b11fa7c993df04d3172bf6ba2847) — Show environmental audio and Dawn instrument icons in Vapor Music (#71) ([PR #71](https://github.com/vaportown/vaportown/pull/71))
- `2026-12-05T00:29:41-04:00` **vapor-browser** [`8de4c91`](https://github.com/vaportown/vapor-browser/commit/8de4c911da2432b1e6fee50c06068e78e3406bc8) — Use the canonical Vapor mark in the Browser app icon (#24) ([PR #24](https://github.com/vaportown/vapor-browser/pull/24))
- `2026-12-05T00:31:32-04:00` **vapor-mac** [`4316f15`](https://github.com/vaportown/vapor-mac/commit/4316f157e8b2ce1af794534c0d481bac1172badc) — feat(ux): non-activating hotkey toggle, inline auto-detecting Add Account, and clear menu UX (v0.7.1) (#26) ([PR #26](https://github.com/vaportown/vapor-mac/pull/26))
- `2026-12-05T00:50:29-04:00` **vaportown** [`f790a9b`](https://github.com/vaportown/vaportown/commit/f790a9b93816d31c4981ed89ad52deb043720a75) — Make hourly code activity readable and enforce Vapor Town design tokens (#72) ([PR #72](https://github.com/vaportown/vaportown/pull/72))
- `2026-12-05T01:08:00-04:00` **vapor** [`6c7f513`](https://github.com/vaportown/vapor/commit/6c7f513d9abc18d3d1fda260cf588030618ba386) — perf(vapord): parallelize per-account usage probing and track task model tier (#43) ([PR #43](https://github.com/vaportown/vapor/pull/43))
- `2026-12-05T01:08:26-04:00` **vapor-mac** [`7a40c0d`](https://github.com/vaportown/vapor-mac/commit/7a40c0d706a7ac61d8db175ad13d6f99c5a3ab19) — feat(ux): vector provider icons, 6-slot semantic palette, auto-sync freshness & model tier schematic (v0.7.2) (#27) ([PR #27](https://github.com/vaportown/vapor-mac/pull/27))

## 11. Relicense and harden the browser

**Strategy:** Aligning the core suite under Functional Source License 1.1 clarified commercial terms while closing cross-origin risks on the loopback browser daemon.

_Window: 2026-12-05T09:40:35-04:00 → 2026-12-05T11:20:19-04:00 · 14 commits across vaportown, vapor, vapor-browser, vapor-mac, vapor-music_

The router, browser, and Mac companion moved to FSL-1.1-MIT. Alongside the license sweep, the homepage gained a 24-hour diurnal seascape with coupled tides and seabirds, Vapor Music added city-pop and sequenced synth arrangements, and vapor-browser began rejecting web-page or DNS-rebound requests while requiring a token off-host.

### Key Inflection Points

- **Suite-wide FSL-1.1-MIT relicensing** ([vapor#44](https://github.com/vaportown/vapor/pull/44)): Moves vapor, vapor-browser, and vapor-mac onto Functional Source License 1.1 with two-year MIT conversion.
- **24-hour diurnal seascape & coupled tides** ([vaportown#78](https://github.com/vaportown/vaportown/pull/78)): Adds astronomical sun and moon tracks, seabird kinematics, coupled wind/tide shaders, and an underlit MacBook keyboard.
- **Five-layer verification & CI ratchet table** ([vaportown#74](https://github.com/vaportown/vaportown/pull/74)): Documents the types, property-test, simulation, journey, and formal-proof stack with commit-verified payoff receipts.
- **Origin, DNS-rebinding & off-Mac token guard** ([vapor-browser#27](https://github.com/vaportown/vapor-browser/pull/27)): Blocks browser-origin and rebound-host requests to vapor-browser and enforces bearer authentication beyond loopback.

### Commits

- `2026-12-05T09:40:35-04:00` **vaportown** [`1db97e2`](https://github.com/vaportown/vaportown/commit/1db97e2e079faf5fe2b3b49e9327625e155bcab9) — Show hero Lock control only after dragging and hide Orbit until dragged (#73) ([PR #73](https://github.com/vaportown/vaportown/pull/73))
- `2026-12-05T09:41:55-04:00` **vaportown** [`56dd7d3`](https://github.com/vaportown/vaportown/commit/56dd7d335d6692ca803588a418af5073f9c2e236) — Explain the five-layer verification stack and CI ratchets on /buildlog (#74) ([PR #74](https://github.com/vaportown/vaportown/pull/74))
- `2026-12-05T09:43:54-04:00` **vapor** [`231b2d1`](https://github.com/vaportown/vapor/commit/231b2d1cbaeb17720d535b6c87e836bc362c2122) — chore: relicense Vapor under FSL-1.1-MIT and bump to 0.3.0 (#44) ([PR #44](https://github.com/vaportown/vapor/pull/44))
- `2026-12-05T09:44:13-04:00` **vapor-browser** [`ec3544e`](https://github.com/vaportown/vapor-browser/commit/ec3544e723ad0f92aa92c5b38a25c6f2c0118ce9) — chore: relicense under FSL-1.1-MIT and bump to 0.4.0 (#26) ([PR #26](https://github.com/vaportown/vapor-browser/pull/26))
- `2026-12-05T09:46:11-04:00` **vaportown** [`0b54013`](https://github.com/vaportown/vaportown/commit/0b54013b03ec3aa64e1270e7378816d7e3a4ba7d) — Center icons and status banners vertically and enforce ra off-center checks (#75) ([PR #75](https://github.com/vaportown/vaportown/pull/75))
- `2026-12-05T09:49:09-04:00` **vaportown** [`33d5254`](https://github.com/vaportown/vaportown/commit/33d5254f74237a10c417f4b3121b04b2c34f548e) — docs: label Vapor as FSL-1.1-MIT across vapor.town (#76) ([PR #76](https://github.com/vaportown/vaportown/pull/76))
- `2026-12-05T09:56:42-04:00` **vaportown** [`493bc25`](https://github.com/vaportown/vaportown/commit/493bc25a11f85430741a6e61823bd3176907f1bf) — Avoid SwiftShader rAF/WebGL stall during route vertical alignment checks (#77) ([PR #77](https://github.com/vaportown/vaportown/pull/77))
- `2026-12-05T10:00:22-04:00` **vaportown** [`8c414b2`](https://github.com/vaportown/vaportown/commit/8c414b2eb9bfa35ebb0386b1e6db97355c2615b4) — feat(mockups): add 24h diurnal seascape, seabirds, underlit keyboard, and coupled tides/wind (#78) ([PR #78](https://github.com/vaportown/vaportown/pull/78))
- `2026-12-05T10:04:12-04:00` **vapor-mac** [`e431165`](https://github.com/vaportown/vapor-mac/commit/e431165a6509661da37044d323daf183fd487309) — chore: relicense under FSL-1.1-MIT and bump to 0.8.0 (#28) ([PR #28](https://github.com/vaportown/vapor-mac/pull/28))
- `2026-12-05T10:13:42-04:00` **vapor-music** [`ca972e8`](https://github.com/vaportown/vapor-music/commit/ca972e8f82e27db56145e64330a6a2bbc3420ed6) — Vapor Music 1.3.0: jazz-pop writing, sequenced synths and an electronic kit (#4) ([PR #4](https://github.com/vaportown/vapor-music/pull/4))
- `2026-12-05T10:25:15-04:00` **vaportown** [`48e025a`](https://github.com/vaportown/vaportown/commit/48e025a08a733ceab312b2540c69810e9958386d) — Play edition 18: city-pop and sequenced synth arrangements in Vapor Music (#79) ([PR #79](https://github.com/vaportown/vaportown/pull/79))
- `2026-12-05T10:42:45-04:00` **vapor-browser** [`7ddd835`](https://github.com/vaportown/vapor-browser/commit/7ddd8356538987e8006cb3c0cbc394633bf7e20d) — Keep handoff pages open when returning to agent (#25) ([PR #25](https://github.com/vaportown/vapor-browser/pull/25))
- `2026-12-05T11:03:49-04:00` **vapor-browser** [`9eeb00a`](https://github.com/vaportown/vapor-browser/commit/9eeb00af06096d51c8b9903c76559a3bb8193258) — fix(daemon): list profiles on a fresh daemon without crashing (#28) ([PR #28](https://github.com/vaportown/vapor-browser/pull/28))
- `2026-12-05T11:20:19-04:00` **vapor-browser** [`c1b8bbd`](https://github.com/vaportown/vapor-browser/commit/c1b8bbd9f705b4da4fd875ffdcac83bc77fcad62) — Refuse web-page and rebound-host requests to the daemon; require a token beyond this Mac (#27) ([PR #27](https://github.com/vaportown/vapor-browser/pull/27))

## 12. Ship the iPhone companion

**Strategy:** Operators away from their desk needed host-scoped phone control and reliable attention signals when a terminal session blocked on human input.

_Window: 2026-12-05T11:28:58-04:00 → 2026-12-05T13:30:55-04:00 · 15 commits across vapor-mac, vapor, vaportown, vapor-diagrams, vapor-browser, vapor-plugin-claude-reset_

Vapor gained an iOS companion and host-aware task dispatch, while the CLI wrapped raw PTY sessions with launch auto-approval, auto-continue, and needs-you detection. Pine Island grew into a real-time astronomical and marine habitat, diagram tests began failing on any clipped label, and every repository README replaced abstract descriptions with real product screenshots.

### Key Inflection Points

- **Host-scoped cloud control & iOS companion** ([vapor-mac#20](https://github.com/vaportown/vapor-mac/pull/20)): Pairs an iOS client with remote hosts through Cloud Relay for mobile pool monitoring and task dispatch.
- **Raw PTY wrapping, auto-continue & needs-you** ([vapor#45](https://github.com/vaportown/vapor/pull/45)): Ships Vapor 0.4.0 with raw terminal passthrough, launch auto-approval, quota auto-continue, and needs-you state detection.
- **Compact Home, Needs you badge & attachment composer** ([vapor-mac#29](https://github.com/vaportown/vapor-mac/pull/29)): Adds Vapor.app 0.9.0 compact Home layout, attention badges, growing prompt input with file attachments, and searchable project picker.
- **Living Pine Island habitat & real product showcase** ([vaportown#81](https://github.com/vaportown/vaportown/pull/81)): Expands the coastal scene with real star catalogs, cloth-sail boats, sea life, and real native app screenshots across vapor.town and READMEs.

### Commits

- `2026-12-05T11:28:58-04:00` **vapor-mac** [`d66f109`](https://github.com/vaportown/vapor-mac/commit/d66f109bbb51d9675458d56a196ad71ace5d4330) — Add host-scoped cloud control and the iOS companion (#20) ([PR #20](https://github.com/vaportown/vapor-mac/pull/20))
- `2026-12-05T11:41:59-04:00` **vapor** [`3dd531f`](https://github.com/vaportown/vapor/commit/3dd531fdafe293595d3e50f31654244ec88689eb) — Reliable wrapped sessions: raw terminal, launch auto-approval, auto-continue, needs-you (0.4.0) (#45) ([PR #45](https://github.com/vaportown/vapor/pull/45))
- `2026-12-05T11:51:19-04:00` **vapor-mac** [`05a2c22`](https://github.com/vaportown/vapor-mac/commit/05a2c22f5c7c11c61de4721fd8f351129125f28d) — fix(release): authenticate browser admission API reads when a token is set (#31) ([PR #31](https://github.com/vaportown/vapor-mac/pull/31))
- `2026-12-05T12:02:48-04:00` **vapor-mac** [`4e957e5`](https://github.com/vaportown/vapor-mac/commit/4e957e5ff66e46b941f9f54bab1d66245fb3e024) — Compact Home, Needs you badge, growing prompt with attachments, searchable project picker (0.9.0) (#29) ([PR #29](https://github.com/vaportown/vapor-mac/pull/29))
- `2026-12-05T12:26:43-04:00` **vaportown** [`d667be5`](https://github.com/vaportown/vaportown/commit/d667be5fa1eb00fda0c403fa3ca99839c34325ff) — Make the seascape a living habitat: real-time clock, real stars, weather, sailboat, islander, sea life (#81) ([PR #81](https://github.com/vaportown/vaportown/pull/81))
- `2026-12-05T12:27:54-04:00` **vapor-diagrams** [`c02c2f7`](https://github.com/vaportown/vapor-diagrams/commit/c02c2f7e5b1c98a4f0a7aff3ad8c52f36d9e013d) — Fit every diagram label and fail the tests when one is cut off (#11) ([PR #11](https://github.com/vaportown/vapor-diagrams/pull/11))
- `2026-12-05T12:29:06-04:00` **vapor-mac** [`a2bee3d`](https://github.com/vaportown/vapor-mac/commit/a2bee3d11169a89ce08e0787beb5e5c0e1de7e01) — Bundle Vapor Browser 0.4.3 (0.9.1) (#32) ([PR #32](https://github.com/vaportown/vapor-mac/pull/32))
- `2026-12-05T12:34:01-04:00` **vapor** [`dd0be61`](https://github.com/vaportown/vapor/commit/dd0be618abb441991882ec226a281a19fb63fc70) — Describe the product in the README and show it (#46) ([PR #46](https://github.com/vaportown/vapor/pull/46))
- `2026-12-05T12:46:51-04:00` **vapor-browser** [`6d3c20b`](https://github.com/vaportown/vapor-browser/commit/6d3c20b3de849043ec9077db13c5285e4359691a) — Lead the README with the handoff screenshots and the Chrome comparison (#29) ([PR #29](https://github.com/vaportown/vapor-browser/pull/29))
- `2026-12-05T12:46:58-04:00` **vapor-plugin-claude-reset** [`e9797fe`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/e9797fec993f031d48ab520e9bdfed4a3be7d791) — Say what the helper does in plain words (#17) ([PR #17](https://github.com/vaportown/vapor-plugin-claude-reset/pull/17))
- `2026-12-05T12:48:40-04:00` **vapor-mac** [`945117d`](https://github.com/vaportown/vapor-mac/commit/945117d4bfd81fe8b861b93a7cf9c37fee6cbff7) — Show the app in the README with screenshots from its own views (#30) ([PR #30](https://github.com/vaportown/vapor-mac/pull/30))
- `2026-12-05T12:53:29-04:00` **vaportown** [`6530591`](https://github.com/vaportown/vaportown/commit/65305916b2a47fcd2d8b46fb9368a55b9348f32a) — Describe Vapor as a menu bar app and CLI, and show the real product (#80) ([PR #80](https://github.com/vaportown/vaportown/pull/80))
- `2026-12-05T12:54:26-04:00` **vapor-mac** [`2f33a0b`](https://github.com/vaportown/vapor-mac/commit/2f33a0b4d1b7fb09075d7112619aa50bb26c9b21) — fix: the menu bar panel stays open after the click that opens it (#33) ([PR #33](https://github.com/vaportown/vapor-mac/pull/33))
- `2026-12-05T13:05:00-04:00` **vapor-plugin-claude-reset** [`29210a1`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/29210a1ba74bc30fb92d675bee2ca6dec3d198e6) — Pass the release version input through env (#18) ([PR #18](https://github.com/vaportown/vapor-plugin-claude-reset/pull/18))
- `2026-12-05T13:30:55-04:00` **vapor-mac** [`a5637c7`](https://github.com/vaportown/vapor-mac/commit/a5637c7e3e8ef0f276b19aee8dfaf5a6b5141999) — 0.9.3: host-aware tasks, safer cloud sign-in, review fixes (#34) ([PR #34](https://github.com/vaportown/vapor-mac/pull/34))

## 13. Open the session window

**Strategy:** Moving from menu-bar glances to full session management, plain-text URL scores, and a dedicated GitHub organization consolidated the eight-repository suite.

_Window: 2026-12-05T18:55:28-04:00 → 2026-12-05T21:03:55-04:00 · 27 commits across vapor-mac, vaportown, vapor-forum, vapor-music, vapor, vapor-browser, vapor-diagrams, vapor-plugin-claude-reset_

Vapor 0.5.0 grouped Rex sessions in fours with names that track the work, paired with a full macOS session window in Vapor.app 0.10.0 for reading, finding, renaming, and opening sessions. Vapor Music 2.0 put whole editable scores into plain URL paths, Pine Island gained a deterministic simulated village and visitor-local weather, Vapor Forum opened its architecture preview, and all eight repositories moved under github.com/vaportown.

### Key Inflection Points

- **Rex groups of four & work-tracking session names** ([vapor#47](https://github.com/vaportown/vapor/pull/47)): Ships Vapor 0.5.0 with four-session Rex groups, automatic work-following session titles, and forkable lifecycle plugins.
- **Main macOS session window in Vapor.app 0.10.0** ([vapor-mac#35](https://github.com/vaportown/vapor-mac/pull/35)): Adds a dedicated macOS window to browse, search, rename, and jump directly into active Rex sessions.
- **Vapor Music 2.0 plain-text URL scores** ([vapor-music#5](https://github.com/vaportown/vapor-music/pull/5)): Encodes complete readable, editable musical scores directly in the URL path with on-roll effect lanes and an agent skill.
- **Simulated Pine Island village, local weather & /forum** ([vaportown#82](https://github.com/vaportown/vaportown/pull/82)): Builds a discrete-event island village with visitor-local MET Norway weather alongside /harness, /studio, /forum, and the vaportown org migration.

### Commits

- `2026-12-05T18:55:28-04:00` **vapor-mac** [`5e6f5ba`](https://github.com/vaportown/vapor-mac/commit/5e6f5baeceaa2969e23d02e632000aadfdc083c8) — docs: point vapor.town Mac app links to /app (#36) ([PR #36](https://github.com/vaportown/vapor-mac/pull/36))
- `2026-12-05T18:57:52-04:00` **vaportown** [`7823ad7`](https://github.com/vaportown/vaportown/commit/7823ad74d2181b526074a8eff3fb010185d22444) — Rename /dispatch to /app and redirect legacy URLs (#84) ([PR #84](https://github.com/vaportown/vaportown/pull/84))
- `2026-12-05T19:25:41-04:00` **vaportown** [`cd091aa`](https://github.com/vaportown/vaportown/commit/cd091aa252dc0e962e6bb59a935102b534e03989) — Vapor Town: a simulated village on Pine Island (#82) ([PR #82](https://github.com/vaportown/vaportown/pull/82))
- `2026-12-05T19:27:57-04:00` **vapor-forum** [`73965bf`](https://github.com/vaportown/vapor-forum/commit/73965bf9362ec4136a63a9d05d4368560b3c6b17) — Initialize repository with FSL-1.1-MIT license
- `2026-12-05T19:30:16-04:00` **vapor-forum** [`8274df0`](https://github.com/vaportown/vapor-forum/commit/8274df03bbc0f4c1f881adcef6ba8fd5c02ca1f5) — Add Vapor Forum README, architecture wiki, and verification CI (#1) ([PR #1](https://github.com/vaportown/vapor-forum/pull/1))
- `2026-12-05T19:30:43-04:00` **vapor-music** [`8770c27`](https://github.com/vaportown/vapor-music/commit/8770c27ffe839cf7727c249ad90b8c9d0572a4ec) — Vapor Music 2.0.0: scores as plain text in a URL (#5) ([PR #5](https://github.com/vaportown/vapor-music/pull/5))
- `2026-12-05T19:35:29-04:00` **vapor** [`d9a5a1d`](https://github.com/vaportown/vapor/commit/d9a5a1df743dff5326ef6fb313628d499555ce1e) — Rex groups of four, session names that follow the work, forkable plugins (0.5.0) (#47) ([PR #47](https://github.com/vaportown/vapor/pull/47))
- `2026-12-05T19:43:38-04:00` **vapor-browser** [`5fe58c8`](https://github.com/vaportown/vapor-browser/commit/5fe58c893764ebe10b01c908344809672d602208) — Harden the daemon: page navigation, quit, updates, reaping, tab cleanup, screenshots, HTTP, release (0.4.4) (#30) ([PR #30](https://github.com/vaportown/vapor-browser/pull/30))
- `2026-12-05T19:44:55-04:00` **vaportown** [`98dd964`](https://github.com/vaportown/vaportown/commit/98dd964660f407d554f61bb387ad57fe9539f051) — Give the island the visitor's own sky and weather (#83) ([PR #83](https://github.com/vaportown/vaportown/pull/83))
- `2026-12-05T19:46:24-04:00` **vaportown** [`a25b5d3`](https://github.com/vaportown/vaportown/commit/a25b5d328bff2f440f9eb7ef7fd06a1553f8f035) — Vapor Music 2.0: open text scores, on-roll effects, docs and agent skill (#85) ([PR #85](https://github.com/vaportown/vaportown/pull/85))
- `2026-12-05T19:51:23-04:00` **vaportown** [`fba947e`](https://github.com/vaportown/vaportown/commit/fba947e2da0beb0822e89c07eb08f07d7ce74b02) — Add /harness, /studio, /forum and Mac + iOS app showcase (#86) ([PR #86](https://github.com/vaportown/vaportown/pull/86))
- `2026-12-05T19:54:27-04:00` **vapor** [`c5f2c86`](https://github.com/vaportown/vapor/commit/c5f2c8626751d18f491f67325a84f429d602bad8) — chore: update GitHub org references from hraness to vaportown (#48) ([PR #48](https://github.com/vaportown/vapor/pull/48))
- `2026-12-05T19:55:00-04:00` **vapor-forum** [`25914a3`](https://github.com/vaportown/vapor-forum/commit/25914a3d47b5b353a8e1d57ece2c287a6b2e0fde) — chore: update GitHub org references from hraness to vaportown (#2) ([PR #2](https://github.com/vaportown/vapor-forum/pull/2))
- `2026-12-05T19:55:11-04:00` **vapor-diagrams** [`1415729`](https://github.com/vaportown/vapor-diagrams/commit/141572999f91c5e7465719e44bdfacc6d6c91a79) — chore: update GitHub org references from hraness to vaportown (#12) ([PR #12](https://github.com/vaportown/vapor-diagrams/pull/12))
- `2026-12-05T19:55:24-04:00` **vapor-plugin-claude-reset** [`79c4b39`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/79c4b399f1b1b0166d267d50e6ad2901a9b7b144) — chore: update GitHub org references from hraness to vaportown (#19) ([PR #19](https://github.com/vaportown/vapor-plugin-claude-reset/pull/19))
- `2026-12-05T20:04:51-04:00` **vaportown** [`2bc92cb`](https://github.com/vaportown/vaportown/commit/2bc92cbc86138683c8f66062a6237d6896524c01) — Use redirect: manual in /api/weather for Cloudflare workerd compatibility (#88) ([PR #88](https://github.com/vaportown/vaportown/pull/88))
- `2026-12-05T20:05:25-04:00` **vapor-music** [`d38d563`](https://github.com/vaportown/vapor-music/commit/d38d563ef829d9f3813e15ce4dc2285af513eaaf) — chore: update GitHub org references from hraness to vaportown (#6) ([PR #6](https://github.com/vaportown/vapor-music/pull/6))
- `2026-12-05T20:05:39-04:00` **vaportown** [`8b8a864`](https://github.com/vaportown/vaportown/commit/8b8a8640fc789d2b9755912d0c628d6625447d91) — fix(music): resolve CodeQL alerts in docs.mjs and point to vaportown/vapor-music (#89) ([PR #89](https://github.com/vaportown/vaportown/pull/89))
- `2026-12-05T20:07:13-04:00` **vapor-mac** [`f9a0828`](https://github.com/vaportown/vapor-mac/commit/f9a08281ea24d5b878cd000d3e59460453522d21) — A main window for sessions: read, find, rename and open in Rex (0.10.0) (#35) ([PR #35](https://github.com/vaportown/vapor-mac/pull/35))
- `2026-12-05T20:16:19-04:00` **vaportown** [`1e29e57`](https://github.com/vaportown/vaportown/commit/1e29e573537c0a1bb6ccf55ffbf6e2efdfd53981) — Rename /lab to /studio with brand icon library and portfolio icons (#90) ([PR #90](https://github.com/vaportown/vaportown/pull/90))
- `2026-12-05T20:17:49-04:00` **vapor-browser** [`a31ed70`](https://github.com/vaportown/vapor-browser/commit/a31ed7068565126313607b74f75adc547fcfb44f) — chore: update GitHub org references from hraness to vaportown (#31) ([PR #31](https://github.com/vaportown/vapor-browser/pull/31))
- `2026-12-05T20:20:24-04:00` **vapor-music** [`a032d1a`](https://github.com/vaportown/vapor-music/commit/a032d1ad3657dde39ec086281ce9eb30eb965f79) — ci: add npm Trusted Publishing release workflow and update org URLs (#7) ([PR #7](https://github.com/vaportown/vapor-music/pull/7))
- `2026-12-05T20:23:56-04:00` **vaportown** [`1c89bfb`](https://github.com/vaportown/vaportown/commit/1c89bfbe2612f547223ab3b32edebfe8f23299d9) — Update Vapor for Mac product screenshots for 0.10.0 (#91) ([PR #91](https://github.com/vaportown/vaportown/pull/91))
- `2026-12-05T20:24:23-04:00` **vaportown** [`7248206`](https://github.com/vaportown/vaportown/commit/7248206f7a25554696ead73479e64e6159b967b4) — chore: update GitHub org references from hraness to vaportown (#87) ([PR #87](https://github.com/vaportown/vaportown/pull/87))
- `2026-12-05T20:39:13-04:00` **vapor-mac** [`0d60e70`](https://github.com/vaportown/vapor-mac/commit/0d60e7015d4c533821229ef256548da566e8aa9e) — chore: update GitHub org references from hraness to vaportown (#37) ([PR #37](https://github.com/vaportown/vapor-mac/pull/37))
- `2026-12-05T21:01:10-04:00` **vaportown** [`147794b`](https://github.com/vaportown/vaportown/commit/147794b047bc62daec912b0a83dab49a13098b28) — feat(seascape): always-on orbit, extended viewport, mobile zoom-out, world zoom & Vapor menubar loop (#92) ([PR #92](https://github.com/vaportown/vaportown/pull/92))
- `2026-12-05T21:03:55-04:00` **vapor-browser** [`6e2d541`](https://github.com/vaportown/vapor-browser/commit/6e2d54188f3c24a1220d1e0737eb7ed6db4764af) — feat: surface WebAuthn WKWebView notice + Open in Browser fallback and add setup-agents (0.4.5) (#33) ([PR #33](https://github.com/vaportown/vapor-browser/pull/33))

## 14. Sync the workspace across devices

**Strategy:** Each Mac, iPhone and paired host kept its own copy of sessions and tasks, so the workspace needed one replicated store that every client reads.

_Window: 2026-12-05T21:08:56-04:00 → 2026-12-06T06:00:13-04:00 · 22 commits across vapor-forum, vaportown, vapor, vapor-mac_

Cloud Relay gained isolated per-account D1 and R2 sync with a hybrid logical clock. Vapor moved sessions into one SQLite store, replicated account, project and Forum facets, paged durable history for native clients and replayed offline iPhone edits. Mac and terminal clients now share one authenticated daemon and relay session, which Vapor 0.6.3 and 0.6.4 shipped and later Mission forwarding reuses.

### Key Inflection Points

- **Per-account relay sync** ([vaportown#97](https://github.com/vaportown/vaportown/pull/97)): Gives each account its own D1 database and R2 store behind Cloud Relay, with a sync engine and hybrid logical clock.
- **One SQLite session store** ([vapor#49](https://github.com/vaportown/vapor/pull/49)): Unifies sessions, plugin presenters and workspace clients on a shared SQLite store.
- **Offline iPhone edits** ([vapor#68](https://github.com/vaportown/vapor/pull/68)): Replicates the paired iPhone workspace and replays edits made while it was offline.
- **Shared daemon session** ([vapor#65](https://github.com/vaportown/vapor/pull/65)): Lets native and terminal clients share one authenticated daemon and relay session.
- **Vapor 0.6.4** ([vapor#70](https://github.com/vaportown/vapor/pull/70)): Releases the shared native and terminal sessions.

### Commits

- `2026-12-05T21:08:56-04:00` **vapor-forum** [`0b79b13`](https://github.com/vaportown/vapor-forum/commit/0b79b137eb3f6b667c180fb9d785810e06828070) — docs: lock unified Vapor multi-surface, local ML, plugin & D1 sync architecture (#3) ([PR #3](https://github.com/vaportown/vapor-forum/pull/3))
- `2026-12-06T00:05:36-04:00` **vaportown** [`10c7248`](https://github.com/vaportown/vaportown/commit/10c7248ba4164c4ea86cfcbc1e4c9e1a34b76dad) — Build isolated per-account D1 and R2 relay sync (#97) ([PR #97](https://github.com/vaportown/vaportown/pull/97))
- `2026-12-06T00:35:38-04:00` **vaportown** [`7bb0e8e`](https://github.com/vaportown/vaportown/commit/7bb0e8eac9e144e267b89029ced1505f8b064eb2) — Serve native session slots from a paired Pro host (#99) ([PR #99](https://github.com/vaportown/vaportown/pull/99))
- `2026-12-06T00:51:33-04:00` **vaportown** [`95e70e0`](https://github.com/vaportown/vaportown/commit/95e70e037dee4e19dcf038ff99210d504183b94e) — Promote current main when release jobs finish out of order (#101) ([PR #101](https://github.com/vaportown/vaportown/pull/101))
- `2026-12-06T00:53:15-04:00` **vapor** [`9df2f17`](https://github.com/vaportown/vapor/commit/9df2f176019066b875bc61feae8921dce4f83ebb) — Unify SQLite sessions, plugin presenters and workspace clients (#49) ([PR #49](https://github.com/vaportown/vapor/pull/49))
- `2026-12-06T00:54:34-04:00` **vapor** [`cd9e951`](https://github.com/vaportown/vapor/commit/cd9e951ca9178c5cdea99f3a67463067ab37c199) — Wire semantic search and native dictation into the terminal workspace (#50) ([PR #50](https://github.com/vaportown/vapor/pull/50))
- `2026-12-06T01:03:20-04:00` **vapor** [`bb47bf4`](https://github.com/vaportown/vapor/commit/bb47bf477bcd771ada69d32fbae00a02f76ca087) — Replicate scoped account, project and Forum post facets (#53) ([PR #53](https://github.com/vaportown/vapor/pull/53))
- `2026-12-06T01:26:46-04:00` **vapor** [`e16f356`](https://github.com/vaportown/vapor/commit/e16f356c8272af75eff1e9457377fcb67e4dd8d6) — Reduce P99 dispatch routing allocations (#56) ([PR #56](https://github.com/vaportown/vapor/pull/56))
- `2026-12-06T02:25:09-04:00` **vaportown** [`5b3d64b`](https://github.com/vaportown/vaportown/commit/5b3d64b3503a514d614af901fca7d68449271bae) — Forward retained task history to the selected host (#108) ([PR #108](https://github.com/vaportown/vaportown/pull/108))
- `2026-12-06T02:42:54-04:00` **vaportown** [`fe025a0`](https://github.com/vaportown/vaportown/commit/fe025a0cc3dc9bd9bbcecd6563fd90a576613b09) — Canonicalize signed zero at the simulation lower bound (#111) ([PR #111](https://github.com/vaportown/vaportown/pull/111))
- `2026-12-06T02:43:10-04:00` **vapor** [`9b65851`](https://github.com/vaportown/vapor/commit/9b65851b715c520a5dabce6ef6794f311f35d9d0) — Share host-scoped pool and worktree projections with native surfaces (#61) ([PR #61](https://github.com/vaportown/vapor/pull/61))
- `2026-12-06T02:50:48-04:00` **vapor** [`0219311`](https://github.com/vaportown/vapor/commit/0219311cda88abfe5b9de522bb13c2d3ea01cb04) — Index screenshots and audio in local semantic search (#58) ([PR #58](https://github.com/vaportown/vapor/pull/58))
- `2026-12-06T03:11:23-04:00` **vaportown** [`1dd11cb`](https://github.com/vaportown/vaportown/commit/1dd11cbc8a85040160ed6df4fb1bec73673e5845) — test: exercise fence ordering at the logical clock limit (#115) ([PR #115](https://github.com/vaportown/vaportown/pull/115))
- `2026-12-06T03:49:56-04:00` **vapor** [`5696177`](https://github.com/vaportown/vapor/commit/5696177f3175093698f5b7fdcb639a30dc2d4a32) — Page durable session history for native clients (#60) ([PR #60](https://github.com/vaportown/vapor/pull/60))
- `2026-12-06T03:56:20-04:00` **vaportown** [`c70e127`](https://github.com/vaportown/vaportown/commit/c70e12777212fa95f8f7d1df0ee0266a4e51fad3) — Route task renames to the authenticated advertising host (#117) ([PR #117](https://github.com/vaportown/vaportown/pull/117))
- `2026-12-06T04:02:40-04:00` **vapor** [`0cf4cdd`](https://github.com/vaportown/vapor/commit/0cf4cddac7ab2fabbd36215ad4195bca87ec062f) — Share the authenticated daemon and relay session across clients (#65) ([PR #65](https://github.com/vaportown/vapor/pull/65))
- `2026-12-06T04:04:01-04:00` **vapor** [`21b2276`](https://github.com/vaportown/vapor/commit/21b22766a0f7eb76691a53ab55b4277ef25e385b) — Release Vapor 0.6.3 with integrated reset safeguards and session history (#69) ([PR #69](https://github.com/vaportown/vapor/pull/69))
- `2026-12-06T04:10:20-04:00` **vapor** [`49b67b4`](https://github.com/vaportown/vapor/commit/49b67b4fd7ce14eace15d4409aee706654d991cf) — Stream task and pool state in the packaged terminal (#66) ([PR #66](https://github.com/vaportown/vapor/pull/66))
- `2026-12-06T04:16:18-04:00` **vapor** [`88c306c`](https://github.com/vaportown/vapor/commit/88c306ce740910992e03f0e1a184d8ad5de0d921) — Synchronize the paired iPhone SQLite workspace and replay offline edits (#68) ([PR #68](https://github.com/vaportown/vapor/pull/68))
- `2026-12-06T04:23:30-04:00` **vapor** [`37c990a`](https://github.com/vaportown/vapor/commit/37c990a5ed056be102ebd75bdc3262a51751737a) — Release Vapor 0.6.4 with shared native and terminal sessions (#70) ([PR #70](https://github.com/vaportown/vapor/pull/70))
- `2026-12-06T04:29:08-04:00` **vapor** [`070a14f`](https://github.com/vaportown/vapor/commit/070a14f4be901a8a8dd1573bf34f29961ec37794) — Measure terminal reader allocations on the executing thread (#72) ([PR #72](https://github.com/vaportown/vapor/pull/72))
- `2026-12-06T06:00:13-04:00` **vapor-mac** [`41d54f5`](https://github.com/vaportown/vapor-mac/commit/41d54f5408c3a83ed50ec79d2dcd5d07c1a12ef0) — Unify native sessions, Forum and local model inference (#40) ([PR #40](https://github.com/vaportown/vapor-mac/pull/40))

## 15. Give every repository one voice

**Strategy:** Nine repositories had drifted apart in icons, READMEs and writing rules, so one style guide and one mark had to reach all of them.

_Window: 2026-12-05T21:16:35-04:00 → 2026-12-07T00:06:56-04:00 · 24 commits across vaportown, vapor-diagrams, vapor-forum, vapor-music, vapor-plugin-claude-reset, vapor-browser, vapor-mac, vapor, vapor-trail_

Six repositories put the Studio icon at the top of their READMEs, and most synced the shared writing and style guides twice: first with new agent instructions, then with progressive-disclosure rules that put the answer before the detail. The site overhauled its marketing and docs copy, launched an engineering blog, added a Vapor Trail essay with margin notes and refreshed the buildlog ledger.

### Key Inflection Points

- **Studio product icons** ([vaportown#109](https://github.com/vaportown/vaportown/pull/109)): Shows Trail and the flat Music mark in Studio and exports the product icons the READMEs reuse.
- **Shared writing guides** ([vapor-plugin-claude-reset#21](https://github.com/vaportown/vapor-plugin-claude-reset/pull/21)): Syncs the writing and style guides and adds agent instructions to the reset plugin, one of five matching sweeps.
- **Progressive disclosure** ([vapor#73](https://github.com/vaportown/vapor/pull/73)): Syncs the progressive-disclosure guides and refines the Vapor README.
- **Copy overhaul and blog** ([vaportown#113](https://github.com/vaportown/vaportown/pull/113)): Rewrites marketing and docs copy and launches the engineering blog.
- **Vapor Trail essay** ([vaportown#119](https://github.com/vaportown/vaportown/pull/119)): Adds the Vapor Trail essay with margin notes and progressive-disclosure site copy.

### Commits

- `2026-12-05T21:16:35-04:00` **vaportown** [`09812d7`](https://github.com/vaportown/vaportown/commit/09812d722d5037bec69859648b4343e43ff15e67) — Update /buildlog across all 8 Vapor repositories with latest LOC and 3.39B token ledger (#93) ([PR #93](https://github.com/vaportown/vaportown/pull/93))
- `2026-12-06T02:17:44-04:00` **vaportown** [`5196cdc`](https://github.com/vaportown/vaportown/commit/5196cdcc5d46b883c7df5db98e0cc9d664efb6f2) — Show Trail and the flat Music mark in Studio and export product icons (#109) ([PR #109](https://github.com/vaportown/vaportown/pull/109))
- `2026-12-06T02:28:25-04:00` **vapor-diagrams** [`b83e6d0`](https://github.com/vaportown/vapor-diagrams/commit/b83e6d0724042c16709b80dc610d7628f2e69218) — Use the Studio icon at the top of the README (#13) ([PR #13](https://github.com/vaportown/vapor-diagrams/pull/13))
- `2026-12-06T02:28:25-04:00` **vapor-forum** [`d2b3220`](https://github.com/vaportown/vapor-forum/commit/d2b3220e560442fe121adafcb0a1e5da6049c6ad) — Use the Studio icon at the top of the README (#4) ([PR #4](https://github.com/vaportown/vapor-forum/pull/4))
- `2026-12-06T02:28:25-04:00` **vapor-music** [`05d650a`](https://github.com/vaportown/vapor-music/commit/05d650a8c45f589d6c37f32618f1da6a13e73919) — Use the Studio icon at the top of the README (#12) ([PR #12](https://github.com/vaportown/vapor-music/pull/12))
- `2026-12-06T02:31:01-04:00` **vapor-plugin-claude-reset** [`bb1dff3`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/bb1dff34f9b9a0984cbedf51ebd45ad811b6d253) — Use the Studio icon at the top of the README (#20) ([PR #20](https://github.com/vaportown/vapor-plugin-claude-reset/pull/20))
- `2026-12-06T02:34:50-04:00` **vapor-browser** [`ae1b891`](https://github.com/vaportown/vapor-browser/commit/ae1b89108a0c40dcd85411094d385c842f386ac0) — Use the Studio icon at the top of the README (#38) ([PR #38](https://github.com/vaportown/vapor-browser/pull/38))
- `2026-12-06T02:39:26-04:00` **vapor-mac** [`50b1e0c`](https://github.com/vaportown/vapor-mac/commit/50b1e0c565d154a178d4ce97fb6d359b27e3363b) — Use the Studio icon at the top of the README (#41) ([PR #41](https://github.com/vaportown/vapor-mac/pull/41))
- `2026-12-06T02:44:08-04:00` **vapor-mac** [`a6b19ef`](https://github.com/vaportown/vapor-mac/commit/a6b19efbf27744569f196280182a90ffc580c6b8) — Sync Vapor writing style guide and tighten README, AGENTS, and changelog copy (#42) ([PR #42](https://github.com/vaportown/vapor-mac/pull/42))
- `2026-12-06T03:02:20-04:00` **vapor-diagrams** [`a7d5640`](https://github.com/vaportown/vapor-diagrams/commit/a7d564022bbd37e7a4326da21548668eaebb9d9c) — Sync WRITING.md and STYLE.md, add AGENTS.md, and polish README (#14) ([PR #14](https://github.com/vaportown/vapor-diagrams/pull/14))
- `2026-12-06T03:03:12-04:00` **vapor-music** [`0c93b04`](https://github.com/vaportown/vapor-music/commit/0c93b0410fffa3bd596c62dabd5cfe415f2530f9) — Sync WRITING.md and STYLE.md, add AGENTS.md, and polish README and docs (#13) ([PR #13](https://github.com/vaportown/vapor-music/pull/13))
- `2026-12-06T03:03:21-04:00` **vapor-forum** [`efb5e03`](https://github.com/vaportown/vapor-forum/commit/efb5e03c3ee0138e468054c39739ec2fede6f721) — Sync WRITING.md and STYLE.md, add AGENTS.md, and polish README and wiki (#5) ([PR #5](https://github.com/vaportown/vapor-forum/pull/5))
- `2026-12-06T03:04:19-04:00` **vapor-plugin-claude-reset** [`e91a082`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/e91a082b0a1891272ce86778aa97a7869879012a) — Sync WRITING.md and STYLE.md, add AGENTS.md, and polish README and docs (#21) ([PR #21](https://github.com/vaportown/vapor-plugin-claude-reset/pull/21))
- `2026-12-06T03:07:35-04:00` **vapor-browser** [`3b3a9e7`](https://github.com/vaportown/vapor-browser/commit/3b3a9e7593c1a6ec4aebee1101508edf1f92b4be) — Sync Vapor writing style guide and tighten README, AGENTS, and skill copy (#40) ([PR #40](https://github.com/vaportown/vapor-browser/pull/40))
- `2026-12-06T03:12:12-04:00` **vapor** [`f2a33c9`](https://github.com/vaportown/vapor/commit/f2a33c99c3304d169f1a2542212d09656935bc5f) — Sync WRITING.md and STYLE.md, and polish README and docs (#63) ([PR #63](https://github.com/vaportown/vapor/pull/63))
- `2026-12-06T03:23:21-04:00` **vaportown** [`b19a80e`](https://github.com/vaportown/vaportown/commit/b19a80ef53f39ce5764ebf1df7a8faa8801dc079) — Overhaul marketing and docs copy, sync style guides, and launch engineering blog (#113) ([PR #113](https://github.com/vaportown/vaportown/pull/113))
- `2026-12-06T09:18:06-04:00` **vapor-trail** [`dcfda59`](https://github.com/vaportown/vapor-trail/commit/dcfda593fcedbfda986ee7566cd82c4cdd243c2e) — Sync Vapor writing guides, add AGENTS.md, and overhaul README for progressive clarity (#3) ([PR #3](https://github.com/vaportown/vapor-trail/pull/3))
- `2026-12-06T09:18:15-04:00` **vapor** [`5af23d6`](https://github.com/vaportown/vapor/commit/5af23d6f6c29012d0a5b0c9e4c8875d4e6c65a1b) — Sync progressive-disclosure writing guides and refine README clarity (#73) ([PR #73](https://github.com/vaportown/vapor/pull/73))
- `2026-12-06T09:18:32-04:00` **vapor-browser** [`6e9c8a9`](https://github.com/vaportown/vapor-browser/commit/6e9c8a9ccac0a0eff5f5eef879a4c9dbb5b82f65) — Sync progressive-disclosure writing guides and refine README clarity (#41) ([PR #41](https://github.com/vaportown/vapor-browser/pull/41))
- `2026-12-06T09:18:42-04:00` **vapor-diagrams** [`4200636`](https://github.com/vaportown/vapor-diagrams/commit/42006368753b832de299e2c765a07f9f5bbdd4ab) — Sync progressive-disclosure writing guides and refine README clarity (#15) ([PR #15](https://github.com/vaportown/vapor-diagrams/pull/15))
- `2026-12-06T09:18:53-04:00` **vapor-music** [`dc84efa`](https://github.com/vaportown/vapor-music/commit/dc84efa03bbd216044a8b6e82381bb412f415ede) — Sync progressive-disclosure writing guides and refine README clarity (#15) ([PR #15](https://github.com/vaportown/vapor-music/pull/15))
- `2026-12-06T09:19:02-04:00` **vapor-forum** [`b9df804`](https://github.com/vaportown/vapor-forum/commit/b9df80400b9ffebb8f47bdffe9558796436d80ea) — Sync progressive-disclosure writing guides and refine README clarity (#6) ([PR #6](https://github.com/vaportown/vapor-forum/pull/6))
- `2026-12-06T09:38:49-04:00` **vaportown** [`d33d6f9`](https://github.com/vaportown/vaportown/commit/d33d6f9fa6dda9ef9aa8d78891aaf0026d20f305) — Add Vapor Trail essay, Tufte margin notes, and progressive-disclosure site copy (#119) ([PR #119](https://github.com/vaportown/vaportown/pull/119))
- `2026-12-07T00:06:56-04:00` **vapor-mac** [`0a620ca`](https://github.com/vaportown/vapor-mac/commit/0a620ca6344ceeaf9e41f775561f2c8c04e65d98) — Sync progressive-disclosure writing guides and refine v0.11.0 README clarity (#47) ([PR #47](https://github.com/vaportown/vapor-mac/pull/47))

## 16. Hand agents the browser and decks

**Strategy:** Agents could read pages and scores but not act in them, so Vapor Browser and Vapor Music needed controls an agent can drive and a person can review.

_Window: 2026-12-05T21:17:04-04:00 → 2026-12-06T22:15:53-04:00 · 16 commits across vapor-mac, vapor-music, vapor-browser, vaportown_

Vapor Browser 0.5.0 taught and replayed scoped tab workflows with native review, then added a standalone window, a session timeline, reconnectable handoffs, cookie settings and the macOS file picker for uploads. Vapor Music added score inspection, two-track mixing and DJ submissions targeted at a session; the site mixes agent-submitted scores on the live transport and made ahead-of-time crossfade the default.

### Key Inflection Points

- **Recorded tab workflows** ([vapor-browser#34](https://github.com/vaportown/vapor-browser/pull/34)): Teaches and replays scoped tab workflows with native review in Vapor Browser 0.5.0.
- **Reconnectable handoffs** ([vapor-browser#36](https://github.com/vaportown/vapor-browser/pull/36)): Adds a session timeline, handoffs that reconnect and cookie settings.
- **Two-deck mixing** ([vapor-music#11](https://github.com/vaportown/vapor-music/pull/11)): Mixes two tracks and accepts DJ submissions aimed at a session.
- **Agent scores on the transport** ([vaportown#104](https://github.com/vaportown/vaportown/pull/104)): Mixes scores that agents submit into the active music transport on the site.
- **Vapor Music 2.3.0** ([vapor-music#16](https://github.com/vaportown/vapor-music/pull/16)): Hardens dual-deck transitions, unlocks mobile Web Audio and budgets synth voices.

### Commits

- `2026-12-05T21:17:04-04:00` **vapor-mac** [`d0d3a56`](https://github.com/vaportown/vapor-mac/commit/d0d3a5680f4f20ddf6b19a0d740b7986194fda8b) — chore: bundle Vapor Browser v0.4.4 (0.10.1) (#39) ([PR #39](https://github.com/vaportown/vapor-mac/pull/39))
- `2026-12-05T23:32:49-04:00` **vapor-music** [`8d3d722`](https://github.com/vaportown/vapor-music/commit/8d3d7222ad92813eb6dbffaa221142690cd3e6d6) — Release Vapor Music 2.0.1 with an exact npm mirror (#8) ([PR #8](https://github.com/vaportown/vapor-music/pull/8))
- `2026-12-05T23:52:30-04:00` **vapor-browser** [`a36f9d4`](https://github.com/vaportown/vapor-browser/commit/a36f9d4268dd3d1e2432636cc8a6b80013c5e9fd) — Teach and replay scoped tab workflows with native review (0.5.0) (#34) ([PR #34](https://github.com/vaportown/vapor-browser/pull/34))
- `2026-12-05T23:57:33-04:00` **vapor-music** [`aad6982`](https://github.com/vaportown/vapor-music/commit/aad69822da722410d6bcc95451b753092eddab84) — Vary the way drums enter and scenes turn (#9) ([PR #9](https://github.com/vaportown/vapor-music/pull/9))
- `2026-12-06T00:08:54-04:00` **vaportown** [`8519b57`](https://github.com/vaportown/vaportown/commit/8519b5750f2a7df5e6a781da68a8afff677e8cb2) — Follow the live score and reroll Vapor Music by style (#96) ([PR #96](https://github.com/vaportown/vaportown/pull/96))
- `2026-12-06T00:24:17-04:00` **vapor-browser** [`bd023ed`](https://github.com/vaportown/vapor-browser/commit/bd023edab83dfcef8315b4c2af393b3668cb7a0b) — Add the standalone Vapor Browser window (#35) ([PR #35](https://github.com/vaportown/vapor-browser/pull/35))
- `2026-12-06T00:34:29-04:00` **vaportown** [`417c34c`](https://github.com/vaportown/vaportown/commit/417c34c8efacc7e935b6e98e59cae9801e5b5e99) — Polish the coastal iPhone and demonstrate browser handoff and workflow recording (#100) ([PR #100](https://github.com/vaportown/vaportown/pull/100))
- `2026-12-06T00:52:12-04:00` **vapor-music** [`fc4cf24`](https://github.com/vaportown/vapor-music/commit/fc4cf2464685f2141d3f1ce4e653fc6d5a239186) — Add source-aware score inspection and completion (#10) ([PR #10](https://github.com/vaportown/vapor-music/pull/10))
- `2026-12-06T01:13:19-04:00` **vaportown** [`6c1e0a5`](https://github.com/vaportown/vaportown/commit/6c1e0a5a0639507dd49845eae536dc6b63ad13a0) — Make Vapor score editing and searchable controls work across desktop and touch (#103) ([PR #103](https://github.com/vaportown/vaportown/pull/103))
- `2026-12-06T01:16:25-04:00` **vapor-music** [`b600e80`](https://github.com/vaportown/vapor-music/commit/b600e806fa1ddf92ae878769cd01d310e43c57a7) — Mix two tracks and accept session-targeted DJ submissions (#11) ([PR #11](https://github.com/vaportown/vapor-music/pull/11))
- `2026-12-06T01:35:33-04:00` **vaportown** [`70bd8c4`](https://github.com/vaportown/vaportown/commit/70bd8c434e9583ba04f481e50a572789c71ebb31) — Mix agent-submitted scores on the active music transport (#104) ([PR #104](https://github.com/vaportown/vaportown/pull/104))
- `2026-12-06T01:46:21-04:00` **vapor-browser** [`932767f`](https://github.com/vaportown/vapor-browser/commit/932767f31b4970e603522ec0e2bb5ccb0f897f1f) — Add a session timeline, reconnectable handoffs and cookie settings (#36) ([PR #36](https://github.com/vaportown/vapor-browser/pull/36))
- `2026-12-06T02:15:55-04:00` **vapor-browser** [`ffc063f`](https://github.com/vaportown/vapor-browser/commit/ffc063fd45c83addaa526cedc814bff88c58d1e2) — Compile session history transactions with the shipping Swift toolchain (#37) ([PR #37](https://github.com/vaportown/vapor-browser/pull/37))
- `2026-12-06T03:24:46-04:00` **vapor-browser** [`af632c3`](https://github.com/vaportown/vapor-browser/commit/af632c3f36b34b95c334c6fd77027cbf1c69cb28) — Open the macOS file picker for website uploads (#39) ([PR #39](https://github.com/vaportown/vapor-browser/pull/39))
- `2026-12-06T21:44:23-04:00` **vapor-music** [`c1d2f5c`](https://github.com/vaportown/vapor-music/commit/c1d2f5c78a17f7aa1730282d844bd1dd11483568) — Harden dual-deck DJ transitions, mobile Web Audio unlock, and synth budgets (v2.3.0) (#16) ([PR #16](https://github.com/vaportown/vapor-music/pull/16))
- `2026-12-06T22:15:53-04:00` **vaportown** [`2dbf93b`](https://github.com/vaportown/vaportown/commit/2dbf93bb08b63e47e8d692911d5f9be800bb0fcb) — Make ahead-of-time DJ crossfade default and fix mobile iOS playback takeover (#124) ([PR #124](https://github.com/vaportown/vaportown/pull/124))

## 17. Build the city and the sea

**Strategy:** The homepage had to show the product working, so its mockups moved to real app artwork inside a rendered city, while water work went to a separate lab.

_Window: 2026-12-05T23:51:58-04:00 → 2026-12-07T21:41:32-04:00 · 14 commits across vaportown_

The hero joined a coastal workstation, then grew into a 3D city with an evolution narrative, City Orbit, a combined HUD and WebGL that recovers itself. Demos switched to native iPhone and Mac artwork, multi-tab rendering was coordinated, and screenshots came from verified app journeys. An unlisted lab hosts icons and a ripple workbench, rebuilt on a GPU FFT with sky, clouds, rain and bioluminescence.

### Key Inflection Points

- **3D city** ([vaportown#107](https://github.com/vaportown/vaportown/pull/107)): Adds the singularity evolution narrative and a 3D solarpunk city.
- **Coordinated rendering** ([vaportown#118](https://github.com/vaportown/vaportown/pull/118)): Speeds up the 2D and 3D mockups and renders only in the active tab.
- **City Orbit** ([vaportown#126](https://github.com/vaportown/vaportown/pull/126)): Rebuilds the city with a 360-degree orbit, one HUD and WebGL that recovers from context loss.
- **GPU ocean** ([vaportown#137](https://github.com/vaportown/vaportown/pull/137)): Rebuilds the ripple lab on a three-cascade GPU Stockham FFT with HDR post-processing.
- **Physical sky** ([vaportown#142](https://github.com/vaportown/vaportown/pull/142)): Adds precomputed sky tables, volumetric clouds, bathymetry and a bioluminescent bay to the ocean lab.

### Commits

- `2026-12-05T23:51:58-04:00` **vaportown** [`c303287`](https://github.com/vaportown/vaportown/commit/c3032876c715dcbd10cb653061852e69e1f5660f) — Connect the Vapor Town hero and coastal workstation (#95) ([PR #95](https://github.com/vaportown/vaportown/pull/95))
- `2026-12-06T01:42:31-04:00` **vaportown** [`cd738f5`](https://github.com/vaportown/vaportown/commit/cd738f51f5987662742f33121b61d277f6492bc2) — Refresh hosted native screenshots from the verified app and iPhone journeys (#106) ([PR #106](https://github.com/vaportown/vaportown/pull/106))
- `2026-12-06T01:59:19-04:00` **vaportown** [`6483557`](https://github.com/vaportown/vaportown/commit/648355761adba8635d629f3e7633a006c32f358a) — Add Vapor Town singularity evolution narrative and 3D solarpunk megacity (#107) ([PR #107](https://github.com/vaportown/vaportown/pull/107))
- `2026-12-06T02:48:08-04:00` **vaportown** [`1f5f626`](https://github.com/vaportown/vaportown/commit/1f5f626fb540bd1575fc536fd68e4ade07230bb1) — Polish singularity MacBook Rex 4-pane UI, menu bar quota bars, HUD wrapping, and glass placement (#112) ([PR #112](https://github.com/vaportown/vaportown/pull/112))
- `2026-12-06T03:19:45-04:00` **vaportown** [`eb6fbc4`](https://github.com/vaportown/vaportown/commit/eb6fbc48abb413802ce26aaeca1b7cba64fe4633) — Expand Vapor Town singularity into 12-era 48-beat Atlantis, disasters, and alien epic (#116) ([PR #116](https://github.com/vaportown/vaportown/pull/116))
- `2026-12-06T04:02:54-04:00` **vaportown** [`6684660`](https://github.com/vaportown/vaportown/commit/6684660a1304e551cfa2d4237e8d0993e00cb969) — Optimize 2D/3D mockup performance and coordinate multi-tab active rendering (#118) ([PR #118](https://github.com/vaportown/vaportown/pull/118))
- `2026-12-06T09:50:12-04:00` **vaportown** [`5f2e16e`](https://github.com/vaportown/vaportown/commit/5f2e16e507bc71aa82703b3be427b8ba77006008) — Add iOS Authenticator app switcher and smooth 60fps mockup transitions (#120) ([PR #120](https://github.com/vaportown/vaportown/pull/120))
- `2026-12-06T21:58:13-04:00` **vaportown** [`22f3a80`](https://github.com/vaportown/vaportown/commit/22f3a80f94b2d3ba3c9e8f66e4b415fa37709feb) — Match the workstation demos to native iPhone and Mac artwork (#122) ([PR #122](https://github.com/vaportown/vaportown/pull/122))
- `2026-12-06T22:43:21-04:00` **vaportown** [`cac800d`](https://github.com/vaportown/vaportown/commit/cac800d512b905d0496d66d60323d45259fbd4ea) — Rebuild Vapor Town as a biomimetic metropolis with 360° City Orbit, consolidated HUD, and self-healing WebGL (#126) ([PR #126](https://github.com/vaportown/vaportown/pull/126))
- `2026-12-07T11:34:37-04:00` **vaportown** [`1ecedc4`](https://github.com/vaportown/vaportown/commit/1ecedc49a82a677a7ab5d02cd3676069a4537efe) — Fix app-only Studio icons, add unlisted /lab index, /lab/icons, and /lab/ripple water optics workbench (#134) ([PR #134](https://github.com/vaportown/vaportown/pull/134))
- `2026-12-07T13:16:57-04:00` **vaportown** [`e05c59b`](https://github.com/vaportown/vaportown/commit/e05c59bf8b87b23815da8c7411f6871a00e0ec36) — Rebuild /lab/ripple as 3-cascade GPU Stockham FFT Studio Chrome & HDR post-processing engine (#137) ([PR #137](https://github.com/vaportown/vaportown/pull/137))
- `2026-12-07T18:01:36-04:00` **vaportown** [`6a0d293`](https://github.com/vaportown/vaportown/commit/6a0d293c4e23e3f6653365656d9a63e97830124a) — Focus /lab/ripple on Leonida hyperreal ocean: Hillaire 2020 sky LUTs, 3D Nubis volumetric clouds, 2D bathymetry texture, and bioluminescent bay (#142) ([PR #142](https://github.com/vaportown/vaportown/pull/142))
- `2026-12-07T20:36:40-04:00` **vaportown** [`a6bca91`](https://github.com/vaportown/vaportown/commit/a6bca918a75ea8460e52cbdf504f7ee3cf043d6e) — feat(lab): add Earth astronomy, organic wind clouds, rain, vapor fog, cresting waves, and 3-column cockpit to /lab/ripple (#146) ([PR #146](https://github.com/vaportown/vaportown/pull/146))
- `2026-12-07T21:41:32-04:00` **vaportown** [`ced8e22`](https://github.com/vaportown/vaportown/commit/ced8e228b9328df88c73af17fbd679362541ca4f) — fix(lab): eliminate cloud raymarch ripples, overhaul bioluminescence glow, downpour & human-scale wave speed (#150) ([PR #150](https://github.com/vaportown/vaportown/pull/150))

## 18. Sign what the workspace runs

**Strategy:** Synced plugins, lenses and pages would run on every paired device, so each one needed a signature and consent on that device before it ran.

_Window: 2026-12-06T00:14:47-04:00 → 2026-12-06T04:22:50-04:00 · 10 commits across vaportown, vapor_

The registry began publishing signed plugin artifacts with detached Minisign proofs, and Cloud Relay forwarded approvals scoped to one host. Vapor installs signed workspace packages, syncs editable TypeScript lenses and opens signed workspace pages only after per-device consent, confines opted-in native helpers, and writes pool snapshots with owner-only permissions. Shared presentation contracts let terminal and native surfaces render the same approved panels.

### Key Inflection Points

- **Signed plugin artifacts** ([vaportown#98](https://github.com/vaportown/vaportown/pull/98)): Publishes signed plugin artifacts and forwards approvals scoped to one host.
- **Minisign proofs** ([vaportown#105](https://github.com/vaportown/vaportown/pull/105)): Serves verified detached Minisign proofs from the public registry.
- **Per-device consent** ([vapor#51](https://github.com/vaportown/vapor/pull/51)): Installs signed workspace packages only after consent on each device.
- **Confined helpers** ([vapor#54](https://github.com/vaportown/vapor/pull/54)): Confines desktop native helpers that a person opts into.
- **Shared presentation contracts** ([vapor#55](https://github.com/vaportown/vapor/pull/55)): Shares presentation contracts between native and terminal surfaces and renders approved extension panels.

### Commits

- `2026-12-06T00:14:47-04:00` **vaportown** [`ca3fd92`](https://github.com/vaportown/vaportown/commit/ca3fd924e0b7d3d86a4b07b24fc3c00816dd0241) — Publish signed plugin artifacts and forward host-scoped approvals (#98) ([PR #98](https://github.com/vaportown/vaportown/pull/98))
- `2026-12-06T01:06:47-04:00` **vaportown** [`c20bc53`](https://github.com/vaportown/vaportown/commit/c20bc531fc0b1684215a0528b93800cc248d1104) — Serve host-scoped workspace page discovery and views (#102) ([PR #102](https://github.com/vaportown/vaportown/pull/102))
- `2026-12-06T01:07:48-04:00` **vapor** [`b32b15c`](https://github.com/vaportown/vapor/commit/b32b15c65d3f0f14f29133a2e5184af0586abba0) — Sync editable TypeScript lenses with per-device approval (#52) ([PR #52](https://github.com/vaportown/vapor/pull/52))
- `2026-12-06T01:23:17-04:00` **vapor** [`5b03864`](https://github.com/vaportown/vapor/commit/5b0386484890a737334274e5756039eda51ee439) — Confine opted-in desktop native helpers (#54) ([PR #54](https://github.com/vaportown/vapor/pull/54))
- `2026-12-06T01:24:52-04:00` **vapor** [`8167b1e`](https://github.com/vaportown/vapor/commit/8167b1ee1e6f97f760bafdae4f7b4d0bc5cc753d) — Install signed workspace packages with per-device consent (#51) ([PR #51](https://github.com/vaportown/vapor/pull/51))
- `2026-12-06T01:35:53-04:00` **vapor** [`15a1dd3`](https://github.com/vaportown/vapor/commit/15a1dd3da65593c08e9dd4d5c7f4e4bcd46a675e) — Share native and terminal presentation contracts and render approved extension panels (#55) ([PR #55](https://github.com/vaportown/vapor/pull/55))
- `2026-12-06T01:36:27-04:00` **vapor** [`ac5648a`](https://github.com/vaportown/vapor/commit/ac5648af2feacbdfde1170caaf99b5f5ee8c2e82) — Apply device-scoped model naming and signed session art (#57) ([PR #57](https://github.com/vaportown/vapor/pull/57))
- `2026-12-06T01:43:29-04:00` **vaportown** [`fbd7042`](https://github.com/vaportown/vaportown/commit/fbd7042851b2c4f613cdf5f7446932b18344ccd3) — Serve verified detached Minisign proofs from the public registry (#105) ([PR #105](https://github.com/vaportown/vaportown/pull/105))
- `2026-12-06T03:04:47-04:00` **vapor** [`dbb96e8`](https://github.com/vaportown/vapor/commit/dbb96e8974a533fac6340d0305d32bfa475dc4e8) — Open signed workspace pages and navigate terminal views with the mouse (#59) ([PR #59](https://github.com/vaportown/vapor/pull/59))
- `2026-12-06T04:22:50-04:00` **vapor** [`93e3d4a`](https://github.com/vaportown/vapor/commit/93e3d4ac47cacffbca01b638cfa2f2fa6f01ab0d) — Write daemon pool snapshots with owner-only permissions (#71) ([PR #71](https://github.com/vaportown/vapor/pull/71))

## 19. Measure fuel with Vapor Trail

**Strategy:** Quota advice and reset decisions rested on guesses, so token use needed a local ledger and resets needed checks against the real provider state.

_Window: 2026-12-06T02:05:35-04:00 → 2026-12-06T03:42:09-04:00 · 11 commits across vapor-trail, vaportown, vapor-mac, vapor_

Vapor Trail started as a standalone repository with a local ledger, transcripts, quota forecasts and measured task estimates. Vapor bundles it to show quota runway in the pool, Vapor.app shows its estimates in account settings, and the buildlog now publishes worker fuel from the installed index. Claude resets moved sign-in into Vapor Browser, with stricter challenge detection and coordination across hosts.

### Key Inflection Points

- **Standalone Trail** ([vapor-trail#1](https://github.com/vaportown/vapor-trail/pull/1)): Ships Trail accounting, transcripts and quota forecasts built from verified payer observations with explicit coverage.
- **Quota runway in the pool** ([vapor#62](https://github.com/vaportown/vapor/pull/62)): Bundles Vapor Trail with Vapor and shows measured quota runway.
- **Buildlog fuel** ([vaportown#114](https://github.com/vaportown/vaportown/pull/114)): Publishes scoped worker fuel on the buildlog from the installed Trail index.
- **Verified resets** ([vapor#64](https://github.com/vaportown/vapor/pull/64)): Verifies Codex and Claude resets and drives Claude resets through Vapor Browser.
- **Multi-host resets** ([vapor-mac#45](https://github.com/vaportown/vapor-mac/pull/45)): Closes login tabs, tracks connected Claude profiles and coordinates resets across hosts.

### Commits

- `2026-12-06T02:05:35-04:00` **vapor-trail** [`9539a3e`](https://github.com/vaportown/vapor-trail/commit/9539a3e66da8e5075ccd12e0aabf71d2acc18aa6) — Initial commit
- `2026-12-06T02:30:11-04:00` **vapor-trail** [`406d9f5`](https://github.com/vaportown/vapor-trail/commit/406d9f58fe537c5d61d63eccd12bd5853bfc805e) — Ship standalone Trail accounting, transcripts, and quota forecasts (#1) ([PR #1](https://github.com/vaportown/vapor-trail/pull/1))
- `2026-12-06T02:44:16-04:00` **vapor-trail** [`4eb53c1`](https://github.com/vaportown/vapor-trail/commit/4eb53c1da1f696e405c16e5e9e6a95518ac91686) — Add measured task estimates and dated plan confirmation (#2) ([PR #2](https://github.com/vaportown/vapor-trail/pull/2))
- `2026-12-06T02:48:39-04:00` **vaportown** [`f1c5c88`](https://github.com/vaportown/vaportown/commit/f1c5c887cb460aab7e9ff981ce93ba06bb2c1b0d) — Measure buildlog fuel and tool timing with Vapor Trail (#110) ([PR #110](https://github.com/vaportown/vaportown/pull/110))
- `2026-12-06T02:56:20-04:00` **vaportown** [`166f9be`](https://github.com/vaportown/vaportown/commit/166f9be20b48905d5ef8340f3cf8d45c82ef4970) — buildlog: publish scoped worker fuel from the installed Trail index (#114) ([PR #114](https://github.com/vaportown/vaportown/pull/114))
- `2026-12-06T03:02:12-04:00` **vapor-mac** [`0604481`](https://github.com/vaportown/vapor-mac/commit/06044811583c34f4236381824b2bf1b53dbf7810) — fix: drive Claude reset sign-in via Vapor Browser and keep usage meters visible (0.10.2) (#44) ([PR #44](https://github.com/vaportown/vapor-mac/pull/44))
- `2026-12-06T03:10:14-04:00` **vapor** [`063d57c`](https://github.com/vaportown/vapor/commit/063d57c84058b96034c68feaf9704200a671b1a6) — fix: verify Codex and Claude resets accurately and drive Claude resets via vapor-browser (#64) ([PR #64](https://github.com/vaportown/vapor/pull/64))
- `2026-12-06T03:21:52-04:00` **vapor-mac** [`87d8d70`](https://github.com/vaportown/vapor-mac/commit/87d8d70ef0205392eed766178443983551baf766) — Show Trail quota estimates in account settings (#43) ([PR #43](https://github.com/vaportown/vapor-mac/pull/43))
- `2026-12-06T03:38:55-04:00` **vapor** [`5cfb573`](https://github.com/vaportown/vapor/commit/5cfb573a09e3b7ed791a3022c47115370decb477) — Bundle Vapor Trail and show measured quota runway in the pool (#62) ([PR #62](https://github.com/vaportown/vapor/pull/62))
- `2026-12-06T03:40:35-04:00` **vapor** [`8165e4b`](https://github.com/vaportown/vapor/commit/8165e4b254ae83d58f2a4a4ef471c35bfb4f3bc9) — fix: harden Claude reset challenge detection, cache invalidation, and account removal lifecycle (#67) ([PR #67](https://github.com/vaportown/vapor/pull/67))
- `2026-12-06T03:42:09-04:00` **vapor-mac** [`8c90380`](https://github.com/vaportown/vapor-mac/commit/8c90380a448474ffd7d0cceec7d68e56e80ef788) — fix: close login tabs, track connected Claude profiles, and coordinate multi-host resets (0.10.4) (#45) ([PR #45](https://github.com/vaportown/vapor-mac/pull/45))

## 20. Give projects long-lived Missions

**Strategy:** One-off dispatch lost context between tasks, so each project needed a Mission that keeps working, spends a fuel budget and stops to ask in Forum.

_Window: 2026-12-06T10:03:33-04:00 → 2026-12-07T21:57:43-04:00 · 25 commits across vapor-forum, vapor-trail, vapor, vaportown, vapor-mac_

Vapor gave projects host-owned Missions with fuel accounting, Forum wakes and model routing, and Vapor Trail priced Mission session families. A paused Mission resumes with the Forum answer and shows when it waits for fuel. Cloud Relay forwards the Mission CLI, the Linux archive is qualified on Ubuntu LTS, and Vapor.app 0.12.0 brought Missions to Mac and iPhone, with guides on the site.

### Key Inflection Points

- **Host-owned Missions** ([vapor#76](https://github.com/vaportown/vapor/pull/76)): Gives projects long-lived Missions with fuel, Forum wakes and model routing.
- **Priced Mission families** ([vapor-trail#4](https://github.com/vaportown/vapor-trail/pull/4)): Prices verified Mission session families and their workers in Vapor Trail.
- **Missions over Cloud Relay** ([vaportown#129](https://github.com/vaportown/vaportown/pull/129)): Forwards the released Mission CLI through Cloud Relay.
- **Resume from Forum** ([vapor-forum#9](https://github.com/vaportown/vapor-forum/pull/9)): Lets a person answer in Forum and resume the Mission with that answer.
- **Vapor.app 0.12.0** ([vapor-mac#63](https://github.com/vaportown/vapor-mac/pull/63)): Releases Missions, fuel and project routing on Mac and iPhone.

### Commits

- `2026-12-06T10:03:33-04:00` **vapor-forum** [`13e592e`](https://github.com/vaportown/vapor-forum/commit/13e592e13b1f8aef466ac6c8e3af86f003429976) — Explain the built-in Forum and design Mission handoffs (#7) ([PR #7](https://github.com/vaportown/vapor-forum/pull/7))
- `2026-12-06T10:10:40-04:00` **vapor-trail** [`60def46`](https://github.com/vaportown/vapor-trail/commit/60def4606d3002c9882f8c07b8e8647c36e37d23) — Price verified Mission session families and their workers (#4) ([PR #4](https://github.com/vaportown/vapor-trail/pull/4))
- `2026-12-06T10:38:05-04:00` **vapor-trail** [`b871609`](https://github.com/vaportown/vapor-trail/commit/b871609673ab224093d8f9672a3542a5c006c0c8) — Report exact model price coverage with quota forecasts (#5) ([PR #5](https://github.com/vaportown/vapor-trail/pull/5))
- `2026-12-06T10:43:20-04:00` **vapor-forum** [`c5a7502`](https://github.com/vaportown/vapor-forum/commit/c5a7502930ac58976006f2950f107cf8157dd0cf) — Distinguish the tagged native Forum views from signed downloads (#8) ([PR #8](https://github.com/vaportown/vapor-forum/pull/8))
- `2026-12-06T23:10:19-04:00` **vapor** [`b66e00d`](https://github.com/vaportown/vapor/commit/b66e00d345846974a5b6bb2ac39aeb9076b26bce) — Give projects long-lived Missions with fuel, Forum, and model routing (#76) ([PR #76](https://github.com/vaportown/vapor/pull/76))
- `2026-12-07T03:19:43-04:00` **vaportown** [`6408682`](https://github.com/vaportown/vaportown/commit/6408682030be2dd0758e744e90e12b12eb0bcd02) — Publish the released CLI Mission walkthrough and guide (#127) ([PR #127](https://github.com/vaportown/vaportown/pull/127))
- `2026-12-07T03:30:20-04:00` **vapor-forum** [`12c792c`](https://github.com/vaportown/vapor-forum/commit/12c792cf24859840872989ceb1c05bb536d281a2) — Link Forum readers to released Mission passes and replies (#10) ([PR #10](https://github.com/vaportown/vapor-forum/pull/10))
- `2026-12-07T03:44:34-04:00` **vapor** [`930e364`](https://github.com/vaportown/vapor/commit/930e364b242c4aa1a2d80200815e81ff83ff7af1) — Isolate native account tests and publish Mission release evidence (#78) ([PR #78](https://github.com/vaportown/vapor/pull/78))
- `2026-12-07T04:11:27-04:00` **vaportown** [`923e710`](https://github.com/vaportown/vaportown/commit/923e710ca3d59c6a61c940dce4b8b39c48f72048) — Explain the released Forum and show both ways to fund a Mission pass (#128) ([PR #128](https://github.com/vaportown/vaportown/pull/128))
- `2026-12-07T04:32:05-04:00` **vaportown** [`950861d`](https://github.com/vaportown/vaportown/commit/950861db0523196ca1c4e01ff1b8249019c14bac) — Forward the released Mission CLI through Cloud Relay (#129) ([PR #129](https://github.com/vaportown/vaportown/pull/129))
- `2026-12-07T04:37:26-04:00` **vapor** [`8060360`](https://github.com/vaportown/vapor/commit/8060360adb3bd749d81ba1f6cef5124e6fc2eaf9) — Return complete fuel pool weights through Cloud Relay (#80) ([PR #80](https://github.com/vaportown/vapor/pull/80))
- `2026-12-07T05:19:28-04:00` **vapor** [`4362467`](https://github.com/vaportown/vapor/commit/43624672a2957ed034fc0173132b7e4c8b558e62) — Build and qualify the GNU archive on Ubuntu LTS (#81) ([PR #81](https://github.com/vaportown/vapor/pull/81))
- `2026-12-07T05:43:15-04:00` **vaportown** [`1f4fcbb`](https://github.com/vaportown/vaportown/commit/1f4fcbbecf3531faec7fdedf8d553c58c8f72a7d) — Verify paired Missions against released hosts and update the install guide (#130) ([PR #130](https://github.com/vaportown/vaportown/pull/130))
- `2026-12-07T06:27:06-04:00` **vapor** [`cefbba9`](https://github.com/vaportown/vapor/commit/cefbba917c83bed6cdea0108306fda1f43467552) — Verify Mission overruns and ordinary dispatch routing in the released workflow (#82) ([PR #82](https://github.com/vaportown/vapor/pull/82))
- `2026-12-07T09:45:06-04:00` **vapor** [`4bee7e3`](https://github.com/vaportown/vapor/commit/4bee7e3c9719e9aaf3faaa8657bec971f63b2abd) — Show when an answered or scheduled Mission is waiting for fuel (#84) ([PR #84](https://github.com/vaportown/vapor/pull/84))
- `2026-12-07T10:21:46-04:00` **vaportown** [`92362ee`](https://github.com/vaportown/vaportown/commit/92362eecb09b2948f902fd5b69e2960f3e88097e) — Guide new Missions to the host that reports pending answers (#131) ([PR #131](https://github.com/vaportown/vaportown/pull/131))
- `2026-12-07T11:03:23-04:00` **vaportown** [`71e2117`](https://github.com/vaportown/vaportown/commit/71e21175cd2393e3d7fb0bd03df55383977efb03) — Focus the Mission when a link opens its walkthrough (#132) ([PR #132](https://github.com/vaportown/vaportown/pull/132))
- `2026-12-07T14:02:40-04:00` **vaportown** [`5122938`](https://github.com/vaportown/vaportown/commit/51229388519ec6686d57afc4569bde0aaf2677cf) — Describe the shipped Forum and iPhone workflows in the public guides (#139) ([PR #139](https://github.com/vaportown/vaportown/pull/139))
- `2026-12-07T15:41:47-04:00` **vaportown** [`95c7c17`](https://github.com/vaportown/vaportown/commit/95c7c178943764d63e607184921306e32480fa25) — Show macOS and Linux Mission host setup and stable upgrades (#140) ([PR #140](https://github.com/vaportown/vaportown/pull/140))
- `2026-12-07T18:26:52-04:00` **vapor-mac** [`a540b67`](https://github.com/vaportown/vapor-mac/commit/a540b67f4934581652bb606d4f574986f27e2371) — Add Missions, fuel and project routing to Mac and iPhone (#49) ([PR #49](https://github.com/vaportown/vapor-mac/pull/49))
- `2026-12-07T18:30:18-04:00` **vapor-mac** [`ba7e86a`](https://github.com/vaportown/vapor-mac/commit/ba7e86a4f7056d33e9ce8501adc5f4f2deb671df) — Release Vapor 0.12.0 with Missions (#63) ([PR #63](https://github.com/vaportown/vapor-mac/pull/63))
- `2026-12-07T19:04:28-04:00` **vaportown** [`2b0f4a4`](https://github.com/vaportown/vaportown/commit/2b0f4a48092793ce7a06c00597eda9f2435aa562) — Bring Missions, fuel, and Forum to the Vapor product guide (#121) ([PR #121](https://github.com/vaportown/vaportown/pull/121))
- `2026-12-07T19:04:29-04:00` **vapor-forum** [`0a63000`](https://github.com/vaportown/vapor-forum/commit/0a63000a40030852fdb6f37c3c3ae1621878fcf4) — Ask in Forum and resume a Mission with the answer (#9) ([PR #9](https://github.com/vaportown/vapor-forum/pull/9))
- `2026-12-07T19:04:39-04:00` **vapor** [`b64a323`](https://github.com/vaportown/vapor/commit/b64a32369ca44646b95ea535253d7e87f3a8c88b) — Document Mission routing, native clients, and release checks (#83) ([PR #83](https://github.com/vaportown/vapor/pull/83))
- `2026-12-07T21:57:43-04:00` **vaportown** [`c372865`](https://github.com/vaportown/vaportown/commit/c372865e35a73720c92a4347aa0a378aa958e138) — Point Mission setup to the current stable Mac download (#151) ([PR #151](https://github.com/vaportown/vaportown/pull/151))

## 21. Route only verified accounts

**Strategy:** Rotation sent keystrokes into the wrong prompts and trusted sign-ins it had not checked, so routing had to verify the account and the screen before acting.

_Window: 2026-12-06T10:21:33-04:00 → 2026-12-07T21:39:40-04:00 · 15 commits across vapor, vapor-mac_

Vapor began discovering local Codex work accounts, verifying imported sign-ins before routing, and following the active profile through launch; Vapor.app exposes this from Accounts. Later fixes claim banked Codex resets, recognize a new Codex prompt, give the rotation handoff its own Enter, never send keys into a paid-usage menu and repair Claude dispatch at quota limits, shipped in Vapor 0.7.7 and Vapor.app 0.12.2.

### Key Inflection Points

- **Local work accounts** ([vapor#74](https://github.com/vaportown/vapor/pull/74)): Discovers local Codex work accounts and routes through verified profiles.
- **Verified sign-ins** ([vapor#77](https://github.com/vaportown/vapor/pull/77)): Verifies imported sign-ins before routing local work to them.
- **No paid-usage keys** ([vapor#90](https://github.com/vaportown/vapor/pull/90)): Never sends automated keys into a paid-usage menu and keeps workflow consent across rotation.
- **Quota-limit dispatch** ([vapor#93](https://github.com/vaportown/vapor/pull/93)): Fixes Claude menu dispatch at quota limits and recovers blocked handoffs.
- **Vapor.app 0.12.2** ([vapor-mac#69](https://github.com/vaportown/vapor-mac/pull/69)): Releases the dispatch recovery to local Vapor hosts.

### Commits

- `2026-12-06T10:21:33-04:00` **vapor** [`b0e5655`](https://github.com/vaportown/vapor/commit/b0e565573244e892d332da223739be69fc466831) — Discover local Codex work accounts and route through verified profiles (#74) ([PR #74](https://github.com/vaportown/vapor/pull/74))
- `2026-12-06T10:40:39-04:00` **vapor** [`364f723`](https://github.com/vaportown/vapor/commit/364f723d1c24e515603bedf8297a329f634d7d7b) — Follow the active profile authority through Codex launch (#75) ([PR #75](https://github.com/vaportown/vapor/pull/75))
- `2026-12-06T21:36:24-04:00` **vapor-mac** [`2398413`](https://github.com/vaportown/vapor-mac/commit/2398413540a655dece6a5ade3683ecfff05dd474) — Find local accounts and verify Codex work profiles from Accounts (#48) ([PR #48](https://github.com/vaportown/vapor-mac/pull/48))
- `2026-12-06T22:47:15-04:00` **vapor** [`ae71a31`](https://github.com/vaportown/vapor/commit/ae71a310ae5633bbe77dc44e7e951e587eb925bc) — Verify imported sign-ins before routing local work (#77) ([PR #77](https://github.com/vaportown/vapor/pull/77))
- `2026-12-07T04:01:20-04:00` **vapor** [`36f6f39`](https://github.com/vaportown/vapor/commit/36f6f39fdcf316f2061265ff23df8b5d2095f94b) — Refresh the verified Antigravity login before display expiry (#79) ([PR #79](https://github.com/vaportown/vapor/pull/79))
- `2026-12-07T10:38:33-04:00` **vapor-mac** [`128c8d8`](https://github.com/vaportown/vapor-mac/commit/128c8d8ef23203b22a4308cf390529a7105c575c) — Install the signed-in account discovery update from Accounts (#50) ([PR #50](https://github.com/vaportown/vapor-mac/pull/50))
- `2026-12-07T12:17:03-04:00` **vapor** [`97d8351`](https://github.com/vaportown/vapor/commit/97d8351be62a2b1be62ed57e5c627e7b86044103) — fix(vapord): claim banked Codex resets from the usage probe and keep the native login shown (#85) ([PR #85](https://github.com/vaportown/vapor/pull/85))
- `2026-12-07T14:35:08-04:00` **vapor** [`03bed64`](https://github.com/vaportown/vapor/commit/03bed64f2013e022219fa6d3cb556894d32585e5) — chore: release 0.7.5 (#86) ([PR #86](https://github.com/vaportown/vapor/pull/86))
- `2026-12-07T17:47:35-04:00` **vapor** [`8ec64e9`](https://github.com/vaportown/vapor/commit/8ec64e979ef1dce7b780b723a0ba355b4c83be12) — Recognize the Codex 0.174 launch-folder prompt (#88) ([PR #88](https://github.com/vaportown/vapor/pull/88))
- `2026-12-07T19:42:31-04:00` **vapor** [`a3071e6`](https://github.com/vaportown/vapor/commit/a3071e66cca0e6c25c4da96d95faabaf921915b3) — fix(swap): send the rotation handoff with an Enter of its own (#89) ([PR #89](https://github.com/vaportown/vapor/pull/89))
- `2026-12-07T20:09:58-04:00` **vapor** [`9488dd5`](https://github.com/vaportown/vapor/commit/9488dd5cd2850cf1ebba894bfccda61907c51f67) — fix: never send automated keys into a paid-usage menu; keep workflow consent on rotation (#90) ([PR #90](https://github.com/vaportown/vapor/pull/90))
- `2026-12-07T21:21:38-04:00` **vapor** [`414c137`](https://github.com/vaportown/vapor/commit/414c137a82576769038955042b7cd4144720c98e) — Fix Claude menu dispatch at quota limits and recover blocked handoffs (#93) ([PR #93](https://github.com/vaportown/vapor/pull/93))
- `2026-12-07T21:25:12-04:00` **vapor** [`2976ead`](https://github.com/vaportown/vapor/commit/2976eadb805242018aa11d8a3dd5a97779d3ea07) — chore: release 0.7.7 (#94) ([PR #94](https://github.com/vaportown/vapor/pull/94))
- `2026-12-07T21:37:08-04:00` **vapor-mac** [`8df40a6`](https://github.com/vaportown/vapor-mac/commit/8df40a69970aee2a596100bac60cb9bfe20e307a) — Offer the dispatch recovery update to local Vapor hosts (#66) ([PR #66](https://github.com/vaportown/vapor-mac/pull/66))
- `2026-12-07T21:39:40-04:00` **vapor-mac** [`df04f34`](https://github.com/vaportown/vapor-mac/commit/df04f34c57c58d7eeb618dc67c8917dd3985f893) — Release Vapor for Mac 0.12.2 with dispatch recovery (#69) ([PR #69](https://github.com/vaportown/vapor-mac/pull/69))

## 22. Make Vapor easy to find

**Strategy:** Search engines, answer engines and agent registries could not find Vapor, so the site and tools needed pages, metadata and registrations they read.

_Window: 2026-12-06T21:59:20-04:00 → 2026-12-07T21:42:39-04:00 · 15 commits across vaportown, vapor-trail, vapor-browser_

The site added interactive calculators, comparison pages, workflow guides and a token auditor in four waves, plus SEO metadata and a www redirect. IndexNow submission runs after each deploy, with scripts for search registration. Vapor Browser added an OIDC publisher for its MCP bundle on the official registry. Vapor Trail 0.2.0 replaced the Python zipapp with one Rust binary that keeps the same flags, output and database.

### Key Inflection Points

- **Calculators and comparisons** ([vaportown#133](https://github.com/vaportown/vaportown/pull/133)): Adds interactive tools, comparison pages, workflow guides and a www redirect.
- **IndexNow after deploy** ([vaportown#143](https://github.com/vaportown/vaportown/pull/143)): Adds an IndexNow key, a submission script and a post-deploy workflow.
- **MCP Registry** ([vapor-browser#45](https://github.com/vaportown/vapor-browser/pull/45)): Adds a deterministic MCP bundle and an OIDC publisher for the official MCP Registry.
- **Trail in Rust** ([vapor-trail#8](https://github.com/vaportown/vapor-trail/pull/8)): Ports Vapor Trail to a standalone Rust binary that keeps its flags, JSON output and SQLite schema.
- **Search registration** ([vaportown#145](https://github.com/vaportown/vaportown/pull/145)): Consolidates search registration, availability, listing and Search Console scripts.

### Commits

- `2026-12-06T21:59:20-04:00` **vaportown** [`b8bc14f`](https://github.com/vaportown/vaportown/commit/b8bc14f04cf93f498195e51e4193730b723dbd2b) — Rewrite Vapor Trail essay as a transcript market map and upgrade site SEO/AEO/GEO (#123) ([PR #123](https://github.com/vaportown/vaportown/pull/123))
- `2026-12-06T22:10:51-04:00` **vaportown** [`949b48c`](https://github.com/vaportown/vaportown/commit/949b48c29e73cdb47af98dad0a82ca53aeeebf90) — Replace regex head-tag stripping with explicit SEO slice markers for CodeQL (#125) ([PR #125](https://github.com/vaportown/vaportown/pull/125))
- `2026-12-07T11:29:20-04:00` **vaportown** [`11604f4`](https://github.com/vaportown/vaportown/commit/11604f4c6e33d55c73b4c0d3169885a169ff8c6f) — Add interactive /tools calculators, dedicated /compare/:slug pages, workflow guides, and www 301 redirect (#133) ([PR #133](https://github.com/vaportown/vaportown/pull/133))
- `2026-12-07T12:15:09-04:00` **vaportown** [`818eb72`](https://github.com/vaportown/vaportown/commit/818eb72b23db5d7e0ccbdd299d1a716922e3e64d) — Add AGENTS.md token auditor, Wave 2 comparisons and guides, and Music SEO metadata (#135) ([PR #135](https://github.com/vaportown/vaportown/pull/135))
- `2026-12-07T12:53:18-04:00` **vapor-trail** [`f150b69`](https://github.com/vaportown/vapor-trail/commit/f150b69cd3f7c28efd2489f0dc6a76eb5b178cb6) — Add project.urls and vapor.town market map and calculator links (#6) ([PR #6](https://github.com/vaportown/vapor-trail/pull/6))
- `2026-12-07T13:04:09-04:00` **vaportown** [`64a4581`](https://github.com/vaportown/vaportown/commit/64a45810598e7007c4028b50a7578adc4fe22855) — Add Wave 3 subscription pool planner, sandbox builder, routing.toml simulator, comparisons, and guides (#136) ([PR #136](https://github.com/vaportown/vaportown/pull/136))
- `2026-12-07T13:16:11-04:00` **vapor-trail** [`2975509`](https://github.com/vaportown/vapor-trail/commit/297550991169232bce21b1fbb0f237a54730397e) — Add portable vapor-trail SKILL.md and CITATION.cff metadata (#7) ([PR #7](https://github.com/vaportown/vapor-trail/pull/7))
- `2026-12-07T13:37:50-04:00` **vaportown** [`ac1cff0`](https://github.com/vaportown/vaportown/commit/ac1cff0addb7abfe7972791106b89874af1a7a9e) — Add Wave 4 workstation bootstrapper, compaction simulator, JSONL scrubber, comparisons, guides, and GitHub GEO files (#138) ([PR #138](https://github.com/vaportown/vaportown/pull/138))
- `2026-12-07T19:44:07-04:00` **vaportown** [`8906f95`](https://github.com/vaportown/vaportown/commit/8906f95649f0c26a1e847db0f077970289c5bbdd) — feat(seo): add IndexNow key, submission script, and post-deploy workflow (#143) ([PR #143](https://github.com/vaportown/vaportown/pull/143))
- `2026-12-07T19:58:11-04:00` **vapor-browser** [`6000c5d`](https://github.com/vaportown/vapor-browser/commit/6000c5d21354770368aeaeaf527ad3ea546255ba) — feat(mcp): add deterministic MCP bundle and Official MCP Registry OIDC publisher (#45) ([PR #45](https://github.com/vaportown/vapor-browser/pull/45))
- `2026-12-07T20:30:26-04:00` **vaportown** [`683fbe0`](https://github.com/vaportown/vaportown/commit/683fbe0ed5cd12ad1ea052f0a882d9899c4a6379) — feat(seo): consolidate search registration, availability, listing, and GSC lift scripts (#145) ([PR #145](https://github.com/vaportown/vaportown/pull/145))
- `2026-12-07T20:40:58-04:00` **vaportown** [`b360aed`](https://github.com/vaportown/vaportown/commit/b360aed9b2ac317553a46c65ae76052fbbee3b96) — fix(seo): omit service account identifier from clear-text CLI output (#147) ([PR #147](https://github.com/vaportown/vaportown/pull/147))
- `2026-12-07T21:17:41-04:00` **vaportown** [`f126cce`](https://github.com/vaportown/vaportown/commit/f126cce769cef64f364073170013e48d5983a277) — Quiet inline code, content-sized tables and a wider prose measure (#148) ([PR #148](https://github.com/vaportown/vaportown/pull/148))
- `2026-12-07T21:35:36-04:00` **vapor-trail** [`532d022`](https://github.com/vaportown/vapor-trail/commit/532d02230f11d27c16f318ef625ea614254396d4) — Port Vapor Trail to a standalone Rust binary (0.2.0) (#8) ([PR #8](https://github.com/vaportown/vapor-trail/pull/8))
- `2026-12-07T21:42:39-04:00` **vaportown** [`6e5dd1a`](https://github.com/vaportown/vaportown/commit/6e5dd1a342427b0ad4946c5ff7a2b06593a30800) — Describe Vapor Trail 0.2.0 as a single trail binary (#149) ([PR #149](https://github.com/vaportown/vaportown/pull/149))

## 23. Keep sessions within reach

**Strategy:** People lost track of sessions when a pane closed or the app hid itself, and slow checks held up each fix, so the Mac app and its CI both needed tightening.

_Window: 2026-12-07T08:52:01-04:00 → 2026-12-07T21:51:56-04:00 · 18 commits across vapor-mac, vapor, vaportown_

Vapor.app stays reachable from the menu bar after a hidden launch, switches to the session from Open in Rex, lists sessions whose Rex pane closed and can stop or close them, and lets people change its shortcut. Settings name on-device models by publisher. CI reports one Required check, merges without waiting for the two-hour Swift scan, and release builds restore compiled dependencies, across releases 0.11.4 to 0.12.3.

### Key Inflection Points

- **Menu bar reach** ([vapor-mac#52](https://github.com/vaportown/vapor-mac/pull/52)): Keeps Vapor.app reachable from the menu bar after a hidden launch.
- **Open in Rex** ([vapor-mac#53](https://github.com/vaportown/vapor-mac/pull/53)): Allows Apple events so Open in Rex switches to the session.
- **Closed sessions** ([vapor#91](https://github.com/vaportown/vapor/pull/91)): Keeps sessions whose Rex pane closed and lets Vapor.app close or stop them.
- **Faster merges** ([vapor-mac#59](https://github.com/vaportown/vapor-mac/pull/59)): Merges pull requests without waiting for the two-hour Swift scan.
- **Vapor.app 0.12.3** ([vapor-mac#70](https://github.com/vaportown/vapor-mac/pull/70)): Releases a changeable shortcut for opening Vapor.app.

### Commits

- `2026-12-07T08:52:01-04:00` **vapor-mac** [`646528e`](https://github.com/vaportown/vapor-mac/commit/646528ed4ec96e42be59037d1cf676b9ef81b337) — Trace the Mac and iPhone apps in bounded security scans (#51) ([PR #51](https://github.com/vaportown/vapor-mac/pull/51))
- `2026-12-07T12:51:07-04:00` **vapor-mac** [`29d59e7`](https://github.com/vaportown/vapor-mac/commit/29d59e748799b6d4ed872e7353ac6caf2652b215) — Keep Vapor reachable from the menu bar after a hidden launch (#52) ([PR #52](https://github.com/vaportown/vapor-mac/pull/52))
- `2026-12-07T14:24:28-04:00` **vapor-mac** [`8041919`](https://github.com/vaportown/vapor-mac/commit/8041919d57723e0e00eb80cf01dd09c6b0935543) — fix: let Open in Rex switch to the session by allowing Apple events (#53) ([PR #53](https://github.com/vaportown/vapor-mac/pull/53))
- `2026-12-07T16:55:08-04:00` **vapor-mac** [`5d9f97f`](https://github.com/vaportown/vapor-mac/commit/5d9f97fb7dfb92580c21968e543ef502e09d3828) — Release 0.11.5: Open in Rex switches to the session (#58) ([PR #58](https://github.com/vaportown/vapor-mac/pull/58))
- `2026-12-07T17:45:24-04:00` **vapor-mac** [`5469512`](https://github.com/vaportown/vapor-mac/commit/5469512bded0a9bcae6bbb097b556a594676e488) — Clearer accounts, calmer dictation key and no composer overlap (0.11.4) (#54) ([PR #54](https://github.com/vaportown/vapor-mac/pull/54))
- `2026-12-07T17:52:25-04:00` **vapor** [`af20a38`](https://github.com/vaportown/vapor/commit/af20a38040f688b621ea7ac6305fb7b1aa84ef20) — ci: report one Required check on every pull request (#87) ([PR #87](https://github.com/vaportown/vapor/pull/87))
- `2026-12-07T17:55:53-04:00` **vapor-mac** [`3802c89`](https://github.com/vaportown/vapor-mac/commit/3802c89e9e0d9db36165794cf7117e865271bff4) — Merge pull requests without waiting for the two-hour Swift scan (#59) ([PR #59](https://github.com/vaportown/vapor-mac/pull/59))
- `2026-12-07T18:11:19-04:00` **vapor-mac** [`b080510`](https://github.com/vaportown/vapor-mac/commit/b0805100026cae4847b940cf27b6937236be0d8e) — Identify on-device models by publisher in Settings (#60) ([PR #60](https://github.com/vaportown/vapor-mac/pull/60))
- `2026-12-07T18:11:45-04:00` **vaportown** [`ea2e347`](https://github.com/vaportown/vaportown/commit/ea2e3472f05255e801565afb50504107290a4626) — Show model publisher marks in the Settings screenshot (#141) ([PR #141](https://github.com/vaportown/vaportown/pull/141))
- `2026-12-07T18:14:06-04:00` **vapor-mac** [`700a450`](https://github.com/vaportown/vapor-mac/commit/700a4503c327013ac0336a64d04e9ca0aea05502) — Release 0.11.7 with on-device model publisher icons (#61) ([PR #61](https://github.com/vaportown/vapor-mac/pull/61))
- `2026-12-07T19:34:28-04:00` **vaportown** [`f092756`](https://github.com/vaportown/vaportown/commit/f0927569aefa0f06d70181ab0b94c3fc97385c3d) — Keep relay connections open across site deployments (#144) ([PR #144](https://github.com/vaportown/vaportown/pull/144))
- `2026-12-07T19:54:04-04:00` **vapor-mac** [`1082629`](https://github.com/vaportown/vapor-mac/commit/10826294af4190196bbb9f4e829904e81b81bf83) — Preserve Swift control flow across native modules (#62) ([PR #62](https://github.com/vaportown/vapor-mac/pull/62))
- `2026-12-07T20:49:05-04:00` **vapor** [`6f2b225`](https://github.com/vaportown/vapor/commit/6f2b22597f136f0607244fe7ad2208d868ca37db) — Keep sessions whose Rex pane closed, and close or stop them from Vapor (#91) ([PR #91](https://github.com/vaportown/vapor/pull/91))
- `2026-12-07T20:49:10-04:00` **vapor-mac** [`7c6a90b`](https://github.com/vaportown/vapor-mac/commit/7c6a90bb9cdfcf4da585ddf5f5fb769dfbdd18ad) — List closed sessions under Closed, close or stop them from Vapor, float hover cards above every pane (#65) ([PR #65](https://github.com/vaportown/vapor-mac/pull/65))
- `2026-12-07T21:11:30-04:00` **vapor-mac** [`4cc1b9f`](https://github.com/vaportown/vapor-mac/commit/4cc1b9f329909ae360a291427c472c58cbcfdba0) — Restore compiled dependencies in release builds (#64) ([PR #64](https://github.com/vaportown/vapor-mac/pull/64))
- `2026-12-07T21:19:28-04:00` **vapor-mac** [`76e1b0d`](https://github.com/vaportown/vapor-mac/commit/76e1b0d4273becbc6f6533a7ac2edc805fcb973d) — Release Vapor 0.12.1 with a Closed section and Stop/Close from Vapor (#68) ([PR #68](https://github.com/vaportown/vapor-mac/pull/68))
- `2026-12-07T21:49:56-04:00` **vapor-mac** [`86e8e75`](https://github.com/vaportown/vapor-mac/commit/86e8e7529ad5620221d929aab6311adf03671f8a) — Let people change the shortcut that opens Vapor in Settings (#67) ([PR #67](https://github.com/vaportown/vapor-mac/pull/67))
- `2026-12-07T21:51:56-04:00` **vapor-mac** [`e9d80e3`](https://github.com/vaportown/vapor-mac/commit/e9d80e3f203fcbf519533be050ad5a660ae9378b) — Release Vapor for Mac 0.12.3 with a changeable shortcut (#70) ([PR #70](https://github.com/vaportown/vapor-mac/pull/70))

## 24. Pin the specification across the suite

**Strategy:** Pinning vapor-spec in CI across six repositories turned shared naming rules and citations into an automated check.

_Window: 2026-12-07T22:12:25-04:00 → 2026-12-07T23:50:01-04:00 · 19 commits across vaportown, vapor, vapor-mac, vapor-trail, vapor-forum, vapor-browser_

The late-evening sweep pinned vapor-spec across vapor, vaportown, vapor-mac, vapor-browser, vapor-trail, and vapor-forum, moved the CLI toward harness and session terms, and slimmed the Mac menu bar panel into one page. On the web, Wave 5 SEO hubs, resilient chunk loading, and the first WebGPU Metal seascape lab landed alongside Trail 0.2.1 binary wheels.

### Key Inflection Points

- **Six-repo vapor-spec CI sweep** ([vapor-trail#9](https://github.com/vaportown/vapor-trail/pull/9)): Pins shared naming rules and citations across six repositories.
- **One-page Mac menu panel** ([vapor-mac#72](https://github.com/vaportown/vapor-mac/pull/72)): Compresses the menu bar panel to one page in Vapor for Mac 0.12.4.
- **WebGPU Metal seascape lab** ([vaportown#158](https://github.com/vaportown/vaportown/pull/158)): Adds voxel brickmaps, ocean, and clouds at /lab/town.
- **Harness and session CLI terms** ([vapor#99](https://github.com/vaportown/vapor/pull/99)): Updates CLI wording while keeping legacy commands working.

### Commits

- `2026-12-07T22:12:25-04:00` **vaportown** [`d9fd63a`](https://github.com/vaportown/vaportown/commit/d9fd63a15cfdd16182cfd322f81d01dd1150625a) — feat(seo): ship Wave 5 market map, comparisons, guides, Music studio routes, Forum Q&A, Atom feed, and Trail SVG badge (#152) ([PR #152](https://github.com/vaportown/vaportown/pull/152))
- `2026-12-07T22:15:54-04:00` **vapor** [`8791d4c`](https://github.com/vaportown/vapor/commit/8791d4ce83822c46226d274521fdaed109991ac3) — Run the Vapor Trail binary instead of the Python zipapp (#95) ([PR #95](https://github.com/vaportown/vapor/pull/95))
- `2026-12-07T22:17:33-04:00` **vapor-mac** [`ba5a12c`](https://github.com/vaportown/vapor-mac/commit/ba5a12ccb36fccd8ae067c8067ca58dd1beb364e) — Make the menu bar panel one page and keep attachments on one line (#72) ([PR #72](https://github.com/vaportown/vapor-mac/pull/72))
- `2026-12-07T22:18:42-04:00` **vapor-trail** [`156150b`](https://github.com/vaportown/vapor-trail/commit/156150b2cc4bad75ddfabaa6d197bb715f053ea2) — feat: add trail badge GitHub scorecard command and PEP 427 binary wheel release packaging (0.2.1) (#10) ([PR #10](https://github.com/vaportown/vapor-trail/pull/10))
- `2026-12-07T22:18:50-04:00` **vapor-trail** [`c0d99d7`](https://github.com/vaportown/vapor-trail/commit/c0d99d70e880472643f14f833c03929152d997f2) — Pin vapor-spec and check names and citations in CI (#9) ([PR #9](https://github.com/vaportown/vapor-trail/pull/9))
- `2026-12-07T22:20:02-04:00` **vapor-mac** [`bf94a72`](https://github.com/vaportown/vapor-mac/commit/bf94a723d87c1f228040c866b9cb9a0ecaa7ab76) — Release Vapor for Mac 0.12.4 with a one-page menu (#73) ([PR #73](https://github.com/vaportown/vapor-mac/pull/73))
- `2026-12-07T22:23:07-04:00` **vapor-forum** [`7e01a86`](https://github.com/vaportown/vapor-forum/commit/7e01a868bf1e12a1c688a2d5daf1e23e6e6bc67b) — Pin vapor-spec and check names and citations in CI (#11) ([PR #11](https://github.com/vaportown/vapor-forum/pull/11))
- `2026-12-07T22:29:12-04:00` **vapor** [`78afa00`](https://github.com/vaportown/vapor/commit/78afa00ae2063cf49bec293f049b113fea80a8e1) — Pin vapor-spec and check names and citations in CI (#97) ([PR #97](https://github.com/vaportown/vapor/pull/97))
- `2026-12-07T22:31:34-04:00` **vaportown** [`e83f5f7`](https://github.com/vaportown/vaportown/commit/e83f5f7e6562639338fc70c654e1413763552c71) — Pin vapor-spec and check names and citations in CI (#155) ([PR #155](https://github.com/vaportown/vaportown/pull/155))
- `2026-12-07T22:31:37-04:00` **vaportown** [`edbb8c5`](https://github.com/vaportown/vaportown/commit/edbb8c5a83a2411e941e90b39ce026b74f2591e4) — feat(buildlog): refresh through Dec 7, day profiles and prompt-length effort (#154) ([PR #154](https://github.com/vaportown/vaportown/pull/154))
- `2026-12-07T22:33:43-04:00` **vapor-mac** [`b033ba3`](https://github.com/vaportown/vapor-mac/commit/b033ba38b5d4c0bb34977037fc0c4c866d6c9be9) — Pin vapor-spec and check names and citations in CI (#74) ([PR #74](https://github.com/vaportown/vapor-mac/pull/74))
- `2026-12-07T22:34:16-04:00` **vaportown** [`bbbf7fc`](https://github.com/vaportown/vaportown/commit/bbbf7fc28b99a68e2ceccf2a067f2119c6e407ad) — Bulletproof chunk loading, PostHog error telemetry, /town move & Laptop-by-the-Sea (#153) ([PR #153](https://github.com/vaportown/vaportown/pull/153))
- `2026-12-07T22:38:06-04:00` **vaportown** [`814544e`](https://github.com/vaportown/vaportown/commit/814544e3a632501d7770623e210e66785bbe490f) — Update the Mac app pages for the one-page menu (#156) ([PR #156](https://github.com/vaportown/vaportown/pull/156))
- `2026-12-07T22:45:26-04:00` **vapor-browser** [`0a09313`](https://github.com/vaportown/vapor-browser/commit/0a0931315e49909ef6b0592df9789f806d9c4076) — Pin vapor-spec and check names and citations in CI (#46) ([PR #46](https://github.com/vaportown/vapor-browser/pull/46))
- `2026-12-07T22:56:05-04:00` **vapor** [`12b1a95`](https://github.com/vaportown/vapor/commit/12b1a95e1abad0e167578350b9d0764f5894129d) — Give the test-time budget headroom without loosening it (#98) ([PR #98](https://github.com/vaportown/vapor/pull/98))
- `2026-12-07T23:07:48-04:00` **vaportown** [`80d7c8e`](https://github.com/vaportown/vaportown/commit/80d7c8e4a5e520fd87b5d71807ed28ae0b3eb557) — fix(web): route /forum/* through Worker SSR and update trail v0.2.1 install snippets (#157) ([PR #157](https://github.com/vaportown/vaportown/pull/157))
- `2026-12-07T23:34:44-04:00` **vaportown** [`42fcea5`](https://github.com/vaportown/vaportown/commit/42fcea569397986eac653efd33e19ee1814b44d5) — WebGPU Apple Metal Nanite voxel brickmaps, Metal ocean/clouds & /lab/town move (#158) ([PR #158](https://github.com/vaportown/vaportown/pull/158))
- `2026-12-07T23:44:31-04:00` **vapor** [`46460cb`](https://github.com/vaportown/vapor/commit/46460cb515f0f4bade408739471a3d26ca0d3cc1) — List Mission passes started in the same second newest first (#101) ([PR #101](https://github.com/vaportown/vapor/pull/101))
- `2026-12-07T23:50:01-04:00` **vapor** [`4f2ec76`](https://github.com/vaportown/vapor/commit/4f2ec76ebd68221e2c8b5373aef2052c56a2a83b) — Say harness and session at the command line, and keep the old forms working (#99) ([PR #99](https://github.com/vaportown/vapor/pull/99))

## 25. Add durable events, triggers, and prompted composition

**Strategy:** A durable cursor-readable event log and sandboxed trigger engine gave vapord a foundation for automated follow-up work.

_Window: 2026-12-08T00:07:05-04:00 → 2026-12-08T12:13:33-04:00 · 32 commits across vapor-music, vapor, vaportown, vapor-trail, vapor-mac_

Overnight and through Tuesday morning, vapord gained its /v2 cursor event log, once-per-firing trigger definitions, wrapper report routes, and sandboxed trigger execution. Vapor Music shipped versions 2.4.0 through 2.6.0 with a prompted composer, grammar-based harmony, and louder mastering, while Vapor for Mac 0.13.0 added queued prompt dispatch, live approval receipts, a first-run welcome window, and Rex setup.

### Key Inflection Points

- **Durable /v2 event log** ([vapor#96](https://github.com/vaportown/vapor/pull/96)): Records every broadcast in a cursor-readable log under /v2.
- **Trigger core and sandboxed execution** ([vapor#102](https://github.com/vaportown/vapor/pull/102)): Adds trigger definitions, once-per-firing evaluation, and sandboxed runs.
- **Prompted composer in Vapor Music** ([vapor-music#17](https://github.com/vaportown/vapor-music/pull/17)): Adds harmony grammar, grooves, motifs, and a critic across 2.4.0 to 2.6.0.
- **Session approvals and Mac 0.13.0** ([vapor-mac#78](https://github.com/vaportown/vapor-mac/pull/78)): Shows approvals inside each session alongside Rex setup and a welcome window.

### Commits

- `2026-12-08T00:07:05-04:00` **vapor-music** [`f51e6a4`](https://github.com/vaportown/vapor-music/commit/f51e6a4dea45fdf49cc6457db97b32335ae60aa0) — Prompted composer: intent, harmony grammar, grooves, motifs and a critic (2.4.0) (#17) ([PR #17](https://github.com/vaportown/vapor-music/pull/17))
- `2026-12-08T00:13:01-04:00` **vapor** [`f1b5e01`](https://github.com/vaportown/vapor/commit/f1b5e019b224660e1a785794d5ad46c93c0c1aef) — Run the real-PTY tests at once instead of one per CPU (#100) ([PR #100](https://github.com/vaportown/vapor/pull/100))
- `2026-12-08T00:27:32-04:00` **vaportown** [`6e55162`](https://github.com/vaportown/vaportown/commit/6e551629c27751ebb3a24610201f2133ee64499b) — Music: compose from a prompt, score view, vapor-music 2.4.0 (#160) ([PR #160](https://github.com/vaportown/vaportown/pull/160))
- `2026-12-08T00:28:28-04:00` **vapor-music** [`cc421de`](https://github.com/vaportown/vapor-music/commit/cc421deca131b1be8a6c23d037431130077daad9) — Composer: staggered entrances, three-note rootless, more prompt words (#19) ([PR #19](https://github.com/vaportown/vapor-music/pull/19))
- `2026-12-08T00:28:37-04:00` **vapor-trail** [`5d35bce`](https://github.com/vaportown/vapor-trail/commit/5d35bce2bef6076612fa039f1b072e9f3c978ae5) — Fix four metering defects copied from Trail 0.1 (unreleased) (#11) ([PR #11](https://github.com/vaportown/vapor-trail/pull/11))
- `2026-12-08T00:34:15-04:00` **vapor-music** [`e236a96`](https://github.com/vaportown/vapor-music/commit/e236a96ef870a8fbf731fe8e946a6db5741d0327) — Denser room, glued and true-peak-limited master, punchier drums (#18) ([PR #18](https://github.com/vaportown/vapor-music/pull/18))
- `2026-12-08T00:45:58-04:00` **vapor-music** [`4264070`](https://github.com/vaportown/vapor-music/commit/426407010bb128e27b94e9fe2b267c80495dfa38) — Version 2.5.0 (#20) ([PR #20](https://github.com/vaportown/vapor-music/pull/20))
- `2026-12-08T00:56:01-04:00` **vaportown** [`2c056ba`](https://github.com/vaportown/vaportown/commit/2c056baedbc802882ae86db456fe419091eb13ff) — Music: vapor-music 2.5.0 (lush sound pass, staggered entrances, more prompt words) (#161) ([PR #161](https://github.com/vaportown/vaportown/pull/161))
- `2026-12-08T00:57:41-04:00` **vapor-music** [`c4925fb`](https://github.com/vaportown/vapor-music/commit/c4925fb9675bcf829582d2e7af41a257209fa3b5) — Composer: varied takes, motif melodies in Extend mode, wider pads (#21) ([PR #21](https://github.com/vaportown/vapor-music/pull/21))
- `2026-12-08T01:07:39-04:00` **vapor-music** [`66eac92`](https://github.com/vaportown/vapor-music/commit/66eac92c5b038e9a7d0aabb07184796aef8c1b22) — Version 2.6.0 (#22) ([PR #22](https://github.com/vaportown/vapor-music/pull/22))
- `2026-12-08T01:16:22-04:00` **vaportown** [`6776355`](https://github.com/vaportown/vaportown/commit/6776355e7d5f8f2053dc47388f39e21d500354c9) — Music: vapor-music 2.6.0 (varied takes, motif melodies in Extend mode, wider pads) (#162) ([PR #162](https://github.com/vaportown/vaportown/pull/162))
- `2026-12-08T01:26:52-04:00` **vapor-mac** [`cb5e5a5`](https://github.com/vaportown/vapor-mac/commit/cb5e5a5d9a6b8007464175080e4f8bbb6538cc40) — Say harness and session in the app text (#75) ([PR #75](https://github.com/vaportown/vapor-mac/pull/75))
- `2026-12-08T01:36:38-04:00` **vapor-mac** [`d9756d6`](https://github.com/vaportown/vapor-mac/commit/d9756d6c02bcac015b64acd6ac8d6f7ed4dd78c6) — Release Vapor for Mac 0.12.5 with harness and session wording (#76) ([PR #76](https://github.com/vaportown/vapor-mac/pull/76))
- `2026-12-08T01:40:08-04:00` **vapor** [`c98ec73`](https://github.com/vaportown/vapor/commit/c98ec7387b309daaf473a935bc23862848bda5ee) — Record every broadcast in a durable event log, readable by cursor under /v2 (#96) ([PR #96](https://github.com/vaportown/vapor/pull/96))
- `2026-12-08T01:59:30-04:00` **vapor-mac** [`03dfbb7`](https://github.com/vaportown/vapor-mac/commit/03dfbb78c2664e63b15ca2e8ea7105b1b3a39341) — Publish the latest fully analyzed main database for each language (#71) ([PR #71](https://github.com/vaportown/vapor-mac/pull/71))
- `2026-12-08T02:02:45-04:00` **vapor-mac** [`d7a10a4`](https://github.com/vaportown/vapor-mac/commit/d7a10a4e681c89bb2ae4ffceac0cc661e8f4f449) — Make the interface wording test four times cheaper (#77) ([PR #77](https://github.com/vaportown/vapor-mac/pull/77))
- `2026-12-08T06:25:43-04:00` **vapor** [`dba7313`](https://github.com/vaportown/vapor/commit/dba73134a9f04bc1a33586ca2513f48ad82491dc) — Add the trigger core: definitions, firings once, the evaluator, emit and notify, and vapor trigger (#102) ([PR #102](https://github.com/vaportown/vapor/pull/102))
- `2026-12-08T06:49:43-04:00` **vapor** [`9c3b86f`](https://github.com/vaportown/vapor/commit/9c3b86f0e6d28b1e85223b605e3a6cec04affffe) — Cut about 2 s from the workspace test run (#103) ([PR #103](https://github.com/vaportown/vapor/pull/103))
- `2026-12-08T07:19:22-04:00` **vapor** [`1442e99`](https://github.com/vaportown/vapor/commit/1442e99cd69ebc6d6ccb5ba0d986e9112b6ff535) — Keep the real-PTY tests from failing on a loaded runner (#105) ([PR #105](https://github.com/vaportown/vapor/pull/105))
- `2026-12-08T08:03:45-04:00` **vapor** [`5a3c589`](https://github.com/vaportown/vapor/commit/5a3c589fa9842d8c5e46bbfe80e1158d7c6b4938) — Add the wrapper's report route, wrapper and session tokens, and trigger retention (#104) ([PR #104](https://github.com/vaportown/vapor/pull/104))
- `2026-12-08T09:23:34-04:00` **vapor** [`e27c310`](https://github.com/vaportown/vapor/commit/e27c31033b50717c24e660eb2a0e3270b4b2582a) — End sandbox-exec's options before the plugin's program (#107) ([PR #107](https://github.com/vaportown/vapor/pull/107))
- `2026-12-08T10:21:15-04:00` **vapor-trail** [`7fc64d7`](https://github.com/vaportown/vapor-trail/commit/7fc64d7c9f927b236ae720564d59fa6795664480) — Record the approval requests Vapor answers as vapor.approval trail events (#12) ([PR #12](https://github.com/vaportown/vapor-trail/pull/12))
- `2026-12-08T10:22:23-04:00` **vaportown** [`bbfc217`](https://github.com/vaportown/vaportown/commit/bbfc2172b60b57a695a5f68a973dc82758a968f0) — Restore 2K MacBook keyboard textures, realistic beveled wood table & seamless cloud bricks on Apple Metal (#164) ([PR #164](https://github.com/vaportown/vaportown/pull/164))
- `2026-12-08T10:25:04-04:00` **vaportown** [`5711eb4`](https://github.com/vaportown/vaportown/commit/5711eb445726920a433ec3a22a074cb6b45f3d95) — fix(seo): serve /town without 307 redirect for IndexNow and add search-lift workflow (#163) ([PR #163](https://github.com/vaportown/vaportown/pull/163))
- `2026-12-08T10:35:29-04:00` **vapor-mac** [`c096d46`](https://github.com/vaportown/vapor-mac/commit/c096d46dd2346fdd8d48e0309e6dde12835a485d) — Show what Vapor approved in each session, and keep needs-you notifications until answered (#78) ([PR #78](https://github.com/vaportown/vapor-mac/pull/78))
- `2026-12-08T10:38:17-04:00` **vapor-mac** [`95227ab`](https://github.com/vaportown/vapor-mac/commit/95227abee75d6de488c61facd4f2dffb1319a8ff) — Install Rex from a setup checklist and drop "to Rex" from the prompt (#80) ([PR #80](https://github.com/vaportown/vapor-mac/pull/80))
- `2026-12-08T10:52:26-04:00` **vapor-mac** [`a31b2dd`](https://github.com/vaportown/vapor-mac/commit/a31b2ddd86fe9563b9bdfa5bf26c886d6319381b) — Add a first-run welcome window with live permission setup (#81) ([PR #81](https://github.com/vaportown/vapor-mac/pull/81))
- `2026-12-08T10:54:20-04:00` **vapor-mac** [`078e431`](https://github.com/vaportown/vapor-mac/commit/078e431acd0a04053e1b4c618b969508c491dac6) — List a dispatched prompt as Queued the moment it is sent (#79) ([PR #79](https://github.com/vaportown/vapor-mac/pull/79))
- `2026-12-08T10:54:28-04:00` **vapor-mac** [`b1600cf`](https://github.com/vaportown/vapor-mac/commit/b1600cfc3f608212a0e45f49918e8fa06b104ac7) — Release Vapor for Mac 0.13.0 with Rex setup and a welcome window (#82) ([PR #82](https://github.com/vaportown/vapor-mac/pull/82))
- `2026-12-08T10:57:25-04:00` **vapor-mac** [`4f3ad3e`](https://github.com/vaportown/vapor-mac/commit/4f3ad3e54e5ade8c4367a4049483ade0a70e9ce8) — Note queued dispatch in the 0.13.0 changelog (#83) ([PR #83](https://github.com/vaportown/vapor-mac/pull/83))
- `2026-12-08T10:57:44-04:00` **vapor** [`db4ac5b`](https://github.com/vaportown/vapor/commit/db4ac5b7c62f4511a81c9be0760989917c6f3c98) — Run a trigger's command in the plugin sandbox, with real overlap (#106) ([PR #106](https://github.com/vaportown/vapor/pull/106))
- `2026-12-08T12:13:33-04:00` **vapor** [`80c7a58`](https://github.com/vaportown/vapor/commit/80c7a58981f109e44fafa69e0ac3b1f09597a1db) — Cut about 0.9 s from the workspace test run (#109) ([PR #109](https://github.com/vaportown/vapor/pull/109))

## 26. Judge approvals across harnesses and ship the session grid

**Strategy:** Routing terminal approval requests to a judge on another harness kept autonomous sessions moving without lowering safety rules.

_Window: 2026-12-08T13:16:35-04:00 → 2026-12-08T18:16:35-04:00 · 28 commits across vapor, vapor-browser, vaportown, vapor-mac, vapor-music, vapor-trail_

The afternoon paired cross-harness approval judging and full Codex, Claude, and agy prompt parsers with Vapor for Mac 0.14.0 session grid and detail panel. In parallel, vapor added landing contracts and session inboxes, vapor.town published the /ra visual-linting hub and Wave 6 programmatic guides, and Vapor Music 2.7.0 introduced its counterpoint composer.

### Key Inflection Points

- **Cross-harness approval judge** ([vapor#108](https://github.com/vaportown/vapor/pull/108)): Answers client approval prompts using a reviewer on another harness.
- **Mac session grid (0.14.0)** ([vapor-mac#87](https://github.com/vaportown/vapor-mac/pull/87)): Replaces the flat list with a live session grid and inspection panel.
- **Vapor /ra docs hub and essay** ([vaportown#170](https://github.com/vaportown/vaportown/pull/170)): Publishes the visual-linting documentation hub and comparison pages.
- **Landing contracts and inbox** ([vapor#118](https://github.com/vaportown/vapor/pull/118)): Adds landing state tables, reducer, and session inbox contracts.

### Commits

- `2026-12-08T13:16:35-04:00` **vapor** [`e28e02a`](https://github.com/vaportown/vapor/commit/e28e02ad3543ab9bf49cbaa47e2c87753a6c7bb1) — Answer client approval requests with a judge on another harness (#108) ([PR #108](https://github.com/vaportown/vapor/pull/108))
- `2026-12-08T14:06:47-04:00` **vapor-browser** [`fde1bc5`](https://github.com/vaportown/vapor-browser/commit/fde1bc5272bb25f059798a61862d6b8912519616) — chore: drop host-run scheduler references (#47) ([PR #47](https://github.com/vaportown/vapor-browser/pull/47))
- `2026-12-08T14:11:06-04:00` **vaportown** [`a310e65`](https://github.com/vaportown/vaportown/commit/a310e65ff3cf2dfed7b020e6e2c83f2861dc6d5f) — chore: drop host-run scheduler references (#165) ([PR #165](https://github.com/vaportown/vaportown/pull/165))
- `2026-12-08T14:18:32-04:00` **vapor-mac** [`b56de3b`](https://github.com/vaportown/vapor-mac/commit/b56de3bda0a04027738d1e2386e96d8d50faab70) — chore: drop host-run scheduler references (#84) ([PR #84](https://github.com/vaportown/vapor-mac/pull/84))
- `2026-12-08T14:23:38-04:00` **vapor** [`181b60b`](https://github.com/vaportown/vapor/commit/181b60b3f4a997048a43630ce34a8dc44035280e) — Start a session from a trigger, once per firing (#110) ([PR #110](https://github.com/vaportown/vapor/pull/110))
- `2026-12-08T14:26:07-04:00` **vaportown** [`76833a3`](https://github.com/vaportown/vaportown/commit/76833a329aa81f1b8a5b9a9d43a0fed4d8d4b135) — Place footer above seaside stage, add sky/weather controls & night bioluminescence (#166) ([PR #166](https://github.com/vaportown/vaportown/pull/166))
- `2026-12-08T15:08:33-04:00` **vapor-mac** [`363b3f1`](https://github.com/vaportown/vapor-mac/commit/363b3f15b5c18b3df2a24c149a34dcab9965dc89) — Hide the on-device model list from Settings (#85) ([PR #85](https://github.com/vaportown/vapor-mac/pull/85))
- `2026-12-08T15:10:44-04:00` **vapor-mac** [`a671a39`](https://github.com/vaportown/vapor-mac/commit/a671a39ba7896442b4adf23388f958bc887ad9f9) — Release Vapor for Mac 0.13.1 without the on-device model list in Settings (#86) ([PR #86](https://github.com/vaportown/vapor-mac/pull/86))
- `2026-12-08T15:23:24-04:00` **vapor** [`c261fea`](https://github.com/vaportown/vapor/commit/c261fea067f1e4b5c8f56956196f497626a6a024) — Pin vapor-spec at 9f89166 for turns, summaries, session facts, the app, and search (#115) ([PR #115](https://github.com/vaportown/vapor/pull/115))
- `2026-12-08T15:36:40-04:00` **vapor** [`6a36131`](https://github.com/vaportown/vapor/commit/6a36131b9122a4a3b3d2daba2cc53f318d08c480) — Read more Claude Code and agy approval requests (agy URL and tool calls on synthetic layouts only) (#113) ([PR #113](https://github.com/vaportown/vapor/pull/113))
- `2026-12-08T15:54:35-04:00` **vapor** [`6b0ec33`](https://github.com/vaportown/vapor/commit/6b0ec3385e65846dd00e5bfacf138331f31a44ee) — Cut the workspace test run's waits and process starts (#112) ([PR #112](https://github.com/vaportown/vapor/pull/112))
- `2026-12-08T16:17:32-04:00` **vapor** [`0e9ee6e`](https://github.com/vaportown/vapor/commit/0e9ee6eab7d78ed0c7fa4865b808b6133eadbfa9) — Read every Codex approval layout, and press through empty redraws (#111) ([PR #111](https://github.com/vaportown/vapor/pull/111))
- `2026-12-08T16:32:11-04:00` **vaportown** [`63c364b`](https://github.com/vaportown/vaportown/commit/63c364b5ed00e971911b4f069907523c68e7032e) — Make spacing above and below the seaside footer bar equal (#167) ([PR #167](https://github.com/vaportown/vaportown/pull/167))
- `2026-12-08T16:39:43-04:00` **vapor-browser** [`89a66dd`](https://github.com/vaportown/vapor-browser/commit/89a66dd57485723ed7531437bfe02d0edb257db7) — ci: add always-reporting Required aggregate job (#49) ([PR #49](https://github.com/vaportown/vapor-browser/pull/49))
- `2026-12-08T16:47:19-04:00` **vapor-music** [`abf3fb9`](https://github.com/vaportown/vapor-music/commit/abf3fb918f184436c1a46379575253c8b7bec807) — Smart composer engine: plan interface, counterpoint, meters, 13 new styles (#23) ([PR #23](https://github.com/vaportown/vapor-music/pull/23))
- `2026-12-08T16:50:02-04:00` **vapor-mac** [`a583653`](https://github.com/vaportown/vapor-mac/commit/a583653b29a87694fd3796f7e0ce96065c07d3b2) — Show sessions in a grid with a session panel (#87) ([PR #87](https://github.com/vaportown/vapor-mac/pull/87))
- `2026-12-08T16:51:21-04:00` **vapor-music** [`6aaf963`](https://github.com/vaportown/vapor-music/commit/6aaf9633f4b1d3ce74658fc5be10c72101914196) — Version 2.7.0 (#24) ([PR #24](https://github.com/vaportown/vapor-music/pull/24))
- `2026-12-08T16:52:39-04:00` **vapor-mac** [`b513ae8`](https://github.com/vaportown/vapor-mac/commit/b513ae85c89355c11caa3b29876f6c34f2b1c75e) — Release Vapor for Mac 0.14.0 with the session grid (#89) ([PR #89](https://github.com/vaportown/vapor-mac/pull/89))
- `2026-12-08T17:09:26-04:00` **vapor-mac** [`b2cb726`](https://github.com/vaportown/vapor-mac/commit/b2cb726fb0c57383c8f934ed857d1a362b9a94ff) — feat(sessions): keep a session under Working while vapord lands its pull request (#88) ([PR #88](https://github.com/vaportown/vapor-mac/pull/88))
- `2026-12-08T17:11:36-04:00` **vaportown** [`0f8b5fb`](https://github.com/vaportown/vaportown/commit/0f8b5fbb47a9fa8ebe168911bf96fd6040a87d09) — Smart composer (held until tuned) and Vapor Music 2.7.0 (#168) ([PR #168](https://github.com/vaportown/vaportown/pull/168))
- `2026-12-08T17:21:16-04:00` **vapor** [`a815790`](https://github.com/vaportown/vapor/commit/a815790006bf5c187437a311ab411c39e2807fd9) — Add the landing contracts, reducer, tables, and session inbox (#118) ([PR #118](https://github.com/vaportown/vapor/pull/118))
- `2026-12-08T17:32:44-04:00` **vaportown** [`8ccbd97`](https://github.com/vaportown/vaportown/commit/8ccbd9744d498d08b46e495b82d1efb8ba96de55) — Add vapor.town/ra docs hub and visual linting engineering blog post (#170) ([PR #170](https://github.com/vaportown/vaportown/pull/170))
- `2026-12-08T17:52:44-04:00` **vaportown** [`ee0015d`](https://github.com/vaportown/vaportown/commit/ee0015d51cef3eb5a600ae612b4ed2e167b3d479) — Add visual testing comparison pages and update ra install refs to v0.6.0 (#172) ([PR #172](https://github.com/vaportown/vaportown/pull/172))
- `2026-12-08T18:01:37-04:00` **vaportown** [`8553dc4`](https://github.com/vaportown/vaportown/commit/8553dc42e605a32e139b1c3cbf0ef0f4cae7ab01) — Add /ra and /ra/* to wrangler run_worker_first to prevent 307 redirects (#173) ([PR #173](https://github.com/vaportown/vaportown/pull/173))
- `2026-12-08T18:05:24-04:00` **vaportown** [`3d952e8`](https://github.com/vaportown/vaportown/commit/3d952e877ea04b23f1e68de94bb5d9528fcc9702) — feat(seo): ship Wave 6 programmatic hubs and vaportown.co canonical enterprise mirror (#171) ([PR #171](https://github.com/vaportown/vaportown/pull/171))
- `2026-12-08T18:08:21-04:00` **vapor-trail** [`6406716`](https://github.com/vaportown/vapor-trail/commit/64067162d3be03df88223015026adeb3231ae9d4) — chore(seo): add CITATION.cff metadata for academic and GEO discovery (#13) ([PR #13](https://github.com/vaportown/vapor-trail/pull/13))
- `2026-12-08T18:16:32-04:00` **vapor** [`8633598`](https://github.com/vaportown/vapor/commit/8633598028ab0ec9deef3c51567448e92f576729) — Describe a working turn's recent steps as an activity line, by rule (#114) ([PR #114](https://github.com/vaportown/vapor/pull/114))
- `2026-12-08T18:16:35-04:00` **vapor** [`1045557`](https://github.com/vaportown/vapor/commit/10455579ee72dd5c27aed9cea3d754e5563b3978) — chore(seo): add CITATION.cff metadata for academic and GEO discovery (#123) ([PR #123](https://github.com/vaportown/vapor/pull/123))

## 27. Ship vapor land, remote view transport, and voice dictation

**Strategy:** Handing pushed pull requests to vapor land freed coding agents from polling CI while remote view and dictation opened new input paths.

_Window: 2026-12-08T19:30:41-04:00 → 2026-12-08T23:40:29-04:00 · 30 commits across vapor, vapor-browser, vapor-trail, vapor-mac, vaportown, vapor-forum_

Tuesday evening landed vapor land for hands-free pull request watching, the pure vapor-view remote transport paired with Vapor Browser fenced frame capture, derived Forum search, and notification records in Vapor 0.7.8. On Mac, Shift-Command-C dictation, time-sensitive Needs You alerts, and responsive daemon slow-path feedback shipped in 0.14.2 alongside Trail 0.3.0 static Linux builds.

### Key Inflection Points

- **Hands-free PR landing** ([vapor#121](https://github.com/vaportown/vapor/pull/121)): Watches pushed pull requests and reports outcomes via vapor land.
- **Zero-I/O remote view transport** ([vapor#122](https://github.com/vaportown/vapor/pull/122)): Adds vapor-view transport alongside fenced Vapor Browser frame capture.
- **Shift-Command-C dictation** ([vapor-mac#90](https://github.com/vaportown/vapor-mac/pull/90)): Inserts live voice dictation directly at the caret in Vapor for Mac.
- **Notification records and 0.7.8** ([vapor#117](https://github.com/vaportown/vapor/pull/117)): Adds persistent notification records and releases Vapor 0.7.8.

### Commits

- `2026-12-08T19:30:41-04:00` **vapor** [`8e1d8d4`](https://github.com/vaportown/vapor/commit/8e1d8d4fcdeb8572a34b3351aaea841a7e31fb38) — Move serde off the yanked 1.0.229 release (#125) ([PR #125](https://github.com/vaportown/vapor/pull/125))
- `2026-12-08T20:05:50-04:00` **vapor** [`5246e71`](https://github.com/vaportown/vapor/commit/5246e7126977be8f3d79e8d4f797deb6ac7d5586) — Type the session inbox at an empty prompt (#120) ([PR #120](https://github.com/vaportown/vapor/pull/120))
- `2026-12-08T20:14:22-04:00` **vapor-browser** [`24a5d90`](https://github.com/vaportown/vapor-browser/commit/24a5d903c4af1322f873ffa7ea98b246ab469d71) — Add fenced remote view frame source, input injection, and probe (#48) ([PR #48](https://github.com/vaportown/vapor-browser/pull/48))
- `2026-12-08T20:37:32-04:00` **vapor** [`caf337e`](https://github.com/vaportown/vapor/commit/caf337eb2e29e9021ec200f28409ab33703de97c) — Serve Forum search from a derived search.db (#116) ([PR #116](https://github.com/vaportown/vapor/pull/116))
- `2026-12-08T21:16:16-04:00` **vapor-trail** [`80d6cd7`](https://github.com/vaportown/vapor-trail/commit/80d6cd75fd56fc1ca7d98a0da312a248cfd9d857) — Release Trail 0.3.0 (#16) ([PR #16](https://github.com/vaportown/vapor-trail/pull/16))
- `2026-12-08T21:19:02-04:00` **vapor-mac** [`20374e7`](https://github.com/vaportown/vapor-mac/commit/20374e71ee4f7634d8048c395df648b8d4247cfd) — Name Antigravity, Missions, and Forum in the README lead (#91) ([PR #91](https://github.com/vaportown/vapor-mac/pull/91))
- `2026-12-08T21:19:11-04:00` **vapor-browser** [`915ede3`](https://github.com/vaportown/vapor-browser/commit/915ede3d0bbe2b3d4180bc1f762248e7a5c07216) — Say who signs in and who uses the sign-in in the README lead (#50) ([PR #50](https://github.com/vaportown/vapor-browser/pull/50))
- `2026-12-08T21:19:38-04:00` **vapor-trail** [`2779c26`](https://github.com/vaportown/vapor-trail/commit/2779c268dc9637a6d4fbd38e54daaaa664f5ec3e) — Describe Trail as a priced record of each session in the README lead (#15) ([PR #15](https://github.com/vaportown/vapor-trail/pull/15))
- `2026-12-08T21:19:53-04:00` **vapor** [`c9d128a`](https://github.com/vaportown/vapor/commit/c9d128acc55bf503b6aa1b35a66053ed1591a253) — Add vapor-view: the remote view transport without I/O (#122) ([PR #122](https://github.com/vaportown/vapor/pull/122))
- `2026-12-08T21:27:50-04:00` **vapor** [`6a2b1e5`](https://github.com/vaportown/vapor/commit/6a2b1e5e9cc08055fe1c9cd1e8b008a5ab1baeb9) — feat(landing): watch a pushed pull request with vapor land (#121) ([PR #121](https://github.com/vaportown/vapor/pull/121))
- `2026-12-08T21:28:04-04:00` **vapor-mac** [`434a895`](https://github.com/vaportown/vapor-mac/commit/434a895fb60902e80a4b1792d4df1c9b4de8222e) — Show why Vapor switched a session in its Vapor activity (#93) ([PR #93](https://github.com/vaportown/vapor-mac/pull/93))
- `2026-12-08T21:32:21-04:00` **vapor** [`9c2ef1c`](https://github.com/vaportown/vapor/commit/9c2ef1cd1cfaadf0db3b1de1e5475dfa8f8a911b) — Bundle Trail 0.3.0, which records the approvals vapord answers (#129) ([PR #129](https://github.com/vaportown/vapor/pull/129))
- `2026-12-08T21:46:33-04:00` **vapor** [`7abf4a8`](https://github.com/vaportown/vapor/commit/7abf4a89ba284803cb8c8aa473bf0704cecd2338) — Cut the workspace test run again, and fix two flaky tests (#124) ([PR #124](https://github.com/vaportown/vapor/pull/124))
- `2026-12-08T21:47:17-04:00` **vaportown** [`9ba2889`](https://github.com/vaportown/vaportown/commit/9ba288914fc075a19f14a03c1e238fb2c80ab234) — Start the home page and README from the Field (#176) ([PR #176](https://github.com/vaportown/vaportown/pull/176))
- `2026-12-08T21:47:26-04:00` **vapor** [`5cd6ba1`](https://github.com/vaportown/vapor/commit/5cd6ba1866783b7faeb4801ebffa3a5d2b0aca57) — Say in the README lead that Vapor keeps sessions, Missions, and Forum for you and your agents (#127) ([PR #127](https://github.com/vaportown/vapor/pull/127))
- `2026-12-08T21:47:28-04:00` **vapor-forum** [`4c5f872`](https://github.com/vaportown/vapor-forum/commit/4c5f87231ae9eb223d4a3649e15e73aba0a165e9) — Describe what Forum does today in the README lead (#12) ([PR #12](https://github.com/vaportown/vapor-forum/pull/12))
- `2026-12-08T21:51:01-04:00` **vapor-trail** [`5e4fce3`](https://github.com/vaportown/vapor-trail/commit/5e4fce3c9fc4f69a542c815677cfc52a40d82590) — Build, test, and release a static x86_64-unknown-linux-musl binary (#14) ([PR #14](https://github.com/vaportown/vapor-trail/pull/14))
- `2026-12-08T21:56:11-04:00` **vapor** [`46938e9`](https://github.com/vaportown/vapor/commit/46938e9990ef6c6c85efb2161bc4b3ac95d6fe1b) — Resume Claude sessions lost to a crash or reboot (#130) ([PR #130](https://github.com/vaportown/vapor/pull/130))
- `2026-12-08T21:57:02-04:00` **vaportown** [`fb270f9`](https://github.com/vaportown/vaportown/commit/fb270f94d27060333b78be188c58690f03fe2672) — Add an operator storage report over tenant D1 and blob sizes (#175) ([PR #175](https://github.com/vaportown/vaportown/pull/175))
- `2026-12-08T21:58:47-04:00` **vapor-mac** [`ba4936c`](https://github.com/vaportown/vapor-mac/commit/ba4936c07cbb766bbdea4104b1e4acbffd9559df) — Release Vapor for Mac 0.14.1 with the landing row (#95) ([PR #95](https://github.com/vaportown/vapor-mac/pull/95))
- `2026-12-08T22:17:54-04:00` **vapor-mac** [`0fd1834`](https://github.com/vaportown/vapor-mac/commit/0fd1834b886420711e0879f34fb224d553a3f190) — Toggle dictation with Shift-Command-C and insert speech at the caret (#90) ([PR #90](https://github.com/vaportown/vapor-mac/pull/90))
- `2026-12-08T22:18:04-04:00` **vapor** [`dbbf7b1`](https://github.com/vaportown/vapor/commit/dbbf7b1e15c7f25fbd85a0eeb0cecc707f4ee101) — Keep vapord answering when the Mac is busy (#128) ([PR #128](https://github.com/vaportown/vapor/pull/128))
- `2026-12-08T22:24:12-04:00` **vapor-mac** [`b92d540`](https://github.com/vaportown/vapor-mac/commit/b92d540e9a62d213241ce66f494c11510d161721) — Ship time-sensitive needs-you notifications with a launch gate (#96) ([PR #96](https://github.com/vaportown/vapor-mac/pull/96))
- `2026-12-08T22:28:06-04:00` **vapor** [`074e055`](https://github.com/vaportown/vapor/commit/074e0552e4069085c5039896c66dcdebcff31afd) — chore: release 0.7.8 (#132) ([PR #132](https://github.com/vaportown/vapor/pull/132))
- `2026-12-08T22:52:01-04:00` **vapor** [`623f22a`](https://github.com/vaportown/vapor/commit/623f22a4fa14b27c171a3491e15b6bb045bdf1c7) — Add notification records (#117) ([PR #117](https://github.com/vaportown/vapor/pull/117))
- `2026-12-08T22:55:00-04:00` **vapor** [`5826a30`](https://github.com/vaportown/vapor/commit/5826a3068a69d8c377899c12cae1a8ad7063180a) — Tell agents in AGENTS.md to hand pull requests to vapor land (#134) ([PR #134](https://github.com/vaportown/vapor/pull/134))
- `2026-12-08T23:00:02-04:00` **vapor-mac** [`48be652`](https://github.com/vaportown/vapor-mac/commit/48be6521e87cebe8a884c6c6d10c407a48246cb7) — Install and offer vapord 0.7.8 (#101) ([PR #101](https://github.com/vaportown/vapor-mac/pull/101))
- `2026-12-08T23:00:47-04:00` **vapor-mac** [`1f954c6`](https://github.com/vaportown/vapor-mac/commit/1f954c679972abc0464d280d74ec523ebfc39014) — Say when vapord is slow, keep the prompt, and let a failed row explain itself (#92) ([PR #92](https://github.com/vaportown/vapor-mac/pull/92))
- `2026-12-08T23:37:58-04:00` **vapor-mac** [`d830274`](https://github.com/vaportown/vapor-mac/commit/d83027400cb9462d8efb4f359ee2a58a84ed4d9f) — Time only the VaporMacCore test run and judge the fastest of three (#94) ([PR #94](https://github.com/vaportown/vapor-mac/pull/94))
- `2026-12-08T23:40:29-04:00` **vapor-mac** [`6ad938f`](https://github.com/vaportown/vapor-mac/commit/6ad938f33ce1ac4e9751fe6eff0d6562f227e1bf) — Release Vapor for Mac 0.14.2 with the prompt panel and vapord 0.7.8 (#102) ([PR #102](https://github.com/vaportown/vapor-mac/pull/102))

## 28. Build pure speech cores, TUI dictation, and shared sync merge

**Strategy:** Extracting zero-I/O cores for the composer, long speech recordings, and entity sync kept native and web behavior identical under test.

_Window: 2026-12-09T00:14:13-04:00 → 2026-12-09T09:07:17-04:00 · 25 commits across vapor, vapor-trail, vapor-mac, vapor-browser, vaportown_

Early Wednesday brought static x86-64 Linux archives with mimalloc SQLite, /voice dictation inside vapor tui, and a shared cross-platform sync merge table validated against vaportown fixture generation. Vapor for Mac added pure cores for its composer editor and chunked speech capture behind a feature switch, while CI test budgets were hardened against loaded runners.

### Key Inflection Points

- **Dictation in vapor tui** ([vapor#136](https://github.com/vaportown/vapor/pull/136)): Adds /voice, Space, and F2 dictation inside the terminal UI.
- **Shared sync merge contract** ([vapor#144](https://github.com/vaportown/vapor/pull/144)): Introduces one cross-platform merge table with generated web fixtures.
- **Pure composer and speech cores** ([vapor-mac#99](https://github.com/vaportown/vapor-mac/pull/99)): Extracts zero-I/O composer editing and long-recording state machines.
- **Static Linux archive and Trail 0.3.1** ([vapor#133](https://github.com/vaportown/vapor/pull/133)): Ships static x86-64 Linux builds bundling Trail 0.3.1.

### Commits

- `2026-12-09T00:14:13-04:00` **vapor** [`d43eb10`](https://github.com/vaportown/vapor/commit/d43eb101035832358e1ea957defbcdfb05660c63) — Ship a static x86-64 Linux archive and bundle Trail 0.3.1 (#133) ([PR #133](https://github.com/vaportown/vapor/pull/133))
- `2026-12-09T00:41:44-04:00` **vapor-trail** [`4ac76b2`](https://github.com/vaportown/vapor-trail/commit/4ac76b2f2a7a38e43ccce33eec47cf30f8656d5f) — Name Vapor 0.7.8 as the first release to bundle Trail 0.3.0 (#17) ([PR #17](https://github.com/vaportown/vapor-trail/pull/17))
- `2026-12-09T00:46:48-04:00` **vapor-mac** [`70a7121`](https://github.com/vaportown/vapor-mac/commit/70a712134fa2c29cc27e8a40ae533fb6746e3770) — List the app group in the provisioning profile so macOS validates Vapor's entitlements (#104) ([PR #104](https://github.com/vaportown/vapor-mac/pull/104))
- `2026-12-09T01:14:15-04:00` **vapor** [`763242f`](https://github.com/vaportown/vapor/commit/763242ffed6997882b6176ddedaf5fbbb58fa3a8) — fix(vapord): hand approval changes to Trail in the order they happened (#138) ([PR #138](https://github.com/vaportown/vapor/pull/138))
- `2026-12-09T01:18:33-04:00` **vapor-mac** [`5cf940a`](https://github.com/vaportown/vapor-mac/commit/5cf940a725d064625d07cefc8471de168cc56eff) — Tell landing phases apart in the session list and render them in CI (#105) ([PR #105](https://github.com/vaportown/vapor-mac/pull/105))
- `2026-12-09T01:18:36-04:00` **vapor-mac** [`59e0519`](https://github.com/vaportown/vapor-mac/commit/59e0519ac4458dd8a62d0f5ddb13fa105eda8e40) — Add the composer editor's pure core with its own timed test suite (#99) ([PR #99](https://github.com/vaportown/vapor-mac/pull/99))
- `2026-12-09T01:25:54-04:00` **vapor-mac** [`0878afe`](https://github.com/vaportown/vapor-mac/commit/0878afe76b14494e3febc18d4d172114be5c3962) — Add the pure logic for long speech recordings (#98) ([PR #98](https://github.com/vaportown/vapor-mac/pull/98))
- `2026-12-09T01:32:00-04:00` **vapor-mac** [`4dec8bd`](https://github.com/vaportown/vapor-mac/commit/4dec8bd20b7851b668a5204d27152f6ea3a1f425) — Turn needs-you notifications on unless the person turned them off (#106) ([PR #106](https://github.com/vaportown/vapor-mac/pull/106))
- `2026-12-09T01:40:07-04:00` **vapor-mac** [`7134f57`](https://github.com/vaportown/vapor-mac/commit/7134f57b39da8bc3b7252a2384c4720990daa6cd) — Mark a stuck landing as failed, keep its status whole, and say Watching for watch-only (#107) ([PR #107](https://github.com/vaportown/vapor-mac/pull/107))
- `2026-12-09T02:01:03-04:00` **vapor** [`2f30869`](https://github.com/vaportown/vapor/commit/2f308697b3a80d579a514e2405b710150f02895e) — fix(vapor): find Trail approvals by the session id vapor sessions shows (#141) ([PR #141](https://github.com/vaportown/vapor/pull/141))
- `2026-12-09T02:02:32-04:00` **vapor** [`985ebaf`](https://github.com/vaportown/vapor/commit/985ebaf233c5dc778e13e894696c7652459522e6) — Bring the timed test run back under its limit on the slowest runners (#131) ([PR #131](https://github.com/vaportown/vapor/pull/131))
- `2026-12-09T02:19:07-04:00` **vapor** [`5ee1548`](https://github.com/vaportown/vapor/commit/5ee1548a1350d1b9e92c2a124900af07dc92dad0) — fix(vapor): try every harness at a model limit and say which model ran out (#140) ([PR #140](https://github.com/vaportown/vapor/pull/140))
- `2026-12-09T02:40:04-04:00` **vapor** [`08f2fad`](https://github.com/vaportown/vapor/commit/08f2fad61b4e3653774c919f5eeacc8e3b2b4ca4) — Dictate in vapor tui with /voice, Space, and F2 (#136) ([PR #136](https://github.com/vaportown/vapor/pull/136))
- `2026-12-09T03:22:43-04:00` **vapor** [`efc095c`](https://github.com/vaportown/vapor/commit/efc095c29d48d03fa629c9c468b2496b1aaf2cbb) — Give SQLite mimalloc in the static builds and measure their speed (#142) ([PR #142](https://github.com/vaportown/vapor/pull/142))
- `2026-12-09T03:38:40-04:00` **vapor-mac** [`ca7c2e9`](https://github.com/vaportown/vapor-mac/commit/ca7c2e90c6075e46deaab4a3a03f5a2de4bff0b7) — Measure a growth check again before calling it super-linear (#109) ([PR #109](https://github.com/vaportown/vapor-mac/pull/109))
- `2026-12-09T04:29:06-04:00` **vapor-browser** [`a5b36dc`](https://github.com/vaportown/vapor-browser/commit/a5b36dcd97d2a76b9b24ed136efaace1d6529f60) — Count watchdog ticks while the menu is open, without blocking main (#52) ([PR #52](https://github.com/vaportown/vapor-browser/pull/52))
- `2026-12-09T05:01:00-04:00` **vapor-browser** [`4d8382b`](https://github.com/vaportown/vapor-browser/commit/4d8382b5f88d5c47fb36421d4934b315d743b21d) — Time the native budget again when over and judge the fastest run (#51) ([PR #51](https://github.com/vaportown/vapor-browser/pull/51))
- `2026-12-09T05:02:05-04:00` **vapor** [`54022d3`](https://github.com/vaportown/vapor/commit/54022d3b357e1e0fb49a89a62ff4e35edac67dbc) — Add the shared merge table, one client merge function, and dormant clock bounds (#144) ([PR #144](https://github.com/vaportown/vapor/pull/144))
- `2026-12-09T05:02:12-04:00` **vaportown** [`68fb981`](https://github.com/vaportown/vaportown/commit/68fb98133cc8003b4c86ffb1970bce563af0bef8) — Generate the shared sync merge fixture from mergeEntityEnvelope (#177) ([PR #177](https://github.com/vaportown/vaportown/pull/177))
- `2026-12-09T05:28:40-04:00` **vapor-mac** [`a5a0cbd`](https://github.com/vaportown/vapor-mac/commit/a5a0cbde7bca7dd5c84c39e0b11f23088b7ce622) — Add chunked capture behind a switch that ships off (#108) ([PR #108](https://github.com/vaportown/vapor-mac/pull/108))
- `2026-12-09T05:45:42-04:00` **vapor** [`66d6c1c`](https://github.com/vaportown/vapor/commit/66d6c1cccd76a58a3ec20a80d00e8252cbc666ee) — Fix two flaky tests: plugin time budget in CPU time, mock scripts written by a child (#143) ([PR #143](https://github.com/vaportown/vapor/pull/143))
- `2026-12-09T06:39:27-04:00` **vapor** [`56e4350`](https://github.com/vaportown/vapor/commit/56e4350157642e210cd0b7689773767200bb5dd1) — Close the gaps the review of the script writer found, and stop a wall-clock test flaking (#146) ([PR #146](https://github.com/vaportown/vapor/pull/146))
- `2026-12-09T09:03:25-04:00` **vaportown** [`7e6f673`](https://github.com/vaportown/vaportown/commit/7e6f6737fbc7b59f7bd8e61e8466bcf4212a429d) — docs(buildlog): note Anneal evaluation in the formal verification layer (#178) ([PR #178](https://github.com/vaportown/vaportown/pull/178))
- `2026-12-09T09:04:08-04:00` **vapor-trail** [`7f2e841`](https://github.com/vaportown/vapor-trail/commit/7f2e84185bad9da474222800e7772ab17cd756b6) — docs(agents): point to the Vapor Anneal decision (#18) ([PR #18](https://github.com/vaportown/vapor-trail/pull/18))
- `2026-12-09T09:07:17-04:00` **vapor** [`d85cae0`](https://github.com/vaportown/vapor/commit/d85cae08ea8dd8f12c2b0cbd0e0bdf404765b5aa) — docs(agents): record Anneal evaluation and revisit conditions (#148) ([PR #148](https://github.com/vaportown/vapor/pull/148))

## 29. Carry Claude sessions across logins and isolate host platform code

**Strategy:** Copying conversations to the leased login and isolating host platform code into vapor-os removed fragile per-crate OS branches.

_Window: 2026-12-09T09:32:57-04:00 → 2026-12-09T14:19:07-04:00 · 31 commits across vapor-mac, vapor-browser, vapor, vaportown, vapor-trail_

Midday focused on session continuity across logins and isolated host platform boundaries: vapord gained automatic Claude conversation copying, earned reset redemption, ordered Rex focus calls, and the vapor-os platform crate in release 0.7.9. Vapor Browser widened its handoff footer, and Vapor for Mac built its sealed audio format and XPC speech service behind a switch.

### Key Inflection Points

- **Unified vapor-os crate** ([vapor#145](https://github.com/vaportown/vapor/pull/145)): Consolidates host platform code into one crate with a tracking ledger.
- **Claude conversation copying** ([vapor#152](https://github.com/vaportown/vapor/pull/152)): Copies active Claude conversations to the leased login on handoff.
- **Sealed audio and XPC speech service** ([vapor-mac#113](https://github.com/vaportown/vapor-mac/pull/113)): Adds sealed audio capture and an isolated XPC speech service.
- **Readable browser handoff footer** ([vapor-browser#53](https://github.com/vaportown/vapor-browser/pull/53)): Shows full handoff guidance and opens pasted sign-in links.

### Commits

- `2026-12-09T09:32:57-04:00` **vapor-mac** [`aebae52`](https://github.com/vaportown/vapor-mac/commit/aebae52feeef4298434fcdec69cb6fc1a69902f0) — Make the speech store's timed tests deterministic (#111) ([PR #111](https://github.com/vaportown/vapor-mac/pull/111))
- `2026-12-09T09:42:04-04:00` **vapor-browser** [`9ad85ff`](https://github.com/vaportown/vapor-browser/commit/9ad85ff19c1926607b49296eb99a7c26afe19941) — Show the whole handoff instruction and open pasted sign-in links in the footer (#53) ([PR #53](https://github.com/vaportown/vapor-browser/pull/53))
- `2026-12-09T09:54:57-04:00` **vapor** [`d5b4ffe`](https://github.com/vaportown/vapor/commit/d5b4ffee8e6f259651f551be3108615f981473c6) — Show a client's last output when it exits before the reader delivers it (#147) ([PR #147](https://github.com/vaportown/vapor/pull/147))
- `2026-12-09T09:56:27-04:00` **vaportown** [`d0d96f8`](https://github.com/vaportown/vaportown/commit/d0d96f83214462cf57aa9faf7cfd45e4dacedc85) — Update the Vapor Browser handoff screenshots to the new footer (#179) ([PR #179](https://github.com/vaportown/vaportown/pull/179))
- `2026-12-09T09:58:07-04:00` **vapor** [`18c8468`](https://github.com/vaportown/vapor/commit/18c846843f47d0aa4d5a4d970e3f6de414fd70dc) — Recall the merge on cancel, name long checks whole, and warn sessions that get no lines (#139) ([PR #139](https://github.com/vaportown/vapor/pull/139))
- `2026-12-09T10:01:49-04:00` **vapor-mac** [`df0216f`](https://github.com/vaportown/vapor-mac/commit/df0216f91ebd3a9fb5c112458465681db66268ab) — Add the speech service's wire, capability, peer check, and rules, switched off (#110) ([PR #110](https://github.com/vaportown/vapor-mac/pull/110))
- `2026-12-09T10:03:26-04:00` **vapor-mac** [`2563426`](https://github.com/vaportown/vapor-mac/commit/2563426f9b7e3dad63bc562ba54d481d951c5aa9) — Bring Rex forward on the session that was clicked, and let only the latest click act (#112) ([PR #112](https://github.com/vaportown/vapor-mac/pull/112))
- `2026-12-09T10:10:28-04:00` **vapor** [`cfcc93e`](https://github.com/vaportown/vapor/commit/cfcc93edb2ef310782d44488b663947fe3f5be49) — Copy a Claude conversation to the leased login when Claude asks (#152) ([PR #152](https://github.com/vaportown/vapor/pull/152))
- `2026-12-09T10:11:01-04:00` **vapor-mac** [`48d66c4`](https://github.com/vaportown/vapor-mac/commit/48d66c45072d66d287103fc9f72969df38e63764) — chore: release 0.14.3 (#114) ([PR #114](https://github.com/vaportown/vapor-mac/pull/114))
- `2026-12-09T10:15:52-04:00` **vapor** [`7fa741c`](https://github.com/vaportown/vapor/commit/7fa741cb429e820ea26b2fbaa73ae079f7fc6b3d) — Find a resumed session again after the second it was resumed in (#157) ([PR #157](https://github.com/vaportown/vapor/pull/157))
- `2026-12-09T10:26:19-04:00` **vapor** [`56d280f`](https://github.com/vaportown/vapor/commit/56d280f5eff1e8f395a212e071b6383664373f6e) — Keep a limit in mind when its redraw arrives in two reads (#150) ([PR #150](https://github.com/vaportown/vapor/pull/150))
- `2026-12-09T10:28:25-04:00` **vapor** [`c17c426`](https://github.com/vaportown/vapor/commit/c17c4265547a2cab2acabd22a7297d463bcf785e) — Show a session in Rex with one rex call, and keep overlapping requests in order (#155) ([PR #155](https://github.com/vaportown/vapor/pull/155))
- `2026-12-09T10:52:55-04:00` **vapor-mac** [`9bc0b47`](https://github.com/vaportown/vapor-mac/commit/9bc0b47fff27690efe66bb92dd24f9b80b253f45) — Speech: sealed audio format and sealer, switched off, test-only key store (#113) ([PR #113](https://github.com/vaportown/vapor-mac/pull/113))
- `2026-12-09T10:53:37-04:00` **vapor** [`43d356f`](https://github.com/vaportown/vapor/commit/43d356fe13125ca4c1fea1dc6507e1cc02671e44) — Give an event one 50 ms deadline for its origin lookup and its append (#149) ([PR #149](https://github.com/vaportown/vapor/pull/149))
- `2026-12-09T10:58:27-04:00` **vapor** [`942db75`](https://github.com/vaportown/vapor/commit/942db7552553d326a01bf99e62670292360006b0) — chore: release 0.7.9 (#160) ([PR #160](https://github.com/vaportown/vapor/pull/160))
- `2026-12-09T11:16:10-04:00` **vapor** [`871ad3e`](https://github.com/vaportown/vapor/commit/871ad3e2429f9fe260f97e150edfb583b9fca0fe) — Redeem at most one earned reset per limit window without a person asking (#154) ([PR #154](https://github.com/vaportown/vapor/pull/154))
- `2026-12-09T11:20:08-04:00` **vapor-mac** [`f69b307`](https://github.com/vaportown/vapor-mac/commit/f69b307e5b73f5c1389fa7889a41f682e77ccc0a) — Mark a person's Claim Reset with by=person (#116) ([PR #116](https://github.com/vaportown/vapor-mac/pull/116))
- `2026-12-09T11:57:47-04:00` **vapor** [`0c558df`](https://github.com/vaportown/vapor/commit/0c558df58ad5c380192dff2b277b8beb9a1160d9) — Take about 550 ms off the timed test run (#161) ([PR #161](https://github.com/vaportown/vapor/pull/161))
- `2026-12-09T12:07:57-04:00` **vapor-mac** [`fcf8185`](https://github.com/vaportown/vapor-mac/commit/fcf8185a000afd723158c4266a2f5833309e8619) — Speech service tests: cut the property's encoding and restate speech_service_test_ms (#115) ([PR #115](https://github.com/vaportown/vapor-mac/pull/115))
- `2026-12-09T12:11:43-04:00` **vapor** [`92e5516`](https://github.com/vaportown/vapor/commit/92e5516c9b3ec89e6ae074d5f05e2611fa17b82b) — Run four of the slowest PTY tests after the timed run (#162) ([PR #162](https://github.com/vaportown/vapor/pull/162))
- `2026-12-09T12:14:48-04:00` **vapor** [`8112986`](https://github.com/vaportown/vapor/commit/8112986174a0576147f1ab86388067f9729ae08b) — Register the daemon's stop signals before it serves (#164) ([PR #164](https://github.com/vaportown/vapor/pull/164))
- `2026-12-09T12:37:25-04:00` **vapor** [`7fd6d53`](https://github.com/vaportown/vapor/commit/7fd6d533180eb0e47d5799b9c57012c56e123875) — Add vapor-os, the host's one home for platform code, with a ledger for the rest (#145) ([PR #145](https://github.com/vaportown/vapor/pull/145))
- `2026-12-09T13:17:05-04:00` **vapor** [`177eb45`](https://github.com/vaportown/vapor/commit/177eb45d865ae1051d7a5877d535d3b0de36257c) — Settle an approval request when the client exits (#159) ([PR #159](https://github.com/vaportown/vapor/pull/159))
- `2026-12-09T13:27:39-04:00` **vapor-trail** [`ba5dee5`](https://github.com/vaportown/vapor-trail/commit/ba5dee51ed1e2403f75205f274dfccfd70c390b5) — Install the background indexer without host-run (#19) ([PR #19](https://github.com/vaportown/vapor-trail/pull/19))
- `2026-12-09T13:33:22-04:00` **vapor** [`1df335e`](https://github.com/vaportown/vapor/commit/1df335e44b6c7b1273cd41efc7b06db96ee3668a) — Withdraw an ended session's open approval requests in the daemon (#163) ([PR #163](https://github.com/vaportown/vapor/pull/163))
- `2026-12-09T13:42:50-04:00` **vapor-mac** [`2b01b18`](https://github.com/vaportown/vapor-mac/commit/2b01b1897449d9f15159944978cf124798671158) — Show the native session copies Vapor had Claude Code make in a session's activity (#119) ([PR #119](https://github.com/vaportown/vapor-mac/pull/119))
- `2026-12-09T13:51:17-04:00` **vapor** [`c0e7ad8`](https://github.com/vaportown/vapor/commit/c0e7ad8c58fcbcd4a791e0985ec0f2e79fd71be6) — Make the release builds part of the Required check (#137) ([PR #137](https://github.com/vaportown/vapor/pull/137))
- `2026-12-09T13:51:34-04:00` **vapor** [`aa530db`](https://github.com/vaportown/vapor/commit/aa530dba3494b66ea0e2bb7c6cdf0041e09b809c) — Record a native session copy in the event log and the session's activity (#166) ([PR #166](https://github.com/vaportown/vapor/pull/166))
- `2026-12-09T13:55:58-04:00` **vapor** [`9f74409`](https://github.com/vaportown/vapor/commit/9f74409848bf933c29988b167a5cf8ab8a750c0d) — Give an Antigravity session its first prompt through --prompt-interactive (#168) ([PR #168](https://github.com/vaportown/vapor/pull/168))
- `2026-12-09T14:17:46-04:00` **vapor-mac** [`7eea6f5`](https://github.com/vaportown/vapor-mac/commit/7eea6f55a121d1f5c03d1aca2ee4a261b357d192) — Speech service as an XPC service, switched off (#117) ([PR #117](https://github.com/vaportown/vapor-mac/pull/117))
- `2026-12-09T14:19:07-04:00` **vapor** [`624790e`](https://github.com/vaportown/vapor/commit/624790e35be0e18d8fbb4c04a607bd2d196b8a12) — Check the login Claude Code names against claude auth status too (#167) ([PR #167](https://github.com/vaportown/vapor/pull/167))

## 30. Verify passkeys, model the mission kernel, and sign updates

**Strategy:** Pairing TLA+ mission models with a zero-I/O kernel and signed self-updates anchored both autonomous execution and distribution.

_Window: 2026-12-09T14:22:09-04:00 → 2026-12-09T17:09:36-04:00 · 30 commits across vaportown, vapor-browser, vapor, vapor-mac_

Wednesday afternoon shipped end-to-end WebAuthn passkeys across vaportown and Vapor Browser 0.8.0, billing trials and annual plans, opt-out telemetry, and Vapor signed release manifests and vapor update flow. In parallel, three TLA+ specifications modeled the mission actor supervision, races, and commit protocol directly alongside the pure vapor-kernel crate, while Vapor for Mac launched its flat iOS companion and TestFlight pipeline.

### Key Inflection Points

- **Pure vapor-kernel and TLA+ specs** ([vapor#179](https://github.com/vaportown/vapor/pull/179)): Adds the zero-I/O mission actor kernel backed by TLA+ models.
- **Vapor Browser 0.8.0 passkeys** ([vapor-browser#56](https://github.com/vaportown/vapor-browser/pull/56)): Turns Vapor Browser into its own WebAuthn passkey provider.
- **Signed manifests and vapor update** ([vapor#175](https://github.com/vaportown/vapor/pull/175)): Ships signed release manifests, provenance, and background updates.
- **iOS companion and TestFlight** ([vapor-mac#118](https://github.com/vaportown/vapor-mac/pull/118)): Builds the flat iOS companion app, simulator driver, and TestFlight flow.

### Commits

- `2026-12-09T14:22:09-04:00` **vaportown** [`ed6b12e`](https://github.com/vaportown/vaportown/commit/ed6b12e00fcb2d3ca9a4116b402f23e8b6b5a601) — docs(blog): clarify verification tools, DFS explorer, and hygiene gates (#182) ([PR #182](https://github.com/vaportown/vaportown/pull/182))
- `2026-12-09T14:23:18-04:00` **vaportown** [`2d91099`](https://github.com/vaportown/vaportown/commit/2d910995eca1086c9a3f153641a566e032527669) — feat(telemetry): proxy /t/batch, update check, and daily distribution counts (#180) ([PR #180](https://github.com/vaportown/vaportown/pull/180))
- `2026-12-09T14:29:01-04:00` **vapor-browser** [`03bfb16`](https://github.com/vaportown/vapor-browser/commit/03bfb169914bdd9bcfa4d4474d08c6962d3bd2cd) — feat(telemetry): anonymous usage reporting, crash reports, and idle restart into installed updates (#55) ([PR #55](https://github.com/vaportown/vapor-browser/pull/55))
- `2026-12-09T14:29:52-04:00` **vaportown** [`7e598a4`](https://github.com/vaportown/vaportown/commit/7e598a4fd94b83589ac1d61453a3eb96069dd11e) — feat(auth): verify WebAuthn passkeys server-side (#183) ([PR #183](https://github.com/vaportown/vaportown/pull/183))
- `2026-12-09T14:42:03-04:00` **vapor** [`9f25dfd`](https://github.com/vaportown/vapor/commit/9f25dfd84d3b150693c49acbdc2bc0506ef2b24b) — Take back copies on passed-over harnesses, and resume reopened sessions and forks across switches (#169) ([PR #169](https://github.com/vaportown/vapor/pull/169))
- `2026-12-09T14:55:06-04:00` **vapor-mac** [`fa1102a`](https://github.com/vaportown/vapor-mac/commit/fa1102a8698594d45e34612a6b74cf6654ff59e8) — Menu bar: one flush prompt box, Open App footer, no panel Settings or project picker, and one way to write shortcuts (#121) ([PR #121](https://github.com/vaportown/vapor-mac/pull/121))
- `2026-12-09T14:58:03-04:00` **vapor-mac** [`6b294bf`](https://github.com/vaportown/vapor-mac/commit/6b294bfb02925388f47851b892b09728f922918e) — iOS: flat Vapor design system, simulator driver, TestFlight pipeline (#118) ([PR #118](https://github.com/vaportown/vapor-mac/pull/118))
- `2026-12-09T14:59:22-04:00` **vapor-mac** [`75938a0`](https://github.com/vaportown/vapor-mac/commit/75938a005c47f586270fc3167b82eecdadeacebd) — Release 0.14.4 (#124) ([PR #124](https://github.com/vaportown/vapor-mac/pull/124))
- `2026-12-09T15:02:07-04:00` **vapor** [`1de0f12`](https://github.com/vaportown/vapor/commit/1de0f125dec6a19ce74e26c5987564a9d2c5069f) — Release 0.7.10 (#171) ([PR #171](https://github.com/vaportown/vapor/pull/171))
- `2026-12-09T15:02:44-04:00` **vapor** [`d69567c`](https://github.com/vaportown/vapor/commit/d69567cc713d2fe8fcb24f092f195052c10f442b) — Model the mission actor in TLA+: step, supervision, Decisions, definitions, and moves (#172) ([PR #172](https://github.com/vaportown/vapor/pull/172))
- `2026-12-09T15:04:48-04:00` **vapor** [`fef7c08`](https://github.com/vaportown/vapor/commit/fef7c08a3c33d85e121ffffaf734411abda57f21) — Name a Mission pass's transcript when its client starts (#178) ([PR #178](https://github.com/vaportown/vapor/pull/178))
- `2026-12-09T15:14:18-04:00` **vaportown** [`951ac5c`](https://github.com/vaportown/vaportown/commit/951ac5cdc3238e7023196d13830d835b5d3b63bd) — fix(auth): harden passkeys and browser requests after review (#185) ([PR #185](https://github.com/vaportown/vaportown/pull/185))
- `2026-12-09T15:19:50-04:00` **vapor-mac** [`74b7606`](https://github.com/vaportown/vapor-mac/commit/74b760655c89c7f3a053bebd1a7e8a928ab3cae3) — Strip the speech service's run paths one architecture at a time (#125) ([PR #125](https://github.com/vaportown/vapor-mac/pull/125))
- `2026-12-09T15:21:34-04:00` **vapor-mac** [`b54156c`](https://github.com/vaportown/vapor-mac/commit/b54156c6735b530eb9f3c332a6cb1b56c84c2e5c) — Show a session's history Vapor left on a passed-over harness (#123) ([PR #123](https://github.com/vaportown/vapor-mac/pull/123))
- `2026-12-09T15:29:42-04:00` **vapor** [`9a9550f`](https://github.com/vaportown/vapor/commit/9a9550f5c943eac712132c6da3517c29be75b3a1) — Record kept placements, answer a fork's copy question, and close #169's open items (#181) ([PR #181](https://github.com/vaportown/vapor/pull/181))
- `2026-12-09T15:38:53-04:00` **vapor-mac** [`698988a`](https://github.com/vaportown/vapor-mac/commit/698988a789da277d33fa82f35d3a68430210d424) — Release 0.14.5 (#126) ([PR #126](https://github.com/vaportown/vapor-mac/pull/126))
- `2026-12-09T15:40:50-04:00` **vapor-browser** [`0f60ce1`](https://github.com/vaportown/vapor-browser/commit/0f60ce1ddfd9ec8fbd8516f96e36bd9e469609e2) — Make Vapor Browser its own passkey provider (#56) ([PR #56](https://github.com/vaportown/vapor-browser/pull/56))
- `2026-12-09T15:41:04-04:00` **vaportown** [`9b424bd`](https://github.com/vaportown/vaportown/commit/9b424bd0b588b1d102c7074ab3779a0afcc889fc) — feat(billing): trials, annual plan, device expiry, account deletion (#184) ([PR #184](https://github.com/vaportown/vaportown/pull/184))
- `2026-12-09T15:49:50-04:00` **vapor-browser** [`6b7ce14`](https://github.com/vaportown/vapor-browser/commit/6b7ce141e18498d31f595faec16a3546acb31bf0) — Release 0.8.0: passkeys, the readable handoff footer, and update controls (#57) ([PR #57](https://github.com/vaportown/vapor-browser/pull/57))
- `2026-12-09T15:51:18-04:00` **vapor** [`88fe646`](https://github.com/vaportown/vapor/commit/88fe646039585412f3154977aa7f07e8d3082e17) — Resolve scoped settings and their provenance in vapor-core (#180) ([PR #180](https://github.com/vaportown/vapor/pull/180))
- `2026-12-09T16:02:28-04:00` **vapor** [`dc9a4a4`](https://github.com/vaportown/vapor/commit/dc9a4a4d537b5fd6f06f2164e2729b8e4ba5dd60) — Compute a list row's state word and sentence in vapor-core (#177) ([PR #177](https://github.com/vaportown/vapor/pull/177))
- `2026-12-09T16:05:41-04:00` **vapor** [`243bd4b`](https://github.com/vaportown/vapor/commit/243bd4b11c73bb30116e414ec10cc3540b0dd112) — Model mission actor effect subjects, the decide grant, and two races in TLA+ (#183) ([PR #183](https://github.com/vaportown/vapor/pull/183))
- `2026-12-09T16:07:18-04:00` **vapor** [`0888478`](https://github.com/vaportown/vapor/commit/0888478f5a31baa726323587c17790366f79d94e) — feat(telemetry): opt-out usage telemetry with consent file, spool, and crash reports (#173) ([PR #173](https://github.com/vaportown/vapor/pull/173))
- `2026-12-09T16:07:46-04:00` **vapor-mac** [`f526c18`](https://github.com/vaportown/vapor-mac/commit/f526c188d683e8060bbddf48628f3b2f21e06922) — Speech service: the app's switch-gated door, updates wait, web views deny capture (#122) ([PR #122](https://github.com/vaportown/vapor-mac/pull/122))
- `2026-12-09T16:09:15-04:00` **vapor** [`9d6ddfa`](https://github.com/vaportown/vapor/commit/9d6ddfae36b59b29d1ec6426ed4828d074f2cc80) — feat(release): signed release manifest, provenance, and a versioned install layout (#174) ([PR #174](https://github.com/vaportown/vapor/pull/174))
- `2026-12-09T16:27:02-04:00` **vapor** [`d9f4d74`](https://github.com/vaportown/vapor/commit/d9f4d74167a4eebb0bc1ddc8cef2e2295ce0b9f6) — feat(update): vapor update, background checks, and restart into an installed release (#175) ([PR #175](https://github.com/vaportown/vapor/pull/175))
- `2026-12-09T16:27:43-04:00` **vapor** [`c6c9446`](https://github.com/vaportown/vapor/commit/c6c9446c4caf6604318b9f14c653a5fb093a204e) — Add the device group's version records, their canonical bytes, and a shared fixture (#165) ([PR #165](https://github.com/vaportown/vapor/pull/165))
- `2026-12-09T16:35:57-04:00` **vapor** [`5cea61e`](https://github.com/vaportown/vapor/commit/5cea61eb4d67555343962ae93550987a8592fdc6) — Model the mission actor's prepare and commit, and align four models with the design (#185) ([PR #185](https://github.com/vaportown/vapor/pull/185))
- `2026-12-09T16:47:21-04:00` **vapor** [`9b7fbca`](https://github.com/vaportown/vapor/commit/9b7fbcafd3b1b7c58a86223f326b18dd667cbbed) — Add vapor-kernel: the mission actor's rules without I/O (#179) ([PR #179](https://github.com/vaportown/vapor/pull/179))
- `2026-12-09T17:09:36-04:00` **vapor** [`86473c1`](https://github.com/vaportown/vapor/commit/86473c1ec00df47a3170db1e4b4d1d54cc933dfa) — Update ecdsa 0.17.0 -> 0.17.1 in Cargo.lock (#189) ([PR #189](https://github.com/vaportown/vapor/pull/189))

## 31. Launch the design vocabulary, QuickJS step engine, and XTE headers

**Strategy:** Shipping a live design vocabulary, deterministic QuickJS mission programs, and a fleet-wide license sweep unified visual craft and runtime execution.

_Window: 2026-12-09T17:24:26-04:00 → 2026-12-09T21:09:32-04:00 · 37 commits across vapor, vaportown, vapor-mac, vapor-browser, vapor-forum, vapor-diagrams, vapor-trail, vapor-music_

The evening sweep introduced vapor.town /vocab design engineering catalog and @vaportown/ui primitives, light and dark syntax color themes, and sharded ra visual-lint CI checks. Across the runtime, vapor added the deterministic vapor-program QuickJS-NG engine, mission kernel crash simulation, scoped routing settings, and Forum-woken Missions, while all eight active repositories standardized XTE Industries LLC copyright and SPDX headers.

### Key Inflection Points

- **Design Engineering Vocabulary (/vocab)** ([vaportown#188](https://github.com/vaportown/vaportown/pull/188)): Ships @vaportown/ui primitives, live specimens, and ra lint fixtures.
- **QuickJS-NG vapor-program engine** ([vapor#182](https://github.com/vaportown/vapor/pull/182)): Adds a pure deterministic step engine with explicit resource limits.
- **Mission kernel crash simulation** ([vapor#193](https://github.com/vaportown/vapor/pull/193)): Simulates crashes, faults, and adversarial peers against the kernel.
- **Fleet-wide XTE copyright sweep** ([vaportown#195](https://github.com/vaportown/vaportown/pull/195)): Standardizes keycaps and XTE Industries LLC SPDX headers across repos.

### Commits

- `2026-12-09T17:24:26-04:00` **vapor** [`1b21448`](https://github.com/vaportown/vapor/commit/1b21448d58d11c09211ca3d2e24baf69f5fc70a5) — Run five more PTY tests that wait over a second after the timed run (#190) ([PR #190](https://github.com/vaportown/vapor/pull/190))
- `2026-12-09T17:44:02-04:00` **vaportown** [`7e325d3`](https://github.com/vaportown/vaportown/commit/7e325d310c5da32652b57352117ceb4b856eb7fe) — fix(web): send referrer, UTM, browser and OS on vapor.town analytics events (#187) ([PR #187](https://github.com/vaportown/vaportown/pull/187))
- `2026-12-09T17:45:31-04:00` **vapor** [`1b05e25`](https://github.com/vaportown/vapor/commit/1b05e2502fd1f2a1bd358b71e6a55190b4599841) — Make two nondeterministic tests repeatable (#184) ([PR #184](https://github.com/vaportown/vapor/pull/184))
- `2026-12-09T17:57:16-04:00` **vapor** [`6f583b2`](https://github.com/vaportown/vapor/commit/6f583b27a3ab9ca9322ffd41c8eb1da4b5381374) — fix(update): sign in a separate job, receipt under the lock, linked-layout container tests, telemetry (#186) ([PR #186](https://github.com/vaportown/vapor/pull/186))
- `2026-12-09T18:00:10-04:00` **vaportown** [`0b79135`](https://github.com/vaportown/vaportown/commit/0b79135276f3945b03d5e9c3c4dedbe990b84cfc) — Sweep marketing site layout issues, bump ra to v0.7.0, and add CI visual-lint gate (#186) ([PR #186](https://github.com/vaportown/vaportown/pull/186))
- `2026-12-09T18:03:43-04:00` **vaportown** [`af364fa`](https://github.com/vaportown/vaportown/commit/af364fa38edf1063dc9535a82c11c5cc9729ffcb) — feat(vocab): Design Engineering Vocabulary, @vaportown/ui primitives, and ra lint fixtures (#188) ([PR #188](https://github.com/vaportown/vaportown/pull/188))
- `2026-12-09T18:19:35-04:00` **vaportown** [`b16b214`](https://github.com/vaportown/vaportown/commit/b16b21414216e86642804579043332f8f3d80b11) — fix(directory): give /vocab [.md] links 24px touch-target height for mobile ra check (#190) ([PR #190](https://github.com/vaportown/vaportown/pull/190))
- `2026-12-09T18:34:17-04:00` **vapor-mac** [`24c0781`](https://github.com/vaportown/vapor-mac/commit/24c078163a216d977932ec06120d94b1ea834697) — feat(ios): App Store-ready companion: no purchase link, Mac setup guidance, design fixes (#130) ([PR #130](https://github.com/vaportown/vapor-mac/pull/130))
- `2026-12-09T18:38:54-04:00` **vapor-mac** [`a3fa3c7`](https://github.com/vaportown/vapor-mac/commit/a3fa3c7882e9406fe0eb9b6583345c33f40aefcc) — Release 0.14.6 (#131) ([PR #131](https://github.com/vaportown/vapor-mac/pull/131))
- `2026-12-09T18:39:29-04:00` **vaportown** [`968d765`](https://github.com/vaportown/vaportown/commit/968d765f6fb19bf8f3091dc4378e857db015bdee) — feat(app-review): review-code sign-in, configured Vapor Pro, and an in-memory demo Mac (#192) ([PR #192](https://github.com/vaportown/vaportown/pull/192))
- `2026-12-09T18:54:49-04:00` **vaportown** [`37fd022`](https://github.com/vaportown/vaportown/commit/37fd022581463f1d270b37fe08c5118826808717) — feat(web): add syntax-highlighting color themes and light/dark appearance switcher (#191) ([PR #191](https://github.com/vaportown/vaportown/pull/191))
- `2026-12-09T18:56:38-04:00` **vaportown** [`e3c812d`](https://github.com/vaportown/vaportown/commit/e3c812d3b6db2ed54d87909d2d37b64f0ea64b63) — Store the readable fields of session records blank (#189) ([PR #189](https://github.com/vaportown/vaportown/pull/189))
- `2026-12-09T18:56:47-04:00` **vapor-browser** [`5809c4e`](https://github.com/vaportown/vapor-browser/commit/5809c4ee41dd91a7f98a1678124cf7dce9b0976e) — Install Antigravity rules where Antigravity loads them, and honor harness config dirs (#54) ([PR #54](https://github.com/vaportown/vapor-browser/pull/54))
- `2026-12-09T19:01:47-04:00` **vapor-mac** [`84bd80a`](https://github.com/vaportown/vapor-mac/commit/84bd80a686b9162d9cb7aa572197b930c70b2b20) — feat(updates): daemon /v2/meta gating, vapor update, gentle Sparkle reminders, server prices (#128) ([PR #128](https://github.com/vaportown/vapor-mac/pull/128))
- `2026-12-09T19:12:49-04:00` **vaportown** [`1eb9672`](https://github.com/vaportown/vaportown/commit/1eb96722893f0b869d251dc358df44adc4b7678e) — polish(vocab): redesign /vocab visual craft, card schematics, and live specimens (#193) ([PR #193](https://github.com/vaportown/vaportown/pull/193))
- `2026-12-09T19:30:43-04:00` **vapor-mac** [`b491d6f`](https://github.com/vaportown/vapor-mac/commit/b491d6f57a39989698b11ae9c44b5335f1252334) — feat(telemetry): opt-out usage and crash reports for Vapor.app and iOS (#129) ([PR #129](https://github.com/vaportown/vapor-mac/pull/129))
- `2026-12-09T19:35:17-04:00` **vapor** [`8c8ced2`](https://github.com/vaportown/vapor/commit/8c8ced23d282a458a9aea9a7713ad63dc1a70327) — Wake Missions from Forum answers in the event log, behind a switch (#176) ([PR #176](https://github.com/vaportown/vapor/pull/176))
- `2026-12-09T19:45:54-04:00` **vaportown** [`4db3328`](https://github.com/vaportown/vaportown/commit/4db3328c56af91928f701fdc1a822e8be8c8b119) — polish(seascape): fix sky blocks, noon lighting, J2000 stars/Milky Way, HUD UX, and refractive water glass (#194) ([PR #194](https://github.com/vaportown/vaportown/pull/194))
- `2026-12-09T19:51:43-04:00` **vapor** [`676054f`](https://github.com/vaportown/vapor/commit/676054fda9d0655f4dd544b5bc5ec963b098a01a) — Model one running host for a kept mission: the lease and the claim chain (#188) ([PR #188](https://github.com/vaportown/vapor/pull/188))
- `2026-12-09T20:01:05-04:00` **vapor** [`6299d55`](https://github.com/vaportown/vapor/commit/6299d55ec84a1f361236b9aae9b6a86e0f362cf0) — feat(sessions): give every session the primer and add vapor guide (#153) ([PR #153](https://github.com/vaportown/vapor/pull/153))
- `2026-12-09T20:02:55-04:00` **vapor-forum** [`0c8d95b`](https://github.com/vaportown/vapor-forum/commit/0c8d95bfe8cdb8e6e4d530eb5f7271453586fb22) — chore: update copyright and SPDX headers to XTE Industries LLC (#13) ([PR #13](https://github.com/vaportown/vapor-forum/pull/13))
- `2026-12-09T20:03:06-04:00` **vapor-diagrams** [`1bda5c3`](https://github.com/vaportown/vapor-diagrams/commit/1bda5c3f98f2f18541110fb1f7d60e73118b1ea8) — chore: update copyright and SPDX headers to XTE Industries LLC (#16) ([PR #16](https://github.com/vaportown/vapor-diagrams/pull/16))
- `2026-12-09T20:03:38-04:00` **vaportown** [`5967f9e`](https://github.com/vaportown/vaportown/commit/5967f9eaf9dd9317f2198173e2342bf442bc8491) — feat(web,ui): standardize keyboard shortcut keycaps and XTE Industries LLC copyright (#195) ([PR #195](https://github.com/vaportown/vaportown/pull/195))
- `2026-12-09T20:03:43-04:00` **vapor-trail** [`751cdfd`](https://github.com/vaportown/vapor-trail/commit/751cdfd97aeaed102d2332476bab5631736be4e8) — chore: update copyright and SPDX headers to XTE Industries LLC (#20) ([PR #20](https://github.com/vaportown/vapor-trail/pull/20))
- `2026-12-09T20:04:03-04:00` **vaportown** [`04bc293`](https://github.com/vaportown/vaportown/commit/04bc2937b5dc753e20a69e1a69cbc11aea65e2db) — perf(ci): shard ra visual lint and navigation journeys, cache Playwright, scope formal push checks, and fix Sunday gale shelter flake (#196) ([PR #196](https://github.com/vaportown/vaportown/pull/196))
- `2026-12-09T20:11:36-04:00` **vapor-music** [`018b7d1`](https://github.com/vaportown/vapor-music/commit/018b7d18c5682f39664b9684568d702f5afa779f) — chore: update copyright and SPDX headers to XTE Industries LLC (#25) ([PR #25](https://github.com/vaportown/vapor-music/pull/25))
- `2026-12-09T20:16:38-04:00` **vapor-browser** [`d350aaa`](https://github.com/vaportown/vapor-browser/commit/d350aaa8782c3f846af1e3d735f1b7da3ff88832) — chore: update copyright, Info.plist, and SPDX headers to XTE Industries LLC (#58) ([PR #58](https://github.com/vaportown/vapor-browser/pull/58))
- `2026-12-09T20:19:36-04:00` **vapor** [`d975b48`](https://github.com/vaportown/vapor/commit/d975b48b4545d62193a8f9794742c970d435631f) — chore: update copyright and SPDX headers to XTE Industries LLC (#194) ([PR #194](https://github.com/vaportown/vapor/pull/194))
- `2026-12-09T20:25:45-04:00` **vapor** [`3671e69`](https://github.com/vaportown/vapor/commit/3671e69367a96dc3cee806ff8a9ed97dc61a1a4e) — Send session records without prompt, folder, or titles, and keep a host's own (#191) ([PR #191](https://github.com/vaportown/vapor/pull/191))
- `2026-12-09T20:30:58-04:00` **vaportown** [`9264d0f`](https://github.com/vaportown/vaportown/commit/9264d0fe87870dad69937828361707c1347a55a3) — fix(seascape): render drizzle/rain behind desk with ocean impacts, speed up GPU frame time, and compute astronomical Golden/Dawn presets (#197) ([PR #197](https://github.com/vaportown/vaportown/pull/197))
- `2026-12-09T20:33:04-04:00` **vapor-mac** [`a6da537`](https://github.com/vaportown/vapor-mac/commit/a6da537c91563cfeb9dd94b78bcf5ad91315889f) — feat(ios): use the Mac window layout on iPad and wide windows (#133) ([PR #133](https://github.com/vaportown/vapor-mac/pull/133))
- `2026-12-09T20:45:30-04:00` **vapor** [`df6a310`](https://github.com/vaportown/vapor/commit/df6a310f6e4946097060ed14e9653d6798b6036d) — Add vapor-program: a pure step engine on QuickJS-NG with deterministic limits (#182) ([PR #182](https://github.com/vaportown/vapor/pull/182))
- `2026-12-09T20:46:41-04:00` **vapor-mac** [`337003a`](https://github.com/vaportown/vapor-mac/commit/337003a8dc9e788d86394f75b30bf2df9cc39fa8) — chore: update copyright, Info.plist, and SPDX headers to XTE Industries LLC (#132) ([PR #132](https://github.com/vaportown/vapor-mac/pull/132))
- `2026-12-09T20:50:54-04:00` **vapor** [`576a063`](https://github.com/vaportown/vapor/commit/576a063c80f2e49e2e56fe01c88ddcc999de0bce) — Read placement and model order from scoped settings behind routing.scoped (#187) ([PR #187](https://github.com/vaportown/vapor/pull/187))
- `2026-12-09T21:01:15-04:00` **vaportown** [`4d70030`](https://github.com/vaportown/vaportown/commit/4d70030efa7933ce016e5fba766e0cf2049ec16a) — feat(seascape): add astronomical Blue Hour preset and Chappuis twilight dome (#198) ([PR #198](https://github.com/vaportown/vaportown/pull/198))
- `2026-12-09T21:03:44-04:00` **vapor** [`c3ec71e`](https://github.com/vaportown/vapor/commit/c3ec71e08a58d664ad6d355f6d38be5001e950ec) — Simulate the mission actor kernel with crashes, faults, and liars (#193) ([PR #193](https://github.com/vaportown/vapor/pull/193))
- `2026-12-09T21:09:32-04:00` **vaportown** [`abaf188`](https://github.com/vaportown/vaportown/commit/abaf1881fde63f3e5aab86af1618c5f14d8a82ad) — feat(web): privacy page, telemetry and update docs, and site analytics through the proxy (#181) ([PR #181](https://github.com/vaportown/vaportown/pull/181))

## 32. Roll out post-quantum agility and extract the seascape engine

**Strategy:** Adding hybrid ML-KEM TLS and ML-DSA-65 signing agility prepared device links and release verification for post-quantum transitions.

_Window: 2026-12-09T21:23:04-04:00 → 2026-12-09T23:54:34-04:00 · 26 commits across vaportown, vapor-mac, vapor-browser, vapor_

Late Wednesday delivered pure-Rust X25519MLKEM768 TLS, X-Wing device boxes, and ML-DSA-65 registry agility across vapor, vaportown, and Vapor Browser alongside TLS 1.3 enforcement in Vapor for Mac. On the web, the open-ocean WebGPU renderer became the standalone @vaportown/seascape package powering looping og:video banners and interactive ocean and music tutorials, while vapord automated Claude Code sign-in renewal through Vapor Browser.

### Key Inflection Points

- **Pure-Rust hybrid PQC TLS and signing** ([vapor#199](https://github.com/vaportown/vapor/pull/199)): Adds X25519MLKEM768 TLS, X-Wing boxes, and ML-DSA-65 agility.
- **Standalone @vaportown/seascape** ([vaportown#202](https://github.com/vaportown/vaportown/pull/202)): Extracts the WebGPU ocean engine and powers og:video and ocean labs.
- **Automatic Claude sign-in renewal** ([vapor#156](https://github.com/vaportown/vapor/pull/156)): Renews expiring Claude Code logins through Vapor Browser.
- **Shared palettes on Mac and iOS** ([vapor-mac#134](https://github.com/vaportown/vapor-mac/pull/134)): Brings vapor.town palettes and appearance modes to native apps.

### Commits

- `2026-12-09T21:23:04-04:00` **vaportown** [`5be7d27`](https://github.com/vaportown/vaportown/commit/5be7d27e2d579bbd4a611a2234258632bdfacd47) — feat(seascape): add sea calmness/turbulence presets and 3D storm waves (#200) ([PR #200](https://github.com/vaportown/vaportown/pull/200))
- `2026-12-09T21:38:23-04:00` **vaportown** [`105ba17`](https://github.com/vaportown/vaportown/commit/105ba171bcf497efc5f627b0f4909718b7cd63e3) — refactor(types): normalize interface and union member ordering (#201) ([PR #201](https://github.com/vaportown/vaportown/pull/201))
- `2026-12-09T21:43:48-04:00` **vapor-mac** [`a1a3931`](https://github.com/vaportown/vapor-mac/commit/a1a39314cced6d02d1237edfc638098465bc97b0) — feat(appearance): vapor.town palettes and light/dark mode in the Mac and iOS apps (#134) ([PR #134](https://github.com/vaportown/vapor-mac/pull/134))
- `2026-12-09T21:44:01-04:00` **vaportown** [`a9ce9c7`](https://github.com/vaportown/vaportown/commit/a9ce9c71f1431e637ab62f0423baa0e5aabb529a) — Store session facets by an allow-list (#199) ([PR #199](https://github.com/vaportown/vaportown/pull/199))
- `2026-12-09T21:46:36-04:00` **vapor-mac** [`ee90f31`](https://github.com/vaportown/vapor-mac/commit/ee90f31178904dc9829496716c1faa971cc062d5) — refactor: normalize Swift enum case ordering (#135) ([PR #135](https://github.com/vaportown/vapor-mac/pull/135))
- `2026-12-09T21:49:10-04:00` **vaportown** [`59ec08b`](https://github.com/vaportown/vaportown/commit/59ec08b083b586ca93c0e90ae0c8d764680dae7f) — feat(seascape): extract decoupled @vaportown/seascape open-ocean package (#202) ([PR #202](https://github.com/vaportown/vaportown/pull/202))
- `2026-12-09T21:56:06-04:00` **vapor-browser** [`6a42433`](https://github.com/vaportown/vapor-browser/commit/6a42433f099725824346d43024001ac8d1a44d3d) — refactor: normalize Swift enum case ordering (#59) ([PR #59](https://github.com/vaportown/vapor-browser/pull/59))
- `2026-12-09T22:01:29-04:00` **vapor** [`08be6fc`](https://github.com/vaportown/vapor/commit/08be6fc525965b877c58a98d0b9cd4a9e04038db) — Model the carry of a kept mission across a forced move (#195) ([PR #195](https://github.com/vaportown/vapor/pull/195))
- `2026-12-09T22:05:54-04:00` **vapor** [`cb52dbe`](https://github.com/vaportown/vapor/commit/cb52dbed8ae82dc8fb01a4e19a31fb3768c822e3) — refactor: normalize internal struct and enum member ordering (#198) ([PR #198](https://github.com/vaportown/vapor/pull/198))
- `2026-12-09T22:10:08-04:00` **vaportown** [`2c2c682`](https://github.com/vaportown/vaportown/commit/2c2c6820cc017b29658340d16dfb5c473793d946) — feat(pqc): add ML-DSA-65 registry agility, HSTS, CBOM docs, PQC blog post, and wire-budget calculator (#204) ([PR #204](https://github.com/vaportown/vaportown/pull/204))
- `2026-12-09T22:27:48-04:00` **vapor-browser** [`1d93fb0`](https://github.com/vaportown/vapor-browser/commit/1d93fb07d2bd945ac5f2e315d7eb8616ddac1093) — feat(passkeys): persist explicit COSE algorithm identifier for post-quantum agility (#60) ([PR #60](https://github.com/vaportown/vapor-browser/pull/60))
- `2026-12-09T22:29:12-04:00` **vapor** [`c15cdfc`](https://github.com/vaportown/vapor/commit/c15cdfcbb1f453d9485ed1ef4328a8616a1c219b) — Renew expiring Claude Code sign-ins automatically through Vapor Browser (#156) ([PR #156](https://github.com/vaportown/vapor/pull/156))
- `2026-12-09T22:31:04-04:00` **vapor** [`99ed4be`](https://github.com/vaportown/vapor/commit/99ed4bee17fd950205dd05a52f176836604f9dda) — fix(vapord): point a refused session resume at resuming the conversation by id (#200) ([PR #200](https://github.com/vaportown/vapor/pull/200))
- `2026-12-09T22:32:35-04:00` **vaportown** [`d383fd8`](https://github.com/vaportown/vaportown/commit/d383fd8df1a0566b13bd495a7f2d86bbb32f22a9) — fix(deploy): forward annual price and PostHog deletion settings to the Worker (#206) ([PR #206](https://github.com/vaportown/vaportown/pull/206))
- `2026-12-09T22:40:58-04:00` **vaportown** [`a6f7f9d`](https://github.com/vaportown/vaportown/commit/a6f7f9d76c8efdcdc0128ddf6b883604f348dc1f) — feat(og,blog): looping seascape og:video banners + interactive ocean simulation SEO tutorial (#205) ([PR #205](https://github.com/vaportown/vaportown/pull/205))
- `2026-12-09T22:41:21-04:00` **vapor** [`6bd08c8`](https://github.com/vaportown/vapor/commit/6bd08c856b06de7a8d52638c5a187381e4565061) — feat(update): add the first release signing key to the key ring (#201) ([PR #201](https://github.com/vaportown/vapor/pull/201))
- `2026-12-09T22:42:20-04:00` **vapor** [`50c1dac`](https://github.com/vaportown/vapor/commit/50c1dacb3231d54d6991ddaeed8ee9c75a847a6f) — fix(swap): make an attached replacement redraw its whole screen (#202) ([PR #202](https://github.com/vaportown/vapor/pull/202))
- `2026-12-09T22:44:41-04:00` **vaportown** [`919bd8d`](https://github.com/vaportown/vaportown/commit/919bd8d87441125c0032b0a4d02fab656bdf64fd) — fix(web): use section-title, section-lead, and tool card classes on PQC calculator (#207) ([PR #207](https://github.com/vaportown/vaportown/pull/207))
- `2026-12-09T22:49:48-04:00` **vapor-mac** [`1c7e97c`](https://github.com/vaportown/vapor-mac/commit/1c7e97cee5823e226531437ffda29c8826ae047d) — fix(billing): Stripe-priced upgrade copy and App Review sign-in notes (#137) ([PR #137](https://github.com/vaportown/vapor-mac/pull/137))
- `2026-12-09T22:51:28-04:00` **vaportown** [`9570e1b`](https://github.com/vaportown/vaportown/commit/9570e1b6db4599ad3db7820b8ff6ad98a2338e21) — feat(blog): add interactive electronic music synthesis SEO tutorial powered by vapor-music (#203) ([PR #203](https://github.com/vaportown/vaportown/pull/203))
- `2026-12-09T22:52:41-04:00` **vapor-mac** [`b6206ec`](https://github.com/vaportown/vapor-mac/commit/b6206ecce5f66c1cfa091f1fc0b0fc6bfad40fd3) — feat(tls): enforce TLS 1.3 minimum for remote Cloud Relay and plugin registry sessions (#136) ([PR #136](https://github.com/vaportown/vapor-mac/pull/136))
- `2026-12-09T22:59:53-04:00` **vapor** [`4d7543a`](https://github.com/vaportown/vapor/commit/4d7543afa803c654d48e0bc4d400f21467e31a73) — feat(pqc): add pure-Rust X25519MLKEM768 TLS, X-Wing device boxes, and ML-DSA-65 signing agility (#199) ([PR #199](https://github.com/vaportown/vapor/pull/199))
- `2026-12-09T23:02:04-04:00` **vapor** [`6b093a8`](https://github.com/vaportown/vapor/commit/6b093a8e4b1d726a74eac324abe2fa9b11450987) — Carry a moved child's waiting entries to its new mission (#197) ([PR #197](https://github.com/vaportown/vapor/pull/197))
- `2026-12-09T23:28:56-04:00` **vapor** [`f225f3b`](https://github.com/vaportown/vapor/commit/f225f3b82f025ddc8e75e0edfc05e9bf4e5c5423) — Send session facets as session rows (#196) ([PR #196](https://github.com/vaportown/vapor/pull/196))
- `2026-12-09T23:53:22-04:00` **vapor** [`fa93ad2`](https://github.com/vaportown/vapor/commit/fa93ad2cee63634691062f4dbc4330314c9204d0) — Move wall-clock-bound tests after the timed run and name the slow binaries (#204) ([PR #204](https://github.com/vaportown/vapor/pull/204))
- `2026-12-09T23:54:34-04:00` **vapor-mac** [`c2a44ad`](https://github.com/vaportown/vapor-mac/commit/c2a44ad068c647349ebc7d988272ebb4b736f005) — Speech service: push-to-talk through the service behind the switch (#127) ([PR #127](https://github.com/vaportown/vapor-mac/pull/127))

## 33. Formalize sync models, kernel catalogues, and stable session avatars

**Strategy:** Formal TLA+ sync models, generated kernel fixtures, and pinned December specs aligned Rust, Swift, and TypeScript around one wire contract.

_Window: 2026-12-10T00:02:45-04:00 → 2026-12-10T09:58:24-04:00 · 32 commits across vapor, vaportown, vapor-mac_

From midnight through Thursday morning, vapor added formal models for sync merge, clocks, removal, and group chains alongside vocabulary 1 kernel catalogues, QuickJS operand metering, and strict prompt-character validation. Vapor, vaportown, and Vapor for Mac pinned the December session sync specification, shipped stable procedural avatars, and carried subagent files across Claude conversation moves in releases 0.7.11 and 0.14.8.

### Key Inflection Points

- **Formal sync and group-chain models** ([vapor#119](https://github.com/vaportown/vapor/pull/119)): Models merge convergence, clocks, removal, and device group chains.
- **Kernel vocabulary 1 catalogue** ([vapor#215](https://github.com/vaportown/vapor/pull/215)): Generates canonical issuer columns and cross-language fixtures.
- **Cross-repo December spec pin** ([vapor#223](https://github.com/vaportown/vapor/pull/223)): Pins shared session sync statements across vapor, web, and Mac.
- **Stable avatars and Vapor 0.7.11** ([vapor#228](https://github.com/vaportown/vapor/pull/228)): Ships deterministic procedural avatars across CLI and Mac 0.14.8.

### Commits

- `2026-12-10T00:02:45-04:00` **vapor** [`b0a3600`](https://github.com/vaportown/vapor/commit/b0a36004bdb4e8c928372aaae36e0662426907a6) — Model a displaced holder's late batch after a forced move (#203) ([PR #203](https://github.com/vaportown/vapor/pull/203))
- `2026-12-10T00:23:27-04:00` **vaportown** [`5251df4`](https://github.com/vaportown/vaportown/commit/5251df41a92a8acb16fd350dd9e081fff380ac08) — Store landing and session art facets by typed fields (#209) ([PR #209](https://github.com/vaportown/vaportown/pull/209))
- `2026-12-10T00:41:58-04:00` **vapor** [`7913db6`](https://github.com/vaportown/vapor/commit/7913db6e3e116d8953ab00b577db731f1f35f612) — fix(telemetry): forget a rejected device's user, rotate on sign-out under overrides, full panic fingerprint (#192) ([PR #192](https://github.com/vaportown/vapor/pull/192))
- `2026-12-10T00:56:51-04:00` **vapor** [`21ef3a3`](https://github.com/vaportown/vapor/commit/21ef3a3264e2f5090eeacf3201c138cce4160911) — Charge program built-ins for their operands' length (js2) (#207) ([PR #207](https://github.com/vaportown/vapor/pull/207))
- `2026-12-10T01:08:59-04:00` **vapor** [`f90c70d`](https://github.com/vaportown/vapor/commit/f90c70d730cccb086a9198219317e6c56ce794f0) — fix(vapord): check each landing line when it is claimed, not when it is queued (#210) ([PR #210](https://github.com/vaportown/vapor/pull/210))
- `2026-12-10T01:36:12-04:00` **vapor** [`2f36910`](https://github.com/vaportown/vapor/commit/2f3691080443dd6e70ae972de8097348e878e12b) — Refuse control and layout characters in typed prompts (#212) ([PR #212](https://github.com/vaportown/vapor/pull/212))
- `2026-12-10T02:00:22-04:00` **vapor** [`1d07fe4`](https://github.com/vaportown/vapor/commit/1d07fe4069dec1e6e75462ec0dfea4cfa0bb69be) — Send session facets blank by an allow-list (#211) ([PR #211](https://github.com/vaportown/vapor/pull/211))
- `2026-12-10T02:58:48-04:00` **vapor** [`8899689`](https://github.com/vaportown/vapor/commit/8899689a6e53ec66d2d7cedfe410bdbd13dd174e) — Kernel: vocabulary 1 catalogue, issuer columns, and generated fixtures (#215) ([PR #215](https://github.com/vaportown/vapor/pull/215))
- `2026-12-10T03:45:44-04:00` **vapor** [`3bd1538`](https://github.com/vaportown/vapor/commit/3bd153809afe1ccee6db77708efdb01775c7318d) — Add models of the sync merge, clocks, removal, and the group chain (#119) ([PR #119](https://github.com/vaportown/vapor/pull/119))
- `2026-12-10T04:03:49-04:00` **vapor** [`84ccace`](https://github.com/vaportown/vapor/commit/84ccacea5329201bdf6c88b85a1397f782318d8a) — Kernel: a root rule commands only the root mission (#217) ([PR #217](https://github.com/vaportown/vapor/pull/217))
- `2026-12-10T04:44:46-04:00` **vapor** [`c73b9a5`](https://github.com/vaportown/vapor/commit/c73b9a5029349a47dd952ef3109ec0a948a5883c) — Close the gaps in the ignored-test check and the after-timed wiring (#213) ([PR #213](https://github.com/vaportown/vapor/pull/213))
- `2026-12-10T04:55:17-04:00` **vapor-mac** [`d298603`](https://github.com/vaportown/vapor-mac/commit/d29860377031bd518a728fc80a6ba53c78caca4e) — Speech capture: the additions a capture-on release needs (switch stays off) (#138) ([PR #138](https://github.com/vaportown/vapor-mac/pull/138))
- `2026-12-10T08:18:36-04:00` **vaportown** [`4653f5e`](https://github.com/vaportown/vaportown/commit/4653f5eeed25e431b882f049f23732ba60a27e2f) — fix(web): repair OceanTutorialLabs theme tokens, CodeBlock syntax highlighting, and table spacing (#208) ([PR #208](https://github.com/vaportown/vaportown/pull/208))
- `2026-12-10T08:25:48-04:00` **vapor** [`1fda939`](https://github.com/vaportown/vapor/commit/1fda9394ed7aaaef1f929ccea9c4b7a4ace48a94) — Check that a stopped device takes only a re-founding, and keep traces A and B (#219) ([PR #219](https://github.com/vaportown/vapor/pull/219))
- `2026-12-10T08:36:56-04:00` **vaportown** [`8978ec4`](https://github.com/vaportown/vaportown/commit/8978ec4693fd91d11fab5b6ec9b5ccf004460f4e) — Pin the session sync specification and cite the relay fixture (#211) ([PR #211](https://github.com/vaportown/vaportown/pull/211))
- `2026-12-10T08:37:22-04:00` **vapor-mac** [`4b31989`](https://github.com/vaportown/vapor-mac/commit/4b31989ec3ff3c7fc14d993cfad85c9fd95bdbc6) — Wait for dispatch fixture refreshes and reuse capture test inputs (#139) ([PR #139](https://github.com/vaportown/vapor-mac/pull/139))
- `2026-12-10T08:42:40-04:00` **vapor-mac** [`1c2c4df`](https://github.com/vaportown/vapor-mac/commit/1c2c4df2d88c3a057c5a1f092a1bbe22d36f10d4) — Release Vapor for Mac 0.14.7 (#141) ([PR #141](https://github.com/vaportown/vapor-mac/pull/141))
- `2026-12-10T08:43:48-04:00` **vaportown** [`fea20f0`](https://github.com/vaportown/vaportown/commit/fea20f033dde563206e97a7da0cf3a76d5f228b8) — docs(privacy): remove the manual CLI logout instruction (#212) ([PR #212](https://github.com/vaportown/vaportown/pull/212))
- `2026-12-10T08:45:45-04:00` **vapor-mac** [`d8c29c4`](https://github.com/vaportown/vapor-mac/commit/d8c29c4879ceff5a092d4569d54b411fd8873b76) — Pin the session sync specification for Mac record decoding (#140) ([PR #140](https://github.com/vaportown/vapor-mac/pull/140))
- `2026-12-10T08:47:14-04:00` **vaportown** [`a39327a`](https://github.com/vaportown/vaportown/commit/a39327ab30bcfdf88e67c7f85988e0ea698b0fcf) — fix(worker): serve HTTP 206 byte-range responses for /og/*.mp4 (Apple iMessage og:video) (#210) ([PR #210](https://github.com/vaportown/vaportown/pull/210))
- `2026-12-10T08:48:02-04:00` **vapor** [`680da19`](https://github.com/vaportown/vapor/commit/680da1927201de5e24a5cc7a64635a2d64311c12) — Try a failed trigger admission again instead of leaving its firings waiting (#214) ([PR #214](https://github.com/vaportown/vapor/pull/214))
- `2026-12-10T08:48:41-04:00` **vapor** [`5254495`](https://github.com/vaportown/vapor/commit/52544951de81e799dd25b42c5d9a32c96a1cbe62) — Assert how uncounted work grows, not one wall-clock sample (#216) ([PR #216](https://github.com/vaportown/vapor/pull/216))
- `2026-12-10T08:48:52-04:00` **vapor** [`83ecf56`](https://github.com/vaportown/vapor/commit/83ecf569b09221399c38890e31335826567c1741) — Standardize how agents push and land pull requests (#222) ([PR #222](https://github.com/vaportown/vapor/pull/222))
- `2026-12-10T08:50:48-04:00` **vapor** [`9be475d`](https://github.com/vaportown/vapor/commit/9be475d2b395cecb69b9c42d67040c5f01cd9347) — spec: pin the shared December statements and cite existing behavior (#223) ([PR #223](https://github.com/vaportown/vapor/pull/223))
- `2026-12-10T09:03:01-04:00` **vapor** [`85d9b38`](https://github.com/vaportown/vapor/commit/85d9b380c13c9bebde065a58704f487e5911acec) — Require stage-specific decision coverage in the kernel crash simulation (#224) ([PR #224](https://github.com/vaportown/vapor/pull/224))
- `2026-12-10T09:14:57-04:00` **vapor-mac** [`299d085`](https://github.com/vaportown/vapor-mac/commit/299d0856829dbf06315ad15722fee75faf9110ca) — Show stable block avatars for sessions and Missions (#142) ([PR #142](https://github.com/vaportown/vapor-mac/pull/142))
- `2026-12-10T09:19:33-04:00` **vapor** [`8811e55`](https://github.com/vaportown/vapor/commit/8811e555dcb54de119a440ca4cf6270bec2d9b8d) — fix(vapor): carry subagent and tool-result files when a Claude conversation moves (#205) ([PR #205](https://github.com/vaportown/vapor/pull/205))
- `2026-12-10T09:22:32-04:00` **vapor-mac** [`23a84b1`](https://github.com/vaportown/vapor-mac/commit/23a84b1ebebc821093c89348f651682cc1bec7ae) — Release Vapor for Mac 0.14.8 (#143) ([PR #143](https://github.com/vaportown/vapor-mac/pull/143))
- `2026-12-10T09:25:17-04:00` **vapor** [`3c3de7a`](https://github.com/vaportown/vapor/commit/3c3de7aa4fe47a4bc0b42a448f426338eeb52000) — Use stable procedural avatars for sessions and missions (#225) ([PR #225](https://github.com/vaportown/vapor/pull/225))
- `2026-12-10T09:29:24-04:00` **vapor** [`89fb1a4`](https://github.com/vaportown/vapor/commit/89fb1a42985d6e87fa24f84430506e4439e29541) — Free headroom in the timed workspace run (#220) ([PR #220](https://github.com/vaportown/vapor/pull/220))
- `2026-12-10T09:42:41-04:00` **vapor-mac** [`a755fda`](https://github.com/vaportown/vapor-mac/commit/a755fda282e384e2a737f0a9c05b759830dda82a) — Keep a recording locked throughout recovery inspection and cleanup (#144) ([PR #144](https://github.com/vaportown/vapor-mac/pull/144))
- `2026-12-10T09:58:24-04:00` **vapor** [`84504a6`](https://github.com/vaportown/vapor/commit/84504a66de74de6ae89c98d23042a0c47ef70637) — Release Vapor 0.7.11 (#228) ([PR #228](https://github.com/vaportown/vapor/pull/228))

## 34. Journal local missions, pin speech weights, and guard private connections

**Strategy:** Journaling mission commands, redacting registered connection values, and shipping pinned local speech models made autonomous runs auditable and private.

_Window: 2026-12-10T10:03:04-04:00 → 2026-12-10T14:18:40-04:00 · 40 commits across vapor, vapor-mac, vaportown, vapor-trail_

Thursday midday wired up the host-local mission journal, shadow mission tracking, unpublished Rust and TypeScript mission vocabularies, private imported file stores, and connection-value redaction across vapor and Trail. Vapor for Mac added side-by-side host Missions, pinned Parakeet, voice-activity, and English keyword weights with FLEURS benchmarks, and shipped 0.14.9 on top of Vapor 0.7.12.

### Key Inflection Points

- **Local mission command journal** ([vapor#236](https://github.com/vaportown/vapor/pull/236)): Journals mission commands and recovers effects behind a feature switch.
- **Private connection store and redaction** ([vapor#218](https://github.com/vaportown/vapor/pull/218)): Stores connection secrets locally and redacts values in local batches.
- **Pinned speech weights and FLEURS tests** ([vapor-mac#153](https://github.com/vaportown/vapor-mac/pull/153)): Publishes pinned Parakeet, VAD, and keyword models with benchmarks.
- **Checked Trail source writes** ([vapor-trail#21](https://github.com/vaportown/vapor-trail/pull/21)): Verifies Trail source writes and daemon text checks before advancing.

### Commits

- `2026-12-10T10:03:04-04:00` **vapor** [`40bf156`](https://github.com/vaportown/vapor/commit/40bf15659450501eaedadfba7fb19032354b60a0) — Let remote views climb from a TCP relay back to UDP (#226) ([PR #226](https://github.com/vaportown/vapor/pull/226))
- `2026-12-10T10:12:11-04:00` **vapor-mac** [`24a7f70`](https://github.com/vaportown/vapor-mac/commit/24a7f70dbee1525f0061cb84a4b0fcb6e2ac88ac) — Track recordings that are still closing during recovery (#145) ([PR #145](https://github.com/vaportown/vapor-mac/pull/145))
- `2026-12-10T10:18:02-04:00` **vapor** [`c5cc6a1`](https://github.com/vaportown/vapor/commit/c5cc6a1e5e3830fdebb1e9f5fda6760027bd843c) — Redact API keys even when their suffix names a secret field (#232) ([PR #232](https://github.com/vaportown/vapor/pull/232))
- `2026-12-10T10:24:53-04:00` **vapor-mac** [`7838c91`](https://github.com/vaportown/vapor-mac/commit/7838c915dbc2cae2ad9cd4975078154c76ea9879) — Check every bundled helper for the speech session Keychain group (#146) ([PR #146](https://github.com/vaportown/vapor-mac/pull/146))
- `2026-12-10T10:27:28-04:00` **vapor** [`915f8f0`](https://github.com/vaportown/vapor/commit/915f8f0f8399383594a7034bc101cd1cd07777cd) — Pin and cite the trigger admission recovery specification (#230) ([PR #230](https://github.com/vaportown/vapor/pull/230))
- `2026-12-10T10:33:14-04:00` **vapor** [`176abb9`](https://github.com/vaportown/vapor/commit/176abb96e46317f2b8860cf66e57732e39e73a09) — Optimize the View peers test build within its timing budget (#234) ([PR #234](https://github.com/vaportown/vapor/pull/234))
- `2026-12-10T10:37:04-04:00` **vapor** [`99d53e7`](https://github.com/vaportown/vapor/commit/99d53e7ee1cf10b320f01785e7c9bc072e4581c2) — Generate an unpublished Rust vocabulary from the kernel and event fixtures (#229) ([PR #229](https://github.com/vaportown/vapor/pull/229))
- `2026-12-10T10:40:10-04:00` **vapor** [`00fc7d6`](https://github.com/vaportown/vapor/commit/00fc7d680d5e4aeb21cc3f6733652d44c67970c7) — Store connections behind a switch, off by default (#218) ([PR #218](https://github.com/vaportown/vapor/pull/218))
- `2026-12-10T11:06:25-04:00` **vapor-mac** [`0aefbd9`](https://github.com/vaportown/vapor-mac/commit/0aefbd9612a01e5c24c2bce54b91f25b75adf0cb) — Start a session from a confirmed Forum post (#147) ([PR #147](https://github.com/vaportown/vapor-mac/pull/147))
- `2026-12-10T11:07:58-04:00` **vaportown** [`258d3da`](https://github.com/vaportown/vaportown/commit/258d3da13f396a23bb788f448f12980b55008450) — Relay Forum post reads and confirmed session starts to one paired host (#213) ([PR #213](https://github.com/vaportown/vaportown/pull/213))
- `2026-12-10T11:13:45-04:00` **vapor** [`7873693`](https://github.com/vaportown/vapor/commit/78736933f0b08befbc9efe1475688fe7388fa71b) — Measure PTY redraw sizes without counting signals (#238) ([PR #238](https://github.com/vaportown/vapor/pull/238))
- `2026-12-10T11:18:39-04:00` **vapor** [`8cc334f`](https://github.com/vaportown/vapor/commit/8cc334f279c47b6f3b44f5e1a067d3864023746e) — Keep the admitted family orders through wrapper launch and rotation (#231) ([PR #231](https://github.com/vaportown/vapor/pull/231))
- `2026-12-10T11:26:45-04:00` **vapor** [`9d5752c`](https://github.com/vaportown/vapor/commit/9d5752c2490c23f90365a725e2bdeecaa9972b3b) — Isolate single-owner socket and lock fixtures from concurrent child processes (#240) ([PR #240](https://github.com/vaportown/vapor/pull/240))
- `2026-12-10T11:35:40-04:00` **vapor** [`c48bad1`](https://github.com/vaportown/vapor/commit/c48bad1b83216e8f53ca816312414edc7ef0c1a1) — Generate unpublished mission program declarations for TypeScript (#233) ([PR #233](https://github.com/vaportown/vapor/pull/233))
- `2026-12-10T11:46:36-04:00` **vapor** [`c1503e7`](https://github.com/vaportown/vapor/commit/c1503e7981e6dc09d732c500473f2df3487da4b1) — Model file retention and independent pack attestations (#242) ([PR #242](https://github.com/vaportown/vapor/pull/242))
- `2026-12-10T11:49:57-04:00` **vapor-mac** [`4139699`](https://github.com/vaportown/vapor-mac/commit/41396993080c3dd1e1680465e24428c00a103f25) — Open host-bound Missions beside the session grid (#148) ([PR #148](https://github.com/vaportown/vapor-mac/pull/148))
- `2026-12-10T11:58:08-04:00` **vapor** [`5f6f633`](https://github.com/vaportown/vapor/commit/5f6f633aa67445517e43eaee96146fad910fecd8) — Track implicit missions in host-local shadow mode (#227) ([PR #227](https://github.com/vaportown/vapor/pull/227))
- `2026-12-10T12:09:35-04:00` **vapor** [`2d2456a`](https://github.com/vaportown/vapor/commit/2d2456adc247858d38c685df56f976f5fc60b38b) — Pass an explicit bounded reviewer selection to managed Codex (#244) ([PR #244](https://github.com/vaportown/vapor/pull/244))
- `2026-12-10T12:23:14-04:00` **vapor-mac** [`c75dd33`](https://github.com/vaportown/vapor-mac/commit/c75dd33c1f382e4084d448fce00f9caef3661f82) — Pin and reorder Missions in the main grid (#149) ([PR #149](https://github.com/vaportown/vapor-mac/pull/149))
- `2026-12-10T12:23:58-04:00` **vapor-mac** [`d21ce33`](https://github.com/vaportown/vapor-mac/commit/d21ce3372e8bcfa9d92f0f9b3138587f73c166ff) — Return measured word times from local speech recognizers (#150) ([PR #150](https://github.com/vaportown/vapor-mac/pull/150))
- `2026-12-10T12:27:10-04:00` **vapor** [`25a9ae7`](https://github.com/vaportown/vapor/commit/25a9ae721d1bf15be987a00729a7428089e86690) — Journal local mission commands and recover their effects behind the on switch (#236) ([PR #236](https://github.com/vaportown/vapor/pull/236))
- `2026-12-10T12:31:21-04:00` **vapor** [`54b3b39`](https://github.com/vaportown/vapor/commit/54b3b39bed87ff03d9dac28f41ed7072392d76d9) — Select CI scopes from the exact pull request integration tree (#245) ([PR #245](https://github.com/vaportown/vapor/pull/245))
- `2026-12-10T12:34:14-04:00` **vapor-mac** [`6236130`](https://github.com/vaportown/vapor-mac/commit/6236130b9f9b5a7359cb59ba5b81828c4fccfcd9) — Publish the pinned Parakeet conversion from Vapor’s release workflow (#151) ([PR #151](https://github.com/vaportown/vapor-mac/pull/151))
- `2026-12-10T12:42:51-04:00` **vapor-mac** [`11e8b50`](https://github.com/vaportown/vapor-mac/commit/11e8b50e3eb015e2d3d045613bf8447278de5e93) — Fetch optional speech weights from Vapor and preserve model receipts (#152) ([PR #152](https://github.com/vaportown/vapor-mac/pull/152))
- `2026-12-10T12:52:14-04:00` **vapor-mac** [`bfc13df`](https://github.com/vaportown/vapor-mac/commit/bfc13df82c522e07920abcfa57a3bbce0279d041) — Measure bundled speech on five pinned FLEURS utterances and silence (#153) ([PR #153](https://github.com/vaportown/vapor-mac/pull/153))
- `2026-12-10T12:53:47-04:00` **vapor-mac** [`24823aa`](https://github.com/vaportown/vapor-mac/commit/24823aa774a40ae1d67f1d8ebbc0ab1699d180c9) — Use the returned speech release draft after creation (#154) ([PR #154](https://github.com/vaportown/vapor-mac/pull/154))
- `2026-12-10T13:01:23-04:00` **vapor** [`35c266f`](https://github.com/vaportown/vapor/commit/35c266f5f6b604c68f6ef58ba058bd35f567330b) — Qualify Vapor 0.7.12 with Apple compatibility and the reviewed session changes (#247) ([PR #247](https://github.com/vaportown/vapor/pull/247))
- `2026-12-10T13:17:45-04:00` **vapor-mac** [`e988dcc`](https://github.com/vaportown/vapor-mac/commit/e988dcc98c97ea423b1f5c6cf18a1502a63c8fad) — Publish the pinned voice activity model with its original MIT notices (#155) ([PR #155](https://github.com/vaportown/vapor-mac/pull/155))
- `2026-12-10T13:20:26-04:00` **vapor** [`958a843`](https://github.com/vaportown/vapor/commit/958a84390062cd4a9e4104f96106ebb99d24a245) — Add an unpublished local event follower with resumable cursors (#237) ([PR #237](https://github.com/vaportown/vapor/pull/237))
- `2026-12-10T13:21:38-04:00` **vapor** [`26cab0f`](https://github.com/vaportown/vapor/commit/26cab0ff8ee52c418288ae0b49c868c7fe885276) — Redact registered connection values in local text batches (#243) ([PR #243](https://github.com/vaportown/vapor/pull/243))
- `2026-12-10T13:32:55-04:00` **vapor-mac** [`cbe0790`](https://github.com/vaportown/vapor-mac/commit/cbe07905bc816c8dee2f067fc4057a0e6faa9d8c) — Publish the pinned English keyword model with both upstream license notices (#157) ([PR #157](https://github.com/vaportown/vapor-mac/pull/157))
- `2026-12-10T13:37:13-04:00` **vapor-mac** [`831ceba`](https://github.com/vaportown/vapor-mac/commit/831cebae95647b436d02259772a9b6021997ebd4) — Use a verified local voice activity model on completed speech segments (#156) ([PR #156](https://github.com/vaportown/vapor-mac/pull/156))
- `2026-12-10T13:38:44-04:00` **vapor** [`91ef36c`](https://github.com/vaportown/vapor/commit/91ef36c7e30028034bed85d30f1a1ea6518d55fd) — Check session names and helper data against registered values (#246) ([PR #246](https://github.com/vaportown/vapor/pull/246))
- `2026-12-10T13:49:32-04:00` **vapor** [`56ecaa2`](https://github.com/vaportown/vapor/commit/56ecaa25b58f15e07545c867d106f3257b2cfd1f) — Keep explicitly imported files in a private local store (#248) ([PR #248](https://github.com/vaportown/vapor/pull/248))
- `2026-12-10T13:52:45-04:00` **vapor-trail** [`34f0ac1`](https://github.com/vaportown/vapor-trail/commit/34f0ac1deb90195fda0e19781445fce890e94fc2) — Check Trail source writes before advancing their cursor (#21) ([PR #21](https://github.com/vaportown/vapor-trail/pull/21))
- `2026-12-10T13:59:14-04:00` **vapor-mac** [`88da535`](https://github.com/vaportown/vapor-mac/commit/88da535a397800b38b95007a71573be004e89ebd) — Use the qualified Rust SDK for paired-session privacy and Apple deployment support (#158) ([PR #158](https://github.com/vaportown/vapor-mac/pull/158))
- `2026-12-10T14:05:10-04:00` **vapor-mac** [`e2fabb1`](https://github.com/vaportown/vapor-mac/commit/e2fabb157f24b2f4046fcea2de2998aef4a3a9dc) — Release Vapor for Mac 0.14.9 (#160) ([PR #160](https://github.com/vaportown/vapor-mac/pull/160))
- `2026-12-10T14:06:53-04:00` **vapor-trail** [`796abac`](https://github.com/vaportown/vapor-trail/commit/796abace94262e1600f13a3cc3d0c36f677f4284) — Check Trail text through the local daemon over HTTP (#22) ([PR #22](https://github.com/vaportown/vapor-trail/pull/22))
- `2026-12-10T14:08:37-04:00` **vapor-mac** [`2259780`](https://github.com/vaportown/vapor-mac/commit/2259780da17d1650acecc4884adb552f6d697202) — Check local names against aligned acoustic evidence in completed dictation (#159) ([PR #159](https://github.com/vaportown/vapor-mac/pull/159))
- `2026-12-10T14:18:40-04:00` **vapor-mac** [`3896a65`](https://github.com/vaportown/vapor-mac/commit/3896a6500b9ae795f325dd29ce56012f7c4db0e0) — Share durable device audio key role encoding (#161) ([PR #161](https://github.com/vaportown/vapor-mac/pull/161))

## 35. Qualify Windows and Android hosts and confirm destructive actions

**Strategy:** Qualifying native builds on Windows, Linux, and Android while requiring host confirmation before closing panes extended the suite safely.

_Window: 2026-12-10T14:25:23-04:00 → 2026-12-10T16:44:47-04:00 · 33 commits across vapor-trail, vapor-browser, vapor-mac, vaportown, vapor_

Thursday afternoon expanded host and browser qualification to Windows, Linux, and disposable Android builds alongside multiline Markdown editing in the terminal composer and device-bound model selection. Across vaportown, vapor, and Vapor for Mac 0.14.10, session Stop, Close, and Archive actions became strictly host-confirmed, while Vapor Browser added opt-in phone QR passkeys for agent tabs.

### Key Inflection Points

- **Windows host builds in CI** ([vapor#259](https://github.com/vaportown/vapor/pull/259)): Builds Windows executables and tests terminal rendering in required CI.
- **Shared Kotlin surface on Android** ([vapor#260](https://github.com/vaportown/vapor/pull/260)): Runs the shared app surface inside a disposable Android test app.
- **Host-confirmed session archive** ([vapor-mac#167](https://github.com/vaportown/vapor-mac/pull/167)): Confirms pane closure before archiving sessions in Mac 0.14.10.
- **Phone QR passkeys in Vapor Browser** ([vapor-browser#61](https://github.com/vaportown/vapor-browser/pull/61)): Adds opt-in phone QR passkey sign-in for agent browser tabs.

### Commits

- `2026-12-10T14:25:23-04:00` **vapor-trail** [`65411ee`](https://github.com/vaportown/vapor-trail/commit/65411eef8e59f1120feae5149833fc153eb4fd45) — Resume checked Trail imports across daemon rate windows (#23) ([PR #23](https://github.com/vaportown/vapor-trail/pull/23))
- `2026-12-10T14:32:32-04:00` **vapor-browser** [`fdf4dd2`](https://github.com/vaportown/vapor-browser/commit/fdf4dd20d5a75a35d6f3c27f011092cc57678254) — Qualify native browser engines on Windows and Linux (#62) ([PR #62](https://github.com/vaportown/vapor-browser/pull/62))
- `2026-12-10T14:33:05-04:00` **vapor-mac** [`79ff035`](https://github.com/vaportown/vapor-mac/commit/79ff0355fcd2b102862bf542df9908028e4252cc) — Protect recording keys through device item custody (#162) ([PR #162](https://github.com/vaportown/vapor-mac/pull/162))
- `2026-12-10T14:40:06-04:00` **vaportown** [`f46a6f8`](https://github.com/vaportown/vaportown/commit/f46a6f8191c8569f125efe37810f424caeca06c8) — feat(og): roll out varied looping seascape og:video and backdrops sitewide (#214) ([PR #214](https://github.com/vaportown/vaportown/pull/214))
- `2026-12-10T14:42:05-04:00` **vapor** [`9202fc9`](https://github.com/vaportown/vapor/commit/9202fc9f94c6edafdaccc030fd316a4d54a8eeae) — Add local file commands, recoverable trash, and private exports (#249) ([PR #249](https://github.com/vaportown/vapor/pull/249))
- `2026-12-10T14:44:22-04:00` **vaportown** [`6b43cfe`](https://github.com/vaportown/vaportown/commit/6b43cfed2f16233500dce79c6ebe82ef2d65dc1a) — Explain how a coding session continues through an overnight usage limit (#215) ([PR #215](https://github.com/vaportown/vaportown/pull/215))
- `2026-12-10T14:51:43-04:00` **vapor** [`bbc779c`](https://github.com/vaportown/vapor/commit/bbc779cecd739e646b48aeddee6d21a73468d583) — Identify saved reading addresses and normalize provider work IDs (#253) ([PR #253](https://github.com/vaportown/vapor/pull/253))
- `2026-12-10T14:51:58-04:00` **vapor** [`0f86efd`](https://github.com/vaportown/vapor/commit/0f86efdaa11cb3d2e28ca2142f919f0fa48f5d35) — Confirm approved terminal prompts after a stable redraw (#221) ([PR #221](https://github.com/vaportown/vapor/pull/221))
- `2026-12-10T14:53:24-04:00` **vapor-mac** [`a3b61e7`](https://github.com/vaportown/vapor-mac/commit/a3b61e7347ef656515932af8e44fd76033bf819c) — Group advanced native settings below everyday controls (#164) ([PR #164](https://github.com/vaportown/vapor-mac/pull/164))
- `2026-12-10T14:54:57-04:00` **vapor-mac** [`aef90cb`](https://github.com/vaportown/vapor-mac/commit/aef90cb8e403986c8464bab4eef934c4cd117500) — Choose a model and Ultra from the native session composers (#163) ([PR #163](https://github.com/vaportown/vapor-mac/pull/163))
- `2026-12-10T15:05:16-04:00` **vaportown** [`36e7435`](https://github.com/vaportown/vaportown/commit/36e743510dd6d1d8c96622858d971e883fb07aea) — Forward confirmed archive only to its selected paired host (#217) ([PR #217](https://github.com/vaportown/vaportown/pull/217))
- `2026-12-10T15:06:06-04:00` **vapor** [`b4041ee`](https://github.com/vaportown/vapor/commit/b4041ee548f65d0f1583468c513b25c69ff59971) — Exercise shared routing on Windows and an Android emulator (#251) ([PR #251](https://github.com/vaportown/vapor/pull/251))
- `2026-12-10T15:06:48-04:00` **vaportown** [`0028904`](https://github.com/vaportown/vaportown/commit/002890490606bd420aa97cef21c98ce83952068f) — Run the five homepage visual inspections without competing captures (#218) ([PR #218](https://github.com/vaportown/vaportown/pull/218))
- `2026-12-10T15:15:28-04:00` **vapor-mac** [`759a8df`](https://github.com/vaportown/vapor-mac/commit/759a8dfd839eca3e3bc18896f8a27d29a0a6713c) — Recover an existing signed release from its exact version tag (#165) ([PR #165](https://github.com/vaportown/vapor-mac/pull/165))
- `2026-12-10T15:22:58-04:00` **vaportown** [`05154d3`](https://github.com/vaportown/vaportown/commit/05154d3b7ca814029d66c50bd4fe1b27eb199bb8) — Keep the class under cover when a school bell rings in a storm (#219) ([PR #219](https://github.com/vaportown/vaportown/pull/219))
- `2026-12-10T15:23:46-04:00` **vapor** [`312731b`](https://github.com/vaportown/vapor/commit/312731b132fcdb93ebbf438f180e00c4608f6766) — Build the shared app surface for Android without plugin engines (#254) ([PR #254](https://github.com/vaportown/vapor/pull/254))
- `2026-12-10T15:24:03-04:00` **vapor-mac** [`f105622`](https://github.com/vaportown/vapor-mac/commit/f1056223f51921ea6bf59f0fad703d3449213989) — Archive sessions after the owning host confirms the pane closed (#167) ([PR #167](https://github.com/vaportown/vapor-mac/pull/167))
- `2026-12-10T15:29:14-04:00` **vapor** [`9ac2de7`](https://github.com/vaportown/vapor/commit/9ac2de76cf37ed00359bceb263237cd41aec0ba8) — Build provider adapters on Windows and qualify private login refusal (#257) ([PR #257](https://github.com/vaportown/vapor/pull/257))
- `2026-12-10T15:30:31-04:00` **vapor-mac** [`2edcdf9`](https://github.com/vaportown/vapor-mac/commit/2edcdf90f0024e7e99330d589d14de83ca4fda94) — Open the selected session or Mission’s project Forum with Command-J (#166) ([PR #166](https://github.com/vaportown/vapor-mac/pull/166))
- `2026-12-10T15:33:45-04:00` **vapor** [`bd3df08`](https://github.com/vaportown/vapor/commit/bd3df085bc3c4ff6fffd2786f758ce25c602ba54) — Keep Stop and Close bound to the selected Rex pane (#252) ([PR #252](https://github.com/vaportown/vapor/pull/252))
- `2026-12-10T15:34:07-04:00` **vaportown** [`f0750ea`](https://github.com/vaportown/vaportown/commit/f0750eacc28f4f3e90326f404f4d430e326563d6) — Bind model discovery and dispatch to the selected paired host (#216) ([PR #216](https://github.com/vaportown/vaportown/pull/216))
- `2026-12-10T15:48:42-04:00` **vapor** [`70a0c79`](https://github.com/vaportown/vapor/commit/70a0c79f8c0f0beb7d90d0314d9524c540d9a41c) — Build Windows host executables and test terminal session rendering (#259) ([PR #259](https://github.com/vaportown/vapor/pull/259))
- `2026-12-10T15:50:18-04:00` **vapor-mac** [`6b42b84`](https://github.com/vaportown/vapor-mac/commit/6b42b84504c80a9c18e1e8a14d0985481801797a) — Open scoped session actions from desktop hover and mobile gestures (#168) ([PR #168](https://github.com/vaportown/vapor-mac/pull/168))
- `2026-12-10T15:55:19-04:00` **vapor** [`d4a541d`](https://github.com/vaportown/vapor/commit/d4a541dc3c1eba177027ec1f524ad8b41567e863) — Confirm stopped work and Rex pane ownership before archive (#256) ([PR #256](https://github.com/vaportown/vapor/pull/256))
- `2026-12-10T16:00:31-04:00` **vapor** [`ad09c37`](https://github.com/vaportown/vapor/commit/ad09c37e258057002d21ab39be53efb52e342fc4) — Run the shared Kotlin surface inside a disposable Android app (#260) ([PR #260](https://github.com/vaportown/vapor/pull/260))
- `2026-12-10T16:03:09-04:00` **vapor-mac** [`c5038ae`](https://github.com/vaportown/vapor-mac/commit/c5038ae286edb9c848b5d5ee3753fd105014ceeb) — Confirm session Archive and offer explicit Stop on iPhone and iPad (#169) ([PR #169](https://github.com/vaportown/vapor-mac/pull/169))
- `2026-12-10T16:09:38-04:00` **vapor-mac** [`70b5d0c`](https://github.com/vaportown/vapor-mac/commit/70b5d0c8d93f4f1b374f67e135906e29400d0f75) — Release Vapor for Mac 0.14.10 (#171) ([PR #171](https://github.com/vaportown/vapor-mac/pull/171))
- `2026-12-10T16:11:45-04:00` **vapor** [`4855e44`](https://github.com/vaportown/vapor/commit/4855e440f3a8f2360145ea65766a10c7d5a50855) — Require the Windows host job on changes that it exercises (#261) ([PR #261](https://github.com/vaportown/vapor/pull/261))
- `2026-12-10T16:16:27-04:00` **vapor-mac** [`5ef97bf`](https://github.com/vaportown/vapor-mac/commit/5ef97bf1df71f7596818e4a913fc2647c7f2941a) — Show mobile toolbar help on hold and support compact session Back (#170) ([PR #170](https://github.com/vaportown/vapor-mac/pull/170))
- `2026-12-10T16:19:38-04:00` **vapor** [`2d1c481`](https://github.com/vaportown/vapor/commit/2d1c481b967e6a3e670e0353a4e9261645c2163d) — Edit multiline Markdown in the terminal composer (#250) ([PR #250](https://github.com/vaportown/vapor/pull/250))
- `2026-12-10T16:38:04-04:00` **vapor** [`95c5588`](https://github.com/vaportown/vapor/commit/95c5588dc48d8db1c47018914e1b52029649c55a) — Honor device model choice through dispatch and quota handoff (#255) ([PR #255](https://github.com/vaportown/vapor/pull/255))
- `2026-12-10T16:39:11-04:00` **vapor-mac** [`7c9b79a`](https://github.com/vaportown/vapor-mac/commit/7c9b79a87dcfc2f3a47885d42f3b4dff68bea7da) — Share accessible project chips across native session views (#172) ([PR #172](https://github.com/vaportown/vapor-mac/pull/172))
- `2026-12-10T16:44:47-04:00` **vapor-browser** [`3d3c8b2`](https://github.com/vaportown/vapor-browser/commit/3d3c8b2886be2a88240440359c7cab22ee58f356) — Add opt-in phone QR passkeys to agent tabs (#61) ([PR #61](https://github.com/vaportown/vapor-browser/pull/61))

## 36. Publish runnable work systems and comparable Mission Fuel

**Strategy:** Pairing runnable work-system diagrams with chapter-indexed Trail summaries made Mission Fuel comparable across passes.

_Window: 2026-12-10T16:53:14-04:00 → 2026-12-10T18:56:15-04:00 · 22 commits across vapor-diagrams, vapor-trail, vapor-browser, vapor-mac, vaportown, vapor_

Late afternoon connected Trail 0.4.0 and 0.5.0 chapter activity, comparable turn Fuel, and local prompt readers with Vapor 0.7.13 and Vapor for Mac 0.14.11 to 0.14.12. Vapor Diagrams added SVG and terminal work-system renderers, vaportown launched the runnable /systems catalog, and Vapor Browser persisted scoped table-read receipts inside Mission effects.

### Key Inflection Points

- **Runnable personal AI work systems** ([vaportown#220](https://github.com/vaportown/vaportown/pull/220)): The release guide for event-driven Missions is now in the library at vapor.town/workflows.
- **Comparable Fuel and Trail chapters** ([vapor-trail#26](https://github.com/vaportown/vapor-trail/pull/26)): Adds chapter activity and comparable turn Fuel in Trail 0.4.0 to 0.5.0.
- **Trail chapters in Vapor 0.7.13** ([vapor#264](https://github.com/vaportown/vapor/pull/264)): Packages Trail chapters and measured Mission Fuel in the CLI release.
- **Unsent draft recovery on Mac** ([vapor-mac#175](https://github.com/vaportown/vapor-mac/pull/175)): Recovers unsent prompts and preserves dictation undo in Mac 0.14.12.

### Commits

- `2026-12-10T16:53:14-04:00` **vapor-diagrams** [`945e455`](https://github.com/vaportown/vapor-diagrams/commit/945e4551db666c6830d518acc228cb1c29f0dafb) — Render work systems in SVG and terminal text (#17) ([PR #17](https://github.com/vaportown/vapor-diagrams/pull/17))
- `2026-12-10T16:56:53-04:00` **vapor-trail** [`ea9e172`](https://github.com/vaportown/vapor-trail/commit/ea9e172fe3cf6b2a249ffae0e5ebe4419b9ed71e) — Check Fuel budgets against later work of the same kind (#24) ([PR #24](https://github.com/vaportown/vapor-trail/pull/24))
- `2026-12-10T17:00:59-04:00` **vapor-trail** [`7fba814`](https://github.com/vaportown/vapor-trail/commit/7fba814a1d17c394f5cfc742c100c328a62e0190) — Read finished turn summaries by chapter (#25) ([PR #25](https://github.com/vaportown/vapor-trail/pull/25))
- `2026-12-10T17:04:12-04:00` **vapor-trail** [`d054306`](https://github.com/vaportown/vapor-trail/commit/d0543066bd92432b2055599219e5e79b29c75829) — Compare measured turn Fuel and name the basis of Mission receipts (#26) ([PR #26](https://github.com/vaportown/vapor-trail/pull/26))
- `2026-12-10T17:04:21-04:00` **vapor-diagrams** [`fc2dfeb`](https://github.com/vaportown/vapor-diagrams/commit/fc2dfebcc6308a9178d0d678798b729f803c483b) — Document a runnable event-driven Mission with a release replay (#18) ([PR #18](https://github.com/vaportown/vapor-diagrams/pull/18))
- `2026-12-10T17:10:11-04:00` **vapor-browser** [`5f44b2a`](https://github.com/vaportown/vapor-browser/commit/5f44b2a2bb5d91317e5407e933c0b6dfb1f69067) — Read scoped table functions and persist browser receipts (#63) ([PR #63](https://github.com/vaportown/vapor-browser/pull/63))
- `2026-12-10T17:12:01-04:00` **vapor-trail** [`9509882`](https://github.com/vaportown/vapor-trail/commit/9509882804909b083924080b01d0acb2b942cfc6) — Prepare Vapor Trail 0.4.0 (#27) ([PR #27](https://github.com/vaportown/vapor-trail/pull/27))
- `2026-12-10T17:17:28-04:00` **vapor-mac** [`389e72f`](https://github.com/vaportown/vapor-mac/commit/389e72fc7649dfc1a45bcc109d7dfed801325ada) — Show comparable measured Fuel beside Mission passes (#173) ([PR #173](https://github.com/vaportown/vapor-mac/pull/173))
- `2026-12-10T17:22:37-04:00` **vapor-mac** [`f19c1e7`](https://github.com/vaportown/vapor-mac/commit/f19c1e731786e68eec0187d6a1165c2cd1a4cca3) — Release Vapor 0.14.11 (54) (#174) ([PR #174](https://github.com/vaportown/vapor-mac/pull/174))
- `2026-12-10T17:25:15-04:00` **vaportown** [`e90e260`](https://github.com/vaportown/vaportown/commit/e90e260fc81de18a5cd204ed9036858ce7393aad) — Publish runnable personal AI work systems at /systems (#220) ([PR #220](https://github.com/vaportown/vaportown/pull/220))
- `2026-12-10T17:27:35-04:00` **vapor** [`bae416b`](https://github.com/vaportown/vapor/commit/bae416bea125cabbeab83d9a0b3172de1ed94c03) — Run scoped browser reads through Mission effect receipts (#263) ([PR #263](https://github.com/vaportown/vapor/pull/263))
- `2026-12-10T17:33:33-04:00` **vapor-trail** [`8fdd584`](https://github.com/vaportown/vapor-trail/commit/8fdd584afc69d35f5db47a109a839a08e902a5c3) — Read indexed chapter activity and verify supplied turn references (#28) ([PR #28](https://github.com/vaportown/vapor-trail/pull/28))
- `2026-12-10T17:36:30-04:00` **vapor-diagrams** [`cbcecac`](https://github.com/vaportown/vapor-diagrams/commit/cbcecac6eb89f400b23c4b87aa381684acc04e69) — Replay small-model selection from a synthetic work journal (#19) ([PR #19](https://github.com/vaportown/vapor-diagrams/pull/19))
- `2026-12-10T17:42:58-04:00` **vapor-trail** [`c6d2ad9`](https://github.com/vaportown/vapor-trail/commit/c6d2ad90ad13d3ee99b156b69e41df86aad184fa) — Read human prompts for local search and prepare Trail 0.5.0 (#29) ([PR #29](https://github.com/vaportown/vapor-trail/pull/29))
- `2026-12-10T17:48:48-04:00` **vapor** [`326f9a2`](https://github.com/vaportown/vapor/commit/326f9a23d524cf861abaaa6bd6053d93e7617d0b) — Evaluate turn digests against blinded synthetic cases (#265) ([PR #265](https://github.com/vaportown/vapor/pull/265))
- `2026-12-10T17:50:40-04:00` **vapor** [`22cb9c5`](https://github.com/vaportown/vapor/commit/22cb9c5fb02914077357397f709fe9a6b156f485) — Restore Codex quota sync after managed settings drift (#266) ([PR #266](https://github.com/vaportown/vapor/pull/266))
- `2026-12-10T18:01:35-04:00` **vapor** [`66da547`](https://github.com/vaportown/vapor/commit/66da54708fb15445f77bcdb04fcd76e39baa8f4f) — Package Trail chapters and measured Mission Fuel in Vapor 0.7.13 (#264) ([PR #264](https://github.com/vaportown/vapor/pull/264))
- `2026-12-10T18:36:27-04:00` **vapor-mac** [`3e745b2`](https://github.com/vaportown/vapor-mac/commit/3e745b24f3f9c1aa73bac28515a1dc17192ebc4c) — Find earlier prompts while composing (#176) ([PR #176](https://github.com/vaportown/vapor-mac/pull/176))
- `2026-12-10T18:37:15-04:00` **vapor-mac** [`02d73a9`](https://github.com/vaportown/vapor-mac/commit/02d73a90175e2d291816b5d5f1669fdabc7cbd45) — Recover unsent prompts and preserve dictation undo (#175) ([PR #175](https://github.com/vaportown/vapor-mac/pull/175))
- `2026-12-10T18:37:16-04:00` **vapor-trail** [`0b26faa`](https://github.com/vaportown/vapor-trail/commit/0b26faa9bcd6f4446d973c6f407473e878656dcd) — Supply one verified completed turn to a scoped summary worker (#30) ([PR #30](https://github.com/vaportown/vapor-trail/pull/30))
- `2026-12-10T18:44:45-04:00` **vapor-mac** [`fc562d3`](https://github.com/vaportown/vapor-mac/commit/fc562d31bfbff0dd7a0fa4738f6c0d8eb63a86b4) — Release Vapor 0.14.12 (55) (#178) ([PR #178](https://github.com/vaportown/vapor-mac/pull/178))
- `2026-12-10T18:56:15-04:00` **vapor** [`cf6d9c4`](https://github.com/vaportown/vapor/commit/cf6d9c4a305dd3a1878654a1e4ea51e38a6748ae) — Account for the measured size of the integrated 0.7.13 host (#267) ([PR #267](https://github.com/vaportown/vapor/pull/267))

## 37. Search private prompt history with on-device embeddings

**Strategy:** Keeping prompt history search and semantic embeddings strictly on the host that ran the session preserved privacy while speeding recall.

_Window: 2026-12-10T19:06:08-04:00 → 2026-12-10T23:57:00-04:00 · 24 commits across vapor-mac, vapor, vapor-trail, vaportown_

Thursday evening delivered private host-local prompt search, bounded turn observation, and verified chapter Missions in Vapor 0.7.14 alongside Mac composer search by meaning, attachment previews for code, audio, and video, and date-range imports in releases 0.14.13 through 0.14.15. Late at night, vaportown updated its verification essay with the anomalyco/tear reassessment.

### Key Inflection Points

- **Host-local prompt history search** ([vapor#268](https://github.com/vaportown/vapor/pull/268)): Searches private prompt history strictly on the host that ran the session.
- **Vapor 0.7.14 with chapter Missions** ([vapor#270](https://github.com/vaportown/vapor/pull/270)): Packages private prompt history and verified chapter Missions.
- **On-device semantic composer search** ([vapor-mac#185](https://github.com/vaportown/vapor-mac/pull/185)): Searches prompt history by meaning with local Mac embeddings in 0.14.15.
- **Tear reassessment in verification essay** ([vaportown#221](https://github.com/vaportown/vaportown/pull/221)): Updates the verification blog post with the anomalyco/tear evaluation.

### Commits

- `2026-12-10T19:06:08-04:00` **vapor-mac** [`b349f18`](https://github.com/vaportown/vapor-mac/commit/b349f1839713c9525ae3d3e2e1655ed7fec5785f) — Preview explicitly attached code and images on Mac (#179) ([PR #179](https://github.com/vaportown/vapor-mac/pull/179))
- `2026-12-10T19:13:20-04:00` **vapor-mac** [`e1ed096`](https://github.com/vaportown/vapor-mac/commit/e1ed096066644003cb46e244888b37eb851e0840) — Recover large prompt drafts across process restarts (#180) ([PR #180](https://github.com/vaportown/vapor-mac/pull/180))
- `2026-12-10T19:17:34-04:00` **vapor** [`d3e0239`](https://github.com/vaportown/vapor/commit/d3e0239cd104113cb15cf37e54b138750df8dd14) — Search private prompt history on the host that ran the session (#268) ([PR #268](https://github.com/vaportown/vapor/pull/268))
- `2026-12-10T19:19:02-04:00` **vapor-trail** [`d14c5e9`](https://github.com/vaportown/vapor-trail/commit/d14c5e9609c0f7f96387cdfc153f4ac52d8b07ea) — Verify chapter source revisions in a single protected native replay (#31) ([PR #31](https://github.com/vaportown/vapor-trail/pull/31))
- `2026-12-10T19:24:23-04:00` **vapor-mac** [`cc4f2bd`](https://github.com/vaportown/vapor-mac/commit/cc4f2bd697ba7e1a989b1e8c99dfbfbe0cb3a64c) — Identify the verified local embedding generation and input purpose (#182) ([PR #182](https://github.com/vaportown/vapor-mac/pull/182))
- `2026-12-10T19:24:29-04:00` **vapor-mac** [`b495535`](https://github.com/vaportown/vapor-mac/commit/b49553593fc969d366954562967bec023cca7ed5) — Play selected audio and video in the Mac attachment preview (#181) ([PR #181](https://github.com/vaportown/vapor-mac/pull/181))
- `2026-12-10T19:34:14-04:00` **vapor-mac** [`d292e18`](https://github.com/vaportown/vapor-mac/commit/d292e184464edd35344ade7c1392999e848386a9) — Qualify the private iOS prompt-sharing profiles (#184) ([PR #184](https://github.com/vaportown/vapor-mac/pull/184))
- `2026-12-10T19:34:54-04:00` **vapor-mac** [`2df45ec`](https://github.com/vaportown/vapor-mac/commit/2df45ec65bf2f19becc01d7e60da0b1a563df509) — Prepare and search local prompt history by meaning from the composer (#185) ([PR #185](https://github.com/vaportown/vapor-mac/pull/185))
- `2026-12-10T19:42:41-04:00` **vapor-mac** [`8cfce3f`](https://github.com/vaportown/vapor-mac/commit/8cfce3f96aab6602cef7b18c2564533db2911fd5) — Read local session chapters and turn summaries (#183) ([PR #183](https://github.com/vaportown/vapor-mac/pull/183))
- `2026-12-10T19:49:34-04:00` **vapor-mac** [`a1d9034`](https://github.com/vaportown/vapor-mac/commit/a1d9034fddbd7d873bef09a6231bcaca644faea9) — Release Vapor 0.14.13 (56) (#187) ([PR #187](https://github.com/vaportown/vapor-mac/pull/187))
- `2026-12-10T19:55:37-04:00` **vapor-mac** [`dc25f95`](https://github.com/vaportown/vapor-mac/commit/dc25f95b77336377ad8a1e39986b46148e0ef0e4) — Inspect the two iOS share profile registrations without exporting (#186) ([PR #186](https://github.com/vaportown/vapor-mac/pull/186))
- `2026-12-10T20:14:18-04:00` **vapor-mac** [`a531213`](https://github.com/vaportown/vapor-mac/commit/a531213c18890b0ca4c45283135aaa0c5dc81421) — Use supported Apple share inventory queries (#189) ([PR #189](https://github.com/vaportown/vapor-mac/pull/189))
- `2026-12-10T20:15:55-04:00` **vapor** [`73a06b2`](https://github.com/vaportown/vapor/commit/73a06b27c38c95d24b42b569ea19ad0c411ee981) — Package private prompt history and verified chapter Missions in Vapor 0.7.14 (#270) ([PR #270](https://github.com/vaportown/vapor/pull/270))
- `2026-12-10T20:35:14-04:00` **vapor-mac** [`25d7eb6`](https://github.com/vaportown/vapor-mac/commit/25d7eb60c273e2b68bd7140a2c315a1c2ecb3fc7) — Preview and import a fixed date range of prompt history in Mac Settings (#191) ([PR #191](https://github.com/vaportown/vapor-mac/pull/191))
- `2026-12-10T20:42:15-04:00` **vapor-mac** [`a53040a`](https://github.com/vaportown/vapor-mac/commit/a53040a1292d55d46f96cb3ed1a33a53a2061d7d) — Update the managed host to Vapor 0.7.14 (#192) ([PR #192](https://github.com/vaportown/vapor-mac/pull/192))
- `2026-12-10T20:46:15-04:00` **vapor-mac** [`13927bb`](https://github.com/vaportown/vapor-mac/commit/13927bb28dba7b1dcbe01327774794512e6f73d4) — Show text matches while on-device prompt search warms up (#190) ([PR #190](https://github.com/vaportown/vapor-mac/pull/190))
- `2026-12-10T20:51:12-04:00` **vapor** [`69c8a65`](https://github.com/vaportown/vapor/commit/69c8a6532f3b43888ca8f80429e2eb8b386b4ce8) — Observe future session turns under bounded local consent (#271) ([PR #271](https://github.com/vaportown/vapor/pull/271))
- `2026-12-10T20:52:53-04:00` **vapor-mac** [`2869bb3`](https://github.com/vaportown/vapor-mac/commit/2869bb3162c30cc1da8900458eac883cd2dd08cb) — Release Vapor for Mac 0.14.14 (#193) ([PR #193](https://github.com/vaportown/vapor-mac/pull/193))
- `2026-12-10T23:39:16-04:00` **vaportown** [`3e5d196`](https://github.com/vaportown/vaportown/commit/3e5d1967c3f8fb083fd22bdbf21102cadae39459) — docs(blog): update verification essay with Tear reassessment and current stack (#221) ([PR #221](https://github.com/vaportown/vaportown/pull/221))
- `2026-12-10T23:40:05-04:00` **vapor-mac** [`3f80403`](https://github.com/vaportown/vapor-mac/commit/3f80403ace91183c2bf8946c70df3160442adb62) — Keep search embeddings in the installed Mac model (#194) ([PR #194](https://github.com/vaportown/vapor-mac/pull/194))
- `2026-12-10T23:41:02-04:00` **vapor-mac** [`d760c03`](https://github.com/vaportown/vapor-mac/commit/d760c037d9d0abc4186d75532caaa058f582f25c) — Verify the iOS app and share extension against the existing signing certificate (#196) ([PR #196](https://github.com/vaportown/vapor-mac/pull/196))
- `2026-12-10T23:45:33-04:00` **vapor-mac** [`ed1826b`](https://github.com/vaportown/vapor-mac/commit/ed1826b3038616e1f1be49b5b9f69e5d93cbd58a) — Release Vapor 0.14.15 with private on-device embeddings (#197) ([PR #197](https://github.com/vaportown/vapor-mac/pull/197))
- `2026-12-10T23:56:15-04:00` **vapor** [`6279ae8`](https://github.com/vaportown/vapor/commit/6279ae84f3d222b926dffba2d496b2f7691abfb9) — Honor provider selection, quota, and Codex Auto Review at launch (#274) ([PR #274](https://github.com/vaportown/vapor/pull/274))
- `2026-12-10T23:57:00-04:00` **vapor-mac** [`cf8deb0`](https://github.com/vaportown/vapor-mac/commit/cf8deb0471772f54dbf50f35d82045f63a9baf68) — Identify the current iOS distribution certificate from its active profile (#195) ([PR #195](https://github.com/vaportown/vapor-mac/pull/195))

## 38. Automate limit handoffs and personalize live session tables

**Strategy:** Moving sessions off exhausted harnesses automatically and letting operators customize live session tables removed routine babysitting.

_Window: 2026-12-11T00:13:54-04:00 → 2026-12-11T02:51:48-04:00 · 27 commits across vapor-mac, vapor, vapor-trail_

Early Friday hardened autonomous continuity in vapord: external Claude sessions became resumable by ID, full meters stayed out of routing, and sessions automatically moved off usage limits or waited for resets. Vapor for Mac shipped releases 0.14.16 through 0.14.18 with personalized live session columns, completion bells, iOS share-extension prompts, Forum passage cards, and custom typography controls.

### Key Inflection Points

- **Automatic usage-limit handoff** ([vapor#208](https://github.com/vaportown/vapor/pull/208)): Moves sessions off exhausted harnesses or waits for a reset automatically.
- **Resume external Claude sessions** ([vapor#206](https://github.com/vaportown/vapor/pull/206)): Resumes Claude conversations started outside Vapor by session ID.
- **Personalized live Mac session table** ([vapor-mac#198](https://github.com/vaportown/vapor-mac/pull/198)): Adds customizable columns and safer plugin repairs in Mac 0.14.16.
- **Mac typography and Forum cards** ([vapor-mac#212](https://github.com/vaportown/vapor-mac/pull/212)): Adds typeface controls and read-only Forum cards in Mac 0.14.18.

### Commits

- `2026-12-11T00:13:54-04:00` **vapor-mac** [`1817728`](https://github.com/vaportown/vapor-mac/commit/18177283e85ee5de338f618c60dd573d9e3272c8) — Personalize columns in the live Mac session table (#198) ([PR #198](https://github.com/vaportown/vapor-mac/pull/198))
- `2026-12-11T00:16:34-04:00` **vapor-mac** [`759c130`](https://github.com/vaportown/vapor-mac/commit/759c130a1b6c336590ef44acb2f7290a4887e3f3) — Read the existing signer from the managed bundle profile (#199) ([PR #199](https://github.com/vaportown/vapor-mac/pull/199))
- `2026-12-11T00:16:38-04:00` **vapor** [`9d0a109`](https://github.com/vaportown/vapor/commit/9d0a109554451a85cd1fb48fbdb3da4a29d1d54a) — Make approval reviewer fallback and failures observable (#275) ([PR #275](https://github.com/vaportown/vapor/pull/275))
- `2026-12-11T00:16:54-04:00` **vapor-mac** [`a633395`](https://github.com/vaportown/vapor-mac/commit/a633395d69bef4529c910255ae2fa5212e0f9b94) — Withdraw resolved Needs You alerts across relaunches (#201) ([PR #201](https://github.com/vaportown/vapor-mac/pull/201))
- `2026-12-11T00:20:45-04:00` **vapor-mac** [`4e7ff08`](https://github.com/vaportown/vapor-mac/commit/4e7ff08de7b0baa9257b3751c4893e176ca56303) — Preserve running sessions when the Mac repairs its plugin manifests (#200) ([PR #200](https://github.com/vaportown/vapor-mac/pull/200))
- `2026-12-11T00:25:48-04:00` **vapor-mac** [`b3d66f2`](https://github.com/vaportown/vapor-mac/commit/b3d66f20cf71367ece21ce654e7d905e85eb54a8) — Release Vapor 0.14.16 with live session tables and safer host updates (#202) ([PR #202](https://github.com/vaportown/vapor-mac/pull/202))
- `2026-12-11T00:34:00-04:00` **vapor** [`ed2b140`](https://github.com/vaportown/vapor/commit/ed2b1400d2fadbcc7fd9e6aa1527c9d784e92bde) — feat(vapord): resume a Claude conversation started outside Vapor by its id (#206) ([PR #206](https://github.com/vaportown/vapor/pull/206))
- `2026-12-11T00:35:22-04:00` **vapor-mac** [`9c09b54`](https://github.com/vaportown/vapor-mac/commit/9c09b54b499bf6345de419f103c015cb5b8acb0b) — Recover verified signing evidence from managed App Store profiles (#203) ([PR #203](https://github.com/vaportown/vapor-mac/pull/203))
- `2026-12-11T00:54:39-04:00` **vapor-trail** [`42f16ef`](https://github.com/vaportown/vapor-trail/commit/42f16ef2ed0d985ef8d0eb4ce193721a071fcff3) — Read the latest verified successful turn while a session stays open (#32) ([PR #32](https://github.com/vaportown/vapor-trail/pull/32))
- `2026-12-11T00:59:17-04:00` **vapor-mac** [`0bf5e44`](https://github.com/vaportown/vapor-mac/commit/0bf5e449565e61fc6d50169391c9826a29d5de2e) — Issue iOS App Store profiles with the existing signer (#204) ([PR #204](https://github.com/vaportown/vapor-mac/pull/204))
- `2026-12-11T01:03:19-04:00` **vapor-trail** [`99c0a4f`](https://github.com/vaportown/vapor-trail/commit/99c0a4f9ca7b23272ca551d073cf3a15412e1842) — Prepare Vapor Trail 0.6.2 (#33) ([PR #33](https://github.com/vaportown/vapor-trail/pull/33))
- `2026-12-11T01:06:45-04:00` **vapor** [`3c9dc5c`](https://github.com/vaportown/vapor/commit/3c9dc5c07a486228f817a9187639e1e790d636ee) — Protect active work during managed daemon start and restart (#272) ([PR #272](https://github.com/vaportown/vapor/pull/272))
- `2026-12-11T01:08:13-04:00` **vapor-mac** [`30faaaa`](https://github.com/vaportown/vapor-mac/commit/30faaaa6d53eb2266cdc44fac5e76d44c9986775) — Offer a completion bell for each local session (#205) ([PR #205](https://github.com/vaportown/vapor-mac/pull/205))
- `2026-12-11T01:11:20-04:00` **vapor-mac** [`7f6ab23`](https://github.com/vaportown/vapor-mac/commit/7f6ab236974bf525b95f5360a5fd288537a2b766) — Share iOS text and links into the reviewed prompt (#188) ([PR #188](https://github.com/vaportown/vapor-mac/pull/188))
- `2026-12-11T01:15:33-04:00` **vapor-mac** [`419bd29`](https://github.com/vaportown/vapor-mac/commit/419bd29df916f6c75bb809f821f3e32ce21bcc4e) — Recognize Apple’s managed-certificate metadata response (#206) ([PR #206](https://github.com/vaportown/vapor-mac/pull/206))
- `2026-12-11T01:16:32-04:00` **vapor-mac** [`edd7955`](https://github.com/vaportown/vapor-mac/commit/edd79558a5c45fa0214014f78ab23e2c0d01641d) — Release Vapor 0.14.17 build 60 (#207) ([PR #207](https://github.com/vaportown/vapor-mac/pull/207))
- `2026-12-11T01:33:35-04:00` **vapor** [`8ecfc05`](https://github.com/vaportown/vapor/commit/8ecfc05dd783df0a4eae2f9ed31a762ae87d6fd5) — fix(vapord): keep a harness out of routing while its meter is full or a session saw its limit (#209) ([PR #209](https://github.com/vaportown/vapor/pull/209))
- `2026-12-11T01:33:46-04:00` **vapor-mac** [`e443fed`](https://github.com/vaportown/vapor-mac/commit/e443fedec2db83226fad87ee671de473b303ac34) — Select and reopen local Forum passages from Field (#208) ([PR #208](https://github.com/vaportown/vapor-mac/pull/208))
- `2026-12-11T01:33:57-04:00` **vapor-trail** [`edb9d25`](https://github.com/vaportown/vapor-trail/commit/edb9d2572e5bbc56a777d57ac5b22f0a6bde5f69) — Keep the first recorded approval answer in Trail history (#34) ([PR #34](https://github.com/vaportown/vapor-trail/pull/34))
- `2026-12-11T01:37:24-04:00` **vapor-mac** [`c83db71`](https://github.com/vaportown/vapor-mac/commit/c83db716f2659ed06ba5834bde83efe09edfe022) — Keep the first confirmed answer in session activity (#209) ([PR #209](https://github.com/vaportown/vapor-mac/pull/209))
- `2026-12-11T01:51:46-04:00` **vapor-mac** [`a237870`](https://github.com/vaportown/vapor-mac/commit/a2378702d482a4d49930fb6a58c33f8289526f30) — Review proposed Sessions table edits from chat and Forum (#210) ([PR #210](https://github.com/vaportown/vapor-mac/pull/210))
- `2026-12-11T02:09:52-04:00` **vapor** [`4174b1f`](https://github.com/vaportown/vapor/commit/4174b1fdcb037ce48e7e049be4db4367ea68eee0) — fix(swap): move a session off a usage limit by itself, and wait for a reset when nothing has room (#208) ([PR #208](https://github.com/vaportown/vapor/pull/208))
- `2026-12-11T02:11:47-04:00` **vapor-mac** [`b0c5483`](https://github.com/vaportown/vapor-mac/commit/b0c5483ef21c1654f5d39780c2467c3bf7a24f65) — Render read-only Forum post cards on Mac and iOS (#211) ([PR #211](https://github.com/vaportown/vapor-mac/pull/211))
- `2026-12-11T02:27:40-04:00` **vapor-mac** [`cb77b84`](https://github.com/vaportown/vapor-mac/commit/cb77b8433b057241921492a189a047b355a71c41) — Choose interface, reading and code typefaces in Mac Appearance (#212) ([PR #212](https://github.com/vaportown/vapor-mac/pull/212))
- `2026-12-11T02:38:33-04:00` **vapor-mac** [`53994a9`](https://github.com/vaportown/vapor-mac/commit/53994a99a82b0cd047047b8db186feaad959e507) — Read attachment metadata and SQLite file headers in a native card (#213) ([PR #213](https://github.com/vaportown/vapor-mac/pull/213))
- `2026-12-11T02:44:33-04:00` **vapor-mac** [`00d7eb3`](https://github.com/vaportown/vapor-mac/commit/00d7eb36fc30658aec500b10abc5b392c26991d3) — Release Vapor 0.14.18 (61) (#214) ([PR #214](https://github.com/vaportown/vapor-mac/pull/214))
- `2026-12-11T02:51:48-04:00` **vapor** [`7d29a8d`](https://github.com/vaportown/vapor/commit/7d29a8d37f29e5fb3c270bd09cbba315f1d87207) — Qualify official native archive sizes and release 0.7.17 (#278) ([PR #278](https://github.com/vaportown/vapor/pull/278))

## 39. Ship host-exclusive slots, portable Forum views, and the velocity buildlog

**Strategy:** Exclusive slot switching, fuel horizon telemetry, and a dedicated velocity buildlog closed the loop between multi-harness routing and measurement.

_Window: 2026-12-11T03:15:26-04:00 → 2026-12-11T06:50:46-04:00 · 17 commits across vapor, vapor-mac, vaportown_

Friday morning released Vapor 0.7.18 and 0.7.19 with portable Forum views, Windows CLI session reads, host-exclusive slot switching, pool fuel horizon telemetry, and hardened test socket timeouts alongside Vapor for Mac 0.14.19. On the web, vaportown unified its five-layer verification essay and refocused /buildlog around multi-slice velocity.

### Key Inflection Points

- **Host-exclusive slots and fuel horizon** ([vapor#286](https://github.com/vaportown/vapor/pull/286)): Adds exclusive slot switching, pool fuel horizon, and harness telemetry.
- **Portable Forum views in Vapor 0.7.18** ([vapor#281](https://github.com/vaportown/vapor/pull/281)): Ships private history, Field quotes, and portable Forum views.
- **Velocity buildlog and unified essay** ([vaportown#223](https://github.com/vaportown/vaportown/pull/223)): Refocuses /buildlog on multi-slice velocity and unifies the blog post.
- **Hardened test timeouts and conflict checks** ([vapor#289](https://github.com/vaportown/vapor/pull/289)): Adds explicit socket timeouts, PR conflict detection, and budget sync.

### Commits

- `2026-12-11T03:15:26-04:00` **vapor** [`fd189b9`](https://github.com/vaportown/vapor/commit/fd189b96092e15eec403ddcae76c188988e758a5) — Ship private history, Field quotes and portable Forum views in 0.7.18 (#281) ([PR #281](https://github.com/vaportown/vapor/pull/281))
- `2026-12-11T03:27:12-04:00` **vapor-mac** [`01dfd3f`](https://github.com/vaportown/vapor-mac/commit/01dfd3f823d2fd04666be64c5351a0d4e1394b46) — Apply the active Vapor palette to isolated HTML panels (#216) ([PR #216](https://github.com/vaportown/vapor-mac/pull/216))
- `2026-12-11T03:27:37-04:00` **vapor-mac** [`245aacc`](https://github.com/vaportown/vapor-mac/commit/245aacc650f5d90bc565595ea97a72e3d5bac1ab) — Inspect, save and reopen exact passages in the native Sessions table (#215) ([PR #215](https://github.com/vaportown/vapor-mac/pull/215))
- `2026-12-11T03:34:47-04:00` **vapor** [`08da92a`](https://github.com/vaportown/vapor/commit/08da92a8f167e10697aa3e2d84d93387340eee8e) — Qualify Windows CLI session reads with isolated network helpers (#282) ([PR #282](https://github.com/vaportown/vapor/pull/282))
- `2026-12-11T03:46:52-04:00` **vapor-mac** [`e2cb462`](https://github.com/vaportown/vapor-mac/commit/e2cb462292a31e92e481b261cf378f01fe944451) — Update Mac host setup to 0.7.18 with a stopped-service check (#217) ([PR #217](https://github.com/vaportown/vapor-mac/pull/217))
- `2026-12-11T03:48:45-04:00` **vapor** [`d7ff459`](https://github.com/vaportown/vapor/commit/d7ff459fe9db6c41ad5c5a238a721520e6d59bba) — Render each terminal detail heading once with its Back control (#283) ([PR #283](https://github.com/vaportown/vapor/pull/283))
- `2026-12-11T04:04:04-04:00` **vapor-mac** [`ac2a204`](https://github.com/vaportown/vapor-mac/commit/ac2a204228d54bb12e5f6fe6273810983308c1e4) — Lay out embedded web panels at the mobile viewport width (#219) ([PR #219](https://github.com/vaportown/vapor-mac/pull/219))
- `2026-12-11T04:09:05-04:00` **vapor-mac** [`af7f284`](https://github.com/vaportown/vapor-mac/commit/af7f284e0c53ac46e666f7989d302a60c1d8e9c2) — Release Vapor 0.14.19 (62) (#218) ([PR #218](https://github.com/vaportown/vapor-mac/pull/218))
- `2026-12-11T04:28:26-04:00` **vapor** [`31b961e`](https://github.com/vaportown/vapor/commit/31b961eee285802f45c59a3262f846f295617791) — Release Windows session reads and terminal navigation fixes in 0.7.19 (#284) ([PR #284](https://github.com/vaportown/vapor/pull/284))
- `2026-12-11T04:38:58-04:00` **vapor-mac** [`942592b`](https://github.com/vaportown/vapor-mac/commit/942592bcd13fa7cd9b0d50f1167d572b3eba3e15) — Keep offline Mac previews from requesting daemon metadata (#220) ([PR #220](https://github.com/vaportown/vapor-mac/pull/220))
- `2026-12-11T05:17:03-04:00` **vapor** [`8164206`](https://github.com/vaportown/vapor/commit/8164206a3afc71d1d1342e842861e6aaeb4acdb7) — Recover the approved TLC checker on cold CI runners (#285) ([PR #285](https://github.com/vaportown/vapor/pull/285))
- `2026-12-11T05:42:26-04:00` **vaportown** [`b90b84d`](https://github.com/vaportown/vaportown/commit/b90b84de4d567d774edda9fef7528193e29f3d51) — fix(seascape): eliminate Milky Way anticenter atan2 seam and weather map wrap seams (#222) ([PR #222](https://github.com/vaportown/vaportown/pull/222))
- `2026-12-11T05:44:05-04:00` **vaportown** [`368f575`](https://github.com/vaportown/vaportown/commit/368f5755606523815287350bd8e9161d4bea0840) — feat(buildlog,blog): refocus buildlog on velocity views and unify verification essay (#223) ([PR #223](https://github.com/vaportown/vaportown/pull/223))
- `2026-12-11T05:52:39-04:00` **vaportown** [`a8ff8d1`](https://github.com/vaportown/vaportown/commit/a8ff8d113f9538ffe01d3ccd0d4c4923515c5fcd) — test(navigation): update /buildlog typography selector to .bv-day-card (#224) ([PR #224](https://github.com/vaportown/vaportown/pull/224))
- `2026-12-11T06:05:18-04:00` **vapor** [`eb87f1f`](https://github.com/vaportown/vapor/commit/eb87f1fdcfab2d3f179bc5aee6cb41539c9707f3) — Add host-exclusive slot switching, pool fuel horizon, and harness health telemetry (#286) ([PR #286](https://github.com/vaportown/vapor/pull/286))
- `2026-12-11T06:20:21-04:00` **vapor** [`98ca06c`](https://github.com/vaportown/vapor/commit/98ca06c1131e784bcc562877e95faca667f0f278) — Deliver owner-facing work through the intended Vapor Forum project (#288) ([PR #288](https://github.com/vaportown/vapor/pull/288))
- `2026-12-11T06:50:46-04:00` **vapor** [`7edaeb8`](https://github.com/vaportown/vapor/commit/7edaeb8fa30e784531433126786bb32f301f685e) — Harden test socket timeouts, PR conflict detection, and budget sync (#289) ([PR #289](https://github.com/vaportown/vapor/pull/289))

## 40. Search Field by session, harden vapor-vt, and check dark-mode contrast

**Strategy:** Session-scoped Field lookups, resilient terminal screen readers, and automated multi-theme contrast checks removed regressions across native and web surfaces.

_Window: 2026-12-11T09:09:55-04:00 → 2026-12-11T10:40:55-04:00 · 17 commits across vapor, vapor-mac, vaportown_

Friday morning paired Vapor 0.7.20 and Vapor for Mac 0.14.20 with Field search filtered by originating session and first-page PDF previews on Mac. In parallel, vapor-vt gained screen-reader hardening against benign CLI UI drift, while vaportown published a multi-theme WCAG/APCA contrast checker and a Claude Code worktree storage essay.

### Key Inflection Points

- **Screen-reader hardening in vapor-vt** ([vapor#294](https://github.com/vaportown/vapor/pull/294)): Protects terminal state parsing against benign upstream CLI UI drift.
- **Session-scoped Field search and PDF previews** ([vapor#291](https://github.com/vaportown/vapor/pull/291)): Filters saved Field passages by originating session across vapor and Vapor for Mac 0.14.20.
- **Multi-theme WCAG/APCA contrast checker** ([vaportown#228](https://github.com/vaportown/vaportown/pull/228)): Adds an interactive contrast tool and 10-theme WCAG AA contrast checks for blog figures.
- **Four-signal velocity buildlog refresh** ([vaportown#226](https://github.com/vaportown/vaportown/pull/226)): Unifies four-signal velocity overlay charts on /buildlog through December 11.

### Commits

- `2026-12-11T09:09:55-04:00` **vapor** [`320e918`](https://github.com/vaportown/vapor/commit/320e9185558ef7f994f28432421fa18e01401d0e) — fix(vt,swap): match lowercase Claude 2.1.345 hints and skip model-capped Claude on cross-provider fallback (#287) ([PR #287](https://github.com/vaportown/vapor/pull/287))
- `2026-12-11T09:17:13-04:00` **vapor** [`ab16a68`](https://github.com/vaportown/vapor/commit/ab16a68ee0f607dc46bdf0b92565da7473a81f2a) — Use 0.25 MiB PR size steps and skip duplicate official release builds on ordinary PRs (#290) ([PR #290](https://github.com/vaportown/vapor/pull/290))
- `2026-12-11T09:23:31-04:00` **vapor-mac** [`13bd52d`](https://github.com/vaportown/vapor-mac/commit/13bd52dd0253110622ac5871a680b36a2dfa604b) — Preview the first page of a selected PDF on Mac (#221) ([PR #221](https://github.com/vaportown/vapor-mac/pull/221))
- `2026-12-11T09:26:23-04:00` **vaportown** [`ee0b4e0`](https://github.com/vaportown/vaportown/commit/ee0b4e085600bd738be5bf05010051bbb76c71b3) — fix(blog): replace hardcoded light-mode colors in figures with semantic theme tokens and add 10-theme WCAG AA contrast check (#225) ([PR #225](https://github.com/vaportown/vaportown/pull/225))
- `2026-12-11T09:28:09-04:00` **vapor** [`725c57a`](https://github.com/vaportown/vapor/commit/725c57a9400a6094591b54a500317b983d06f8b0) — Search saved Field passages by their originating session (#291) ([PR #291](https://github.com/vaportown/vapor/pull/291))
- `2026-12-11T09:34:24-04:00` **vaportown** [`664fff3`](https://github.com/vaportown/vaportown/commit/664fff3bf1b3bd68c950a884c66e128b4073c4e7) — feat(buildlog): sync through Dec 11 and unify 4-signal velocity overlay charts (#226) ([PR #226](https://github.com/vaportown/vaportown/pull/226))
- `2026-12-11T09:35:53-04:00` **vapor-mac** [`b01e03b`](https://github.com/vaportown/vapor-mac/commit/b01e03b3bb9c85fab578eb1350b7d014a1239957) — Filter saved passages from the current session in Field (#222) ([PR #222](https://github.com/vaportown/vapor-mac/pull/222))
- `2026-12-11T09:41:27-04:00` **vapor** [`42ffcd2`](https://github.com/vaportown/vapor/commit/42ffcd2d5911c5c59de0920a3b6948a91ade7ab8) — Keep independent terminal status requests actionable (#292) ([PR #292](https://github.com/vaportown/vapor/pull/292))
- `2026-12-11T09:55:35-04:00` **vapor** [`efa5235`](https://github.com/vaportown/vapor/commit/efa52352dfa1991f71973f8c19789bc4687a6158) — Withdraw transient terminal status at shell boundaries (#293) ([PR #293](https://github.com/vaportown/vapor/pull/293))
- `2026-12-11T10:14:54-04:00` **vaportown** [`876c3b7`](https://github.com/vaportown/vaportown/commit/876c3b7f20ef10f0fec5927f65a10c9d4cc08a6c) — feat(blog): publish Claude Code worktree & Rust storage essay and add Vapor suite CTAs (#227) ([PR #227](https://github.com/vaportown/vaportown/pull/227))
- `2026-12-11T10:15:53-04:00` **vapor** [`6bf4e53`](https://github.com/vaportown/vapor/commit/6bf4e535eaa950603b3e05e6b82044cae999ddb7) — Release Vapor 0.7.20 (#296) ([PR #296](https://github.com/vaportown/vapor/pull/296))
- `2026-12-11T10:16:09-04:00` **vapor** [`a52b3b8`](https://github.com/vaportown/vapor/commit/a52b3b87f78f03e0fc7ad15af7502115c15e6128) — Harden vapor-vt screen readers against benign CLI UI drift (#294) ([PR #294](https://github.com/vaportown/vapor/pull/294))
- `2026-12-11T10:23:40-04:00` **vaportown** [`70afd70`](https://github.com/vaportown/vaportown/commit/70afd700f60c46770ccc0113bb122e25824e7141) — fix(blog): align session glossary terminology with vapor-spec (#229) ([PR #229](https://github.com/vaportown/vaportown/pull/229))
- `2026-12-11T10:29:56-04:00` **vaportown** [`26ac571`](https://github.com/vaportown/vaportown/commit/26ac5711de36b48ff24454dbaeab503b0571ff3f) — chore(budgets): raise client_index_gzip_kb ceiling 136 -> 138 kB for Linux CI (#230) ([PR #230](https://github.com/vaportown/vaportown/pull/230))
- `2026-12-11T10:34:47-04:00` **vaportown** [`47d36f6`](https://github.com/vaportown/vaportown/commit/47d36f6ddef29afc69a7e8bbae351b4ef4ecdd67) — Add multi-theme WCAG/APCA contrast checker and dark-mode contrast essay (#228) ([PR #228](https://github.com/vaportown/vaportown/pull/228))
- `2026-12-11T10:35:53-04:00` **vapor-mac** [`cb7bb44`](https://github.com/vaportown/vapor-mac/commit/cb7bb44493242532cc0851ee63ed40b0a0d62f2d) — Install the Field session-filter host from Mac setup (#223) ([PR #223](https://github.com/vaportown/vapor-mac/pull/223))
- `2026-12-11T10:40:55-04:00` **vapor-mac** [`c2a3c8b`](https://github.com/vaportown/vapor-mac/commit/c2a3c8b691f26361b221763ac991f28585d94a85) — Release Vapor for Mac 0.14.20 with Field search and PDF previews (#224) ([PR #224](https://github.com/vaportown/vapor-mac/pull/224))

## 41. Ship /btw messaging, reviewed Sessions views, and ten-forge PR shepherding

**Strategy:** Courteous session messaging, portable Sessions views, and ten-forge PR support extended one workflow across terminal, Mac, and paired iPhones.

_Window: 2026-12-11T11:29:17-04:00 → 2026-12-11T16:20:14-04:00 · 23 commits across vapor-trail, vapor, vaportown, vapor-music, vapor-mac, vapor-forum_

Vapor 0.7.21 and Vapor for Mac 0.14.21 introduced courteous /btw session messaging, person-reviewed reconnectable Sessions views across terminal, Mac, and paired phones, and PR shepherding across ten Git forges. Meanwhile, vapor-trail added Fuel-per-successful-result comparisons, vapor-music exported typed DSP and analysis packages with optimized audio hot paths, and vaportown added the live Seascape ocean backdrop.

### Key Inflection Points

- **Courteous /btw messaging and PR shepherd** ([vapor#295](https://github.com/vaportown/vapor/pull/295)): Lets sessions message each other without interrupting active turns and adds automated PR landing.
- **Ten-forge PR and land coverage** ([vapor#311](https://github.com/vaportown/vapor/pull/311)): Expands vapor prs and vapor land across ten Git forges with a shared coverage matrix.
- **Reviewed reconnectable Sessions views** ([vapor#299](https://github.com/vaportown/vapor/pull/299)): Serves person-reviewed Sessions views from vapord to terminal, Mac, and paired iOS clients.
- **Fuel per successful result in Trail** ([vapor-trail#36](https://github.com/vaportown/vapor-trail/pull/36)): Compares matched work by normalized Fuel per completed outcome in Vapor Trail 0.6.3.

### Commits

- `2026-12-11T11:29:17-04:00` **vapor-trail** [`93105a9`](https://github.com/vaportown/vapor-trail/commit/93105a9b2a6c2f3422b3fff761df99ce63c38b61) — Compare matched work by Fuel per successful result (#36) ([PR #36](https://github.com/vaportown/vapor-trail/pull/36))
- `2026-12-11T11:37:47-04:00` **vapor-trail** [`4692194`](https://github.com/vaportown/vapor-trail/commit/4692194272e7d09d4be4fbc5a654ee998380fe3a) — Prepare Vapor Trail 0.6.3 (#37) ([PR #37](https://github.com/vaportown/vapor-trail/pull/37))
- `2026-12-11T11:38:34-04:00` **vapor** [`48e1a4b`](https://github.com/vaportown/vapor/commit/48e1a4b2aa7451b9b8eb332b0f3c66fffc3c8f0e) — Share concurrent revision-bound chapter expansions (#298) ([PR #298](https://github.com/vaportown/vapor/pull/298))
- `2026-12-11T11:53:57-04:00` **vapor** [`de23388`](https://github.com/vaportown/vapor/commit/de23388028885a22cb04bd7706cda43b1668384e) — feat(messaging,shepherd): courteous /btw session messaging and PR shepherd (#295) ([PR #295](https://github.com/vaportown/vapor/pull/295))
- `2026-12-11T12:43:48-04:00` **vapor** [`b40b8bd`](https://github.com/vaportown/vapor/commit/b40b8bd6084c32b367a65a896b44bd599cef368c) — Serve person-reviewed reconnectable Sessions views (#299) ([PR #299](https://github.com/vaportown/vapor/pull/299))
- `2026-12-11T13:30:05-04:00` **vapor** [`6db5577`](https://github.com/vaportown/vapor/commit/6db557736bfd2fb2056e2dc3ad9be114ad3aeda5) — Open reviewed Sessions in the terminal and native SDK (#300) ([PR #300](https://github.com/vaportown/vapor/pull/300))
- `2026-12-11T13:45:47-04:00` **vaportown** [`1fb721c`](https://github.com/vaportown/vaportown/commit/1fb721c5b8b3bf093a6c8527208b14cc54cb04fe) — Add live Seascape-driven ocean wave backdrop to hero and footer (#235) ([PR #235](https://github.com/vaportown/vaportown/pull/235))
- `2026-12-11T13:52:19-04:00` **vaportown** [`576dc49`](https://github.com/vaportown/vaportown/commit/576dc49ec6928e1350c86d043f4cb194caf0a0e6) — fix(web): repair syntax highlighting and enforce site-wide linting (#236) ([PR #236](https://github.com/vaportown/vaportown/pull/236))
- `2026-12-11T13:52:56-04:00` **vaportown** [`cbff324`](https://github.com/vaportown/vaportown/commit/cbff324c71bbd9571f19f297fc9851350a8e7f6b) — Avoid redefining foundation CSS variables in homepage footer bar (#237) ([PR #237](https://github.com/vaportown/vaportown/pull/237))
- `2026-12-11T14:03:32-04:00` **vapor-music** [`b267f98`](https://github.com/vaportown/vapor-music/commit/b267f985ca53242cf8755d974f2dfea0619884ca) — feat(sdk): export vapor-music/dsp and vapor-music/analyze with TypeScript declarations (#26) ([PR #26](https://github.com/vaportown/vapor-music/pull/26))
- `2026-12-11T14:04:17-04:00` **vaportown** [`219fc41`](https://github.com/vaportown/vaportown/commit/219fc41bc7fc21d8f446c9f488f55915547a16ce) — fix(lint): exclude TerminalFrame from CodeBlock syntax-highlight selector (#238) ([PR #238](https://github.com/vaportown/vaportown/pull/238))
- `2026-12-11T14:04:23-04:00` **vaportown** [`0c149c5`](https://github.com/vaportown/vaportown/commit/0c149c580190bbdeef87cd5131349057562d5f31) — fix(lint): exclude TerminalFrame from CodeBlock syntax-highlighting check (#239) ([PR #239](https://github.com/vaportown/vaportown/pull/239))
- `2026-12-11T14:22:03-04:00` **vapor** [`af67f0b`](https://github.com/vaportown/vapor/commit/af67f0b5672d5334b91ee99382d6bc96d1b5d714) — Issue and serve separately approved Sessions views to paired phones (#301) ([PR #301](https://github.com/vaportown/vapor/pull/301))
- `2026-12-11T14:35:03-04:00` **vapor-music** [`782c556`](https://github.com/vaportown/vapor-music/commit/782c5560628b2f9943897f13601f74870f31dce8) — perf(audio,dj): optimize synth, effects, loudness, and transition hot paths (#27) ([PR #27](https://github.com/vaportown/vapor-music/pull/27))
- `2026-12-11T14:36:28-04:00` **vaportown** [`8cc9c7b`](https://github.com/vaportown/vaportown/commit/8cc9c7b6cb653e26e2a0c0b0f8b7d6ed45fff69a) — feat(marketing,seo): multi-forge PR shepherd, forge coverage matrix, and /btw messaging (#240) ([PR #240](https://github.com/vaportown/vaportown/pull/240))
- `2026-12-11T14:46:55-04:00` **vapor** [`8a4c876`](https://github.com/vaportown/vapor/commit/8a4c87614f30893a934432887fc098a69f7c8125) — Release Vapor 0.7.21 (#309) ([PR #309](https://github.com/vaportown/vapor/pull/309))
- `2026-12-11T15:00:02-04:00` **vaportown** [`ba743fa`](https://github.com/vaportown/vaportown/commit/ba743fa4f825e5f0acd879dde8a4b49e21f7a54c) — Bring live Seascape ocean waves to every surface and improve light-mode visibility (#241) ([PR #241](https://github.com/vaportown/vaportown/pull/241))
- `2026-12-11T15:35:12-04:00` **vaportown** [`60a17fa`](https://github.com/vaportown/vaportown/commit/60a17fa05f794a80f19ab963c032c632f02b66e1) — fix(web): lock Seascape wave field to document scroll with finer, calmer ripples (#243) ([PR #243](https://github.com/vaportown/vaportown/pull/243))
- `2026-12-11T15:35:40-04:00` **vapor-mac** [`691bc65`](https://github.com/vaportown/vapor-mac/commit/691bc65adc1154b46592814dffbb67db2ea2d49f) — Open reviewed Sessions on Mac and iPhone with portable table layouts (#226) ([PR #226](https://github.com/vaportown/vapor-mac/pull/226))
- `2026-12-11T15:41:26-04:00` **vapor** [`61d9761`](https://github.com/vaportown/vapor/commit/61d9761d1ef3acb6be08f668740635957485bf1d) — feat(prs,land): exhaustive multi-forge support (10 forges) and forge coverage matrix (#311) ([PR #311](https://github.com/vaportown/vapor/pull/311))
- `2026-12-11T15:43:16-04:00` **vapor-mac** [`9486512`](https://github.com/vaportown/vapor-mac/commit/94865123b5f3495e0c3e90b70020a806c61a66ab) — Release Vapor 0.14.21 with reviewed Sessions on Mac and iPhone (#230) ([PR #230](https://github.com/vaportown/vapor-mac/pull/230))
- `2026-12-11T16:15:37-04:00` **vapor-forum** [`166cf29`](https://github.com/vaportown/vapor-forum/commit/166cf29ca0e0f4d84ebcca06b283c3ecdd4f3836) — docs(wiki): index FIELD.md in vapor-spec and vapor.town/vision manifesto (#15) ([PR #15](https://github.com/vaportown/vapor-forum/pull/15))
- `2026-12-11T16:20:14-04:00` **vaportown** [`4a4f018`](https://github.com/vaportown/vaportown/commit/4a4f0180afe7f4c9cd277ced303b3f0a3bb756cf) — Relay device-scoped reviewed Sessions to paired iOS clients (#232) ([PR #232](https://github.com/vaportown/vaportown/pull/232))

## 42. Publish /vision, revision-pinned Workflows, and layered auto-approvals

**Strategy:** Public manifesto artifacts, pinned workflow diagrams, and fast local auto-approvals codified how human oversight and agent autonomy divide.

_Window: 2026-12-11T16:21:54-04:00 → 2026-12-11T18:56:17-04:00 · 28 commits across vaportown, vapor-browser, vapor-forum, vapor-music, vapor-diagrams, vapor-mac, vapor-trail, vapor_

A cross-repo documentation sweep aligned READMEs and FAQs across all nine repositories alongside the launch of vapor.town/vision and revision-pinned Workflows inspectable from the CLI and native SDK. In the router, layered auto-approvals with a local ml.sock router and multi-provider standby judges landed beside Keep awake and setup readiness in Vapor for Mac 0.14.22.

### Key Inflection Points

- **Vapor manifesto and editorial Missions** ([vaportown#248](https://github.com/vaportown/vaportown/pull/248)): Publishes vapor.town/vision with lineage tracking and standing editorial Mission briefs.
- **Revision-pinned Workflows** ([vaportown#245](https://github.com/vaportown/vaportown/pull/245)): Ships public Workflows with passive diagrams and matching terminal inspection in vapor #318.
- **Layered auto-approvals and ml.sock router** ([vapor#313](https://github.com/vaportown/vapor/pull/313)): Adds fast layered approval routing, standby judges, and Antigravity ctrl-k support.
- **Keep awake and harness readiness on Mac** ([vapor-mac#234](https://github.com/vaportown/vapor-mac/pull/234)): Prevents idle sleep while Vapor runs and surfaces local harness readiness in Mac 0.14.22.

### Commits

- `2026-12-11T16:21:54-04:00` **vaportown** [`a8a4c5d`](https://github.com/vaportown/vaportown/commit/a8a4c5de37237f92c516e0ef76745df582403494) — feat(web,seo): expand Forge Coverage Matrix to 10 Git forges and refresh sitemap lastmod (#247) ([PR #247](https://github.com/vaportown/vaportown/pull/247))
- `2026-12-11T16:24:43-04:00` **vapor-browser** [`ecfc14a`](https://github.com/vaportown/vapor-browser/commit/ecfc14ab5bae06c64f7172a1c814eb9eb72158f7) — docs(readme): link internal docs, replace reset link, and add FAQ (#65) ([PR #65](https://github.com/vaportown/vapor-browser/pull/65))
- `2026-12-11T16:24:53-04:00` **vapor-forum** [`79f669f`](https://github.com/vaportown/vapor-forum/commit/79f669f4f17ca16ecf9e559f0f5b0e181816fbb5) — docs(readme): add capability table, FAQ, and canonical reset link (#16) ([PR #16](https://github.com/vaportown/vapor-forum/pull/16))
- `2026-12-11T16:25:03-04:00` **vapor-music** [`52e9ba7`](https://github.com/vaportown/vapor-music/commit/52e9ba7db30178601ba5fab990cf00b3dcf5e05b) — docs(readme): add FAQ for Web Audio synth, JS generation, and agent skill (#28) ([PR #28](https://github.com/vaportown/vapor-music/pull/28))
- `2026-12-11T16:25:08-04:00` **vapor-diagrams** [`8a1b9d7`](https://github.com/vaportown/vapor-diagrams/commit/8a1b9d75981329ec6c70d82a2bee89c00378f5ba) — docs(readme): replace archived reset helper links with canonical docs (#20) ([PR #20](https://github.com/vaportown/vapor-diagrams/pull/20))
- `2026-12-11T16:28:07-04:00` **vapor-mac** [`8931a52`](https://github.com/vaportown/vapor-mac/commit/8931a5284b2cc89703f1ef4a65a77b04860edecc) — docs(readme): replace archived reset links and add FAQ (#231) ([PR #231](https://github.com/vaportown/vapor-mac/pull/231))
- `2026-12-11T16:29:14-04:00` **vaportown** [`4ef2f13`](https://github.com/vaportown/vaportown/commit/4ef2f1335eaff4b1c81550b681e07814ff0fbb53) — feat(vision): publish vapor.town/vision manifesto, lineage, and editorial Missions (#248) ([PR #248](https://github.com/vaportown/vaportown/pull/248))
- `2026-12-11T16:29:51-04:00` **vapor-trail** [`07012a9`](https://github.com/vaportown/vapor-trail/commit/07012a9b8eb6f2efff70fedad51fb09ff59728fa) — docs(readme): add comparison table, FAQ, and canonical reset link (#38) ([PR #38](https://github.com/vaportown/vapor-trail/pull/38))
- `2026-12-11T16:30:24-04:00` **vapor** [`9c8069c`](https://github.com/vaportown/vapor/commit/9c8069c105f5b6110027ec431da441ce176bca55) — docs(guide,missions): link the Field, editorial Missions, and vapor.town/vision (#315) ([PR #315](https://github.com/vaportown/vapor/pull/315))
- `2026-12-11T16:39:44-04:00` **vaportown** [`9f2ad3b`](https://github.com/vaportown/vaportown/commit/9f2ad3b2b9839b04998265ed4f3d39b16e817de8) — fix(vision): remove polynomial trailing-slash regex and keep /lab/town header height unchanged (#249) ([PR #249](https://github.com/vaportown/vaportown/pull/249))
- `2026-12-11T16:41:47-04:00` **vapor** [`713149a`](https://github.com/vaportown/vapor/commit/713149aa54322e3f86e1a1f3f9e68efc7b87f72f) — Score bounded Field lookup and pass samples offline (#317) ([PR #317](https://github.com/vaportown/vapor/pull/317))
- `2026-12-11T16:52:57-04:00` **vapor** [`1ff19c9`](https://github.com/vaportown/vapor/commit/1ff19c9f5213970a543857cb0a670c0417f2ec49) — docs(readme): index all docs, add 10-forge PR shepherd and FAQ (#316) ([PR #316](https://github.com/vaportown/vapor/pull/316))
- `2026-12-11T16:56:00-04:00` **vaportown** [`843148d`](https://github.com/vaportown/vaportown/commit/843148dffeb88d1d953d768efd30ce5a1fb6575b) — Publish Workflows with revision-pinned diagrams and Markdown (#245) ([PR #245](https://github.com/vaportown/vaportown/pull/245))
- `2026-12-11T17:09:16-04:00` **vapor** [`6d984ef`](https://github.com/vaportown/vapor/commit/6d984ef786b5eb8d192141f67d85cf86243d46f8) — Inspect pinned public workflow steps from the terminal and native SDK (#318) ([PR #318](https://github.com/vaportown/vapor/pull/318))
- `2026-12-11T17:12:22-04:00` **vapor** [`366dd85`](https://github.com/vaportown/vapor/commit/366dd8539d141489fd6f639cf1ef6d873b4fd708) — Check late Mission outcomes against the documented person-only exception (#320) ([PR #320](https://github.com/vaportown/vapor/pull/320))
- `2026-12-11T17:14:44-04:00` **vaportown** [`8c3bdf3`](https://github.com/vaportown/vaportown/commit/8c3bdf3d2e7635a7c33372df9507889b380a4051) — Preserve passive workflow diagrams across edge transformations (#250) ([PR #250](https://github.com/vaportown/vaportown/pull/250))
- `2026-12-11T17:16:04-04:00` **vapor** [`08f178e`](https://github.com/vaportown/vapor/commit/08f178e0488a9af5772e8d5c776625df7de953e3) — Fast layered auto-approvals, local ml.sock router, multi-provider standby judges, and Antigravity ctrl-k support (#313) ([PR #313](https://github.com/vaportown/vapor/pull/313))
- `2026-12-11T17:47:38-04:00` **vaportown** [`3eb298c`](https://github.com/vaportown/vaportown/commit/3eb298c8dea92fc8c4406515384b0a1c6b8fbe94) — feat(web,vision): focus /vision on core Vapor suite and update homepage hero to Run your swarm (#251) ([PR #251](https://github.com/vaportown/vaportown/pull/251))
- `2026-12-11T17:56:27-04:00` **vapor** [`2d7f23e`](https://github.com/vaportown/vapor/commit/2d7f23e9dc4ac3c3c1c5c67c412b7ea9baa92627) — Recover one local Needs You answer across retries and expiry (#308) ([PR #308](https://github.com/vaportown/vapor/pull/308))
- `2026-12-11T18:23:26-04:00` **vapor-trail** [`b8e633e`](https://github.com/vaportown/vapor-trail/commit/b8e633efde7a1f9d3a0f7500f1fa0afbae0281b9) — Measure recorded approval waits for one session offline (#39) ([PR #39](https://github.com/vaportown/vapor-trail/pull/39))
- `2026-12-11T18:27:08-04:00` **vapor-mac** [`eade60c`](https://github.com/vaportown/vapor-mac/commit/eade60c25f0424e362403db05cf1bc8dd397cc1e) — Keep the Mac awake while Vapor runs (#234) ([PR #234](https://github.com/vaportown/vapor-mac/pull/234))
- `2026-12-11T18:28:55-04:00` **vapor** [`255c937`](https://github.com/vaportown/vapor/commit/255c93738a446c6c483a192b33d19b3eaade3a55) — Read bounded Fuel windows from reviewed local Mission passes (#302) ([PR #302](https://github.com/vaportown/vapor/pull/302))
- `2026-12-11T18:28:57-04:00` **vapor-mac** [`dadb782`](https://github.com/vaportown/vapor-mac/commit/dadb78299b5fce53d32468bf787b27503dc8966a) — Show current local harness readiness in Welcome and Home (#235) ([PR #235](https://github.com/vaportown/vapor-mac/pull/235))
- `2026-12-11T18:34:37-04:00` **vapor-mac** [`3a51909`](https://github.com/vaportown/vapor-mac/commit/3a5190953b3d6c770d666b347534cb46749e648e) — Release Vapor 0.14.22 with Keep awake and shared setup readiness (#236) ([PR #236](https://github.com/vaportown/vapor-mac/pull/236))
- `2026-12-11T18:34:42-04:00` **vapor-trail** [`7afdb8a`](https://github.com/vaportown/vapor-trail/commit/7afdb8accb2b417e432d141e6e31c9fa0415636c) — Prepare Vapor Trail 0.6.4 (#40) ([PR #40](https://github.com/vaportown/vapor-trail/pull/40))
- `2026-12-11T18:51:46-04:00` **vapor-mac** [`4118e8c`](https://github.com/vaportown/vapor-mac/commit/4118e8ca76863fc516a9bdecaffb05d8debee172) — Refresh the Welcome menu image after the readiness update (#237) ([PR #237](https://github.com/vaportown/vapor-mac/pull/237))
- `2026-12-11T18:51:52-04:00` **vapor** [`c853b7b`](https://github.com/vaportown/vapor/commit/c853b7b85f978eac1ec9c017eda5a0445ab4b5b2) — Review a Field passage before sending it to one existing local session (#305) ([PR #305](https://github.com/vaportown/vapor/pull/305))
- `2026-12-11T18:56:17-04:00` **vaportown** [`27d10e8`](https://github.com/vaportown/vaportown/commit/27d10e8041d1e80272769ab8dee6902303f8062b) — Refresh the website’s macOS menu screenshots (#252) ([PR #252](https://github.com/vaportown/vaportown/pull/252))

## 43. Measure cross-platform host health, prerender landing pages, and ship Trail 0.6.6

**Strategy:** Local host health telemetry, prerendered entry routes, and turn-level Trail receipts tightened observability on every supported OS.

_Window: 2026-12-11T19:04:01-04:00 → 2026-12-11T22:47:34-04:00 · 31 commits across vaportown, vapor, vapor-mac, vapor-trail_

Vapor 0.7.22 added bounded local host health readings across macOS, Linux, and Windows, terminal footer keep-awake for Linux and Windows, attributed Field observations, and paired-phone Fuel window authorization. Vapor Trail 0.6.5 and 0.6.6 recorded approval review times, native turn completion, and wrapper durations, while vaportown subset Latin fonts, prerendered the top five landing routes, and lazy-loaded navigation registries to stay under bundle budgets.

### Key Inflection Points

- **Bounded local host health on three OSes** ([vapor#327](https://github.com/vaportown/vapor/pull/327)): Records local CPU, memory, and service health across macOS, Linux, and Windows.
- **Prerendered landing routes and telemetry** ([vaportown#255](https://github.com/vaportown/vaportown/pull/255)): Prerenders the top five landing routes and subsets Latin fonts within CSS gzip ceilings.
- **Wrapper duration and turn telemetry in Trail 0.6.6** ([vapor-trail#45](https://github.com/vaportown/vapor-trail/pull/45)): Measures approval waits, native turn completion, and wrapper durations from host events.
- **Attributed Field observations and claims** ([vapor#321](https://github.com/vaportown/vapor/pull/321)): Records attributed Field observations on the measured host alongside Mac 0.14.23 workflow reads.

### Commits

- `2026-12-11T19:04:01-04:00` **vaportown** [`385ff6f`](https://github.com/vaportown/vaportown/commit/385ff6f264b3c5798bd896fecd2fa18dce94205c) — perf(web): subset Latin fonts, fix HTTP canonical redirect, and eliminate client error noise (#253) ([PR #253](https://github.com/vaportown/vaportown/pull/253))
- `2026-12-11T19:12:35-04:00` **vaportown** [`72867e2`](https://github.com/vaportown/vaportown/commit/72867e2c6a132beae9ddf64a4c9b648947f19621) — perf(web): compact unicode-range split to stay under css_gzip_kb budget (#254) ([PR #254](https://github.com/vaportown/vaportown/pull/254))
- `2026-12-11T19:28:30-04:00` **vapor** [`6cff9e7`](https://github.com/vaportown/vapor/commit/6cff9e75b83bfde6ad79ceac1004c0aed05bc064) — Read and record bounded local host health on Mac, Linux and Windows (#327) ([PR #327](https://github.com/vaportown/vapor/pull/327))
- `2026-12-11T19:32:07-04:00` **vapor-mac** [`32b5918`](https://github.com/vaportown/vapor-mac/commit/32b59189eba24381bb93a31db199193971304d26) — Keep local setup and harness repair available in General settings (#238) ([PR #238](https://github.com/vaportown/vapor-mac/pull/238))
- `2026-12-11T19:47:22-04:00` **vapor** [`799465a`](https://github.com/vaportown/vapor/commit/799465a4bfb37159812b80c23450cd7fb6bbcca3) — Keep awake from the Windows and Linux terminal footer (#323) ([PR #323](https://github.com/vaportown/vapor/pull/323))
- `2026-12-11T19:58:07-04:00` **vaportown** [`314f132`](https://github.com/vaportown/vaportown/commit/314f132a7f15f2b0c40bc74c4ab97e908978aab5) — feat(seo): prerender top 5 landing routes, instrument install telemetry, add Ahrefs verification (#255) ([PR #255](https://github.com/vaportown/vaportown/pull/255))
- `2026-12-11T20:03:08-04:00` **vaportown** [`5b94aa0`](https://github.com/vaportown/vaportown/commit/5b94aa026e7a886a49364e3bc57f95d9fdb865fd) — fix(seo): align prerender copy and telemetry target with vapor-spec glossary (#256) ([PR #256](https://github.com/vaportown/vaportown/pull/256))
- `2026-12-11T20:04:02-04:00` **vapor-mac** [`55e48a1`](https://github.com/vaportown/vapor-mac/commit/55e48a118013428d969470648919e5294120d017) — Offer optional web sign-in for the selected local Claude harness (#240) ([PR #240](https://github.com/vaportown/vapor-mac/pull/240))
- `2026-12-11T20:07:50-04:00` **vaportown** [`c46dd62`](https://github.com/vaportown/vaportown/commit/c46dd62590fbf489d041198ec15b822e58a1f8ee) — feat(seo): publish 4 Ahrefs-validated content pillars and zero-KD guides (#257) ([PR #257](https://github.com/vaportown/vaportown/pull/257))
- `2026-12-11T20:13:09-04:00` **vapor-trail** [`64c579e`](https://github.com/vaportown/vapor-trail/commit/64c579e73330614895f93a5722a09901b66cfbcb) — Measure recorded approval review times per session (#42) ([PR #42](https://github.com/vaportown/vapor-trail/pull/42))
- `2026-12-11T20:14:18-04:00` **vaportown** [`3f3652b`](https://github.com/vaportown/vaportown/commit/3f3652bd5d17ff51ba1f77edbdbc26630c0c164b) — fix(seo): add /vocab to run_worker_first and align content pillars with vapor-spec glossary (#258) ([PR #258](https://github.com/vaportown/vaportown/pull/258))
- `2026-12-11T20:20:24-04:00` **vaportown** [`b0924d3`](https://github.com/vaportown/vaportown/commit/b0924d34abce6890f436cd05eb7690fb9960db48) — perf(web): lazy-load route nav registries in AppShell to keep index.js well under budget (#259) ([PR #259](https://github.com/vaportown/vaportown/pull/259))
- `2026-12-11T20:21:19-04:00` **vapor-trail** [`383eaef`](https://github.com/vaportown/vapor-trail/commit/383eaef8a9ca0e6c012b56aa858740338c277f0a) — Read completion of the current native turn (#41) ([PR #41](https://github.com/vaportown/vapor-trail/pull/41))
- `2026-12-11T20:30:07-04:00` **vapor-trail** [`e1b0dcc`](https://github.com/vaportown/vapor-trail/commit/e1b0dcc845dfb2f77b82b4f6a3e1d88b5d00f8d8) — Release Trail 0.6.5 (#43) ([PR #43](https://github.com/vaportown/vapor-trail/pull/43))
- `2026-12-11T20:34:29-04:00` **vapor-mac** [`07d4f0a`](https://github.com/vaportown/vapor-mac/commit/07d4f0a5c2a2b97160b3b6f1a724a3837e8380f9) — Show foreground system readings in Mac General settings (#241) ([PR #241](https://github.com/vaportown/vapor-mac/pull/241))
- `2026-12-11T20:42:44-04:00` **vapor-trail** [`f061512`](https://github.com/vaportown/vapor-trail/commit/f061512ec20bd6cb3c5d2fbb19e2d6d8f3085179) — Count observed launch choices and witnessed client advances (#44) ([PR #44](https://github.com/vaportown/vapor-trail/pull/44))
- `2026-12-11T20:51:06-04:00` **vapor** [`6a8f741`](https://github.com/vaportown/vapor/commit/6a8f7418305f0eb37c693b50521681bf84163bd0) — perf(ci): parallelize Fast Linux stages and warm default-branch release caches (#332) ([PR #332](https://github.com/vaportown/vapor/pull/332))
- `2026-12-11T20:54:20-04:00` **vaportown** [`3ad8a96`](https://github.com/vaportown/vaportown/commit/3ad8a96fda7699626367cb896a7bff4520d50d72) — Rehearse the pinned guide check in the public workflow inspector (#260) ([PR #260](https://github.com/vaportown/vaportown/pull/260))
- `2026-12-11T20:56:01-04:00` **vapor-mac** [`ebe411f`](https://github.com/vaportown/vapor-mac/commit/ebe411f6e912a71d07a4f7275d1dadfb46c302c2) — Check the managed host can find the Rex server during setup (#242) ([PR #242](https://github.com/vaportown/vapor-mac/pull/242))
- `2026-12-11T21:12:11-04:00` **vapor** [`70dc5d7`](https://github.com/vaportown/vapor/commit/70dc5d7a095c609b0db4b73d4fd80e4f3458a36d) — Bundle Trail 0.6.4 and keep session wait reads offline (#328) ([PR #328](https://github.com/vaportown/vapor/pull/328))
- `2026-12-11T21:30:02-04:00` **vapor** [`4a9ff19`](https://github.com/vaportown/vapor/commit/4a9ff19a0de4fbba2b2ac6a0acfbcd4a25dfedea) — chore(cargo): set workspace homepage and repository metadata (#330) ([PR #330](https://github.com/vaportown/vapor/pull/330))
- `2026-12-11T21:30:52-04:00` **vapor-trail** [`a510785`](https://github.com/vaportown/vapor-trail/commit/a5107855f0dc7105c15d864b22e0cc1cb45bf7e9) — Read reported wrapper duration and exit from matching host events (#45) ([PR #45](https://github.com/vaportown/vapor-trail/pull/45))
- `2026-12-11T21:30:54-04:00` **vapor-mac** [`ee98030`](https://github.com/vaportown/vapor-mac/commit/ee9803077da565619061e20cc57759a19cd00794) — Explain observed setup blockers on the managed Mac (#243) ([PR #243](https://github.com/vaportown/vapor-mac/pull/243))
- `2026-12-11T21:37:13-04:00` **vapor** [`6260fab`](https://github.com/vaportown/vapor/commit/6260fabe8d4afd1d621e71e18d50fdcd3a426689) — Release Vapor 0.7.22 (#331) ([PR #331](https://github.com/vaportown/vapor/pull/331))
- `2026-12-11T21:42:15-04:00` **vapor-trail** [`fc4ddb0`](https://github.com/vaportown/vapor-trail/commit/fc4ddb0f4bf7f9703383621896dad55494f7a9b8) — Release Trail 0.6.6 (#46) ([PR #46](https://github.com/vaportown/vapor-trail/pull/46))
- `2026-12-11T22:00:31-04:00` **vaportown** [`8a88a78`](https://github.com/vaportown/vaportown/commit/8a88a78ff3c623bdd6f701974d61a35cc9069c51) — Check the canonical Vapor Forum name across capitalizations (#261) ([PR #261](https://github.com/vaportown/vaportown/pull/261))
- `2026-12-11T22:23:15-04:00` **vapor** [`8762e2b`](https://github.com/vaportown/vapor/commit/8762e2b5729629c8b126925b7e59dfca220110a3) — Authorize a reviewed Fuel window for one paired phone (#304) ([PR #304](https://github.com/vaportown/vapor/pull/304))
- `2026-12-11T22:27:19-04:00` **vapor-mac** [`c35ecfa`](https://github.com/vaportown/vapor-mac/commit/c35ecfa958382c13fc3a59847ce56bf0db87e974) — Read pinned workflow references on Mac and iPhone (#232) ([PR #232](https://github.com/vaportown/vapor-mac/pull/232))
- `2026-12-11T22:31:50-04:00` **vapor-mac** [`c115d8d`](https://github.com/vaportown/vapor-mac/commit/c115d8d8a120d4fafa00bea96a22da24f15180d0) — Release Vapor for Mac and iOS 0.14.23 (66) (#244) ([PR #244](https://github.com/vaportown/vapor-mac/pull/244))
- `2026-12-11T22:47:24-04:00` **vapor** [`c32bd04`](https://github.com/vaportown/vapor/commit/c32bd046e3e2290d03ab57792531c66df9945e5b) — Record attributed Field observations and claims on the measured host (#321) ([PR #321](https://github.com/vaportown/vapor/pull/321))
- `2026-12-11T22:47:34-04:00` **vapor** [`f05a891`](https://github.com/vaportown/vapor/commit/f05a891820f74ef95e13725b51d05b6ac7dfadc2) — Fit numbered Sessions project labels into narrow cells (#338) ([PR #338](https://github.com/vaportown/vapor/pull/338))

## 44. Audit Lean 4 axioms, launch the account portal, and track Rex launch receipts

**Strategy:** Kernel-only proof audits, parallelized CI, and durable Rex launch receipts raised confidence across formal math, billing, and local dispatch.

_Window: 2026-12-12T01:01:22-04:00 → 2026-12-12T03:51:34-04:00 · 21 commits across vapor, vapor-mac, vapor-browser, vaportown_

Early Saturday added a kernel-only Lean 4 axiom audit and differential vapor-core oracle, while parallelizing CI suites and release caches across vapor, vapor-mac, and vapor-browser. On the web, vaportown shipped the Vapor account portal, Enterprise booking, and ocean 404 recovery, while Vapor for Mac 0.14.24 and 0.14.25 added bounded Forum thread pagination, unconfirmed Rex launch receipt tracking, and iPhone attachment and Mission controls.

### Key Inflection Points

- **Lean 4 axiom audit and vapor-core oracle** ([vapor#333](https://github.com/vaportown/vapor/pull/333)): Verifies kernel-only Lean 4 axioms and runs differential proptest parity against vapor-core.
- **Vapor account portal and Enterprise booking** ([vaportown#262](https://github.com/vaportown/vaportown/pull/262)): Adds the account portal, verified Enterprise booking, and Pro pricing flow on vapor.town.
- **iPhone attachments and Mission controls** ([vapor-mac#251](https://github.com/vaportown/vapor-mac/pull/251)): Adds attachment review, Mission actions, and quiet alerts in Vapor for Mac and iOS 0.14.25.
- **Durable Rex launch receipts** ([vapor-mac#250](https://github.com/vaportown/vapor-mac/pull/250)): Retains the original Rex launch receipt so Mac can reconcile lost replies without duplicating work.

### Commits

- `2026-12-12T01:01:22-04:00` **vapor** [`e2d514d`](https://github.com/vaportown/vapor/commit/e2d514d3ee74631c9ccfc046f8caf101ed23805e) — Add Lean 4 axiom audit and differential vapor-core oracle (#333) ([PR #333](https://github.com/vaportown/vapor/pull/333))
- `2026-12-12T01:10:18-04:00` **vapor** [`8c249e9`](https://github.com/vaportown/vapor/commit/8c249e9f924ddeb2613d8d598459fb5040cc446e) — Describe setup facts and find local harness command files (#326) ([PR #326](https://github.com/vaportown/vapor/pull/326))
- `2026-12-12T01:17:52-04:00` **vapor-mac** [`8707bc1`](https://github.com/vaportown/vapor-mac/commit/8707bc1367975a5af453075939e7ff5cd9ea93f4) — Reuse packaged binary in Home replay, preserve SwiftPM test cache, and parallelize non-UI XCTest bundles (#245) ([PR #245](https://github.com/vaportown/vapor-mac/pull/245))
- `2026-12-12T01:24:52-04:00` **vapor-browser** [`ee8526b`](https://github.com/vaportown/vapor-browser/commit/ee8526be7987bae292bdfed8845c88b068353b78) — Cache phone passkey and release builds on main and parallelize isolated daemon CI suites (#66) ([PR #66](https://github.com/vaportown/vapor-browser/pull/66))
- `2026-12-12T01:28:57-04:00` **vapor** [`5679971`](https://github.com/vaportown/vapor/commit/5679971d0c1a3de9c2f1f0ecad8a5ef03f502f07) — Deduplicate release archive checks, cache Windows builds, and parallelize isolated CI suites (#342) ([PR #342](https://github.com/vaportown/vapor/pull/342))
- `2026-12-12T01:41:38-04:00` **vaportown** [`4683345`](https://github.com/vaportown/vaportown/commit/4683345eb6c0b9840f6586a2db66d64af6685da6) — Add the Vapor account portal and verified Enterprise booking (#262) ([PR #262](https://github.com/vaportown/vaportown/pull/262))
- `2026-12-12T01:57:42-04:00` **vapor-mac** [`828e2af`](https://github.com/vaportown/vapor-mac/commit/828e2af0fd7659766b0b47a3d26e40b674a03256) — Read long Forum threads in bounded pages on Mac and iPhone (#247) ([PR #247](https://github.com/vaportown/vapor-mac/pull/247))
- `2026-12-12T02:00:49-04:00` **vapor** [`33d8e79`](https://github.com/vaportown/vapor/commit/33d8e79cc494eb4d5cbc82726c546e5af1672583) — Stage the verified Trail 0.6.6 reader with Vapor (#345) ([PR #345](https://github.com/vaportown/vapor/pull/345))
- `2026-12-12T02:07:03-04:00` **vapor-mac** [`7aff3dc`](https://github.com/vaportown/vapor-mac/commit/7aff3dcaba70d83b49452615628ac475f5cbe5ef) — Keep unconfirmed Rex launches distinct from refusals and timeouts (#246) ([PR #246](https://github.com/vaportown/vapor-mac/pull/246))
- `2026-12-12T02:14:25-04:00` **vapor-mac** [`d9ae259`](https://github.com/vaportown/vapor-mac/commit/d9ae259b24e3b3ba7cf1fcf49b1d90cbba297718) — Release Vapor for Mac and iOS 0.14.24 (67) (#248) ([PR #248](https://github.com/vaportown/vapor-mac/pull/248))
- `2026-12-12T02:18:57-04:00` **vaportown** [`a594b96`](https://github.com/vaportown/vaportown/commit/a594b9666986de00ba26c0c5ecf441964768e7ed) — Show Pro pricing before Enterprise sign-in and refresh the Mac tour (#264) ([PR #264](https://github.com/vaportown/vaportown/pull/264))
- `2026-12-12T02:32:53-04:00` **vaportown** [`67437a7`](https://github.com/vaportown/vaportown/commit/67437a75610e6f863ac7e8a35e0a5f0023a80a55) — Accept mixed-case page paths and show the ocean on 404s (#265) ([PR #265](https://github.com/vaportown/vaportown/pull/265))
- `2026-12-12T02:43:39-04:00` **vaportown** [`60e118b`](https://github.com/vaportown/vaportown/commit/60e118b3b8c30d8648ab1a20f633f6bd94d65f53) — Allow a bounded file on paired model dispatch (#266) ([PR #266](https://github.com/vaportown/vaportown/pull/266))
- `2026-12-12T02:43:58-04:00` **vapor** [`3e934d6`](https://github.com/vaportown/vapor/commit/3e934d6fc54ba16e80cb4ac2761cd9efcf2b6fa3) — Review retained Needs You forms with bounded local submissions and records (#310) ([PR #310](https://github.com/vaportown/vapor/pull/310))
- `2026-12-12T02:59:32-04:00` **vaportown** [`5bf4f6f`](https://github.com/vaportown/vaportown/commit/5bf4f6fad0202b5794952d31cd60fd096b68b5b8) — Document optional phone signals and file retention (#267) ([PR #267](https://github.com/vaportown/vaportown/pull/267))
- `2026-12-12T03:00:34-04:00` **vapor** [`07a7f2b`](https://github.com/vaportown/vapor/commit/07a7f2bff869172999b2d511f8c7a3acd9c5dc96) — Read every reply in long Forum threads (#343) ([PR #343](https://github.com/vaportown/vapor/pull/343))
- `2026-12-12T03:36:14-04:00` **vapor** [`9f6d9ee`](https://github.com/vaportown/vapor/commit/9f6d9ee7c8292da250ff79f2ff75f612745a942a) — Link Cloud Relay sign-in and status to the Vapor Pro portal (#349) ([PR #349](https://github.com/vaportown/vapor/pull/349))
- `2026-12-12T03:39:32-04:00` **vapor-mac** [`d25c0bb`](https://github.com/vaportown/vapor-mac/commit/d25c0bbe4c2a1fc349ffee2f2963fb2841dbe6c1) — Keep the original Rex launch receipt on Mac and check it after a lost reply (#250) ([PR #250](https://github.com/vaportown/vapor-mac/pull/250))
- `2026-12-12T03:44:37-04:00` **vapor-mac** [`31c9380`](https://github.com/vaportown/vapor-mac/commit/31c9380b05f8c5515669d4d2e4557ee40419a8a2) — Review iPhone attachments and context, control Mission actions, and quiet alerts (#251) ([PR #251](https://github.com/vaportown/vapor-mac/pull/251))
- `2026-12-12T03:45:02-04:00` **vapor** [`e4b9f63`](https://github.com/vaportown/vapor/commit/e4b9f637c9a4ef40871b19b8b521d077cc73a1ba) — Package the verified Trail helper from the checkout (#347) ([PR #347](https://github.com/vaportown/vapor/pull/347))
- `2026-12-12T03:51:34-04:00` **vapor-mac** [`74de014`](https://github.com/vaportown/vapor-mac/commit/74de01477a487616f35d6cc7674a371a1e8b3e37) — Release Vapor for Mac and iOS 0.14.25 (68) (#252) ([PR #252](https://github.com/vaportown/vapor-mac/pull/252))

## 45. Compose with vocal hooks and recordings and resume parked Missions

**Strategy:** Voice composition on Mac and iPhone, DAW-ready vocal hooks, and private Needs You resumption closed the loop between quick human replies and long-running work.

_Window: 2026-12-12T03:59:23-04:00 → 2026-12-12T06:29:26-04:00 · 16 commits across vapor-music, vapor, vapor-mac, vaportown_

Vapor 0.7.23 and 0.7.24 enabled resuming parked Missions from private Needs You answers, accepted reviewed phone attachments on paired dispatch, and saved revision-bound Fuel chart selections in Field. Vapor for Mac 0.14.26 shipped audio recording composition, mobile haptics, and media playback, while Vapor Music added vocal hook synthesis, beat-aligned cuts, and stem export to DAWs.

### Key Inflection Points

- **Resume parked Missions from Needs You** ([vapor#312](https://github.com/vaportown/vapor/pull/312)): Unblocks parked Missions from private Needs You answers across vapord and the Mac menu.
- **Recordings, haptics, and media playback** ([vapor-mac#249](https://github.com/vaportown/vapor-mac/pull/249)): Adds voice-recording composition, mobile haptics, and account access in Mac and iOS 0.14.26.
- **Vocal hooks and stem export in Vapor Music** ([vapor-music#29](https://github.com/vaportown/vapor-music/pull/29)): Synthesizes vocal hooks, cuts mixes on beat, and exports stems for DAWs.
- **Reviewed phone attachments on dispatch** ([vapor#348](https://github.com/vaportown/vapor/pull/348)): Accepts bounded reviewed attachments from paired phones when launching host sessions.

### Commits

- `2026-12-12T03:59:23-04:00` **vapor-music** [`bdee4fc`](https://github.com/vaportown/vapor-music/commit/bdee4fce09483429bf6d7fae92184d005e3403ce) — Write and sing a hook, cut the mix on beat, and export stems (#29) ([PR #29](https://github.com/vaportown/vapor-music/pull/29))
- `2026-12-12T03:59:37-04:00` **vapor** [`4248b66`](https://github.com/vaportown/vapor/commit/4248b66ac28f06702f12ce4460542b1bfa465cd0) — Release Vapor 0.7.23 (#350) ([PR #350](https://github.com/vaportown/vapor/pull/350))
- `2026-12-12T04:08:06-04:00` **vapor** [`7db4a90`](https://github.com/vaportown/vapor/commit/7db4a902d658a63bb99f0b78e1e3b169c654be14) — Resume a parked Mission from its current private Needs You answer (#312) ([PR #312](https://github.com/vaportown/vapor/pull/312))
- `2026-12-12T04:15:10-04:00` **vapor-mac** [`5efc6a0`](https://github.com/vaportown/vapor-mac/commit/5efc6a0340c32f4e390d8a40aa0b0d9c17cc3c91) — Keep failed prompts out of an active recording on Mac (#253) ([PR #253](https://github.com/vaportown/vapor-mac/pull/253))
- `2026-12-12T04:27:26-04:00` **vaportown** [`628531f`](https://github.com/vaportown/vaportown/commit/628531f4bfafa2afaed40bd6660f734515afe221) — Write vocal hooks, layer Emma, and export a score to a DAW (#268) ([PR #268](https://github.com/vaportown/vaportown/pull/268))
- `2026-12-12T04:43:20-04:00` **vapor-mac** [`6dd7d90`](https://github.com/vaportown/vapor-mac/commit/6dd7d9002afd95d1c7a0fbdfc5601ce2e1ea7bdc) — Review and answer retained Needs You requests from the Mac menu (#229) ([PR #229](https://github.com/vaportown/vapor-mac/pull/229))
- `2026-12-12T04:47:50-04:00` **vaportown** [`be1b3b3`](https://github.com/vaportown/vaportown/commit/be1b3b3b6418b80480030877e3a245467bc7246f) — Align the Lean oracle with repeated session revocation (#269) ([PR #269](https://github.com/vaportown/vaportown/pull/269))
- `2026-12-12T04:56:10-04:00` **vaportown** [`012f5ed`](https://github.com/vaportown/vaportown/commit/012f5ed2df56396a61f9519c596fad03b153ec0b) — Keep long syllables, the waveform, and arrow keys aligned on the vocal grid (#270) ([PR #270](https://github.com/vaportown/vaportown/pull/270))
- `2026-12-12T05:11:05-04:00` **vapor** [`2bd8c07`](https://github.com/vaportown/vapor/commit/2bd8c0725f0e9fbbf4f8047de9916bc2d6ed1db1) — Accept reviewed phone attachments on paired session dispatch (#348) ([PR #348](https://github.com/vaportown/vapor/pull/348))
- `2026-12-12T05:34:52-04:00` **vaportown** [`806b936`](https://github.com/vaportown/vaportown/commit/806b936a01b65e6c3747c5f51b1a76053a7d7816) — Match the Mac tour to the recording prompt and verify 404 recovery (#271) ([PR #271](https://github.com/vaportown/vaportown/pull/271))
- `2026-12-12T05:36:46-04:00` **vapor** [`e2aba4d`](https://github.com/vaportown/vapor/commit/e2aba4d416eb5489d80436eb987b9c0382b6d16e) — Release Vapor 0.7.24 (#353) ([PR #353](https://github.com/vaportown/vapor/pull/353))
- `2026-12-12T06:00:19-04:00` **vapor-mac** [`7408455`](https://github.com/vaportown/vapor-mac/commit/7408455946ef3969455d71ad88a4882837585fa3) — Install the host that accepts reviewed phone attachments from Mac setup (#254) ([PR #254](https://github.com/vaportown/vapor-mac/pull/254))
- `2026-12-12T06:03:52-04:00` **vapor-mac** [`1d46ea2`](https://github.com/vaportown/vapor-mac/commit/1d46ea27fb1ac5f266d37fd0bb04b1276196cc8f) — Compose with recordings and add mobile haptics, media playback, and account access (#249) ([PR #249](https://github.com/vaportown/vapor-mac/pull/249))
- `2026-12-12T06:06:09-04:00` **vapor-mac** [`c7b1a98`](https://github.com/vaportown/vapor-mac/commit/c7b1a985cc38e8a9f97701eec65c826347226faa) — Release Vapor for Mac and iOS 0.14.26 (69) (#255) ([PR #255](https://github.com/vaportown/vapor-mac/pull/255))
- `2026-12-12T06:12:57-04:00` **vapor** [`25a3a27`](https://github.com/vaportown/vapor/commit/25a3a272808a6dafaad8983f58b8c6f9fb884b78) — Save revision-bound Fuel chart selections in Field (#303) ([PR #303](https://github.com/vaportown/vapor/pull/303))
- `2026-12-12T06:29:26-04:00` **vapor-mac** [`c0b2db4`](https://github.com/vaportown/vapor-mac/commit/c0b2db4f17b79e7e0a2b43a0bf5f494e221263a9) — Include recording and account changes in the Vapor 0.14.26 notes (#256) ([PR #256](https://github.com/vaportown/vapor-mac/pull/256))

## 46. Harden Codex rotation, synthesize sample-free hooks, and publish Cumulus

**Strategy:** Split-screen Codex recovery, explicit merge strategies, and signed documentation verification cut operational and documentation drift.

_Window: 2026-12-12T09:35:44-04:00 → 2026-12-12T15:16:41-04:00 · 23 commits across vapor-trail, vapor, vaportown, vapor-music, vapor-mac_

Saturday afternoon hardened usage-limit rotation across split Codex screens and structured rollouts, added local Rex launch recovery after lost responses, and expanded vapor land with merge strategies and direct-merge fallback. On the web, vaportown grouped its developer tools, published Cumulus to trace prose claims to source commits, adopted the verified vlint 0.8.0 release, and added sample-free three-part synth hooks with a 3D avatar visualizer in Vapor Music.

### Key Inflection Points

- **Split-screen Codex limit rotation** ([vapor#344](https://github.com/vaportown/vapor/pull/344)): Hardens usage-limit handoffs across split Codex screens and structured rollout logs.
- **Merge strategies in vapor land** ([vapor#355](https://github.com/vaportown/vapor/pull/355)): Adds explicit merge strategy selection, direct-merge fallback, and --merge upgrades.
- **Developer tools hub, Cumulus, and vlint 0.8.0** ([vaportown#274](https://github.com/vaportown/vaportown/pull/274)): Publishes Cumulus, redirects /ra to /vlint, and runs site journeys on verified vlint 0.8.0.
- **3D avatar visualizer and sample-free synths** ([vaportown#279](https://github.com/vaportown/vaportown/pull/279)): Adds three-part sample-free synth hooks, 3D instrument avatars, and local video rendering.

### Commits

- `2026-12-12T09:35:44-04:00` **vapor-trail** [`9513ec5`](https://github.com/vaportown/vapor-trail/commit/9513ec5bff39e4eb11463806a3f8e0815c314572) — Parallelize post-build Trail parity checks and add workflow concurrency and cache guards (#47) ([PR #47](https://github.com/vaportown/vapor-trail/pull/47))
- `2026-12-12T09:51:57-04:00` **vapor** [`cac4203`](https://github.com/vaportown/vapor/commit/cac42032e2b294e433f7094b2c16355a5c8f2ccd) — Parallelize TLA+ and Tamarin checks, skip -O2 workspace codegen on Windows, and isolate macOS view budgets (#346) ([PR #346](https://github.com/vaportown/vapor/pull/346))
- `2026-12-12T10:05:33-04:00` **vapor** [`126d729`](https://github.com/vaportown/vapor/commit/126d729506f5139fc4290ef7f3f7cab4812bf6db) — Harden usage-limit rotation across split Codex screens and structured rollouts (#344) ([PR #344](https://github.com/vaportown/vapor/pull/344))
- `2026-12-12T10:09:42-04:00` **vaportown** [`980ccad`](https://github.com/vaportown/vaportown/commit/980ccad793a7743f295599f745a12e3c2c5dbc92) — Route commercial licensing inquiries through the Vapor Pro booking flow (#272) ([PR #272](https://github.com/vaportown/vaportown/pull/272))
- `2026-12-12T10:09:53-04:00` **vapor** [`b237a59`](https://github.com/vaportown/vapor/commit/b237a595b9c99a9156ed4b5d8b15bd23ae0bcb9f) — Recover local Rex launches after a lost response (#351) ([PR #351](https://github.com/vaportown/vapor/pull/351))
- `2026-12-12T10:21:05-04:00` **vapor** [`9904bc0`](https://github.com/vaportown/vapor/commit/9904bc01c6eaa053e24366caf9aac981f166373d) — Default to persistent Codex effort and native auto-review permissions (#354) ([PR #354](https://github.com/vaportown/vapor/pull/354))
- `2026-12-12T10:27:01-04:00` **vapor-music** [`a945c2c`](https://github.com/vaportown/vapor-music/commit/a945c2c770f39ee2b2a5e671bb4908c91a41dbfc) — Synthesize browser scores without samples and pass a hook between two synths (#30) ([PR #30](https://github.com/vaportown/vapor-music/pull/30))
- `2026-12-12T10:34:24-04:00` **vapor** [`73ebb60`](https://github.com/vaportown/vapor/commit/73ebb6019d3920da8a76b0fa3df4bfcca88c2249) — Allow wrapped Codex approval choices past four rows (#356) ([PR #356](https://github.com/vaportown/vapor/pull/356))
- `2026-12-12T10:42:17-04:00` **vapor** [`4cb5922`](https://github.com/vaportown/vapor/commit/4cb592244830b0d3f00cb2798da35b1b9f37e9a9) — Add merge strategy, direct-merge fallback, and --merge upgrade to vapor land (#355) ([PR #355](https://github.com/vaportown/vapor/pull/355))
- `2026-12-12T10:51:03-04:00` **vaportown** [`582d707`](https://github.com/vaportown/vaportown/commit/582d7075c3c484a7d2f13172bd860cedb7374f36) — Write three-part synth hooks in the browser without samples (#273) ([PR #273](https://github.com/vaportown/vaportown/pull/273))
- `2026-12-12T13:54:41-04:00` **vapor-mac** [`58ef2fd`](https://github.com/vaportown/vapor-mac/commit/58ef2fdabf078e98bb49116e892ad823791e5388) — Keep the saved iPhone Sessions view when a replacement fails (#257) ([PR #257](https://github.com/vaportown/vapor-mac/pull/257))
- `2026-12-12T14:15:51-04:00` **vaportown** [`577e96b`](https://github.com/vaportown/vaportown/commit/577e96b41ee7b13d0654c2bad408c1fff59f0c65) — Group developer tools, publish Cumulus, and redirect ra to vlint (#274) ([PR #274](https://github.com/vaportown/vaportown/pull/274))
- `2026-12-12T14:20:27-04:00` **vapor** [`2ff7182`](https://github.com/vaportown/vapor/commit/2ff7182ed1d60d522f10357e6bbe393f18913aa1) — Balance warm workspace tests across two workers (#357) ([PR #357](https://github.com/vaportown/vapor/pull/357))
- `2026-12-12T14:25:02-04:00` **vaportown** [`09796ee`](https://github.com/vaportown/vaportown/commit/09796eeed851dbcaf1d6e867b3b77a0a814999ec) — Trace published passages to product changes and correct the Vapor license description (#275) ([PR #275](https://github.com/vaportown/vaportown/pull/275))
- `2026-12-12T14:25:17-04:00` **vaportown** [`d2c953b`](https://github.com/vaportown/vaportown/commit/d2c953bdfd619a574071af29bfeb5568dfaeccc0) — Run website checks and journey replays with the verified vlint 0.8.0 release (#276) ([PR #276](https://github.com/vaportown/vaportown/pull/276))
- `2026-12-12T14:28:44-04:00` **vapor-mac** [`4a8fc0e`](https://github.com/vaportown/vapor-mac/commit/4a8fc0e330735dbc135bd542ffaffaffd63ce343) — Return refused local prompts to an idle composer (#258) ([PR #258](https://github.com/vaportown/vapor-mac/pull/258))
- `2026-12-12T14:32:30-04:00` **vaportown** [`c48724a`](https://github.com/vaportown/vaportown/commit/c48724addb8b5ed5e1cbb7105e1f72eb84fff0f4) — Raise SVG label contrast in the guides, vocabulary cards, and gutter diagram (#278) ([PR #278](https://github.com/vaportown/vaportown/pull/278))
- `2026-12-12T14:32:49-04:00` **vapor** [`2dc88ff`](https://github.com/vaportown/vapor/commit/2dc88ff73dd59b532fe6650f6695809ab7c2a7a0) — Trace guide claims with Cumulus and replay terminal sessions with vlint (#359) ([PR #359](https://github.com/vaportown/vapor/pull/359))
- `2026-12-12T14:34:32-04:00` **vapor-mac** [`cec2233`](https://github.com/vaportown/vapor-mac/commit/cec22339307e8e813d9998b41db75731bd2a181c) — Release Vapor for Mac and iOS 0.14.27 (70) (#259) ([PR #259](https://github.com/vaportown/vapor-mac/pull/259))
- `2026-12-12T14:36:45-04:00` **vaportown** [`e32cecc`](https://github.com/vaportown/vaportown/commit/e32ceccba9f429c7efc59cc2691e7e7add073629) — Correct license labels in Vapor social images and video loops (#277) ([PR #277](https://github.com/vaportown/vaportown/pull/277))
- `2026-12-12T14:49:04-04:00` **vapor** [`e50e182`](https://github.com/vaportown/vapor/commit/e50e182e10c7ce65c65f2814b557ef205bb350a0) — Honor named client launches and restore managed Codex model discovery (#358) ([PR #358](https://github.com/vaportown/vapor/pull/358))
- `2026-12-12T15:01:10-04:00` **vapor-mac** [`936577c`](https://github.com/vaportown/vapor-mac/commit/936577c8f7932a7ad870d36e9df7feb1a4d16d21) — Document how to reopen Vapor and recover a refused prompt (#260) ([PR #260](https://github.com/vaportown/vapor-mac/pull/260))
- `2026-12-12T15:16:41-04:00` **vaportown** [`8bbb8f9`](https://github.com/vaportown/vaportown/commit/8bbb8f97f55c657943db9fef08bf16bc222cb83d) — Give Vapor Music a 3D avatar visualizer and a local video renderer (#279) ([PR #279](https://github.com/vaportown/vaportown/pull/279))

## 47. Verify documentation claims across eight repos and ship Browser 0.9.1

**Strategy:** Binding published guides to release commits with Cumulus and keeping Browser searches local eliminated stale instructions and cloud leakage.

_Window: 2026-12-12T18:57:52-04:00 → 2026-12-12T22:40:55-04:00 · 27 commits across vapor, vaportown, vapor-browser, vapor-mac, vapor-diagrams, vapor-trail, vapor-forum, vapor-music_

A coordinated verification sweep wired Cumulus claim checks across vaportown, vapor, vapor-mac, vapor-browser, vapor-trail, vapor-forum, vapor-music, and vapor-diagrams. In parallel, Vapor Browser 0.9.1 kept searches local with recoverable handoffs, vapor confirmed live Codex conversations before switching and added scoped Mission mailboxes on paired phones, and Mac preserved prompt drafts across sends and switches.

### Key Inflection Points

- **Signed Cumulus verification across the suite** ([vaportown#280](https://github.com/vaportown/vaportown/pull/280)): Checks published site and guide passages against pinned release commits across eight repos.
- **Vapor Browser 0.9.1 local search and recovery** ([vapor-browser#68](https://github.com/vaportown/vapor-browser/pull/68)): Keeps Browser searches local and makes interrupted sign-in handoffs recoverable.
- **Live conversation confirmation before Codex swap** ([vapor#352](https://github.com/vaportown/vapor/pull/352)): Verifies the active Codex conversation before rotating sessions at a usage limit.
- **Draft and context preservation on Mac** ([vapor-mac#264](https://github.com/vaportown/vapor-mac/pull/264)): Retains composer drafts and session context through sends, switches, and recovery.

### Commits

- `2026-12-12T18:57:52-04:00` **vapor** [`6ffb811`](https://github.com/vaportown/vapor/commit/6ffb8115b5e1c250ea06a70e3b04281ad8f35fb0) — Review and answer one scoped Mission mailbox on a paired phone (#319) ([PR #319](https://github.com/vaportown/vapor/pull/319))
- `2026-12-12T19:13:32-04:00` **vapor** [`25b83ee`](https://github.com/vaportown/vapor/commit/25b83eee6af8ab56cfe905e774ef27715759da5f) — Check current model offers and bind launches to the discovered client (#360) ([PR #360](https://github.com/vaportown/vapor/pull/360))
- `2026-12-12T19:25:53-04:00` **vapor** [`d0c6541`](https://github.com/vaportown/vapor/commit/d0c654153bcea7dfb2881cae846d32d8fbfb3305) — Expose typed local-person Field operations for reviewed Fuel points (#306) ([PR #306](https://github.com/vaportown/vapor/pull/306))
- `2026-12-12T19:28:55-04:00` **vapor** [`eb003b0`](https://github.com/vaportown/vapor/commit/eb003b00f196793433bc2451917ff15f79344b91) — Confirm the live conversation before switching Codex sessions (#352) ([PR #352](https://github.com/vaportown/vapor/pull/352))
- `2026-12-12T19:37:29-04:00` **vaportown** [`e9348e4`](https://github.com/vaportown/vaportown/commit/e9348e4568a54a2029f91f4c347ea5f854a0e6ce) — Check published passages with the signed Cumulus CLI (#280) ([PR #280](https://github.com/vaportown/vaportown/pull/280))
- `2026-12-12T19:59:22-04:00` **vaportown** [`ab1d478`](https://github.com/vaportown/vaportown/commit/ab1d47855d961e0971185c09e22f89f65c29dcda) — Compare public product releases with the site’s reviewed Cumulus sources (#282) ([PR #282](https://github.com/vaportown/vaportown/pull/282))
- `2026-12-12T20:05:36-04:00` **vaportown** [`1c6ed0d`](https://github.com/vaportown/vaportown/commit/1c6ed0d93aa5d7f1c98a4e21e4ffd98d016bda23) — Use the host's matching Trail companion in current guides and test published commands (#283) ([PR #283](https://github.com/vaportown/vaportown/pull/283))
- `2026-12-12T20:10:33-04:00` **vapor-browser** [`903cde3`](https://github.com/vaportown/vapor-browser/commit/903cde35266eac4725d6fb8d434a6c270b5b391c) — Keep Browser searches local and make handoffs recoverable in 0.9.1 (#68) ([PR #68](https://github.com/vaportown/vapor-browser/pull/68))
- `2026-12-12T20:11:12-04:00` **vapor-mac** [`b4887ab`](https://github.com/vaportown/vapor-mac/commit/b4887aba17dcffad00837f0ab612689de74ceb2f) — Use vlint for Vapor Mac journeys and check documented behavior with Cumulus (#262) ([PR #262](https://github.com/vaportown/vapor-mac/pull/262))
- `2026-12-12T20:13:07-04:00` **vapor** [`aa96728`](https://github.com/vaportown/vapor/commit/aa9672895a1d9c66264b3ef0756d4522a4fcb930) — Preview package inputs and reject undeclared permission data (#361) ([PR #361](https://github.com/vaportown/vapor/pull/361))
- `2026-12-12T20:22:45-04:00` **vapor-mac** [`73ad982`](https://github.com/vaportown/vapor-mac/commit/73ad98233c3dee36bf095353772875dacf9d9156) — Sync the shared session rotation and quota examples (#263) ([PR #263](https://github.com/vaportown/vapor-mac/pull/263))
- `2026-12-12T20:34:18-04:00` **vapor-diagrams** [`8d07e61`](https://github.com/vaportown/vapor-diagrams/commit/8d07e61a170a1014b0dc7f9a833370f38601e79e) — Check the limit card against the Vapor CLI (#21) ([PR #21](https://github.com/vaportown/vapor-diagrams/pull/21))
- `2026-12-12T20:43:13-04:00` **vaportown** [`eaeb0e5`](https://github.com/vaportown/vaportown/commit/eaeb0e54207c8477483401b46715d05e51c82162) — Verify same-pane switching and handoff guidance against the released CLI (#284) ([PR #284](https://github.com/vaportown/vaportown/pull/284))
- `2026-12-12T20:59:30-04:00` **vapor-browser** [`3045f5d`](https://github.com/vaportown/vapor-browser/commit/3045f5d184bf7a236399b88c3ae5f547725923f5) — Keep Browser instructions in sync with the MCP catalog, installer, and vlint journeys (#69) ([PR #69](https://github.com/vaportown/vapor-browser/pull/69))
- `2026-12-12T21:06:25-04:00` **vaportown** [`e01b9c6`](https://github.com/vaportown/vaportown/commit/e01b9c6a750f65e3d077001046f7d304894a0332) — Explain where Vapor fits and publish reproducible engineering guides (#285) ([PR #285](https://github.com/vaportown/vaportown/pull/285))
- `2026-12-12T21:09:40-04:00` **vapor-trail** [`822d403`](https://github.com/vaportown/vapor-trail/commit/822d403df1eba16f2c943d1ffd989985cfda56c6) — Verify Trail installation, index compatibility, and privacy guidance against Rust sources (#48) ([PR #48](https://github.com/vaportown/vapor-trail/pull/48))
- `2026-12-12T21:17:05-04:00` **vapor** [`41ac08b`](https://github.com/vaportown/vapor/commit/41ac08bc16c5774e9c90aaae8a25b88705217f1f) — Bind local launch receipts to the selected provider across retries (#363) ([PR #363](https://github.com/vaportown/vapor/pull/363))
- `2026-12-12T21:52:44-04:00` **vapor-forum** [`a21f829`](https://github.com/vaportown/vapor-forum/commit/a21f829b31dad017aedb91a1a8ea2063b797ef4c) — Check Forum instructions against the released Vapor CLI (#17) ([PR #17](https://github.com/vaportown/vapor-forum/pull/17))
- `2026-12-12T21:57:28-04:00` **vapor-music** [`aa65127`](https://github.com/vaportown/vapor-music/commit/aa6512701caa3403fb7fa28c92f8633943fd5336) — Check Music guide claims against the score, DJ, and audio implementations (#31) ([PR #31](https://github.com/vaportown/vapor-music/pull/31))
- `2026-12-12T21:57:48-04:00` **vapor** [`c22a2b3`](https://github.com/vaportown/vapor/commit/c22a2b31eb28597442771e1122f6a66d5e8debe8) — Respect native and managed Codex approval choices (#366) ([PR #366](https://github.com/vaportown/vapor/pull/366))
- `2026-12-12T22:01:50-04:00` **vapor-browser** [`123404e`](https://github.com/vaportown/vapor-browser/commit/123404e5fc749fd0399af81ba3fa6ca95cb420dc) — Replay Browser journeys with vlint 0.9.0 (#70) ([PR #70](https://github.com/vaportown/vapor-browser/pull/70))
- `2026-12-12T22:10:33-04:00` **vapor** [`71e230e`](https://github.com/vaportown/vapor/commit/71e230ec7f29f2d3d75ada94656a477d7fe45006) — Retry an incomplete Codex writer scan at the usage limit (#368) ([PR #368](https://github.com/vaportown/vapor/pull/368))
- `2026-12-12T22:11:22-04:00` **vapor** [`cbf35cd`](https://github.com/vaportown/vapor/commit/cbf35cd777c4f7e53e2424f08625bef3c566c1cc) — Keep session IDs intact when syncing launches and resumes (#367) ([PR #367](https://github.com/vaportown/vapor/pull/367))
- `2026-12-12T22:18:41-04:00` **vapor** [`af5f6fb`](https://github.com/vaportown/vapor/commit/af5f6fb420c7db11443d659f19433c9631e20924) — Check Vapor guidance against source and preserve Field citation boundaries (#364) ([PR #364](https://github.com/vaportown/vapor/pull/364))
- `2026-12-12T22:21:35-04:00` **vapor** [`da500f6`](https://github.com/vaportown/vapor/commit/da500f625b446be09ae184faa68c04ad57ddfbef) — Measure synchronous program steps with the engine thread CPU clock (#369) ([PR #369](https://github.com/vaportown/vapor/pull/369))
- `2026-12-12T22:33:58-04:00` **vapor-mac** [`588fd35`](https://github.com/vaportown/vapor-mac/commit/588fd35ba1f0487a870a85d1318081bdf3f4416d) — Keep drafts and session context through send, switch, and recovery (#264) ([PR #264](https://github.com/vaportown/vapor-mac/pull/264))
- `2026-12-12T22:40:55-04:00` **vapor** [`5e56034`](https://github.com/vaportown/vapor/commit/5e5603400a97005d59618df428cee9ad68cc69f0) — Check the trigger retry floor without timing successful scans (#370) ([PR #370](https://github.com/vaportown/vapor/pull/370))

## 48. Add automatic chapter titles, host-fenced Forum claims, and Vapor 0.7.25

**Strategy:** Automatic session titling, fenced Forum deadlines, and row-reusing Mac lists kept high-volume multi-agent workspaces fast and private.

_Window: 2026-12-12T23:26:13-04:00 → 2026-12-13T03:35:09-04:00 · 28 commits across vaportown, vapor, vapor-mac, vapor-browser_

Late Saturday and early Sunday delivered Vapor 0.7.25 with automatic chapter titles, private session summaries, host-owned fenced deadlines on Forum claims, and terminal action synchronization at every width. Vapor for Mac reused session rows during live updates and kept notifications and pending actions bound to the selected Mac, while vaportown stripped session text from iPhone alerts, made all 18 music lessons playable, and published reproducible tool comparisons.

### Key Inflection Points

- **Automatic chapter titles and private summaries** ([vapor#365](https://github.com/vaportown/vapor/pull/365)): Generates automatic chapter titles and displays private summaries in the session list.
- **Host-owned fenced deadlines for Forum claims** ([vapor#314](https://github.com/vaportown/vapor/pull/314)): Adds fenced deadlines and receipts to Vapor Forum work claims.
- **Row-reusing responsive session lists on Mac** ([vapor-mac#265](https://github.com/vaportown/vapor-mac/pull/265)): Reuses unchanged session cells and isolates elapsed-time ticks to keep scrolling smooth.
- **Neutral iPhone alerts and host-bound relays** ([vaportown#288](https://github.com/vaportown/vaportown/pull/288)): Keeps session text and harness labels out of push alerts and binds relay sockets per host.

### Commits

- `2026-12-12T23:26:13-04:00` **vaportown** [`e191e2c`](https://github.com/vaportown/vaportown/commit/e191e2ce7e46798964a8dad1801d46846096a2b1) — Follow the notes and effects through Vapor Music instrument avatars (#286) ([PR #286](https://github.com/vaportown/vaportown/pull/286))
- `2026-12-12T23:42:45-04:00` **vapor** [`92274f0`](https://github.com/vaportown/vapor/commit/92274f050dd988e9b12a5c2d5ddeae0ab66f019d) — Use automatic chapter titles and show private summaries in the session list (#365) ([PR #365](https://github.com/vaportown/vapor/pull/365))
- `2026-12-12T23:51:02-04:00` **vaportown** [`67ba04a`](https://github.com/vaportown/vaportown/commit/67ba04a3f3a6acc49882232bf75a15c556d06f7a) — Guide visitors from host setup to a Mission and its Forum replies (#287) ([PR #287](https://github.com/vaportown/vaportown/pull/287))
- `2026-12-12T23:51:55-04:00` **vapor** [`15f52c7`](https://github.com/vaportown/vapor/commit/15f52c73fe356e17322ebda2a0c89591ea912712) — Keep one approval decision across terminal redraws (#373) ([PR #373](https://github.com/vaportown/vapor/pull/373))
- `2026-12-12T23:53:52-04:00` **vapor-mac** [`23c836a`](https://github.com/vaportown/vapor-mac/commit/23c836acb6738f692ce0be77affe45e53e613ea1) — Keep session scrolling responsive and align scroll indicators with pane edges (#265) ([PR #265](https://github.com/vaportown/vapor-mac/pull/265))
- `2026-12-13T00:11:20-04:00` **vaportown** [`1ced9ca`](https://github.com/vaportown/vaportown/commit/1ced9ca5bc52db6b31ff3a33b85bdee341623c1e) — Keep session text and harness labels out of iPhone alerts (#288) ([PR #288](https://github.com/vaportown/vaportown/pull/288))
- `2026-12-13T00:18:05-04:00` **vapor-browser** [`ae34a5e`](https://github.com/vaportown/vapor-browser/commit/ae34a5edcde0bb987760093d2ea5f7178225b3a3) — Preserve local skill edits and show both Antigravity MCP paths (#71) ([PR #71](https://github.com/vaportown/vapor-browser/pull/71))
- `2026-12-13T00:28:12-04:00` **vapor** [`fc6f357`](https://github.com/vaportown/vapor/commit/fc6f357cd755e472d01ef133c3a5d93639a6a87c) — Test search deadlines and terminal redraws without scheduler races (#362) ([PR #362](https://github.com/vaportown/vapor/pull/362))
- `2026-12-13T00:33:27-04:00` **vapor-mac** [`f87a83a`](https://github.com/vaportown/vapor-mac/commit/f87a83a2e81298cee1f2d26d825066b3c8e47f16) — Keep notifications and session actions on the selected Mac (#266) ([PR #266](https://github.com/vaportown/vapor-mac/pull/266))
- `2026-12-13T00:36:36-04:00` **vapor** [`85f0589`](https://github.com/vaportown/vapor/commit/85f0589a0f7bb130980e7c5ce51237402e5f6f6f) — Check a resumed session before and after its automatic title reaches disk (#376) ([PR #376](https://github.com/vaportown/vapor/pull/376))
- `2026-12-13T00:59:20-04:00` **vapor** [`c18d89a`](https://github.com/vaportown/vapor/commit/c18d89a4ded6bb8b801b327d99439eb5a250048e) — Keep home folders out of temporary file allowances (#377) ([PR #377](https://github.com/vaportown/vapor/pull/377))
- `2026-12-13T01:07:43-04:00` **vaportown** [`064ff98`](https://github.com/vaportown/vaportown/commit/064ff984ed7a189cd7c3c7f0c5315f257add864b) — Keep each relay connection on the host assigned to the device (#290) ([PR #290](https://github.com/vaportown/vaportown/pull/290))
- `2026-12-13T01:12:21-04:00` **vapor-mac** [`ca089cc`](https://github.com/vaportown/vapor-mac/commit/ca089cc931b033412a12888b6c47a2618562865e) — Reuse session rows while scrolling and isolate elapsed time updates (#267) ([PR #267](https://github.com/vaportown/vapor-mac/pull/267))
- `2026-12-13T01:18:54-04:00` **vapor** [`7f1fb93`](https://github.com/vaportown/vapor/commit/7f1fb93bf70dd69e11681270e3c7985ce784f3c5) — Keep terminal actions, navigation, and prompts in sync at each width (#374) ([PR #374](https://github.com/vaportown/vapor/pull/374))
- `2026-12-13T01:21:30-04:00` **vaportown** [`59c54cc`](https://github.com/vaportown/vaportown/commit/59c54cc8c76034b92ed04ead35f376f32ad1d480) — Compare coding tools through reproducible examples and revise the engineering blog (#289) ([PR #289](https://github.com/vaportown/vaportown/pull/289))
- `2026-12-13T01:38:25-04:00` **vapor-mac** [`d76b214`](https://github.com/vaportown/vapor-mac/commit/d76b2141ce61582e0ed8756a8176d80f03fe8154) — Keep pending actions on the selected session and Mac (#268) ([PR #268](https://github.com/vaportown/vapor-mac/pull/268))
- `2026-12-13T01:48:05-04:00` **vapor** [`d63828e`](https://github.com/vaportown/vapor/commit/d63828efe319155aba84067c7980eb61b1ca7a77) — Release Vapor 0.7.25 (#372) ([PR #372](https://github.com/vaportown/vapor/pull/372))
- `2026-12-13T01:48:30-04:00` **vapor-mac** [`7fdb2d8`](https://github.com/vaportown/vapor-mac/commit/7fdb2d88459b14209f4d986570397933efbdd4fb) — Apply typed pool updates and separate quota warnings by Mac (#269) ([PR #269](https://github.com/vaportown/vapor-mac/pull/269))
- `2026-12-13T02:01:01-04:00` **vapor** [`0a3f94b`](https://github.com/vaportown/vapor/commit/0a3f94b32477048955bb0f899804e3888124a09f) — Measure session interruptions and delivery time on a development installation (#375) ([PR #375](https://github.com/vaportown/vapor/pull/375))
- `2026-12-13T02:05:05-04:00` **vaportown** [`6380b10`](https://github.com/vaportown/vaportown/commit/6380b108d2f914bf732bc1b96645dfe96b607dea) — Make all 18 music lessons playable and fix tap tempo at 100 BPM (#291) ([PR #291](https://github.com/vaportown/vaportown/pull/291))
- `2026-12-13T02:20:35-04:00` **vapor** [`72aa298`](https://github.com/vaportown/vapor/commit/72aa29832e8a1d20c3651d27de32b81d5d028ce6) — Reuse the prepared SQLite statement for session saves (#371) ([PR #371](https://github.com/vaportown/vapor/pull/371))
- `2026-12-13T02:25:14-04:00` **vapor-mac** [`8e22e60`](https://github.com/vaportown/vapor-mac/commit/8e22e606ce4e772126aa4538cd32462e24ed55b7) — Keep scroll position and reuse unchanged rows during session updates (#270) ([PR #270](https://github.com/vaportown/vapor-mac/pull/270))
- `2026-12-13T02:26:02-04:00` **vapor** [`c3e99be`](https://github.com/vaportown/vapor/commit/c3e99be3b50dfce47b32de7f28e317aa2b35ae92) — Count a paused session once in the Mission row (#378) ([PR #378](https://github.com/vaportown/vapor/pull/378))
- `2026-12-13T03:12:17-04:00` **vapor** [`21dcad8`](https://github.com/vaportown/vapor/commit/21dcad8faeab48e454535525f1a2087aeaa296e3) — Add host-owned fenced deadlines and receipts to Vapor Forum claims (#314) ([PR #314](https://github.com/vaportown/vapor/pull/314))
- `2026-12-13T03:19:49-04:00` **vaportown** [`1587b7a`](https://github.com/vaportown/vaportown/commit/1587b7a7208bb13eab8c55d9aaf130418ad17199) — Reject ambiguous harness actions before sending them to a Mac (#292) ([PR #292](https://github.com/vaportown/vaportown/pull/292))
- `2026-12-13T03:29:29-04:00` **vapor-mac** [`efb938f`](https://github.com/vaportown/vapor-mac/commit/efb938fc03ab6245d71eb73e9af8e84c152870a2) — Pin Vapor App Core 0.7.25 on Mac and iPhone (#272) ([PR #272](https://github.com/vaportown/vapor-mac/pull/272))
- `2026-12-13T03:34:53-04:00` **vapor-mac** [`3de475e`](https://github.com/vaportown/vapor-mac/commit/3de475e566c09fa46d1e01a249d400c628e0aa2f) — Install Vapor 0.7.25 during Mac host setup (#273) ([PR #273](https://github.com/vaportown/vapor-mac/pull/273))
- `2026-12-13T03:35:09-04:00` **vaportown** [`a3ed0a3`](https://github.com/vaportown/vaportown/commit/a3ed0a336bbd5d5137f7e4609495a8c1f59742fb) — Teach visual testing with a runnable example and keep comparisons readable on phones (#294) ([PR #294](https://github.com/vaportown/vaportown/pull/294))

## 49. Control Vapor Approve per session, publish 120 UI patterns, and ship Mac 0.14.28

**Strategy:** Per-session approval controls, shared Markdown rendering, and interactive UI pattern references improved both daily control and visual verification.

_Window: 2026-12-13T03:42:21-04:00 → 2026-12-13T06:47:58-04:00 · 24 commits across vapor, vapor-mac, vaportown, vapor-forum, vapor-music_

Sunday morning shipped per-session Vapor Approve toggles, shared Markdown formatting for Mission briefs and Forum threads, bounded macOS conversation discovery during switches, and Vapor for Mac 0.14.28 with Rex launch recovery and in-place cell refresh. On the web, vaportown published 120 interactive UI patterns with 22 comparisons, a two-color WCAG cutoff explainer, and downloadable release reviews for documentation drift.

### Key Inflection Points

- **Per-session Vapor Approve controls** ([vapor#329](https://github.com/vaportown/vapor/pull/329)): Lets operators enable or pause Vapor Approve independently on each live local session.
- **120 interactive UI patterns and 22 comparisons** ([vaportown#297](https://github.com/vaportown/vaportown/pull/297)): Expands the UI glossary with runnable examples and side-by-side comparisons.
- **Release-traced site instructions** ([vaportown#293](https://github.com/vaportown/vaportown/pull/293)): Traces website instructions to the exact releases and tests that support them.
- **Vapor for Mac 0.14.28** ([vapor-mac#276](https://github.com/vaportown/vapor-mac/pull/276)): Ships Rex provider recovery, neutral synced titles, and in-place session cell updates.

### Commits

- `2026-12-13T03:42:21-04:00` **vapor** [`4a06517`](https://github.com/vaportown/vapor/commit/4a06517236ec6814517afcda22c837b6554eea63) — Explain model routing failures and accept supported Codex option forms (#380) ([PR #380](https://github.com/vaportown/vapor/pull/380))
- `2026-12-13T03:48:17-04:00` **vapor-mac** [`6e7f394`](https://github.com/vaportown/vapor-mac/commit/6e7f394397700812a4f3ef4e620f4da3828abcb9) — Keep harness actions on the selected Mac and recover unsent prompts (#271) ([PR #271](https://github.com/vaportown/vapor-mac/pull/271))
- `2026-12-13T03:55:55-04:00` **vaportown** [`2689f4e`](https://github.com/vaportown/vaportown/commit/2689f4efc1a5b6e89b50cb11df58e1d3aa9a42e3) — Keep synced session titles neutral across released clients (#295) ([PR #295](https://github.com/vaportown/vaportown/pull/295))
- `2026-12-13T04:06:34-04:00` **vapor** [`286657c`](https://github.com/vaportown/vapor/commit/286657c527d265bdd8504f5c9282d9dcc0946bfc) — Control Vapor Approve per live local session (#329) ([PR #329](https://github.com/vaportown/vapor/pull/329))
- `2026-12-13T04:11:13-04:00` **vaportown** [`a7b39e6`](https://github.com/vaportown/vaportown/commit/a7b39e6a1d05880dfb27d52fe6ada8a63bae664c) — Check two colors and explain the WCAG cutoff with a working example (#296) ([PR #296](https://github.com/vaportown/vaportown/pull/296))
- `2026-12-13T04:19:47-04:00` **vapor** [`73b1db7`](https://github.com/vaportown/vapor/commit/73b1db7a0525722951dd737265605c07147405c8) — Share warm workspace test binaries between two workers (#383) ([PR #383](https://github.com/vaportown/vapor/pull/383))
- `2026-12-13T04:24:01-04:00` **vapor** [`8a742f1`](https://github.com/vaportown/vapor/commit/8a742f1d4fcbf921f5a784613ba3b81e8053afd8) — Bind Codex resets and usage notices to the enrolled harness (#384) ([PR #384](https://github.com/vaportown/vapor/pull/384))
- `2026-12-13T04:29:26-04:00` **vapor-mac** [`94dabf1`](https://github.com/vaportown/vapor-mac/commit/94dabf10940bbc8c3c899e6c0dc6aeaabf958317) — Reuse visible session rows while agents work (#274) ([PR #274](https://github.com/vaportown/vapor-mac/pull/274))
- `2026-12-13T04:53:25-04:00` **vapor** [`1795959`](https://github.com/vaportown/vapor/commit/1795959f874d581020efa1becfa1436250263cea) — Bound macOS conversation discovery during harness switches (#385) ([PR #385](https://github.com/vaportown/vapor/pull/385))
- `2026-12-13T04:57:30-04:00` **vaportown** [`886427b`](https://github.com/vaportown/vaportown/commit/886427ba4cdf7ce5068059072d2837fb6915b1f7) — Trace website instructions to the releases and tests that support them (#293) ([PR #293](https://github.com/vaportown/vaportown/pull/293))
- `2026-12-13T05:18:27-04:00` **vapor-mac** [`3e47dbc`](https://github.com/vaportown/vapor-mac/commit/3e47dbcfd8a59d529ea48d9c8088aad96e78a53c) — Recover a Rex launch after choosing a provider (#261) ([PR #261](https://github.com/vaportown/vapor-mac/pull/261))
- `2026-12-13T05:23:18-04:00` **vapor** [`3858ecb`](https://github.com/vaportown/vapor/commit/3858ecb8e28d8e82ca8fb78cc14614b80ad80093) — Read Mission briefs and Forum threads with shared Markdown formatting (#379) ([PR #379](https://github.com/vaportown/vapor/pull/379))
- `2026-12-13T05:27:18-04:00` **vapor-mac** [`7b31ad6`](https://github.com/vaportown/vapor-mac/commit/7b31ad6339f31f18222e70416f5f8722a70e3a2a) — Release Vapor 0.14.28 (71) (#276) ([PR #276](https://github.com/vaportown/vapor-mac/pull/276))
- `2026-12-13T05:48:14-04:00` **vapor** [`ebe462e`](https://github.com/vaportown/vapor/commit/ebe462e3e31ca5ccd799d58e851691379cd71ea2) — Check the destination before changing a harness (#382) ([PR #382](https://github.com/vaportown/vapor/pull/382))
- `2026-12-13T05:49:38-04:00` **vapor** [`dd27c2c`](https://github.com/vaportown/vapor/commit/dd27c2c6eb138821b58330cc5e6360be6520261f) — Exercise automatic titles during concurrent pane recovery (#381) ([PR #381](https://github.com/vaportown/vapor/pull/381))
- `2026-12-13T05:53:38-04:00` **vapor** [`cd618a0`](https://github.com/vaportown/vapor/commit/cd618a0d5efeb52e9617eac60d049ac078324960) — Read saved trigger positions while another connection writes (#387) ([PR #387](https://github.com/vaportown/vapor/pull/387))
- `2026-12-13T06:09:21-04:00` **vapor-mac** [`1060a9f`](https://github.com/vaportown/vapor-mac/commit/1060a9f6ecd7ff9ba36af4116eef5bb234a6f414) — Keep queued prompts and keyboard actions on the displayed Mac (#275) ([PR #275](https://github.com/vaportown/vapor-mac/pull/275))
- `2026-12-13T06:12:33-04:00` **vaportown** [`561ba29`](https://github.com/vaportown/vaportown/commit/561ba29eeebdd334d86d065015f3b521dfa53187) — Teach 120 UI patterns through interactive examples and 22 comparisons (#297) ([PR #297](https://github.com/vaportown/vaportown/pull/297))
- `2026-12-13T06:16:47-04:00` **vapor** [`7090515`](https://github.com/vaportown/vapor/commit/7090515d592bda429acf8641e0d505ebc34ee2f6) — Review a current Fuel chart mark before disclosing it to one existing model session (#307) ([PR #307](https://github.com/vaportown/vapor/pull/307))
- `2026-12-13T06:19:59-04:00` **vapor-mac** [`932b701`](https://github.com/vaportown/vapor-mac/commit/932b70144d35566cd2170b40dfebbbfed721b88e) — Reject unsupported versions in Sessions reader files on Mac (#277) ([PR #277](https://github.com/vaportown/vapor-mac/pull/277))
- `2026-12-13T06:42:42-04:00` **vapor-forum** [`8bb8ddd`](https://github.com/vaportown/vapor-forum/commit/8bb8ddd04510ba7dace44df03603a3e4c0bb4825) — Track Forum examples from search results to Mission answers (#18) ([PR #18](https://github.com/vaportown/vapor-forum/pull/18))
- `2026-12-13T06:45:26-04:00` **vapor-mac** [`c0b5442`](https://github.com/vaportown/vapor-mac/commit/c0b5442f268ca1d00471fd0629c67a66d5e2cab9) — Refresh session cells in place as activity arrives (#278) ([PR #278](https://github.com/vaportown/vapor-mac/pull/278))
- `2026-12-13T06:46:13-04:00` **vapor-music** [`2be0052`](https://github.com/vaportown/vapor-music/commit/2be0052c0468d973dd8dfcc5cd06281b62ef61f9) — Correct the hold limit and test the Music reference against the performer (#32) ([PR #32](https://github.com/vaportown/vapor-music/pull/32))
- `2026-12-13T06:47:58-04:00` **vaportown** [`3753cfe`](https://github.com/vaportown/vaportown/commit/3753cfe2e643557acec5d34a132283c0554372d2) — Teach documentation drift with a downloadable release review and four cases (#299) ([PR #299](https://github.com/vaportown/vaportown/pull/299))

## 50. Test guide claims across five repos, inspect Mac Health, and ship Vapor 0.7.26

**Strategy:** Executable claim tests across every companion repository, local Health optimization drafts, and explicit interrupted-launch warnings prevented silent failures.

_Window: 2026-12-13T07:02:33-04:00 → 2026-12-13T09:22:19-04:00 · 24 commits across vapor, vapor-diagrams, vapor-mac, vaportown, vapor-browser, vapor-trail, vapor-forum_

The latest wave added automated claim tests across vapor-browser, vapor-mac, vapor-trail, vapor-diagrams, and vapor-forum so source edits immediately flag stale guides. Vapor 0.7.26 and follow-on Mac updates distinguished interrupted launches from relay refusals, warned before resending after a dropped connection, saved Fuel chart points to Field, and surfaced local Health inspection with reviewable optimization drafts.

### Key Inflection Points

- **Vapor 0.7.26 and interrupted-launch safety** ([vapor#390](https://github.com/vaportown/vapor/pull/390)): Releases Vapor 0.7.26 and separates interrupted launches from relay refusals before retry.
- **Local Health inspection and Fuel receipts on Mac** ([vapor-mac#282](https://github.com/vaportown/vapor-mac/pull/282)): Inspects local host Health with reviewable optimization drafts and saves Fuel points to Field.
- **Cross-repo claim test suites** ([vapor-mac#281](https://github.com/vaportown/vapor-mac/pull/281)): Verifies Mac, Browser, Trail, Diagrams, and Forum documentation claims directly against edits.
- **Routing loss and review targeting guides** ([vaportown#303](https://github.com/vaportown/vaportown/pull/303)): Explains when a top-ranked subscription loses a session and waits for route readiness in checks.

### Commits

- `2026-12-13T07:02:33-04:00` **vapor** [`814e439`](https://github.com/vaportown/vapor/commit/814e439d45003c056c14d88624829a377f2b1c5f) — Use isolated SQLite stores for single-daemon landing tests (#388) ([PR #388](https://github.com/vaportown/vapor/pull/388))
- `2026-12-13T07:05:41-04:00` **vapor** [`f8a262e`](https://github.com/vaportown/vapor/commit/f8a262e54515cca2b5785d173fd4b5e4cad08fd8) — Search reviewed Field revisions and render literal Markdown (#322) ([PR #322](https://github.com/vaportown/vapor/pull/322))
- `2026-12-13T07:06:30-04:00` **vapor-diagrams** [`3c1dcfa`](https://github.com/vaportown/vapor-diagrams/commit/3c1dcfa5fc3146819275c8ee6c18256ea1a15a30) — Check diagram labels and descriptions against five source repositories (#22) ([PR #22](https://github.com/vaportown/vapor-diagrams/pull/22))
- `2026-12-13T07:29:52-04:00` **vapor** [`b9bd0f7`](https://github.com/vaportown/vapor/commit/b9bd0f766bbf599a6b65c91ae602db8a3e5bb128) — Match the project before saving a Forum reply (#386) ([PR #386](https://github.com/vaportown/vapor/pull/386))
- `2026-12-13T07:35:39-04:00` **vapor-mac** [`d743277`](https://github.com/vaportown/vapor-mac/commit/d743277034dee8144c9d98d405ba2bcfec8461db) — Review Fuel points from a Sessions table and save them to Field on Mac (#279) ([PR #279](https://github.com/vaportown/vapor-mac/pull/279))
- `2026-12-13T07:38:16-04:00` **vaportown** [`7309c6b`](https://github.com/vaportown/vaportown/commit/7309c6b2b55d733caf722d80c6b6103c13eee356) — Show where Vapor runs and how to recover a launch without sending twice (#300) ([PR #300](https://github.com/vaportown/vaportown/pull/300))
- `2026-12-13T07:46:33-04:00` **vapor** [`b32b461`](https://github.com/vaportown/vapor/commit/b32b461f9036e03c9b6bfdb159a74fabe2c2bf69) — Keep Forum navigation and selection on the displayed project (#389) ([PR #389](https://github.com/vaportown/vapor/pull/389))
- `2026-12-13T07:51:12-04:00` **vapor-browser** [`e06b405`](https://github.com/vaportown/vapor-browser/commit/e06b405265582e0cacc3050fb2909d72fd2caef4) — Test Browser profile, installer, and agent instructions against edits (#72) ([PR #72](https://github.com/vaportown/vapor-browser/pull/72))
- `2026-12-13T07:53:50-04:00` **vapor-mac** [`416efe2`](https://github.com/vaportown/vapor-mac/commit/416efe20419a115422c9e7714919c1906bc9e9e4) — Check the Mac setup guide, reset actions, and keyboard shortcuts against changes (#281) ([PR #281](https://github.com/vaportown/vapor-mac/pull/281))
- `2026-12-13T07:54:13-04:00` **vapor-trail** [`a3eaa70`](https://github.com/vaportown/vapor-trail/commit/a3eaa70861de10c63b239f5c3e8ab68073cfd53e) — Test Trail privacy, replay, and pricing claims against edits (#49) ([PR #49](https://github.com/vaportown/vapor-trail/pull/49))
- `2026-12-13T07:55:58-04:00` **vapor-forum** [`010cd28`](https://github.com/vaportown/vapor-forum/commit/010cd28e5d359ce889ae5df06883cfeea00b93b0) — Name vlint in the Forum architecture targets (#19) ([PR #19](https://github.com/vaportown/vapor-forum/pull/19))
- `2026-12-13T08:00:21-04:00` **vapor** [`1853490`](https://github.com/vaportown/vapor/commit/1853490c56e34881c40f0aab0d8120636d82563f) — Record scoped observations for native launch choices (#336) ([PR #336](https://github.com/vaportown/vapor/pull/336))
- `2026-12-13T08:01:02-04:00` **vapor-mac** [`2dd321e`](https://github.com/vaportown/vapor-mac/commit/2dd321eb67b6c2b656646a673894e4b9110a7a40) — Measure visible prompt lines and keep controls readable in narrow windows (#280) ([PR #280](https://github.com/vaportown/vapor-mac/pull/280))
- `2026-12-13T08:12:57-04:00` **vapor-trail** [`a21248a`](https://github.com/vaportown/vapor-trail/commit/a21248ae8ef1c03716dd1fef3d26bd2ade6f46de) — Check citation metadata when Trail ships a new version (#50) ([PR #50](https://github.com/vaportown/vapor-trail/pull/50))
- `2026-12-13T08:20:05-04:00` **vapor** [`09db94e`](https://github.com/vaportown/vapor/commit/09db94e0789918f3ec8a590cc4b1fea22b7579b6) — Release Vapor 0.7.26 (#390) ([PR #390](https://github.com/vaportown/vapor/pull/390))
- `2026-12-13T08:32:18-04:00` **vaportown** [`e348ac4`](https://github.com/vaportown/vaportown/commit/e348ac430875c9f0239826f67c24598d12fa5350) — Keep Enterprise call status available after checkout (#301) ([PR #301](https://github.com/vaportown/vaportown/pull/301))
- `2026-12-13T08:33:17-04:00` **vapor-mac** [`90668e8`](https://github.com/vaportown/vapor-mac/commit/90668e82ca19c7ff059addf5d9b64d828de55b72) — Inspect local Health and review an optimization draft on Mac (#282) ([PR #282](https://github.com/vaportown/vapor-mac/pull/282))
- `2026-12-13T08:35:32-04:00` **vapor-mac** [`1bc0e87`](https://github.com/vaportown/vapor-mac/commit/1bc0e876c6cd405447840764dacb2eedec9d16b4) — Keep the current Fuel chart and its Field receipt while changing files (#283) ([PR #283](https://github.com/vaportown/vapor-mac/pull/283))
- `2026-12-13T08:36:43-04:00` **vapor** [`e8b6a15`](https://github.com/vaportown/vapor/commit/e8b6a1518b392998a818f7293099bcbb8ec2b259) — Distinguish an interrupted launch from a relay refusal (#392) ([PR #392](https://github.com/vaportown/vapor/pull/392))
- `2026-12-13T08:45:07-04:00` **vapor-mac** [`b8c5fe7`](https://github.com/vaportown/vapor-mac/commit/b8c5fe7696f2eada70bbd0b3f678b00b515519b7) — Reduce repeated work in prompt styling, recording recovery, and session controls (#284) ([PR #284](https://github.com/vaportown/vapor-mac/pull/284))
- `2026-12-13T08:55:53-04:00` **vaportown** [`e815c97`](https://github.com/vaportown/vaportown/commit/e815c9707e8a1f8dc4811bf64d52a42469df8d52) — Wait for route content before checking each website view (#302) ([PR #302](https://github.com/vaportown/vaportown/pull/302))
- `2026-12-13T09:01:53-04:00` **vaportown** [`7fcfcb9`](https://github.com/vaportown/vaportown/commit/7fcfcb9c69c8b6569cb7939301c008e4a07d6e83) — Show when a top-ranked subscription loses the session and how to target a reviewed change (#303) ([PR #303](https://github.com/vaportown/vaportown/pull/303))
- `2026-12-13T09:20:21-04:00` **vapor-mac** [`3ba3799`](https://github.com/vaportown/vapor-mac/commit/3ba3799f97144a3ff7faa3c215e0799518413edf) — Warn before sending a launch again after the connection stops (#286) ([PR #286](https://github.com/vaportown/vapor-mac/pull/286))
- `2026-12-13T09:22:19-04:00` **vapor-mac** [`ef1b113`](https://github.com/vaportown/vapor-mac/commit/ef1b1138014912e9de47994bac8a2c71b9607972) — Keep Cloud Relay access notices after an interrupted send (#287) ([PR #287](https://github.com/vaportown/vapor-mac/pull/287))

## 51. Add loop detection, in-app Mac sign-in, and ship Mac 0.14.29

**Strategy:** Loop detection, 256 KiB browser output caps, in-app harness sign-in, and refreshed Trail pricing stopped runaway tool loops and removed Terminal detours.

_Window: 2026-12-13T09:35:43-04:00 → 2026-12-13T11:30:54-04:00 · 27 commits across vapor, vapor-mac, vaportown, vapor-browser, vapor-trail_

Mid-morning on Sunday added a sliding-window loop detector, a 4-way stream timeout taxonomy, Mission checkpoint reminders, and bash, zsh, and fish completions to vapor. Vapor for Mac shipped 0.14.29 with in-app harness sign-in, per-session Vapor Approve toggles, connection-checked controls, and Fuel-point review before disclosure. Vapor Browser capped snapshot and log output at 256 KiB with disk spill, while Vapor Trail refreshed reference rates to 2026-12-13 with an auto-refresh cache. On the web, vaportown filtered Vapor Approve judge sessions from Buildlog Fuel, defaulted daily logs to newest first, and shipped Cloud Lab volumetric clouds.

### Key Inflection Points

- **Loop detection and 4-way stream timeouts** ([vapor#407](https://github.com/vaportown/vapor/pull/407)): Adds a sliding-window loop detector and four stream timeout classes in vapor-core.
- **In-app harness sign-in on Mac** ([vapor-mac#289](https://github.com/vaportown/vapor-mac/pull/289)): Authenticates harnesses inside Vapor.app without opening Terminal and ships in Vapor 0.14.29.
- **256 KiB output caps with disk spill** ([vapor-browser#76](https://github.com/vaportown/vapor-browser/pull/76)): Caps Vapor Browser snapshot and log payloads at 256 KiB and spills larger responses to disk.
- **Refreshed 2026-12-13 Trail pricing table** ([vapor-trail#51](https://github.com/vaportown/vapor-trail/pull/51)): Updates models.dev reference rates to 2026-12-13 and adds an auto-refresh cache for Fuel estimates.
- **Judge-session filtering and repriced Buildlog Fuel** ([vaportown#310](https://github.com/vaportown/vaportown/pull/310)): Excludes Vapor Approve judge sessions from prompt telemetry and reprices December 12 and 13 Fuel.

### Commits

- `2026-12-13T09:35:43-04:00` **vapor** [`3b2c027`](https://github.com/vaportown/vapor/commit/3b2c027015725f6edee41a0930354853bc90b3fd) — Explain host setup, session handoff, and review limits on ten forges (#391) ([PR #391](https://github.com/vaportown/vapor/pull/391))
- `2026-12-13T09:46:40-04:00` **vapor-mac** [`c21463e`](https://github.com/vaportown/vapor-mac/commit/c21463e1319fed5cfddd31bd5f268884cfee5fd9) — Use Vapor 0.7.26 on Mac and iPhone and bundle Browser 0.9.2 (#288) ([PR #288](https://github.com/vaportown/vapor-mac/pull/288))
- `2026-12-13T09:47:50-04:00` **vaportown** [`551dfc5`](https://github.com/vaportown/vaportown/commit/551dfc5295bec4b8f1e965ca719d89191c490db6) — Update buildlog through Dec 13, restore hero headline, and simplify install box (#304) ([PR #304](https://github.com/vaportown/vaportown/pull/304))
- `2026-12-13T09:52:25-04:00` **vaportown** [`df5b0b5`](https://github.com/vaportown/vaportown/commit/df5b0b576741ea5dab928eea2e8b31530a9ce3d4) — Give hero Mac card links a 28px minimum tap target for vlint (#305) ([PR #305](https://github.com/vaportown/vaportown/pull/305))
- `2026-12-13T10:01:22-04:00` **vapor-browser** [`9501838`](https://github.com/vaportown/vapor-browser/commit/9501838af6b53fe1e032de7a19cfa602550c6500) — Pin vlint 0.9.2 and fix the order of history fixtures (#73) ([PR #73](https://github.com/vaportown/vapor-browser/pull/73))
- `2026-12-13T10:01:43-04:00` **vapor** [`22ddea6`](https://github.com/vaportown/vapor/commit/22ddea6923812f1544e9843454eaac0b21ce5077) — Keep the Health sampling test independent of process query timing (#394) ([PR #394](https://github.com/vaportown/vapor/pull/394))
- `2026-12-13T10:02:02-04:00` **vaportown** [`9c5e32a`](https://github.com/vaportown/vaportown/commit/9c5e32a6b5829a6125a1539af9424741f1cdee0a) — Update SEO targets for vlint/cumulus and prefer vapor trail in buildlog (#306) ([PR #306](https://github.com/vaportown/vaportown/pull/306))
- `2026-12-13T10:21:53-04:00` **vapor** [`3e70c6a`](https://github.com/vaportown/vapor/commit/3e70c6a305dbdb43d020c7024366f4c1b0516c71) — Remind an active Mission pass about its outstanding checkpoint (#334) ([PR #334](https://github.com/vaportown/vapor/pull/334))
- `2026-12-13T10:31:15-04:00` **vapor-mac** [`a1168d5`](https://github.com/vaportown/vapor-mac/commit/a1168d50c5ffd448be34fd2b27669ab43f9fffbe) — Control Vapor Approve from the selected session (#239) ([PR #239](https://github.com/vaportown/vapor-mac/pull/239))
- `2026-12-13T10:35:06-04:00` **vapor-mac** [`f571824`](https://github.com/vaportown/vapor-mac/commit/f57182470ae5b76be6671e923a7720d5b9bc51b1) — Keep pending approvals and host actions tied to the current connection (#285) ([PR #285](https://github.com/vaportown/vapor-mac/pull/285))
- `2026-12-13T10:39:40-04:00` **vaportown** [`5e6aa2e`](https://github.com/vaportown/vaportown/commit/5e6aa2e0d5858355ae89969a29bb660920eceec8) — Show how to recover a dispatch, verify usage, and set up a new host (#307) ([PR #307](https://github.com/vaportown/vaportown/pull/307))
- `2026-12-13T10:39:48-04:00` **vapor-mac** [`67bdda5`](https://github.com/vaportown/vapor-mac/commit/67bdda5dca65626dc3706417f87d9c338997e757) — Sign in to harnesses in-app without opening Terminal (#289) ([PR #289](https://github.com/vaportown/vapor-mac/pull/289))
- `2026-12-13T10:41:09-04:00` **vapor** [`2eea30f`](https://github.com/vaportown/vapor/commit/2eea30fcffd7d327c4919f2aa2e9bfbbbc9e44bb) — Explain why no harness is eligible on CLI launch (#395) ([PR #395](https://github.com/vaportown/vapor/pull/395))
- `2026-12-13T10:52:42-04:00` **vapor-trail** [`9502c65`](https://github.com/vaportown/vapor-trail/commit/9502c6527a3460f973d13bda5f53e8a76de71267) — feat: refresh models.dev rates to 2026-12-13 and add auto-refresh cache (#51) ([PR #51](https://github.com/vaportown/vapor-trail/pull/51))
- `2026-12-13T10:53:10-04:00` **vapor** [`9518e40`](https://github.com/vaportown/vapor/commit/9518e40b543ee9801a677fd3537f013d82dace7b) — Verify the terminal journeys with vlint 0.9.2 (#405) ([PR #405](https://github.com/vaportown/vapor/pull/405))
- `2026-12-13T10:53:17-04:00` **vapor-mac** [`f933860`](https://github.com/vaportown/vapor-mac/commit/f93386058a9cd4902394c2fe0cb5e12068fa89aa) — Release Vapor 0.14.29 (72) (#290) ([PR #290](https://github.com/vaportown/vapor-mac/pull/290))
- `2026-12-13T10:58:23-04:00` **vaportown** [`f18d5e2`](https://github.com/vaportown/vaportown/commit/f18d5e2bb1e580ebbd5e5cf4308a7befef1b9a3e) — Filter Vapor Approve sessions and re-price Dec 12–13 buildlog Fuel (#310) ([PR #310](https://github.com/vaportown/vaportown/pull/310))
- `2026-12-13T10:58:33-04:00` **vapor-browser** [`4ebe8b7`](https://github.com/vaportown/vapor-browser/commit/4ebe8b739caf0b39a98f0758ac94831ad75f7882) — Share the Vapor project brief on a fresh Browser checkout (#75) ([PR #75](https://github.com/vaportown/vapor-browser/pull/75))
- `2026-12-13T11:02:50-04:00` **vapor** [`c69754f`](https://github.com/vaportown/vapor/commit/c69754f59fb4cfde7f7137dc1a96f9c683f76f8d) — feat(vapor-core): add sliding-window loop detector and 4-way stream timeout taxonomy (#407) ([PR #407](https://github.com/vaportown/vapor/pull/407))
- `2026-12-13T11:08:07-04:00` **vapor** [`2948a07`](https://github.com/vaportown/vapor/commit/2948a073c6bdf27dc9391e8636199af7b46b08ae) — feat(vapor): add shell completion generation for bash, zsh, and fish (#406) ([PR #406](https://github.com/vaportown/vapor/pull/406))
- `2026-12-13T11:08:35-04:00` **vaportown** [`9ba6821`](https://github.com/vaportown/vaportown/commit/9ba6821b04f925864333b17813c43c6a4a544bf0) — feat(seascape): Cloud Lab volumetric clouds and 5 MECE moods (#311) ([PR #311](https://github.com/vaportown/vaportown/pull/311))
- `2026-12-13T11:12:15-04:00` **vaportown** [`bd29a1e`](https://github.com/vaportown/vaportown/commit/bd29a1edc2edf93e4db12f94b2993dec619036bf) — chore(cumulus): update published site.weather review fingerprint (#312) ([PR #312](https://github.com/vaportown/vaportown/pull/312))
- `2026-12-13T11:14:42-04:00` **vapor-browser** [`e3d9845`](https://github.com/vaportown/vapor-browser/commit/e3d9845f268fb1145829db61cc296765f32a096e) — Cap snapshot and log outputs at 256 KiB with disk spill (#76) ([PR #76](https://github.com/vaportown/vapor-browser/pull/76))
- `2026-12-13T11:17:34-04:00` **vaportown** [`b69eeb0`](https://github.com/vaportown/vaportown/commit/b69eeb053c74e5f656c22cfc46041365638e00f7) — Default /buildlog daily log and summary table to newest first (#313) ([PR #313](https://github.com/vaportown/vaportown/pull/313))
- `2026-12-13T11:28:39-04:00` **vapor-mac** [`e22b5bb`](https://github.com/vaportown/vapor-mac/commit/e22b5bb080bd053fb2794922042e91e977191de3) — Wait for the current Mac before enabling session controls (#291) ([PR #291](https://github.com/vaportown/vapor-mac/pull/291))
- `2026-12-13T11:29:50-04:00` **vapor-mac** [`758b1f2`](https://github.com/vaportown/vapor-mac/commit/758b1f233b66fe24fccffcbb10f764f945634838) — Review a Fuel point before sending it to a model session on Mac (#293) ([PR #293](https://github.com/vaportown/vapor-mac/pull/293))
- `2026-12-13T11:30:54-04:00` **vapor-mac** [`bf1c6b8`](https://github.com/vaportown/vapor-mac/commit/bf1c6b89d1d6369c6e6be919e5efa3efc993aa44) — Verify an empty Health history after Stop and erase (#292) ([PR #292](https://github.com/vaportown/vapor-mac/pull/292))

## Repositories

- [**vaportown/vapor**](https://github.com/vaportown/vapor) — Self-organizing Rex task dispatcher, in-place PTY subscription router, and vapord pool daemon (Rust) (368 commits, +513771/-42973)
- [**vaportown/vaportown**](https://github.com/vaportown/vaportown) — vapor.town website, documentation, accessible UI primitives, and 2D/WebGL mockup studio (289 commits, +902465/-406486)
- [**vaportown/vapor-plugin-claude-reset**](https://github.com/vaportown/vapor-plugin-claude-reset) — Isolated macOS WebKit lifecycle plugin for redeeming earned Claude quota resets (Swift) (21 commits, +5066/-864)
- [**vaportown/vapor-browser**](https://github.com/vaportown/vapor-browser) — Standalone macOS WKWebView browser daemon, CLI, and MCP server for coding agents (Swift) (68 commits, +181434/-8877)
- [**vaportown/vapor-diagrams**](https://github.com/vaportown/vapor-diagrams) — Zero-dependency TypeScript inline SVG diagram engine with OpenMono Nerd glyphs (21 commits, +7459/-862)
- [**vaportown/vapor-mac**](https://github.com/vaportown/vapor-mac) — Native macOS 14+ menu bar and session window companion (Vapor.app) with live pool/task reducers and Sparkle 2 updates (Swift) (276 commits, +928175/-35625)
- [**vaportown/vapor-music**](https://github.com/vaportown/vapor-music) — Zero-dependency ESM generative score, URL-text notation, and Web Audio synthesis engine (32 commits, +43034/-2610)
- [**vaportown/vapor-forum**](https://github.com/vaportown/vapor-forum) — Local SQLite and Cloudflare D1 coordination forum for coding agents and humans (19 commits, +13987/-488)
- [**vaportown/vapor-trail**](https://github.com/vaportown/vapor-trail) — Local agent transcript index, reference fuel accounting, and quota forecasts (51 commits, +63549/-10770)

## Delivery & Prompt Metrics

- **Prompt to merged PR, median**: 27.06 min (middle 50% 11.3 min–87.06 min; p90 328.11 min)
- **Attribution coverage**: 428/1129 verified merged PRs linked to one human turn; 12 ambiguous; 689 unlinked
- **Lines changed per linked prompt, median**: 1,681 across 211 linked prompts; additions plus deletions, summed once per prompt
- **Prompt length**: 67.5 words on average; 25 median; 954 human prompts across 167 scoped parent sessions
- **Observed session span, average**: 380.61 min; includes idle gaps and CI waits
- **Observed turn span, median**: 6.17 min across 929 observed turns

Delivery times use GitHub mergedAt and an exact indexed merge commit, with a delivery report in the same observed human turn. Ambiguous or historical mentions are excluded. Session and turn spans are elapsed observations, including waits. Diff volume includes generated and vendored text. Percentiles use linear interpolation.

### The delivery clock

| Recorded interval | Sample | Median | 90th percentile |
| :--- | ---: | ---: | ---: |
| Request → PR opened | 352 PRs | 16.36 min | 271.72 min |
| PR opened → merged | 352 PRs | 6.06 min | 49.38 min |
| Merge → first assistant report | 352 PRs | 1.58 min | 16.68 min |
| Request → first assistant report | 352 PRs | 35.57 min | 361.89 min |
| Last linked report → next captured request | 167 turns | 9 min | 192.44 min |
| Request → next captured request after feedback | 167 turns | 44.84 min | 330.67 min |

Across 352 PRs opened during their linked turns, the longest interval was before opening for 257, open to merge for 56, and merge to report for 39. The remaining counts are 0 tied, 76 already open and 0 incomplete.

Of 211 linked turns, 167 had a subsequent captured request in the same conversation after all linked PRs were reported. 44 had no later captured request, 0 had overlapping feedback, and 0 lacked a complete trace. This measures the observed feedback cadence. Reasoning, active editing, review and waiting can share an interval.

### Captured Sources

| Source | Human prompts | Sessions | Capture state |
| :--- | ---: | ---: | :--- |
| Antigravity | 373 | 60 | Captured |
| Codex | 288 | 50 | Captured |
| Claude | 293 | 57 | Captured |

Empty sources have no estimated delivery or change-size measurements. Source populations differ in task mix and capture coverage. Native user-event mirrors, forked histories, system input, and tool results are excluded from human prompt counts.

### Reported Agent Token Usage

| Source | Input (including cache) | Cached input subset | Reported output | Measured prompts | Parent sessions |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Antigravity | 2,730,062,783 | 2,623,141,013 | 10,293,172 | 369 | 59 |
| Codex | 9,812,248,311 | 9,741,747,584 | 18,381,011 | 274 | 42 |
| Claude | 2,223,381,239 | 2,191,398,627 | 9,053,018 | 274 | 55 |

Parent counts follow measured human turns. Identified Codex responses can arrive after the parent’s last visible action. Input includes repeated cache reads. Codex output includes reasoning.

#### Linked task workers

| Source | Input (including cache) | Cached input subset | Reported output | Measured / discovered workers |
| :--- | ---: | ---: | ---: | ---: |
| Antigravity | 523,850,098 | 488,023,281 | 7,305,269 | 250 / 251 |
| Codex | 15,342,502,034 | 15,203,542,016 | 30,854,234 | 268 / 268 |
| Claude | 7,581,678,255 | 7,315,309,063 | 38,310,918 | 493 / 493 |

Worker usage follows Antigravity launch receipts, Codex response IDs, and Claude sidechain transcripts rooted in a measured parent turn. A worker can finish after its parent replies. The cutoff is the last observation in the capture. Independent projects, approval reviewers and system compaction fall outside the measurement.

### Fuel for captured work

Trail matched 954 of 954 reviewed turns. The matched receipts contain 120496 model usage records and 116667 have a reference price. Reference prices use `models.dev/2026-12-13/standard-text-v1`.

One fuel equals one cent of standard API token usage.

| Work | Matched turns | Priced / observed records | Reference fuel | Timed tool calls |
| :--- | ---: | ---: | ---: | ---: |
| All captured work | 954 | 116667 / 120496 | 938,614.32 | 69647 / 87562 |
| Wave 01 · Start with a session that survives a swap | 2 | 36 / 36 | 218.21 | 0 / 55 |
| Wave 02 · Give the browser its own home | 9 | 204 / 204 | 1,444.45 | 0 / 353 |
| Wave 03 · Make the native tools installable | 13 | 261 / 261 | 1,899 | 0 / 368 |
| Wave 04 · Put task dispatch on the Mac | 9 | 181 / 181 | 936.13 | 0 / 235 |
| Wave 05 · Lower the ceilings | 6 | 176 / 176 | 1,210.24 | 0 / 270 |
| Wave 06 · Make failures reproducible | 4 | 123 / 123 | 762.86 | 0 / 241 |
| Wave 07 · Keep the palette, cut the dependency | 6 | 160 / 160 | 1,048.46 | 0 / 241 |
| Wave 08 · Give each product a front door | 5 | 97 / 97 | 1,229.56 | 0 / 142 |
| Wave 09 · Check the measuring tools | 1 | 176 / 227 | 531.46 | 84 / 84 |
| Wave 10 · Pair hosts through Cloud Relay | 12 | 1361 / 1449 | 10,869.58 | 559 / 1130 |
| Wave 11 · Relicense and harden the browser | 5 | 394 / 394 | 3,512.08 | 0 / 586 |
| Wave 12 · Ship the iPhone companion | 4 | 1460 / 1460 | 19,942.47 | 1589 / 1589 |
| Wave 13 · Open the session window | 10 | 816 / 816 | 8,146.35 | 0 / 1352 |
| Wave 14 · Sync the workspace across devices | 1 | 30 / 30 | 345.05 | 0 / 70 |
| Wave 15 · Give every repository one voice | 1 | 120 / 120 | 1,228.24 | 0 / 229 |
| Wave 16 · Hand agents the browser and decks | 1 | 87 / 87 | 1,158.75 | 0 / 125 |
| Wave 17 · Build the city and the sea | 10 | 588 / 588 | 8,049.51 | 0 / 954 |
| Wave 21 · Route only verified accounts | 1 | 292 / 292 | 1,842.91 | 274 / 274 |
| Wave 22 · Make Vapor easy to find | 7 | 582 / 582 | 5,316.66 | 180 / 1019 |
| Wave 23 · Keep sessions within reach | 4 | 353 / 358 | 3,794.75 | 348 / 348 |
| Wave 24 · Pin the specification across the suite | 4 | 474 / 474 | 4,944.16 | 108 / 691 |
| Wave 25 · Add durable events, triggers, and prompted composition | 2 | 144 / 144 | 1,010.68 | 87 / 178 |
| Wave 26 · Judge approvals across harnesses and ship the session grid | 7 | 508 / 508 | 4,382.41 | 48 / 821 |
| Wave 27 · Ship vapor land, remote view transport, and voice dictation | 5 | 100 / 100 | 797.98 | 88 / 88 |
| Wave 28 · Build pure speech cores, TUI dictation, and shared sync merge | 2 | 91 / 91 | 857.65 | 76 / 76 |
| Wave 29 · Carry Claude sessions across logins and isolate host platform code | 4 | 415 / 415 | 5,119.98 | 377 / 377 |
| Wave 30 · Verify passkeys, model the mission kernel, and sign updates | 3 | 329 / 329 | 4,070.02 | 281 / 326 |
| Wave 31 · Launch the design vocabulary, QuickJS step engine, and XTE headers | 7 | 273 / 273 | 1,840.67 | 79 / 327 |
| Wave 32 · Roll out post-quantum agility and extract the seascape engine | 5 | 308 / 308 | 2,088.72 | 70 / 452 |
| Wave 33 · Formalize sync models, kernel catalogues, and stable session avatars | 4 | 2044 / 2109 | 16,866.61 | 1710 / 1735 |
| Wave 35 · Qualify Windows and Android hosts and confirm destructive actions | 2 | 435 / 575 | 3,888.6 | 348 / 434 |
| Wave 36 · Publish runnable work systems and comparable Mission Fuel | 2 | 269 / 299 | 1,115.37 | 262 / 262 |
| Wave 37 · Search private prompt history with on-device embeddings | 1 | 54 / 54 | 299.2 | 0 / 71 |
| Wave 38 · Automate limit handoffs and personalize live session tables | 1 | 719 / 989 | 4,257.46 | 561 / 561 |
| Wave 39 · Ship host-exclusive slots, portable Forum views, and the velocity buildlog | 3 | 247 / 247 | 2,354.69 | 87 / 316 |
| Wave 40 · Search Field by session, harden vapor-vt, and check dark-mode contrast | 5 | 1258 / 1258 | 10,942.97 | 935 / 1265 |
| Wave 41 · Ship /btw messaging, reviewed Sessions views, and ten-forge PR shepherding | 5 | 1017 / 1017 | 8,712.83 | 769 / 975 |
| Wave 42 · Publish /vision, revision-pinned Workflows, and layered auto-approvals | 1 | 153 / 153 | 1,101.74 | 0 / 189 |
| Wave 44 · Audit Lean 4 axioms, launch the account portal, and track Rex launch receipts | 2 | 314 / 314 | 2,821.89 | 267 / 280 |
| Wave 45 · Compose with vocal hooks and recordings and resume parked Missions | 1 | 1326 / 1458 | 11,412.01 | 852 / 852 |
| Wave 46 · Harden Codex rotation, synthesize sample-free hooks, and publish Cumulus | 8 | 6233 / 6380 | 49,105.41 | 2016 / 2049 |
| Wave 47 · Verify documentation claims across eight repos and ship Browser 0.9.1 | 3 | 1696 / 1696 | 12,826.77 | 1625 / 1625 |
| Wave 48 · Add automatic chapter titles, host-fenced Forum claims, and Vapor 0.7.25 | 1 | 490 / 490 | 4,276.5 | 485 / 485 |
| Wave 51 · Add loop detection, in-app Mac sign-in, and ship Mac 0.14.29 | 5 | 1302 / 1302 | 9,568.8 | 1147 / 1218 |
| Other captured work | 760 | 88971 / 91872 | 700,464.49 | 54335 / 62244 |

Each turn enters one wave when its verified deliveries belong to that wave. Other measured turns appear in Other captured work. Tool time sums paired parent tool calls and can overlap. Unpriced usage remains outside the fuel sum.

### Reading the Capture

The median linked return reaches a merged PR in 27.06 min. The middle half spans 11.3 min to 87.06 min, and the 90th percentile reaches 328.11 min. The distribution preserves those differences alongside its sample size.

The visual edition charts daily tokens, lines of code, and merged PRs alongside a project-by-day traffic matrix and a 24-hour grid for every day from the beginning through the latest capture. Generated text remains part of the diff and can make up a large share of an individual return.

A prompt may begin a project, redirect an existing conversation, or authorize the next step. The measured turn can include work begun earlier. Open the linked PRs to understand that context. Raw conversations stay local; only timing, counts, and public delivery evidence enter the static capture.
