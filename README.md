# Left Hanging

Photograph the page where you stopped reading. The book phones you, reads a little aloud, and hangs up in the middle of a sentence. The rest is in the book.

Next time it rings, it asks how that sentence ended and what else was on the page. Then it reads on, and hangs up again.

Other ways it can find you:

- **Wrong number** (रॉन्ग नंबर), for people with no book. A stranger's book rings by mistake: Sherlock Holmes in English, or Premchand's नमक का दारोगा in Hindi. Both are out of copyright. The Hindi text is from [Hindi Wikisource](https://hi.wikisource.org/wiki/सप्तसरोज/नमक_का_दारोगा), CC BY-SA 4.0, with the spelling brought up to date.
- **A highlight.** Paste a line you underlined, share a highlight from Kindle to the installed app on Android, or choose one from a Kindle's `My Clippings.txt`.
- **The jilted shelf.** Choose your Goodreads library export, and the book that has waited longest rings to complain. There is a sample shelf too.

Files are read in the browser. Only the highlight, or one title and its date, is sent.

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

## On Cloudflare

It fits the free plan, and the link stays the same with your computer off. One Durable Object runs the app and keeps the calls, the recordings and what was spent today. Run these in this folder. Each `secret put` asks for the value, so it is never in a file or in your shell history. The first one offers to create the Worker: say yes.

    npx wrangler@4.177.0 login
    npx wrangler@4.177.0 secret put SARVAM_API_KEY
    npx wrangler@4.177.0 secret put APP_PASSWORD      # ten characters or more
    npx wrangler@4.177.0 deploy                       # prints the https link

The last one makes it public, behind the password. Add `#` and the password to the link and it signs you in. `DAILY_BUDGET` is in `wrangler.jsonc`; deploy again after changing it. It is counted apart from what `npm start` spends.

To try the build without uploading anything, `npx wrangler@4.177.0 deploy --dry-run`. To see errors as they happen, `npx wrangler@4.177.0 tail`. To take it down, `npx wrangler@4.177.0 delete`, which also deletes the calls and recordings.

## On another host

Set `APP_PASSWORD` and `HOST=0.0.0.0`, and point `DATA_DIR` at a disk that survives restarts: it holds the calls, the recordings and what was spent today. Run one copy only.
