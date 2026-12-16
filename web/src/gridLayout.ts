/** Ukuran dalam px; harus sejalan dengan aturan .is-grid di studio.css. */
const PADDING = 10;
const GAP = 10;
/** Tinggi isi kartu di bawah sampul: judul dua baris sampai tombol aksi. */
const CARD_BODY = 158;
/** Kartu ringkas: judul satu baris, status dan tombol sebaris. */
const COMPACT_BODY = 108;
const MIN_CARD_WIDTH = 190;
/** Sampul boleh dipangkas atas-bawah, tetapi tidak sampai tinggal strip. */
const MIN_COVER_RATIO = 0.34;
const MAX_COVER_RATIO = 0.66;

export interface GridLayout {
  columns: number;
  coverHeight: number;
  compact: boolean;
}

/**
 * Jumlah kolom dan tinggi sampul agar `pageSize` kartu pas di area tanpa
 * gulir. null berarti tidak muat dan grid biasa (bergulir) yang dipakai.
 */
export function gridLayout(width: number, height: number, pageSize: number): GridLayout | null {
  return fit(width, height, pageSize, false) ?? fit(width, height, pageSize, true);
}

function fit(width: number, height: number, pageSize: number, compact: boolean): GridLayout | null {
  let best: { columns: number; coverHeight: number; area: number } | null = null;
  for (let columns = 1; columns <= pageSize; columns++) {
    const card = (width - PADDING * 2 - GAP * (columns - 1)) / columns;
    if (card < MIN_CARD_WIDTH) break;
    const rows = Math.ceil(pageSize / columns);
    const body = compact ? COMPACT_BODY : CARD_BODY;
    const room = (height - PADDING * 2 - GAP * (rows - 1)) / rows - body;
    const coverHeight = Math.floor(Math.min(room, card * MAX_COVER_RATIO));
    if (coverHeight < card * MIN_COVER_RATIO) continue;
    const area = card * coverHeight;
    if (!best || area > best.area) best = { columns, coverHeight, area };
  }
  return best && { columns: best.columns, coverHeight: best.coverHeight, compact };
}
