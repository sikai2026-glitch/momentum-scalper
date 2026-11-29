# Changelog

## v1.1.0

- Replaced ambiguous trigger labels with five explicit market states and a separate executable-plan count.
- Direction observer counts are intentionally overlapping with later setup states.
- Signal confirmation requires aligned 15m/5m direction, an EMA20 pullback test in the last four closed 5m candles, and a closed trigger candle that reclaims EMA20 while breaking the previous candle's high/low.
- Signals expire after 10 minutes or if the live price drifts more than 0.25 ATR from the signal close.
- Added confirmed swing-point stop and nearest opposing swing target, using the recent 40 closed candles.
- Added net reward/risk gate, round-trip fee and slippage estimates.
- Added Binance exchange filters, price tick rounding, quantity step rounding, minimum quantity/notional and margin-budget checks.
- Default risk changed to 0.5%; default account equity is 50 USDT.
- Split core calculations into small modules and added Node test suite.
