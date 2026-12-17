# Continuing a session on a paired phone

The relay requires `PAIRED_SESSION_INPUT_ENABLED=true`. Deployment leaves it off. Answering a question and reading a Sessions view do not turn it on. The host advertises `paired-session-input-v1` only when it can handle these requests.

A person at the host selects one connected phone, one live row and the actions to allow for five minutes. A QR code carries their public identifiers. The phone signs in separately. The host checks the grant against the current wrapper and the row the person shared. The host can withdraw input locally. Read access has its own lifetime and controls.

| Operation under `/api/relay/v2/paired-session-input/` | Caller | Result |
| --- | --- | --- |
| GET `recipient` | Host | Current device pair for the local review or delivery check |
| POST `read` | Phone | Available actions, expiry and prompt revision, with an opaque turn ID only when steering is available |
| POST `send` | Phone | One receipt for a reply, a queued message or a correction to the selected turn |
| POST `status` | Phone | Current phase of the same receipt |
| POST `cancel` | Phone | Host decision on one pending message |
| POST `claim` | Host | One admission for this exchange, operation, grant and receipt |

The issuer is `https://vapor.town`. Session input uses `vapor.sessions.input.v1` and its own in-memory exchanges. A replacement connection cannot inherit a waiting request. After a lost response, keep the original request ID and ask for its status. Never resend the text automatically. A missing response does not establish whether the host acted.

Run `npm run build`, then `VAPOR_TEST_BUILT_WORKER=1 node --import tsx --test tests/integration/paired-session-input.test.ts tests/pbt/paired-session-input.test.ts` from the repository root. The synthetic phones and host use a local relay. The tests cover changed rows, concurrent claims, device withdrawal and a host that reconnects during delivery.
