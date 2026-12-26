// The other ways a book can find you.
import { lang, summon } from "/app.js";

const $ = (id) => document.getElementById(id);
$("stray").addEventListener("click", () => summon("/api/stray", { lang: lang(), night: 1 }, "Leave the phone alone for a moment."));
