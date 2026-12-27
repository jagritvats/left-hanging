// The same app on Cloudflare. One Durable Object runs all of it and keeps its files, so there is one budget and one count of wrong passwords.
import { DurableObject } from "cloudflare:workers";
import { handleAsNodeRequest } from "cloudflare:node";
import { createApp } from "./lib/app.mjs";
import { createBudget } from "./lib/budget.mjs";
import * as sarvam from "./lib/sarvam.mjs";
import { twilioFrom } from "./lib/phone.mjs";

const cloudStore = (sql) => {
  sql.exec("CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, data BLOB NOT NULL)");
  return {
    has: (name) => sql.exec("SELECT 1 FROM files WHERE name = ?", name).toArray().length > 0,
    get(name) { const [row] = sql.exec("SELECT data FROM files WHERE name = ?", name).toArray(); return row ? Buffer.from(row.data) : null; },
    put(name, data) { sql.exec("INSERT OR REPLACE INTO files (name, data) VALUES (?, ?)", name, new Uint8Array(Buffer.from(data))); },
    remove: (name) => { sql.exec("DELETE FROM files WHERE name = ?", name); },
    list: (folder) => sql.exec("SELECT name FROM files WHERE name >= ? AND name < ?", `${folder}/`, `${folder}0`).toArray().map((r) => r.name.slice(folder.length + 1)), // "0" comes right after "/"
  };
};

export class Book extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const store = cloudStore(ctx.storage.sql), budget = createBudget({ perDay: Number(env.DAILY_BUDGET), store }), guests = createBudget({ perDay: Number(env.GUEST_BUDGET) || 0, store, folder: "guests" });
    sarvam.countAgainst(budget);
    const page = async (name) => Buffer.from(await (await env.ASSETS.fetch(`https://pages/${name}`)).arrayBuffer());
    this.app = createApp({ ...sarvam, store, page, budget, guests, password: env.APP_PASSWORD, twilio: twilioFrom(env), origin: env.PUBLIC_URL, onRing: (at) => this.wakeAt(at) });
    this.app.listen(0); // not a real port, only how a request finds this app
  }
  async wakeAt(at) { const set = await this.ctx.storage.getAlarm(); if (set === null || at < set) await this.ctx.storage.setAlarm(at); }
  async alarm() { const next = await this.app.ringDue(); if (next !== null) await this.wakeAt(next); }
  fetch(request) { return handleAsNodeRequest(this.app.address().port, request); }
}

export default {
  fetch(request, env) {
    if (!env.SARVAM_API_KEY || !(env.APP_PASSWORD?.length >= 10) || !(Number(env.DAILY_BUDGET) > 0)) return new Response("Not set up yet: it needs SARVAM_API_KEY, an APP_PASSWORD of at least 10 characters, and a DAILY_BUDGET.", { status: 503 });
    const headers = new Headers(request.headers); headers.set("x-forwarded-proto", new URL(request.url).protocol.slice(0, -1));
    return env.BOOK.getByName("book", { locationHint: "apac" }).fetch(new Request(request, { headers }));
  },
};
