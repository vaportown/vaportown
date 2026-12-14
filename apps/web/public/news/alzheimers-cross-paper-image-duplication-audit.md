# Cross-paper image audit flags 17 top Alzheimer's groups

> Casey Handmer screened open-access PubMed Central figures across the top 200 Alzheimer's groups for under $100 in tokens and a few days on one desktop GPU.

- Canonical URL: https://vapor.town/news/alzheimers-cross-paper-image-duplication-audit
- Published: 2026-12-14
- Discovery channels: Hacker News
- Pillar: serendipity (Exploration slot)
- Reading time: 4 min

---

## Summary

On December 10, 2026, Casey Handmer published an automated image audit of Alzheimer's papers that flagged recycled figures in 17 of the top 200 most-cited research groups. Using bulk open-access figures from PubMed Central, the tool matched pixel data across separate papers for under $100 in tokens and a few days on one desktop GPU.

## Measured audit results and literature baselines from Casey Handmer's December 10, 2026 report

| Metric | Value | Scope or denominator | Source basis |
| --- | --- | --- | --- |
| Recycled image hits | 17 research groups | Top 200 most-cited Alzheimer's groups | Cross-paper pixel match on PubMed Central figures |
| Audit token and GPU cost | Under $100 in tokens plus a few days on 1 GPU | Full top-200 group screen | Less than 1 second of NIH $124/second spend |
| Open-access corpus coverage | 114,389 PMC (44%); 15,450 OpenAlex (55%) | 260,047 PubMed records; 28,253 papers with 100+ citations | PubMed Central and OpenAlex on December 1, 2026 |
| Recorded Alzheimer's retractions | 421 papers (0.16% rate); 2.2-year median delay | 260,047 PubMed records (0.087% PubMed overall) | PubMed, OpenAlex, and Retraction Watch on December 1, 2026 |
| Estimated duplicated image papers | 2,900 to 4,300 papers (80% to 95% undiscovered) | 191,067 research articles (40% to 60% with images) | Bik, Casadevall, and Fang 2016 3.8% screen rate |

## Why manual image review lags Alzheimer's publication volume

In Casey Handmer's December 1, 2026 PubMed snapshot, the database held 260,047 Alzheimer's records, including 191,067 research articles, 59,071 reviews, 32,727 mouse studies, and 5,808 clinical trials. Researchers published 20,346 records in 2025 alone. Annual volume doubles roughly every decade, rising from 7,017 records in 2010 to 13,879 in 2020. Recorded retractions stand at 421 papers (a 0.16% rate), roughly twice PubMed's overall 0.087% baseline, with 25 expressions of concern and a 2.2-year median retraction delay.

Title-matched Alzheimer's retractions climbed after 2020 and peaked in 2023 during the Hindawi paper-mill clean-up. At least eight prominent groups faced retractions or investigations: Lesné, Masliah, Wang, Zlokovic, Praticò, Tessier-Lavigne, Fujita, and Tan. Masliah's record includes 132 questioned papers, two NIH misconduct findings, and 32 retractions, while Fujita's record spans 74 fabricated or falsified panels. Nearly every investigation started when a reader spotted a repeated figure manually, a bottleneck Handmer estimates automated screening clears roughly 10,000x cheaper and faster.

## How the automated cross-paper pixel audit works

Handmer developed his error-discovery engine for astrophysics papers, then ran it across the top 200 most-cited Alzheimer's groups and published results on December 10, 2026. The pipeline downloads open-access figures in bulk from PubMed Central and compares pixel arrays across distinct publications. Screening all 200 groups consumed under $100 in tokens and a few days on one desktop GPU. That budget equals less than one second of the National Institutes of Health's roughly $124-per-second Alzheimer's research spend.

The run flagged recycled figures in 17 of the 200 groups where panels labeled as separate experiments, specimens, treatments, or patients share identical image data. Each report names the matched papers and panels, displays them side by side, and measures pixel agreement against journal files. Handmer restricts the output to document comparisons rather than claims of fraud. Identical pixels can stem from figure-assembly mistakes, mislabeled files, shared folders, or undisclosed control-group reuse across studies.

## Open-access coverage gaps and estimated undiscovered errors

Automated screening covers only publicly downloadable figures. In the December 1, 2026 snapshot, PubMed Central hosted full text for 114,389 Alzheimer's papers (44% of PubMed), and PubMed's free full-text filter covered 132,050 papers. OpenAlex listed 15,450 open-access articles among the 28,253 papers cited at least 100 times. Across 184 title-matched retractions, 69 cited misconduct, 59 cited image issues, 59 cited compromised review, 46 cited paper mills, and 14 cited unintentional error.

Baseline comparisons suggest roughly 90% of research errors remain unflagged. Bik, Casadevall, and Fang's 2016 screen of 20,621 biomedical papers found duplicated images in 3.8% and altered duplications in roughly 1%. Applying those rates to an estimated 40% to 60% of Alzheimer's research articles carrying gel, blot, or microscopy figures yields 2,900 to 4,300 duplicated-image papers. Against 60 to 140 scaled image-reason retractions, 80% to 95% of image duplications remain unreported. Separately, a blind read of 20 random Alzheimer's papers found confirmed non-fraud defects in 55% (34% to 74% range).

## Limits

Cross-paper pixel matches establish identical published image data, not author intent or invalid conclusions, which require original lab records from authors, institutions, and journals. Bulk figure downloads stop at PubMed Central's 44% full-text share of Alzheimer's records, and the 2,900 to 4,300 duplication estimate extrapolates one 2016 biomedical rate.

## Common questions

### How much compute and token budget did the Alzheimer's image audit require?

Casey Handmer spent under $100 in tokens and a few days on one desktop GPU to screen the top 200 most-cited Alzheimer's groups. That total costs less than one second of the National Institutes of Health's roughly $124-per-second Alzheimer's spend.

### Where did the audit obtain figure files for automated cross-paper comparison?

The workflow downloaded open-access figures in bulk from PubMed Central. In the December 1, 2026 snapshot, PubMed Central provided full text for 114,389 of PubMed's 260,047 Alzheimer's records (44% coverage).

### Does a cross-paper pixel match prove scientific fraud?

No. Identical image data across separate papers can result from figure-assembly mistakes, mislabeled files, shared folders, or undisclosed control-group reuse. Separating error from misconduct requires original raw data and laboratory records held by authors, institutions, and journals.

## Primary sources

- [I found dozens of re-used images in Alzheimer's papers](https://science.caseyhandmer.com/alzheimers) · science.caseyhandmer.com (2026-12-14, Primary source)
- [Hacker News discussion: I found re-used images in Alzheimer's papers](https://news.ycombinator.com/item?id=50870018) · Hacker News (2026-12-14, Hacker News)

## Related on Vapor

- [Vapor CLI session router](https://vapor.town/harness): Coordinates long-running coding and automated analysis sessions across local terminal harnesses.

---

Vapor engineering drafted this brief with Gemini 4 Neon. AI review by Gemini 4 Carbon. Primary sources checked on 2026-12-14.
