# Changelog

All notable changes to this project. Versions follow [Semantic Versioning](https://semver.org/).

## 1.10.0 (2026-12-09)

### Added
- **Your data** page (`#/data`): download a backup of everything the app saves, restore it on
  any device, see what is stored, or clear it all. Linked from the footer and the home page.
- **Ledger CSV import** on Profit & Loss. Reads this app's own CSV export and other sheets
  with item, quantity, buy and sell columns (common header names, item names or ids, `1.5m`
  style prices, dates or epoch timestamps). Duplicates are skipped; unreadable rows are listed.
- **Open positions** on Profit & Loss: buys tracked from the Flipper, valued at live prices,
  with a one-click "Sold" (at the live price or one you type) that moves them into the ledger.
- **Watchlist** on the home page: star items in the Flipper (cards, table or detail view) or add
  them by name, and see live buy/sell, margin after tax, move against the 24h average and volume.
- **Installable app (PWA)**: web manifest, app icons and a service worker, so the app can be
  installed and opens offline. Price alert notifications now go through the service worker,
  which Android requires.
- **Share setup** link on the DPS Calculator, carrying the setup, monster and version.
- A note in Market Watch and the alert dialog that alerts are only checked while a tab is open.

### Changed
- All saved data goes through one storage module (`services/storage.ts`) with a schema
  version and migrations; unreadable saved values fall back to defaults instead of crashing.
- The ledger keeps up to 5,000 flips (was 2,000).
- The mobile orientation notice watches the page for changes instead of polling every 200 ms.
- TypeScript `strict` mode is on; ESLint (with the React hooks rules) and a type check run in CI.

### Fixed
- Item descriptions no longer say "buy limit of undefined" for items without a known limit.
- Items without a known buy limit no longer cause errors in the hourly profit estimate.

## Earlier releases

Versions up to 1.9.7 are in the git history.
