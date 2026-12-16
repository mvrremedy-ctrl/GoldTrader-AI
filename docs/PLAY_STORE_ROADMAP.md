# GoldTrader AI — Play Store Product Roadmap

## Product goal
Build a reliable, mobile-first gold-market research app with a Free + Premium business model. The first release is an analysis and education tool, not an automated trading service.

## Current status (December 2026)
- [x] Streamlit web prototype deployed
- [x] Indicative XAUS spot and irregular sampled intraday observations
- [x] EMA 20 / EMA 50 / RSI 14 rule-based research signal
- [x] Manual hypothetical risk/reward calculator
- [ ] Native Android app or approved Android distribution package
- [ ] CXM MT5 read-only demo data bridge
- [ ] Validated automated hypothetical trade-planning logic
- [ ] Signal history and notifications
- [ ] Privacy policy, terms, risk disclosures, support contact
- [ ] Google Play testing and release readiness

## Free and Premium design
### Free
- Core gold dashboard
- Data-source and freshness information
- Basic indicators and educational explanations
- Clear risk disclosures

### Premium (planned, not yet available)
- Additional analysis views and configurable indicators
- Saved analysis / signal history
- Configurable price and analysis alerts
- Enhanced chart and review tools

Do not charge for features until they exist, are tested, and are accurately described in the store listing.

## Technical approach
1. Keep the current Streamlit app as a development prototype while improving its mobile usability.
2. Separate market-data access, analysis calculations, and presentation into testable modules before the Android client is built.
3. Evaluate a Windows MT5 terminal running on a PC or VPS as a secure read-only bridge for CXM demo candles. An Android MT5 app is not itself a host for the standard Python MetaTrader5 package.
4. Keep broker credentials out of the Android app, GitHub repository, logs, and chat. Use server-side secret storage and least-privilege access.
5. Build the Android app only after the backend/data contract is stable. Test the AAB on real Android devices before production.

## Release gates
- Data integrity and stale-data handling verified.
- Indicators and strategy logic tested against known datasets.
- Backtesting includes spread, commission, slippage, and out-of-sample checks where relevant; results are not presented as guaranteed future performance.
- No false claims of AI training, live broker connectivity, or execution.
- Privacy, security, risk, and applicable financial-service requirements reviewed for every target market.
- Google Play financial-features declarations, testing requirements, billing rules, and store disclosures completed as applicable.

## Non-goals for the first release
- No automatic real-money order placement.
- No profit guarantees or personalized investment advice.
- No collection of broker passwords or investor passwords.
