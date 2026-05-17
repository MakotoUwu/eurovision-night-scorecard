# Eurovision Night Scorecard

A watch-party scorecard for the Eurovision 2026 Grand Final.

It is built for one living-room use case: keep the stream, personal scores, Ilona's scores, pingo, and the live results conversation in one place without bouncing between notes, spreadsheets, and official pages.

![Eurovision Night Scorecard compare view](docs/screenshot.png)

## What It Does

- Scores every country across song, vocals, staging, originality, and vibe
- Keeps separate rankings for Oleksandr and Ilona
- Switches personal rankings between Top 10 and Top 25
- Compares both personal rankings against the official result order
- Tracks jury and public vote totals during the live result sequence
- Includes a Ukrainian Eurovision Pingo board
- Embeds the official stream page used for the night
- Exports the personal scorecard as CSV

## Screens

- `Scorecard` - running order, artist context, scoring controls, personal rankings
- `Stream` - embedded broadcast player with a fullscreen/theater fallback
- `Results` - manual live jury and public vote tracker
- `Compare` - Oleksandr vs Ilona plus official-results comparison
- `Pingo` - Ukrainian watch-party bingo board

## Data And Assets

The app uses Eurovision participant information, artist images, and official links as public reference material. It does not claim ownership of Eurovision branding, photos, stream content, songs, or official results.

Live official-result syncing is intentionally conservative: the app supports fast local entry of jury and public vote points because the public Eurovision page does not expose a stable browser-safe live results API.

## Local Development

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

## Production Build

```bash
npm run build
npm run preview
```

The static build is written to `dist/`.

## Tech

- React
- Vite
- Plain CSS
- LocalStorage for watch-party state
