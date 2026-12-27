// Where things are kept when the app runs on a computer: plain files in one folder.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";

export const diskStore = (dir) => ({
  has: (name) => existsSync(path.join(dir, name)),
  /** The contents, or null. */
  get(name) { try { return readFileSync(path.join(dir, name)); } catch (e) { if (e.code === "ENOENT") return null; throw e; } },
  /** Whole or not at all, even if the app stops halfway. */
  put(name, data) { const file = path.join(dir, name), part = `${file}.${randomUUID()}`; mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(part, data, { mode: 0o600 }); renameSync(part, file); },
  remove: (name) => rmSync(path.join(dir, name), { force: true }),
  list: (folder) => (existsSync(path.join(dir, folder)) ? readdirSync(path.join(dir, folder)) : []),
});
