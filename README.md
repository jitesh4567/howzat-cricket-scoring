# Howzat Ultra 🏏

No-login cricket scoring PWA: ball-by-ball scoring, live match code, tournaments, stats and PDF scorecards. Works offline.

**Current version:** v58 ([release notes](docs/changelogs/CHANGELOG-v58.md))

## Project structure

```
index.html              The app (single file)
sw.js                   Service worker (offline support)
manifest.webmanifest    PWA manifest
privacy.html            Privacy page
_headers                Cloudflare Pages cache rules
functions/api/          Cloudflare Pages Function: /api/live-cricket
audio/  fonts/  icons/  Static assets
.well-known/            Android app link file (assetlinks.json)
docs/changelogs/        Version history
```

## Run locally

Static app only:

```bash
python3 -m http.server 8000
```

With the live cricket API (needs Node.js):

```bash
npx wrangler pages dev .
```

## Deploy on Cloudflare Pages

1. Cloudflare dashboard → Workers & Pages → create a Pages project and connect this repository.
2. Framework preset: **None**. Build command: leave empty. Output directory: `/`.
3. Optional: add the environment variable `CRICKET_API_KEY` (cricapi.com key).

The `functions/` API does not run on GitHub Pages. Use Cloudflare Pages for it.

## Releasing an update

Change the cache name `V` in `sw.js` so old cached files are cleared.

## Android (TWA)

Before publishing an Android app, replace the placeholder package name and SHA-256 fingerprint in `.well-known/assetlinks.json`.

## How to use

1. Open your deployed link in Chrome or Safari.
2. Install it: Chrome menu → **Install app**, or Safari Share → **Add to Home Screen**.
3. Tap **New Match** and start scoring. Scoring works offline; live sharing and live cricket need internet.

## Privacy warning

Live sharing and "Send My Data" use **public MQTT brokers** (EMQX, HiveMQ, Eclipse). Anyone who knows the topic names, which are visible in this source code, can read or alter that data.

- Matches you score are published automatically when online, including team and player names.
- "Send My Data" publishes all your teams and players, including any phone numbers and possibly photos. Do not use it with personal data. Use the file backup instead.

## Troubleshooting

- **Old version still showing:** close all tabs of the app and open it again.
- **Live cricket not loading:** it needs the Cloudflare Pages Function and internet.

## License

Code is released under the [MIT License](LICENSE). The bundled Manrope and Bricolage Grotesque fonts have their own license (SIL Open Font License).
