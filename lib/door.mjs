// Anyone may come in as a guest and try the sample. The shared password lets a reader use their own pages. Each browser has its own calls.
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

const DAYS = 30, WINDOW = 15 * 60_000, TRIES = 10;
const digest = (t) => createHash("sha256").update(t).digest();
const equal = (a, b) => timingSafeEqual(digest(a), digest(b));

/** Who is asking. Cloudflare names the visitor in a header, which is only believed when the request came through it. */
export function addressOf(req) {
  const from = req.socket?.remoteAddress ?? "", near = !from || /^(::1|(::ffff:)?127\.)/.test(from), ip = (near && req.headers["cf-connecting-ip"]) || from;
  return ip.includes(":") && !ip.includes(".") ? ip.split(":").slice(0, 4).join(":") : ip; // one home has a whole block of the long kind
}

/** At most `most` in `window` from each address. */
export function createLimit({ most, window, now = Date.now }) {
  const seen = new Map();
  return {
    full(who) { const t = (seen.get(who) ?? []).filter((x) => x > now() - window); if (t.length) seen.set(who, t); else seen.delete(who); return t.length >= most; },
    count(who) { if (seen.size > 10_000) seen.clear(); seen.set(who, [...(seen.get(who) ?? []), now()]); },
  };
}

export const isGuest = (reader) => reader.startsWith("guest-");

export function createDoor({ password, store, now = Date.now }) {
  if (!password) return { open: true };
  if (!store.has("secret")) store.put("secret", randomBytes(32).toString("hex"));
  const secret = createHmac("sha256", store.get("secret").toString("utf8")).update(password).digest(); // a new password signs everyone out
  const sign = (t) => createHmac("sha256", secret).update(t).digest("base64url"), wrong = createLimit({ most: TRIES, window: WINDOW, now });
  // Lax, not Strict: with Strict, a reader who follows a link to the app would arrive without it and be taken for a new guest.
  const cookie = (id, req) => {
    const body = `${id}.${now() + DAYS * 86_400_000}`, https = (req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
    return `reader=${body}.${sign(body)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86_400}${https ? "; Secure" : ""}`;
  };
  return {
    open: false,
    /** The reader this request belongs to, or null. */
    reader(req) {
      const token = /(?:^|;\s*)reader=([^;]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "", [id, until, mark] = token.split(".");
      return id && until && mark && equal(mark, sign(`${id}.${until}`)) && Number(until) > now() ? id : null;
    },
    guest: (req) => cookie(`guest-${randomUUID()}`, req),
    /** Thirty more days, each time they open the first page. */
    renew: cookie,
    /** A cookie for the right password, "wrong", or "wait" after too many guesses from the same place. Guesses elsewhere keep nobody out. */
    enter(guess, req) {
      const who = addressOf(req);
      if (wrong.full(who)) return { refused: "wait" };
      if (!equal(String(guess), password)) { wrong.count(who); return { refused: "wrong" }; }
      return { cookie: cookie(randomUUID(), req) };
    },
  };
}
