-- 0006_billing_trial_grace.sql
-- Additive only. Existing rows keep their values; no data is rewritten or removed.

-- Trial, plan interval and payment grace state for Vapor Pro.
ALTER TABLE subscriptions ADD COLUMN billing_interval TEXT;
ALTER TABLE subscriptions ADD COLUMN trial_ends_at_ms INTEGER;
-- Set once, the first time Stripe reports a trial on this account; never cleared.
ALTER TABLE subscriptions ADD COLUMN trial_used_at_ms INTEGER;
ALTER TABLE subscriptions ADD COLUMN past_due_since_ms INTEGER;
