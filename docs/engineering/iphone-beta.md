# Review iPhone beta requests

Signing in returns the visitor to the request page. Only **Request iPhone beta access** records a choice. Any signed-in user can ask for a place, regardless of plan. The dated receipt confirms that Vapor saved the request. The site sends no invitation and reserves no place.

## Review pending requests privately

Use the restricted D1 console for the hosted identity database with read access. Check the number of requests before opening any personal data.

```sql
SELECT count(*) AS pending FROM iphone_beta_requests;
```

Wait until a build is eligible for an external TestFlight group and the release owner authorizes invitations. Follow [Apple’s external testing instructions](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/) and keep participation free under [guideline 2.2](https://developer.apple.com/app-store/review/guidelines/#beta-testing). Never add a requester to an internal group or give them App Store Connect access.

To review a small batch, run the [read-only lookup](../../scripts/pending-iphone-beta.sql) in that console. It reads up to ten active requests with the verified address from each current sign-in record. Keep the results in the private console. Do not export the list, paste results into logs or tickets, or use these addresses for marketing.

The lookup uses keyset pagination. Start with `(-1, '')`. For each next batch, replace that pair in the console with the last row’s `requested_at_ms` and quoted `id`, for example `(1797350400000, 'fixture-09')`. The ID breaks timestamp ties. Keep the ten-row limit and continue until the query returns no rows. Always advance past the last row reviewed, even when everyone in the batch already has an invitation.

Before inviting anyone, recheck that the same user ID, request time and address are still present. Skip withdrawn or changed requests. Check the external group in TestFlight for prior invitations or membership to avoid duplicates. Use the verified address only for the requested invitation. The receipt tracks consent, so use TestFlight to check delivery or acceptance.

## Recovery and compatibility

A duplicate request keeps the original time. A withdrawal names that time so an older tab cannot remove a later request. After an interruption, use **Check request status** before trying again. **Withdraw request** and profile deletion remove the D1 record. Withdrawing cannot recall an email already sent.

The deployment applies `0009_iphone_beta.sql` before publishing the Worker. It adds an empty table with a foreign key to `users`. Leave it in place if a Worker rollback is needed. The foreign key cascades deletion even with an earlier Worker. An older sign-in handler can ignore the new return intent without enrolling anyone.

Replay the browser flow using [the journey instructions](../../AGENTS.md) with synthetic sessions. The storage and HTTP tests use temporary SQLite databases. No production changes or real testers are needed for verification.
