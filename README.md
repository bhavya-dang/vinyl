# Vinyl

Personal iPad web app that shows your current Spotify track as a spinning vinyl record on a turntable.

## Features

- Spotify sign-in with Authorization Code + PKCE (no backend)
- Polls currently playing track
- Clean modern turntable UI (iPad-friendly)
- Stylus control: drag stylus onto the record to play, drag off to pause
- Vercel-ready static deploy

## 1) Create a Spotify app

1. Open the Spotify Developer Dashboard and create an app.
2. Copy the **Client ID**.
3. Add Redirect URIs (must match exactly):
   - `http://127.0.0.1:5173/callback` (local dev)
   - `https://vinyl.bhavyadang.in/callback` (production, or your chosen subdomain)
4. In **User Management**, add your Spotify account (required while app is in development mode).
5. Use a Spotify Premium account for playback control.

## 2) Configure env

Create `.env`:

```bash
cp .env.example .env
```

Set:

```env
VITE_SPOTIFY_CLIENT_ID=your_spotify_client_id
VITE_REDIRECT_URI=http://127.0.0.1:5173/callback
```

For Vercel, set:

- `VITE_SPOTIFY_CLIENT_ID=...`
- `VITE_REDIRECT_URI=https://vinyl.bhavyadang.in/callback`

## 3) Run locally

```bash
npm install
npm run dev
```

Open the local URL shown by Vite and sign in.

### Test on iPad via ngrok

1. Start the app for ngrok:
   ```bash
   npm run dev:ngrok
   ```
2. In another terminal, start ngrok:
   ```bash
   ngrok http 5173
   ```
3. Copy the HTTPS ngrok URL (e.g. `https://xxxx.ngrok-free.app`).
4. In Spotify Dashboard, add this exact redirect URI:
   - `https://xxxx.ngrok-free.app/callback`
5. Update `.env` for the ngrok session:
   ```env
   VITE_REDIRECT_URI=https://xxxx.ngrok-free.app/callback
   ```
   Then restart `npm run dev:ngrok`.
6. Open the ngrok HTTPS URL on your iPad and sign in.

## 4) Deploy (Vercel)

1. Import this repo as a new Vercel project.
2. Add the env vars above.
3. Assign your subdomain (e.g. `vinyl.bhavyadang.in`).
4. Make sure the same production callback URL is registered in Spotify Dashboard.

## Notes

- Playback control requires an active Spotify device (open Spotify on your phone/mac/iPad and start a session once).
- This app polls Spotify while the tab is visible and backs off on rate limits.
- Tokens are stored locally in your browser for this personal app.
