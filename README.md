# Left Hanging

Photograph the page where you stopped reading. The book phones you, reads a little aloud, and hangs up in the middle of a sentence. The rest is in the book.

Next time it rings, it asks how that sentence ended and what else was on the page. Then it reads on, and hangs up again.

Needs Node 22 or newer and a [Sarvam](https://sarvam.ai) key. Nothing to install.

    cp .env.example .env    # then put your key in .env
    npm start               # http://localhost:4310

`npm test` runs the checks. They make no calls and cost nothing. `node --env-file=.env eval/marking.mjs` checks on the real service that the book marks people fairly, for well under a rupee.
