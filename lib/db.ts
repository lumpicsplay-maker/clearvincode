import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "./config.ts";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, locale TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, ref TEXT NOT NULL UNIQUE, customer_id TEXT NOT NULL REFERENCES customers(id),
  locale TEXT NOT NULL, vin TEXT NOT NULL, description TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('review','info_needed','declined','approved','payment_review','paid','investigating','correcting','completed')),
  price_cents INTEGER, status_note TEXT NOT NULL DEFAULT '', eligibility_basis TEXT NOT NULL DEFAULT '',
  attested_at INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status, updated_at);
CREATE TABLE IF NOT EXISTS order_platforms (
  order_id TEXT NOT NULL REFERENCES orders(id), platform_id TEXT NOT NULL, included INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (order_id, platform_id));
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
  kind TEXT NOT NULL CHECK (kind IN ('evidence','ownership','report')),
  name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), mode TEXT NOT NULL CHECK (mode IN ('test','live')),
  currency TEXT NOT NULL, amount TEXT NOT NULL, eur_cents INTEGER NOT NULL, rate TEXT NOT NULL, address TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open','replaced','review','confirmed','rejected')),
  txid TEXT, late INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  submitted_at INTEGER, decided_at INTEGER, decided_by TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS invoices_txid ON invoices(txid) WHERE txid IS NOT NULL AND status <> 'rejected';
CREATE UNIQUE INDEX IF NOT EXISTS invoices_active ON invoices(order_id) WHERE status IN ('open','review','confirmed');
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), author TEXT NOT NULL CHECK (author IN ('customer','team')),
  body TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), actor TEXT NOT NULL,
  type TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS events_order ON events(order_id, id);
CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY, order_id TEXT, kind TEXT NOT NULL, status TEXT NOT NULL, error TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY, admin_id TEXT NOT NULL REFERENCES admins(id), expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL);
`;

const g = globalThis as unknown as { __cvcDb?: DatabaseSync };
export function db(): DatabaseSync {
  if (!g.__cvcDb) {
    fs.mkdirSync(dataDir(), { recursive: true, mode: 0o700 });
    const d = new DatabaseSync(path.join(dataDir(), "app.db"));
    d.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
    d.exec(SCHEMA);
    g.__cvcDb = d;
  }
  return g.__cvcDb;
}
export const one = <T>(sql: string, ...a: SQLInputValue[]) => db().prepare(sql).get(...a) as T | undefined;
export const all = <T>(sql: string, ...a: SQLInputValue[]) => db().prepare(sql).all(...a) as T[];
export const run = (sql: string, ...a: SQLInputValue[]) => Number(db().prepare(sql).run(...a).changes);

/** Callbacks must be synchronous: every request shares this one connection. */
export function tx<T>(fn: () => T): T {
  db().exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db().exec("COMMIT");
    return r;
  } catch (e) {
    db().exec("ROLLBACK");
    throw e;
  }
}
