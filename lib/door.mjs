// One shared password. Each browser that signs in is a reader of its own, with its own calls.
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const DAYS = 30, WINDOW = 15 * 60_000, TRIES = 10;
const digest = (t) => createHash("sha256").update(t).digest();
const equal = (a, b) => timingSafeEqual(digest(a), digest(b));

export function createDoor({ password, data, now = Date.now }) {
  if (!password) return { open: true };
  const file = path.join(data, "secret");
  if (!existsSync(file)) { mkdirSync(data, { recursive: true }); writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 }); }
  const secret = createHmac("sha256", readFileSync(file, "utf8")).update(password).digest(); // a new password signs everyone out
  const sign = (t) => createHmac("sha256", secret).update(t).digest("base64url");
  let wrong = [];
  return {
    open: false,
    /** The reader this request belongs to, or null. */
    reader(req) {
      const token = /(?:^|;\s*)reader=([^;]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "", [id, until, mark] = token.split(".");
      return id && until && mark && equal(mark, sign(`${id}.${until}`)) && Number(until) > now() ? id : null;
    },
    /** A cookie for the right password, "wrong", or "wait" after too many guesses by anyone. */
    enter(guess, req) {
      wrong = wrong.filter((t) => t > now() - WINDOW);
      if (wrong.length >= TRIES) return { refused: "wait" };
      if (!equal(String(guess), password)) { wrong.push(now()); return { refused: "wrong" }; }
      const body = `${randomUUID()}.${now() + DAYS * 86_400_000}`, https = (req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
      return { cookie: `reader=${body}.${sign(body)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DAYS * 86_400}${https ? "; Secure" : ""}` };
    },
  };
}
