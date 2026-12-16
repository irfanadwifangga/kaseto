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

/** **tebal**, `kode`, dan tautan https. HTML tetap teks biasa. */
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s)]*[^\s).,:;])/;

function link(href: string, label: ReactNode, key: number): ReactNode {
  return (
    <a key={key} href={href} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**"))
      return <strong key={i}>{inline(part.slice(2, -2))}</strong>;
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`"))
      return <code key={i}>{part.slice(1, -1)}</code>;
    const named = /^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/.exec(part);
    if (named) return link(named[2]!, inline(named[1]!), i);
    // Hanya potongan hasil pemisahan (indeks ganjil) yang pasti URL utuh.
    if (i % 2 === 1 && part.startsWith("https://")) return link(part, part, i);
    return part;
  });
}

interface Item {
  text: string;
  children: string[];
}

type Block =
  | { kind: "heading" | "paragraph"; text: string }
  | { kind: "list"; items: Item[] }
  | { kind: "table"; rows: string[][] };

function cells(line: string): string[] {
  return line
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());
}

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
    } else if (text.startsWith("|")) {
      const row = cells(text);
      if (open?.kind !== "table") blocks.push((open = { kind: "table", rows: [row] }));
      // Baris pemisah di bawah kepala tabel tidak punya isi.
      else if (!row.every((cell) => /^:?-+:?$/.test(cell))) open.rows.push(row);
    } else if (bullet) {
      // Hash commit 40 karakter dari changelog otomatis cukup 7 karakter.
      const content = bullet[1]!.replace(/^([0-9a-f]{7})[0-9a-f]{33}\b/, "$1");
      if (open?.kind !== "list") blocks.push((open = { kind: "list", items: [] }));
      const parent = open.items[open.items.length - 1];
      if (/^\s{2,}/.test(line) && parent) parent.children.push(content);
      else open.items.push({ text: content, children: [] });
    } else if (open?.kind === "list") {
      const last = open.items[open.items.length - 1]!;
      if (last.children.length > 0) last.children[last.children.length - 1] += ` ${text}`;
      else last.text += ` ${text}`;
    } else if (open?.kind === "paragraph") {
      open.text += ` ${text}`;
    } else {
      blocks.push((open = { kind: "paragraph", text }));
    }
  }
  return blocks;
}

function block(b: Block, key: number): ReactNode {
  if (b.kind === "table") {
    const [head = [], ...body] = b.rows;
    return (
      <table key={key}>
        <thead>
          <tr>
            {head.map((cell, i) => (
              <th key={i}>{inline(cell)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{inline(cell)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  if (b.kind !== "list") {
    const Tag = b.kind === "heading" ? "h4" : "p";
    return <Tag key={key}>{inline(b.text)}</Tag>;
  }
  return (
    <ul key={key}>
      {b.items.map((item, i) => (
        <li key={i}>
          {inline(item.text)}
          {item.children.length > 0 && (
            <ul>
              {item.children.map((child, j) => (
                <li key={j}>{inline(child)}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ReleaseNotes({ notes }: { notes: string }) {
  return <div className="release-notes">{parse(notes).map(block)}</div>;
}
