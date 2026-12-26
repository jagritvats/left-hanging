// Runs the app on a computer, with its files on disk. cloud.mjs does the same on Cloudflare.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import * as app from "./lib/app.mjs";
import * as sarvam from "./lib/sarvam.mjs";
import { createBudget } from "./lib/budget.mjs";
import { diskStore } from "./lib/disk.mjs";
import { twilioFrom } from "./lib/phone.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

export const createApp = ({ data = path.join(here, "data"), ...rest }) => app.createApp({ store: diskStore(data), page: (name) => readFile(path.join(here, "public", name)), ...rest });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (existsSync(path.join(here, ".env"))) process.loadEnvFile(path.join(here, ".env"));
  if (!process.env.SARVAM_API_KEY) { console.error("No key yet. Copy .env.example to .env and put your Sarvam key in it."); process.exit(1); }
  const quit = (why) => { console.error(why); process.exit(1); };
  const port = Number(process.env.PORT) || 4310, host = process.env.HOST || "127.0.0.1", password = process.env.APP_PASSWORD ?? "", perDay = Number(process.env.DAILY_BUDGET || 30);
  if (password && password.length < 10) quit("APP_PASSWORD needs at least 10 characters.");
  if (!password && host !== "127.0.0.1") quit("Set APP_PASSWORD before opening this to other computers.");
  if (!(perDay > 0)) quit("DAILY_BUDGET must be a number of rupees, such as 30.");
  const data = process.env.DATA_DIR || path.join(here, "data"), store = diskStore(data), budget = createBudget({ perDay, store }), guests = createBudget({ perDay: Number(process.env.GUEST_BUDGET || 15), store, folder: "guests" });
  sarvam.countAgainst(budget);
  const server = createApp({ ...sarvam, data, budget, guests, password, twilio: twilioFrom(process.env), origin: process.env.PUBLIC_URL });
  setInterval(() => server.ringDue().catch((e) => console.error(e.message)), 15_000);
  server.listen(port, host, () => console.log(`Left Hanging is on http://localhost:${port}. Password ${password ? "on" : "off, this computer only"}. Rs ${budget.spent().toFixed(2)} of Rs ${perDay} used today.`));
}
