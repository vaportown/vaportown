# How prompt caching changes Claude Code costs

Token costs

A cache hit saves 2.43 cents on a code review. Include the cost of writing the cache and the saving over two reviews falls to 1.755 cents.

Two Claude Code calls with the same token count can have different API costs. In the example below, two requests each use 11,000 tokens. One costs 4.50 US cents. The other costs 2.07 cents because Claude reads most of the input from its prompt cache.

Suppose you ask Claude to review a file for missing error checks. Then you ask about a race in the same file. Is it worth paying to cache the common part of the two requests?

## What changes on a cache hit? {#pricing-in-cents}

Here are two synthetic Claude Sonnet 4.6 calls with the same total input and output. The first column of counts assumes no caching. For the second, Claude can reuse the first 9,000 tokens of the prompt from its cache.

| Token type | No cache | Cache hit |
| --- | ---: | ---: |
| Fresh input | 10,000 | 1,000 |
| Cache read | 0 | 9,000 |
| Output | 1,000 | 1,000 |

[Anthropic’s standard API pricing](https://platform.claude.com/docs/en/about-claude/pricing) lists $3 per million fresh input tokens, $0.30 per million tokens read from cache, and $15 per million output tokens. These are the US dollar rates in [Vapor Trail’s December 13, 2026 catalog](https://github.com/vaportown/vapor-trail/blob/v0.6.17/data/rates.json#L95-L100).

Without caching, input costs 3 cents and the answer costs 1.50 cents. On a hit, the fresh input costs 0.30 cents and the cache read costs 0.27 cents. The same 1.50-cent answer is the largest part of the 2.07-cent total.

## Does the first write pay off? {#cache-write}

For these two requests, yes. A [five-minute cache write](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) costs $3.75 per million tokens on this model. Writing the shared prefix costs 3.375 cents. Add 0.30 cents for the rest of the input and 1.50 cents for the answer.

```text
Two uncached calls
4.500 + 4.500 = 9.000 cents

One write, then one hit
5.175 + 2.070 = 7.245 cents
```

The second review saves 2.43 cents, but the first costs an extra 0.675 cents. Across both calls you save **1.755 cents**. If the second request never comes, you paid more. An edit near the start of the file can also shorten the matching prefix.

## Try the calculation without sending code {#reproduce}

The [Vapor 0.8.7 release](https://github.com/vaportown/vapor/releases/tag/v0.8.7) includes [Vapor Trail 0.6.17](https://github.com/vaportown/vapor-trail/tree/v0.6.17#readme). Paste the cache hit into a shell. Trail prices the counts locally without calling a model or reading your conversations.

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

Trail reports 2,070,000 microfuel. One fuel is one US cent at the model’s reference API price. Divide microfuel by one million to get 2.07 fuel.

To price the first request, move the 9000 from `cache_read` to `cache_write`. The result should be 5,175,000 microfuel. For the uncached case, set both cache counts to zero and raise `input` to 10000. You should get 4,500,000.

## What if a call has no price? {#why-counters-disagree}

Try the fictional model name `example-unpriced`. Trail returns a null amount with the reason `unpriced_call`. A report that adds several calls together can hide that gap.

Open [Vapor Trail’s sample exchange](/trail) and choose **Two calls**. The total stays at 0.45 fuel. This smaller example has a 1,000-token input and a 100-token answer. The second call has no matching rate, so the total covers one of two calls. Check that fraction before comparing two reviews.

## How much usage do you have left? {#forecasting-runway}

For that question, check [`/usage` in Claude Code](https://code.claude.com/docs/en/commands). Your subscription has its own limits. You can’t infer how far the weekly meter moved from a saving of 1.755 cents.

[Vapor’s Usage screen](/docs#usage) estimates whether you’ll run out before the reset. If you’ve already [hit a limit](/blog/rex-and-the-layer-above-the-harness), check which conversation you can resume.
