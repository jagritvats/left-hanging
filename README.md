# Left Hanging

Photograph the page where you stopped reading. The book phones you, reads a little aloud, and hangs up in the middle of a sentence. The rest is in the book.

Next time it rings, it asks how that sentence ended and what else was on the page. Then it reads on, and hangs up again.

Needs Node 22 or newer and a [Sarvam](https://sarvam.ai) key. Nothing to install.

    cp .env.example .env    # then put your key in .env
    npm start               # http://localhost:4310

`npm test` runs the checks. They make no calls and cost nothing. `node --env-file=.env eval/marking.mjs` checks on the real service that the book marks people fairly, for well under a rupee.

## On your phone

The microphone and the camera need an https address, and the app needs a password before it answers anyone but this computer. In `.env`:

    APP_PASSWORD=ten characters or more
    DAILY_BUDGET=30

Then `npm start`, and in another terminal, with [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) installed:

    cloudflared tunnel --url http://localhost:4310

It prints an https link that works while both are running. Anyone with the link and the password can use your Sarvam credit, up to the daily budget. The budget is in rupees with GST, and starts again at midnight in India. A call costs about Rs 5.

On a host, also set `HOST=0.0.0.0`, and point `DATA_DIR` at a disk that survives restarts: it holds the calls, the recordings and what was spent today. Run one copy only.
