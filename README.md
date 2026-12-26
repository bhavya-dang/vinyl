# Vinyl

a personal web app that shows your current Spotify track as a spinning vinyl record on a turntable

> Note:
I love vinyl records and usually control my spotify from my iPad. So, I made this small app that displays my current playing songs as a turntable which I can control.
I am currently using the free tier of the developer account so only I and 4 others can use this.

> https://vinyl.bhavyadang.in

<img width="3808" height="2078" alt="image" src="https://github.com/user-attachments/assets/3b2682ee-ec30-4bcb-bc8b-a2062a531673" />


## Features

- Spotify sign-in with Authorization Code + PKCE (no backend)
- Polls currently playing track
- Clean modern turntable UI (iPad-friendly)
- Stylus control: drag stylus onto the record to play, drag off to pause

## Notes

- Playback control requires an active Spotify device (open Spotify on your phone/mac/iPad and start a session once).
- This app polls Spotify while the tab is visible and backs off on rate limits.
- Tokens are stored locally in your browser for this personal app.
