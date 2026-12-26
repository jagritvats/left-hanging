// A call every night at the reader's own time. What is kept is the time on their wall and where they are, so a clock change doesn't move it.
const HOUR = 3_600_000, DAY = 24 * HOUR;
export const QUIET = 5; // unanswered nights before it stops by itself

export const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
export const isZone = (z) => { try { return !!z && z.length < 60 && !!new Intl.DateTimeFormat("en", { timeZone: z }); } catch { return false; } };

/** The clock on the wall there, as if it were UTC. */
function wall(at, zone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
const ahead = (at, zone) => wall(at, zone) - Math.floor(at / 1000) * 1000;

/** The next moment after `after` when it is that time there. A time the clocks skip rings an hour late; one they repeat rings once. */
export function nextAt(time, zone, after) {
  const [h, m] = time.split(":").map(Number), today = Math.floor(wall(after, zone) / DAY) * DAY;
  for (let day = today - DAY; ; day += DAY) {
    const face = day + h * HOUR + m * 60_000, both = [face - DAY, face + DAY].map((x) => face - ahead(x, zone));
    const at = Math.min(...both.filter((x) => wall(x, zone) === face), ...(both.some((x) => wall(x, zone) === face) ? [] : [both[0]]));
    if (at > after) return at;
  }
}

/** Which night a moment belongs to, as a number. Past midnight is still the same night, until four. */
const nightOf = (at, zone) => Math.floor((wall(at, zone) - 4 * HOUR) / DAY);
/** Nights in a row with a call, up to tonight, or to last night if tonight's is still to come. */
export function inARow(times, zone, now) {
  const had = new Set(times.map((t) => nightOf(t, zone))), tonight = nightOf(now, zone);
  let n = 0; for (let d = had.has(tonight) ? tonight : tonight - 1; had.has(d); d--) n++;
  return n;
}

/** `lastRing` is how last night's call went, `prepare` makes tonight's, and `ring` rings it. */
export function createNights({ store, now, lastRing, prepare, ring }) {
  const file = (reader) => `nights/${reader}.json`, put = (n) => store.put(file(n.reader), JSON.stringify(n, null, 1));
  const get = (reader) => { const kept = store.get(file(reader)); return kept && JSON.parse(kept.toString("utf8")); };
  const all = () => store.list("nights").map((f) => get(f.slice(0, -5))).filter((n) => n && !n.stopped);
  return {
    shown(reader) { const n = get(reader); return n && { time: n.time, zone: n.zone, at: n.stopped ? null : n.at, stopped: n.stopped ?? null }; },
    set(reader, { time, zone, endpoint }) { const n = { reader, time, zone, endpoint, missed: 0, at: nextAt(time, zone, now()) }; put(n); return n; },
    /** The reader has travelled, or the browser has a new address. It never rings twice in one night for that. */
    move(reader, { zone, endpoint }) {
      const n = get(reader); if (!n || n.stopped) return null;
      const moved = { ...n, zone: zone ?? n.zone, endpoint: endpoint ?? n.endpoint };
      if (moved.zone !== n.zone) moved.at = nextAt(n.time, moved.zone, Math.max(now(), (n.rang ?? 0) + 12 * HOUR));
      put(moved); return moved;
    },
    remove: (reader) => store.remove(file(reader)),
    gone(reader) { const n = get(reader); if (n) put({ ...n, stopped: "gone" }); },
    next: () => all().map((n) => n.at),
    async due() {
      for (const n of all().filter((x) => x.at <= now())) {
        const late = now() - n.at > HOUR, last = lastRing(n.reader, n.rang), missed = last === "missed" ? n.missed + 1 : last === "taken" ? 0 : n.missed;
        if (missed >= QUIET) { put({ ...n, missed, stopped: "quiet" }); continue; }
        const next = { ...n, at: nextAt(n.time, n.zone, now()) };
        put(next); // before anything that can fail, so that it is tried once a night
        if (late) continue; // the app was off at the time, and nobody wants last night's call at breakfast
        const call = await prepare(n.reader, last === "missed").catch((e) => { console.error(e.message); return null; });
        if (!call || get(n.reader)?.at !== next.at) continue; // nothing to ask, or changed or deleted meanwhile
        put({ ...get(n.reader), missed, rang: now() }); ring(n.reader, call, get(n.reader).endpoint);
      }
    },
  };
}
