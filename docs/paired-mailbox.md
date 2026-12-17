# Paired mailbox relay

The paired mailbox links one iPhone and one inspected Needs You notification on its host. The host owner selects the device, notification generation and offered iOS actions locally, inspects the full projected form, then approves that grant. A public locator identifies the review. The phone uses its own existing device sign-in when it opens the locator. The host retains the form, accepted answer and durable receipt.

The deployment script sets `PAIRED_NOTIFICATION_ANSWERS_ENABLED=true` only for `https://vapor.town`. Local and preview deployments keep the relay off by default. The audience is `vapor.notifications.answer.paired.v1`. The host advertises `paired-notification-mailbox-v1`.

The phone can reply or choose one or more options. Approval, rejection and dismissal stay on the host. The relay checks the actions on both the displayed form and the incoming answer. Enabling the route creates no grants. To withdraw a question, revoke it on its host, even while offline. To stop new exchanges across the service, set the flag to `'false'` in `scripts/deploy-config.mjs` and redeploy. Check receipts on the host before retrying a submission that was in flight.

| Caller | Operation | Result |
| --- | --- | --- |
| Reviewed iPhone | `POST /api/relay/v2/paired-notifications/show` with locator | Current form and its approved iOS actions |
| Reviewed iPhone | `POST …/answer` with locator and submission | Content-free disposition for the phone's opaque receipt |
| Reviewed iPhone | `POST …/receipt` with locator and receipt ID | Current disposition for that exact receipt |
| Signed-in host | `GET …/recipient?host_id=…&device_id=…` | Verified membership, host and phone for local review |
| Signed-in host | `POST …/claim` with exchange, grant and receipt IDs | One admission for the matching live phone request |

The relay checks device kind, subscription eligibility and the current host connection. A host must claim a waiting phone submission before it can use the host-local grant. The host checks its local sign-in, the reviewed form digest, current lifecycle and recipient again inside the writer. The relay rechecks the current pair before returning the result. A revoked phone receives no form. Another writer's answer text remains with the host.

A broken connection can lose a response after the host accepted it. The client reopens the same locator and checks its original opaque receipt. An unavailable response cannot establish that an answer was never applied. The relay drops each pending exchange after eight seconds. The host keeps grants and action receipts in its database.
