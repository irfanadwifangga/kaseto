import type { ReactNode } from "react";
import type { Locale } from "./i18n";

const SECTION: Record<Locale, string> = { en: "English", id: "Bahasa Indonesia" };

/**
 * Bagian catatan rilis untuk bahasa UI. Tanpa judul bahasa, seluruh isi
 * dipakai. Garis `---` menandai akhir catatan; sisanya petunjuk unduhan.
 */
export function notesSection(body: string, language: Locale): string {
  let lines = body.replace(/\r\n?/g, "\n").replace(/<!--[\s\S]*?-->/g, "").split("\n");
  const start = lines.findIndex((line) => line.trim() === `## ${SECTION[language]}`);
  if (start >= 0) {
    lines = lines.slice(start + 1);
    const next = lines.findIndex((line) => line.startsWith("## "));
    if (next >= 0) lines = lines.slice(0, next);
  }
  const end = lines.findIndex((line) => line.trim() === "---");
  if (end >= 0) lines = lines.slice(0, end);
  return lines.join("\n").trim();
}

/** Hanya **tebal** dan `kode`; tautan dan HTML sengaja tetap teks biasa. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, i) => {
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**"))
      return <strong key={i}>{inline(part.slice(2, -2))}</strong>;
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`"))
      return <code key={i}>{part.slice(1, -1)}</code>;
    return part;
  });
}

type Block = { kind: "heading" | "paragraph"; text: string } | { kind: "list"; items: string[] };

function parse(notes: string): Block[] {
  const blocks: Block[] = [];
  // Blok yang masih boleh disambung baris berikutnya.
  let open: Block | null = null;
  for (const line of notes.split("\n")) {
    const text = line.trim();
    const heading = /^#{1,6}\s+(.*)$/.exec(text);
    const bullet = /^[-*]\s+(.*)$/.exec(text);
    if (!text) {
      open = null;
    } else if (heading) {
      blocks.push({ kind: "heading", text: heading[1]! });
      open = null;
    } else if (bullet) {
      if (open?.kind === "list") open.items.push(bullet[1]!);
      else blocks.push((open = { kind: "list", items: [bullet[1]!] }));
    } else if (open?.kind === "list") {
      open.items[open.items.length - 1] += ` ${text}`;
    } else if (open?.kind === "paragraph") {
      open.text += ` ${text}`;
    } else {
      blocks.push((open = { kind: "paragraph", text }));
    }
  }
  return blocks;
}

export function ReleaseNotes({ notes }: { notes: string }) {
  return (
    <div className="release-notes">
      {parse(notes).map((block, i) =>
        block.kind === "heading" ? (
          <h4 key={i}>{inline(block.text)}</h4>
        ) : block.kind === "list" ? (
          <ul key={i}>
            {block.items.map((item, j) => (
              <li key={j}>{inline(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{inline(block.text)}</p>
        ),
      )}
    </div>
  );
}
