-- Daily totals only. A request contributes one integer to a fixed counter.
CREATE TABLE IF NOT EXISTS distribution_requests (
    day INTEGER NOT NULL CHECK(day >= 0),
    route TEXT NOT NULL CHECK(route IN ('cli_script', 'desktop_feed', 'check_ok', 'check_unavailable')),
    total INTEGER NOT NULL CHECK(total > 0),
    PRIMARY KEY (day, route)
) WITHOUT ROWID;
