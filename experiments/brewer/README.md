# Brewer Pool comparison experiment

Read-only Python 3 tool for dated English public swim tables at [Brewer Pool](https://ottawa.ca/en/recreation-and-parks/facilities/place-listing/brewer-pool-and-arena). The sample reconstructs the two winter-break rows from City schedule values, December 21, 2026 through January 3, 2027. It is a small test fixture, not a capture of the original markup.

From this directory run:

```sh
python3 -m unittest
python3 brewer.py --html holiday.html --start 2026-12-21 --compare ../../dist/pools.json
```

The branch's snapshot agreed on 11 public swims and three days without a session. A newer snapshot may no longer contain those dates. Use an export covering the same period. The script compares the dated rows only. It does not interpret recurring weeks, cancellations or admission rules.

To try a saved City page, substitute its path for holiday.html and set the start date and --days (1 to 31) to the published dated columns. Omitting --html requests the page once. Direct access returned HTTP 403 during development, so the live HTML layout is unverified. Stop on access errors. Missing columns or ambiguous formats need manual review. The script never writes to the app.
