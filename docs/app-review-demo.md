# App Review demo account

Apple's App Review signs in to Vapor for iOS without an inbox or a Mac. With two settings in place, one email address can sign in on vapor.town with a review code, gets Vapor Pro from configuration, and sees an always-online demo Mac in the relay. With either setting missing, the review-code route rejects every attempt and nothing else changes.

The route `/api/auth/review-code` works, but no page of the site has a form for the code. Before a build goes to App Review, restore `apps/web/src/components/ReviewCodeSignIn.tsx` from commit `9e53b8de`, show it on `/device` and `/auth`, and deploy. Everything below describes the site with that form.

| Setting | Kind | Value |
| --- | --- | --- |
| `APP_REVIEW_EMAIL` | Plain variable | The one address the review code signs in, for example `app-review@vapor.town` |
| `APP_REVIEW_CODE_SHA256` | Secret | Lowercase hex SHA-256 of the review code |

The code is checked against its digest in constant time, five attempts per client address each 15 minutes. Every failure gets the same answer, so a wrong code, a wrong address, and a disabled feature look alike. Use a long random code: the digest is the only stored copy, and the rate limit is per Worker isolate.

Choose `APP_REVIEW_EMAIL` with care. Whoever signs in as that address gets Vapor Pro and the demo Mac, so use a new address on a domain we control, such as `app-review@vapor.town`, that has never had a vapor.town account. Never use a customer's or a team member's address: their existing account would gain Pro and a demo Mac, and anyone with the code could sign in to it.

Reviewers who share one network address share the limit. If App Review reports being locked out, raise `REVIEW_CODE_RATE_LIMIT` in `apps/web/src/server/request-guards.ts` in a reviewed change and deploy, or wait 15 minutes for the window to reset.

## Turn it on in production

1. Generate a code and its digest on your own machine:

   ```sh
   CODE="$(openssl rand -base64 18 | tr -d '/+=')"
   printf '%s' "$CODE" | shasum -a 256 | cut -d' ' -f1
   echo "$CODE"
   ```

2. In the repository's `production` GitHub Environment, add the secret `APP_REVIEW_CODE_SHA256` with the digest from step 1.
3. In the same environment, add the variable `APP_REVIEW_EMAIL` with the review address chosen as described above.
4. Run the deploy workflow manually. `scripts/deploy.mjs` passes the variable and the secret in its single `wrangler deploy`, and a manual deployment applies them within 5 minutes.
5. In App Store Connect, under App Review information, enter the review address as the user name and the code as the password. Add a note: "On the Vapor sign-in sheet, open Have a review code? and enter this email and code."

`npx wrangler secret put APP_REVIEW_CODE_SHA256` also sets the secret, but it starts its own relay reset timer and the next deployment does not manage it. Prefer the environment secret. A variable set only in the Cloudflare dashboard is removed by the next deployment, so always set `APP_REVIEW_EMAIL` in the GitHub Environment.

To turn it off, delete either setting and run the deploy workflow. To change the code, replace the secret and deploy.

## What the reviewer does

1. Open Vapor for iOS and tap the sign-in button. The vapor.town pairing page opens in a Safari sheet with the pairing code filled in.
2. Open **Have a review code?** below the email field.
3. Enter the review address and the code, then tap **Sign in with review code**.
4. Tap **Approve device**. The app finishes pairing on its own.

The same option is on `/auth` for a reviewer who signs in from a browser.

## What App Review sees

The review address is entitled to Vapor Pro from `APP_REVIEW_EMAIL` alone. `/api/billing/status` reports `plan: "pro"` and `status: "active"`, the relay and push alerts accept its devices, and no subscription row or Stripe customer exists. Checkout and the billing portal answer `409 BILLING_NOT_AVAILABLE` for it.

For that address only, the relay lists a host named **Demo Mac** (`demo-mac`) that is always online. It has no socket: the account's Durable Object answers its requests in memory, and nothing leaves the object. Its contents follow the shapes in `tests/fixtures/relay-v1.json`:

- **Sessions:** five, across three projects. One works on an offline cache, one waits for permission to run a staging migration, one is landing pull request #214 with 5 of 7 checks passed, and two are idle.
- **Pool:** four harnesses, two Claude and two Codex, each with 5-hour and 7-day usage. One Codex harness is at its 5-hour limit and has an earned reset to claim.
- **Forum:** two threads with replies, a kept decision, and one unanswered question for the owner.

Dispatching a prompt adds a working session. Past 50 sessions the oldest is removed, and each Forum thread keeps its newest 50 replies. Hold and unhold change a harness's state, claiming the earned reset clears its 5-hour usage, dismissing removes a session, and Forum answers and replies are kept. These changes last until the Durable Object restarts, which resets the demo. Timestamps move forward after 10 quiet minutes, so the demo never looks stale.

A real Mac paired to the review address connects and appears beside the demo Mac, and requests that name no host go to the real Mac first. A real host that connects with the ID `demo-mac` replaces the demo Mac until it disconnects. Sign-ins with the code are recorded as `auth_signed_in` with `method: "review_code"`. The tests are in `tests/integration/app-review.test.ts` and `tests/pbt/app-review-pbt.test.ts`.
