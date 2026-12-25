import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "./config.ts";
import { run } from "./db.ts";

export const MAX_FILE = 10 * 1024 * 1024;
export const MAX_FILES = 5;
export const MAX_BODY = 45 * 1024 * 1024;
export type DocKind = "evidence" | "ownership" | "report";
export type CheckedFile = { name: string; mime: string; data: Buffer };

/** The type comes from the file's own bytes, never from what the browser claims. */
function sniff(b: Buffer): string | null {
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

export async function checkFiles(entries: FormDataEntryValue[], pdfOnly = false): Promise<CheckedFile[] | null> {
  const files = entries.filter((e): e is File => typeof e !== "string" && e.size > 0);
  if (files.length > MAX_FILES) return null;
  const out: CheckedFile[] = [];
  for (const f of files) {
    if (f.size > MAX_FILE) return null;
    const data = Buffer.from(await f.arrayBuffer());
    const mime = sniff(data);
    if (!mime || (pdfOnly && mime !== "application/pdf")) return null;
    const name = f.name.replace(/[\u0000-\u001f\u007f"\\/<>]/g, "_").slice(-120) || "document";
    out.push({ name, mime, data });
  }
  return out;
}

const filePath = (id: string) => path.join(dataDir(), "files", id);
export function saveFiles(orderId: string, kind: DocKind, files: CheckedFile[]) {
  fs.mkdirSync(path.join(dataDir(), "files"), { recursive: true, mode: 0o700 });
  for (const f of files) {
    const id = crypto.randomUUID();
    fs.writeFileSync(filePath(id), f.data, { mode: 0o600, flag: "wx" });
    run("INSERT INTO documents VALUES (?,?,?,?,?,?,?)", id, orderId, kind, f.name, f.mime, f.data.length, Date.now());
  }
}

export function fileResponse(doc: { id: string; name: string; mime: string }) {
  return new Response(new Uint8Array(fs.readFileSync(filePath(doc.id))), {
    headers: {
      "Content-Type": doc.mime,
      "Content-Disposition": `attachment; filename="${doc.name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
