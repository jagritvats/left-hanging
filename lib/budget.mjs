// Counts rupees, not calls. The price is set aside before Sarvam is asked, so two calls at once can't both spend the last of it.

export class OverBudget extends Error {
  status = 402;
  constructor() { super("Your book has used up today's budget. It can ring again tomorrow."); }
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

export function createBudget({ perDay, store, folder = "spend", day = today }) {
  const file = () => `${folder}/${day()}.json`;
  const read = () => {
    const kept = store.get(file()); if (!kept) return 0;
    const { rupees } = JSON.parse(kept.toString("utf8")); if (!Number.isFinite(rupees)) throw new Error("The spending record can't be read."); return rupees;
  };
  // Kept in the store, so a restart doesn't start the day again.
  const add = (rupees) => store.put(file(), JSON.stringify({ rupees: read() + rupees }));
  let held = 0;
  const spent = () => read() + held;
  return {
    spent,
    /** Refuses before anything is spent if this much isn't left today. */
    need(rupees) { if (spent() + rupees > perDay) throw new OverBudget(); },
    /** Sets aside the most a call can cost. Settle with what it did cost, once. */
    hold(most) {
      this.need(most); held += most; let open = true;
      return (actual) => { if (!open) return; open = false; held = Math.max(0, held - most); if (actual > 0) add(actual); };
    },
  };
}
