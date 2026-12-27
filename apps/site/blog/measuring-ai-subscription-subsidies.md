# When does prompt caching save money in Claude Code?

Token costs

At Claude Sonnet 4.6 API rates, caching makes the first code review cost more. Reusing 9,000 tokens on the next review saves 1.755 cents across both.

If you ask Claude Code two questions about the same file, do you pay full price for it to read the code twice?

It depends on where the questions appear. If both requests start with the same instructions and code, [prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) lets Claude reuse that opening. At API rates, you pay extra to save it and less to read it again.

The two reviews below cost **9 cents without caching** and **7.245 cents with one reuse**. Those are API charges. A Claude subscription has its own usage limits.

## What changes on a cache hit? {#pricing-in-cents}

Models read and write pieces of text called tokens. Suppose each review sends 10,000 tokens to Claude Sonnet 4.6 and gets 1,000 back. The first 9,000 contain the instructions and code. The rest of the input is the question.

On the second review, Claude finds the first 9,000 tokens in the cache. That’s a **cache hit**.

| Token type | No cache | Cache hit |
| --- | ---: | ---: |
| Fresh input | 10,000 | 1,000 |
| Cache read | 0 | 9,000 |
| Output | 1,000 | 1,000 |

[Anthropic’s API rates](https://platform.claude.com/docs/en/about-claude/pricing) per million tokens are $3 for fresh input, $0.30 for cache reads, and $15 for output.

Without caching, the input costs 3 cents. On a hit, you pay 0.30 cents for fresh input and 0.27 cents for the cache read. Add 1.50 cents for the answer either way.

## Does the first write pay off? {#cache-write}

A [five-minute cache write](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) costs $3.75 per million tokens on this model. Writing the 9,000 shared tokens costs 3.375 cents. Add 0.30 cents for the rest of the input and 1.50 cents for the answer.

```text
Two uncached calls
4.500 + 4.500 = 9.000 cents

One write, then one hit
5.175 + 2.070 = 7.245 cents
```

The second review saves 2.43 cents. Subtract the extra 0.675 cents for the first and you save **1.755 cents**. Stop after one review and you pay more. Changing the instructions before the code can also prevent a hit.

## Try the calculation without sending code {#reproduce}

Check the arithmetic with [Vapor Trail](https://github.com/vaportown/vapor-trail/tree/v0.6.17#readme), a command-line tool that prices model calls from token counts. Its [December 13, 2026 catalog](https://github.com/vaportown/vapor-trail/blob/v0.6.17/data/rates.json#L95-L100) lists the rates above.

Vapor, a terminal tool for running coding agents, includes Trail. With [Vapor 0.8.7](https://github.com/vaportown/vapor/releases/tag/v0.8.7) installed, run this command to price the cache hit using Trail 0.6.17. It works locally without calling a model or reading your conversations.

```sh
vapor trail helper-receipt <<'JSON'
{
  "provider": "anthropic",
  "model": "claude-sonnet-4-6",
  "input": 1000,
  "cache_read": 9000,
  "cache_write": 0,
  "output": 1000
}
JSON
```

Trail reports 2,070,000 microfuel. One fuel is one US cent at the model’s reference API price. Divide the result by one million to get 2.07 cents.

To price the first request, move the 9000 from `cache_read` to `cache_write`. The result should be 5,175,000 microfuel. For the uncached case, set both cache counts to zero and raise `input` to 10000. You should get 4,500,000.

## What if a call has no price? {#why-counters-disagree}

Try the fictional model name `example-unpriced`. Trail returns a null amount with the reason `unpriced_call`. A total can hide that gap.

Look for **1 of 2 calls priced** in [Trail’s sample exchange](/trail). The first call has 1,000 input tokens and a 100-token answer. The second has no matching rate. The total stays at 0.45 fuel because it covers only the first call.

## How much usage do you have left? {#forecasting-runway}

Check [`/usage` in Claude Code](https://code.claude.com/docs/en/commands) for your plan allowance. A saving of 1.755 cents at API prices can’t tell you how far your weekly meter moved.

If you’ve hit a limit, you can [reopen the conversation after a reset or on another login](/blog/rex-and-the-layer-above-the-harness).
