# OSRS Master Suite

Grand Exchange, progress and combat tools for Old School RuneScape, running entirely in your
browser on live OSRS Wiki prices and Wise Old Man player data. No account and no API key.

**Live site:** https://rhyanw.github.io/GE-Analyzer-v1.0/

## Tools

**Market**
- **Flipper**: live margins after GE tax, ranked by realistic hourly profit for your budget, with filters, shareable scan links, price alerts and trade logging.
- **High Alchemy**: profitable alchables after nature rune cost, with time to the next Magic level.
- **Investments**: liquid items trading below their 12-month average, with last year's seasonal move.
- **Crashes & Spikes**: items moving hard against their 24-hour average on real volume.
- **Profit & Loss**: your logged flips and open positions; profit over time, best items, win rate and tax paid. CSV import and export.

**Player**
- **Skill Analyzer**, **XP Tracker**, **Bosses & Clues**, **Quest Helper**, **Achievement Diaries** and a **Goal Planner** that combines them into one plan with hours to go.

**Combat**
- **Best in Slot** for your budget and stats, a **DPS Calculator** against any Wiki monster (with shareable setups), and **Boss Loot** value per kill and per hour.

**Everywhere**
- **Watchlist** of starred items on the home page.
- **Market Watch**: price alerts and tracked buys, with browser notifications, sound and Discord webhooks. Prices are checked every minute while the app is open in a tab.
- **Installable**: add it to your home screen or desktop; it opens offline.

## Your data

Everything you save (ledger, alerts, watchlist, goals, quests and settings) stays in your
browser's local storage. Use **Your data** (footer link, or `#/data`) to download a backup,
restore it on another device, or clear it.

## Development

Requires Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:3000/GE-Analyzer-v1.0/
```

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | TypeScript, strict mode |
| `npm run lint` | ESLint, including React hooks rules |
| `npm run smoke` | Builds, then opens every page in Chrome and runs key flows (backup, import, PWA) |
| `npm run smoke -- --live` | Also runs a real Flipper scan against the Wiki API |
| `npm run icons` | Regenerates the app icons in `public/icons` |

### Project layout

- `pages/`: one component per tool, loaded on first visit
- `components/`: shared UI; `components/results/` is the Flipper/Alchemy results view
- `services/`: data and logic, free of React (market analysis, alerts, ledger, storage, API clients)
- `config/tools.ts`: the list of tools behind the menus and home page
- `public/`: manifest, icons and the service worker, copied as is into the build

Saved data goes through `services/storage.ts`. When you change the shape of something saved,
bump `SCHEMA_VERSION` there and add a migration step.

## Deployment

Pushes to `main` build and deploy to GitHub Pages through `.github/workflows/deploy.yml`,
after the type check, lint and tests pass. In the repository settings, set **Pages > Build and
deployment > Source** to **GitHub Actions**.

## Data sources

- [OSRS Wiki real-time prices API](https://oldschool.runescape.wiki/w/RuneScape:Real-time_Prices)
- [Wise Old Man API](https://docs.wiseoldman.net/), falling back to the official hiscores through a CORS proxy
- Item icons from the RuneLite cache

## License

[MIT](LICENSE). Not affiliated with Jagex or Old School RuneScape.
