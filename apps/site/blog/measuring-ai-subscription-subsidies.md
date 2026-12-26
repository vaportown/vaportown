# A second model call that adds zero to the total

Usage

Two calls appear in a transcript. Only one has a known price. Read the coverage beside the fuel total before estimating what the work cost.

A coding agent investigates a failed upload. The report shows 0.45 fuel for the first model call. A second call appears. The report says 0.45 again.

Open the [sample exchange in Vapor Trail](/trail) and choose **Two calls**. Look at the counts beside the total.

```text
calls          2
priced_calls   1
priced_fuel    0.45
```

The second call has usage data. The price catalog has no matching rate. The unchanged total tells you what Trail could price. It leaves the cost of the second call open.

## Rebuild the priced part {#pricing-in-cents}

One fuel is one US cent at the model’s reference API price. The sample sends 1,000 fresh input tokens to `claude-sonnet-4-6` and receives 100 output tokens. [Trail 0.6.17](https://github.com/vaportown/vapor-trail/blob/v0.6.17/data/rates.json#L95-L100) prices them at $3 and $15 per million tokens, respectively.

```text
Input     1,000 × $3  / 1,000,000
          = $0.0030
Output      100 × $15 / 1,000,000
          = $0.0015

Total       $0.0045 = 0.45 fuel
```

That calculation covers one of two calls. Doubling it assumes the missing call used the same number of tokens at the same rates. A shorter prompt, cached input, or a more expensive model would change the answer.

## The subscription meter measures something else {#why-counters-disagree}

A weekly meter can move while two sessions share a login. A transcript from the upload investigation describes one of those sessions. Assigning the whole change in the weekly meter to that transcript would count someone else’s work as part of the upload fix.

A reset can also split the interval. Comparing the percentage remaining before and after a reset can make an expensive run look as if it gave you capacity back.

## Choose the number for the decision {#forecasting-runway}

To compare two versions of the upload fix, start with [the calls Trail could price](/trail#fuel). Compare them under the same rates and report both coverage counts. If one run has missing prices, you may have to leave the comparison open.

To decide whether to start another long run, open [Usage](/docs#usage) and look at the forecast alongside the reset time. You can make that decision without assigning a dollar value to the subscription.
