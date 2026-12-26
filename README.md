# Left Hanging

**Try it: https://left-hanging.synpse.app** No book or password needed. Turn the sound on.

Photograph the page where you stopped reading. The book phones you, reads a little aloud, and hangs up in the middle of a sentence. The rest is in the book.

Next time it rings, it asks how that sentence ended and what else was on the page. Then it reads on, and hangs up again.

It speaks English, Hindi or Hinglish, and you can answer in any of them, whichever it speaks. A Hinglish page may be printed in English letters or in Devanagari. `node --env-file=.env eval/marking.mjs` checks that it marks answers fairly in all three, for about Rs 0.30.

Other ways it can find you:

- **Wrong number** (रॉन्ग नंबर), for people with no book. A stranger's book rings by mistake: Sherlock Holmes in English, or Premchand's नमक का दारोगा in Hindi. Both are out of copyright. The Hindi text is from [Hindi Wikisource](https://hi.wikisource.org/wiki/सप्तसरोज/नमक_का_दारोगा), CC BY-SA 4.0, with the spelling brought up to date.
- **A highlight.** Paste a line you underlined, share a highlight from Kindle to the installed app on Android, or choose one from a Kindle's `My Clippings.txt`.
- **The jilted shelf.** Choose your Goodreads library export, and the book that has waited longest rings to complain. There is a sample shelf too.

Files are read in the browser. Only the highlight, or one title and its date, is sent.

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

## Ring a real phone

The book can also ring your own mobile through [Twilio](https://www.twilio.com). It calls one number, `OWNER_PHONE`, and nothing in a request can change that: an app that rings any number typed into it is a machine for bothering strangers and running up a bill. After signing in with the password, two buttons appear: tonight's call and the next night's, both from the sample story. Anyone with the password can press them, up to ten times a day, one call at a time. A call ends after two minutes at most.

It has been tested only against a pretend Twilio so far. What follows is from Twilio's documentation of 27 December 2026.

1. Sign up at [twilio.com/try-twilio](https://www.twilio.com/try-twilio) with your own mobile number. No card is needed. That number is verified by signing up, and a trial only calls verified numbers in the country you signed up from. India is on the list. The trial lasts 30 days, with 75 minutes of calls.
2. In the [Console](https://1console.twilio.com/), open Communications > Voice > Overview > Try out Voice, and make their test call to your mobile. Copy the `from` number out of the request it shows: that is your trial number. It is lent to you, and can differ for each number you call.
3. Under Voice > Settings > Geo permissions, choose India, turn on Low-Risk and save.
4. Copy the Account SID and Auth Token from the Console's home page, then run these in this folder. Write both numbers with `+` and the country code, without spaces.

       npx wrangler@4.177.0 secret put TWILIO_ACCOUNT_SID
       npx wrangler@4.177.0 secret put TWILIO_AUTH_TOKEN
       npx wrangler@4.177.0 secret put TWILIO_FROM
       npx wrangler@4.177.0 secret put OWNER_PHONE

All four are needed, or the buttons stay hidden. Once a version with this feature is deployed, each `secret put` takes effect at once. `npx wrangler@4.177.0 secret delete OWNER_PHONE` turns it off again. If your app is at another address, change `PUBLIC_URL` in `wrangler.jsonc` and deploy. With `npm run phone`, put the four in `.env` instead.

What you will hear: the call comes from a foreign number, because Twilio can't call India from an Indian one. A trial call may begin with Twilio's own message and ask for a key press; their current pages don't say. Then the book says hello, reads, and the line goes dead in the middle of a sentence. The next night it asks how that sentence ended. Answer after the question and stop: two seconds of quiet ends your turn. It tells you how it has it, reads on, and hangs up again. By phone it asks only that one question.

Twilio does the listening here, in Indian English or Hindi, because a trial account isn't allowed to record. So on these calls your voice goes to Twilio, and the words of your answer to Sarvam to be judged. The app keeps neither.

If a trial refuses the call, the page shows Twilio's code. One of their pages says trials take custom instructions, another that a trial request may set little more than who to call. Upgrading the account removes the doubt, but costs money and needs a number of your own.

## On another host

Set `APP_PASSWORD` and `HOST=0.0.0.0`, and point `DATA_DIR` at a disk that survives restarts: it holds the calls, the recordings and what was spent today. Run one copy only.
