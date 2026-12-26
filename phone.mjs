// npm run phone   Opens the app on your phone: makes a password if there isn't one, starts the app and a temporary https link.
import { spawn } from "node:child_process";
import { randomInt } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const env = fileURLToPath(new URL(".env", import.meta.url)), quit = (m) => { console.error(m); process.exit(1); };
if (!existsSync(env)) quit("No .env yet. Copy .env.example to .env and put your Sarvam key in it.");
process.loadEnvFile(env);
if (!process.env.SARVAM_API_KEY) quit("Put your Sarvam key after SARVAM_API_KEY= in .env.");
let password = process.env.APP_PASSWORD;
if (!password) {
  password = Array.from({ length: 14 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[randomInt(31)]).join("");
  const text = readFileSync(env, "utf8"), line = `APP_PASSWORD=${password}`;
  writeFileSync(env, /^APP_PASSWORD=.*$/m.test(text) ? text.replace(/^APP_PASSWORD=.*$/m, line) : `${text.trimEnd()}\n${line}\n`);
  process.env.APP_PASSWORD = password;
}
const port = process.env.PORT || "4310", running = [];
const stop = (code = 0) => { for (const p of running) p.kill(); process.exit(code); };
process.on("SIGINT", () => stop()); process.on("SIGTERM", () => stop());

const app = spawn(process.execPath, [fileURLToPath(new URL("server.mjs", import.meta.url))], { stdio: "inherit", env: { ...process.env, PORT: port, HOST: "127.0.0.1" } });
running.push(app); app.on("exit", (code) => stop(code ?? 1));
const tunnel = spawn("cloudflared", ["tunnel", "--url", `http://localhost:${port}`], { stdio: ["ignore", "ignore", "pipe"] });
running.push(tunnel);
tunnel.on("error", () => { console.error("cloudflared isn't installed. On a Mac: brew install cloudflared. On Windows: winget install Cloudflare.cloudflared"); stop(1); });
tunnel.on("exit", () => { console.error("The link closed. Run npm run phone again."); stop(1); });
let told = false, log = "";
tunnel.stderr.on("data", (d) => {
  log = (log + d).slice(-4000);
  const link = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(log)?.[0];
  if (!link || told) return; told = true;
  // The part after # never leaves the phone, so the password isn't in anyone's logs.
  console.log(`\nSend this link to your phone and open it in Safari or Chrome. It signs you in, so keep it to yourself:\n\n  ${link}/#${encodeURIComponent(password)}\n\nIt works while this is running. Ctrl+C closes it.\n`);
});
