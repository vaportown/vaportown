# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Count orders in a simulated checkout. No network or persistent storage."""

def checkout(clicks, disable_button=False, remember_order=False, retry_first=False):
    rows = []
    sent = set()
    for i, order in enumerate(clicks):
        if disable_button and order in sent:
            continue
        sent.add(order)
        # A lost response prompts the client to send the first request again.
        deliveries = 2 if retry_first and i == 0 else 1
        for _ in range(deliveries):
            if not remember_order or order not in rows:
                rows.append(order)
    return rows


def counts(disable_button, remember_order):
    def place(*clicks, retry_first=False):
        return len(checkout(clicks, disable_button, remember_order, retry_first))

    return place("A", "A"), place("A", retry_first=True), place("A", "B")


if __name__ == "__main__":
    print("                       clicks  retry  two IDs")
    for name, button, server in [
        ("Original", False, False),
        ("Disable button", True, False),
        ("Remember order ID", False, True),
    ]:
        clicks, retry, two = counts(button, server)
        print(f"{name:22} {clicks:>6} {retry:>6} {two:>8}")
