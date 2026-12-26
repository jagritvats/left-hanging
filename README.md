# Left Hanging

Photograph the page where you stopped reading. The book phones you, reads a little aloud, and hangs up in the middle of a sentence. The rest is in the book.

Next time it rings, it asks how that sentence ended and what else was on the page. Then it reads on, and hangs up again.

It can ring every night at a time you choose, wherever you are. If you skip a night it mentions it, once, and after five it stops. The first page keeps the sentences you finished.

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

### When it rings later

The call comes as a notification, through the push service of the phone's own browser. A page can't ring like the phone app does: on Android it makes one notification sound, doesn't light the screen, and is silent once opened until you tap Answer. If the page is still open somewhere, that page rings too.

An iPhone only allows this from the Home Screen: Share, Add to Home Screen, and open it there. That copy is separate from Safari, so it starts with no calls. Anywhere else, "Put it in my calendar" gives a file that repeats every night, with a link that makes the book ring.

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
