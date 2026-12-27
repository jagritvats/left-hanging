// A nightly reminder for any calendar. The time has no zone in it, so it is that time wherever the reader is.
const two = (n) => String(n).padStart(2, "0"), day = (d) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`;
const safe = (t) => t.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");

export function nightlyFile({ time, url, now = new Date(), id = crypto.randomUUID() }) {
  const [h, m] = time.split(":").map(Number), first = new Date(now); first.setHours(h, m, 0, 0);
  if (first <= now) first.setDate(first.getDate() + 1);
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Left Hanging//EN", "BEGIN:VEVENT", `UID:${id}@left-hanging`, `DTSTAMP:${stamp}`,
    `DTSTART:${day(first)}T${two(h)}${two(m)}00`, "DURATION:PT5M", "RRULE:FREQ=DAILY", `SUMMARY:${safe("Your book is calling")}`, `DESCRIPTION:${safe(`Answer it here:\n${url}`)}`, `URL:${url}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${safe("Your book is calling")}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}
