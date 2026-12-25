// Usage: node backup.mjs <data dir> <backup dir>. Writes one dated folder and keeps the newest 14.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const [data, dest] = process.argv.slice(2);
if (!data || !dest) throw new Error("Usage: node backup.mjs <data dir> <backup dir>");
if (!fs.existsSync(path.join(data, "app.db"))) { console.log("No orders yet, nothing to back up."); process.exit(0); }
const stamp = new Date().toISOString().replace(/[:.]/g, "-"), tmp = path.join(dest, `.partial-${stamp}`);
fs.mkdirSync(tmp, { recursive: true, mode: 0o700 });
// The database first: documents are never changed, so any it lists are certain to be in the copy made after it.
const db = new DatabaseSync(path.join(data, "app.db"));
db.prepare("VACUUM INTO ?").run(path.join(tmp, "app.db"));
db.close();
for (const f of ["files", "secret"]) if (fs.existsSync(path.join(data, f))) fs.cpSync(path.join(data, f), path.join(tmp, f), { recursive: true });

const copy = new DatabaseSync(path.join(tmp, "app.db"), { readOnly: true });
const ok = copy.prepare("PRAGMA integrity_check").get().integrity_check;
const lost = copy.prepare("SELECT id FROM documents").all().filter((d) => !fs.existsSync(path.join(tmp, "files", d.id)));
const orders = copy.prepare("SELECT COUNT(*) n FROM orders").get().n;
copy.close();
if (ok !== "ok" || lost.length) throw new Error(`Backup check failed: ${ok}, ${lost.length} documents missing`);
fs.renameSync(tmp, path.join(dest, stamp));
for (const old of fs.readdirSync(dest).filter((n) => /^\d{4}-\d\d-\d\dT[\d-]+Z$/.test(n)).sort().slice(0, -14)) fs.rmSync(path.join(dest, old), { recursive: true });
console.log(`Backup ${stamp}: ${orders} orders`);
