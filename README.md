# Holiday Trivia Showdown (multi-device)

Host screen: /host   |   Player screen: / (players enter the PIN and a nickname)

## Run locally
1. Install Node.js 18+.
2. In this folder run: node server.js
3. Open http://localhost:3000/host (devices on the same Wi-Fi use http://YOUR-COMPUTER-IP:3000).

No npm install needed: the server has zero dependencies.

## Deploy so anyone can join
Push this folder to GitHub, then create a Node web service on Render, Railway, or Fly.io
(build: none, start command: node server.js). Share the URL it gives you.

## Settings (environment variables)
MAX_PLAYERS (default 300), QUESTION_SECONDS (default 15), PORT.

## Edit questions
Edit questions.json: each item has round, q, o (4 options), and a (index of the correct option, 0-3).
