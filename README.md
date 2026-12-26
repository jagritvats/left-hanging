# Left Hanging

Photograph the page where you stopped reading. The book phones you, reads a little aloud, and hangs up in the middle of a sentence. The rest is in the book.

Next time it rings, it asks how that sentence ended and what else was on the page. Then it reads on, and hangs up again.

Needs Node 22 or newer and a [Sarvam](https://sarvam.ai) key. Nothing to install.

    cp .env.example .env    # then put your key in .env
    npm start               # http://localhost:4310

`npm test` runs the checks. They make no calls and cost nothing. `node --env-file=.env eval/marking.mjs` checks on the real service that the book marks people fairly, for well under a rupee.

## On your phone

The phone needs an https link for its microphone. Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) once (on a Mac, `brew install cloudflared`), then:

    npm run phone

It makes a password if `.env` has none, starts the app, and prints a link that signs you in. Send that link to your phone and open it in Safari or Chrome. It works until you press Ctrl+C.

To check only the sound, microphone and screen, `npm run pretend` runs the whole app without Sarvam or a key. In an Android emulator, `adb reverse tcp:4310 tcp:4310` makes it open at `http://localhost:4310`.

What to look at, in about five minutes:

1. Photograph a real page, with the table showing all round it. Does it ring?
2. Answer. Does the voice start at once, and loud enough? Try it with the phone on silent.
3. When it hangs up, photograph the next page and answer again. This time it asks you two things. Allow the microphone and speak normally, with a pause in the middle of one answer.
4. Does it cut you off, or take too long to reply?
5. Lock the phone while it is reading, then unlock it. Does it carry on?

Anyone with the link can use your Sarvam credit, up to `DAILY_BUDGET` in `.env` (Rs 30 unless you change it). The budget is in rupees with GST, and starts again at midnight in India. A new call needs Rs 7 left.

On a host, set `APP_PASSWORD` and `HOST=0.0.0.0`, and point `DATA_DIR` at a disk that survives restarts: it holds the calls, the recordings and what was spent today. Run one copy only.
