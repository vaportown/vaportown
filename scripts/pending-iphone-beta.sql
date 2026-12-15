-- Run in the restricted identity database console only when authorized to invite testers.
SELECT u.id, u.email, r.requested_at_ms
FROM iphone_beta_requests AS r
JOIN users AS u ON u.id = r.account_id
WHERE (r.requested_at_ms, r.account_id) > (-1, '')
ORDER BY r.requested_at_ms, r.account_id
LIMIT 10;
