# ICEGATE tariff snapshot

`icegate-full.json` is a local snapshot of the Indian ITC-HS 8-digit tariff rows grouped by 4-digit heading. It contains 12,537 rows across 1,256 headings. The main classification and India duty lookup paths read this snapshot first, so they continue to work when ICEGATE is unreachable. ICEGATE remains a live fallback for headings that are not present in the snapshot.

The existing rows were collected from ICEGATE on 2026-12-13. The headings that failed during that collection were retried successfully on 2026-12-18. Rates and policy can change, so refresh this snapshot when ICEGATE is available before relying on it for current declarations.
