# Spotify Stats

Node.js project to pull your Spotify listening stats via the Spotify Web API, with both CLI and Web UI.

## 1. Create a Spotify app

1. Open the Spotify Developer Dashboard.
2. Create an app.
3. Add this Redirect URI in the app settings:
   - `http://127.0.0.1:8888/callback`
4. Copy your Client ID and Client Secret.

## 2. Configure env vars

```bash
cp .env.example .env
```

Then fill in:

- `SPOTIFY_CLIENT_ID`
- `SPOTIFY_CLIENT_SECRET`
- `SPOTIFY_REDIRECT_URI` (must exactly match Spotify app settings)

## 3. Install and authenticate

```bash
npm install
npm run login
```

`npm run login` prints an authorization URL. Open it in your browser, approve access, and the script stores tokens in `.spotify-tokens.json`.

## 4. View stats in CLI

```bash
npm run stats
```

You will see:

- Top artists (medium term, ~6 months)
- Top tracks (medium term, ~6 months)
- Recently played tracks

Raw API output is saved to `spotify-api-output.json`.

### CLI sample usage

Run default stats (medium term, 10 items):

```bash
npm run stats
```

Run closest "this year" view (uses `long_term`):

```bash
npm run stats -- --this-year
```

Run a custom range and limit:

```bash
npm run stats -- --range short_term --limit 20
```

Example output:

```text
[api] GET /v1/me/top/artists params={"time_range":"long_term","limit":"10"}
[api] /v1/me/top/artists status=200
[api] GET /v1/me/top/tracks params={"time_range":"long_term","limit":"10"}
[api] /v1/me/top/tracks status=200
[api] GET /v1/me/player/recently-played params={"limit":"10"}
[api] /v1/me/player/recently-played status=200

Top Artists (long term)
-----------------------
 1. Oasis (3 top tracks)
 2. Radiohead (2 top tracks)
 ...

Top Tracks (long term)
----------------------
 1. Supersonic by Oasis (4.7 min)
 ...
```

## 5. View stats in browser

```bash
npm run web
```

Then open:

- `http://127.0.0.1:3000`

Web UI preview:

![Spotify Stats Web UI screenshot](docs/web-ui-screenshot.svg)

The web interface includes:

- Top artists with top-track counts
- Top tracks and recently played
- API endpoint/status trace
- Raw JSON view (`spotify-api-output.json`)

## GitHub Safety Checklist

Before your first push:

1. Confirm secrets are only in `.env` (never in committed files).
2. Keep these local-only files uncommitted:
   - `.env`
   - `.spotify-tokens.json`
   - `spotify-api-output.json`
   - `.DS_Store`
3. If a secret was ever committed, rotate it in Spotify Developer Dashboard:
   - Regenerate the app client secret
   - Re-run `npm run login` locally
