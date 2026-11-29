# v1.1.0 Test Report

Date: 2026-11-29

## Automated checks

- `npm test`: 8 tests passed, 0 failed.
- `node --check`: app and all ES modules passed syntax checks.
- ES module import smoke test: all core and service modules imported successfully.
- DOM reference scan: no missing HTML element IDs referenced by the application.

## Coverage

- EMA warm-up and calculation
- ATR positive volatility calculation
- Confirmed pivot detection (requires right-side candles)
- Nearest opposing structural target selection
- Margin budget rejection
- Risk-budget sizing and quantity-step rounding
- Price-tick rounding that invalidates a plan

## Not yet verified

- Live Binance API connectivity from the user's network/browser
- Browser rendering and mobile interaction on the user's device
- Real exchange order acceptance, actual fee tier, realized slippage or funding
- Strategy profitability / historical walk-forward performance

This is a static code-level acceptance check, not proof of trading edge.
