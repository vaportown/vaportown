# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Run with Python 3. Change CLOSED to try another weekly schedule."""

DAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
CLOSED = {"Wednesday"}  # Use set() for a desk that opens every day.


def return_after(start, closed):
    """Count seven days, then look for the first open day. Repeat the same week."""
    for days in range(7, 14):
        if DAYS[(start + days) % 7] not in closed:
            return days
    return None


def label(start, days):
    if days is None:
        return "No open day"
    return f"{DAYS[(start + days) % 7]} (+{days})"


if __name__ == "__main__":
    if not set(CLOSED).issubset(DAYS):
        raise ValueError("Use full weekday names from DAYS")
    print(f"{'Borrowed':12}{'Add eight days':19}First open day after a week")
    for start, day in enumerate(DAYS):
        print(f"{day:12}{label(start, 8):19}{label(start, return_after(start, CLOSED))}")
