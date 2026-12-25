"use client";
import { useState } from "react";
import type { Dict } from "@/lib/i18n.ts";

export function FileField({ name, label, help, d }: { name: string; label: string; help: string; d: Dict["form"] }) {
  const [files, setFiles] = useState<string[]>([]);
  return (
    <div className="field">
      <span className="lab" id={`${name}-l`}>{label}</span>
      <span className="hint" id={`${name}-h`}>{help}</span>
      <div className="drop">
        <b>{d.choose}</b>
        <span aria-live="polite">{files.length === 1 ? files[0] : files.length ? `${files.length} ${d.files}` : ""}</span>
        <input type="file" name={name} multiple accept="application/pdf,image/jpeg,image/png" aria-labelledby={`${name}-l`} aria-describedby={`${name}-h`}
          onChange={(e) => setFiles(Array.from(e.target.files ?? [], (f) => f.name))} />
      </div>
    </div>
  );
}
