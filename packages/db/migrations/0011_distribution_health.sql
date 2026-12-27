-- One cron heartbeat. No event data, addresses, client identifiers or counts.
CREATE TABLE IF NOT EXISTS distribution_health (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    scheduled_ms INTEGER NOT NULL CHECK (scheduled_ms >= 0),
    succeeded INTEGER NOT NULL CHECK (succeeded IN (0, 1))
);
