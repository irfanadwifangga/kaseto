import { useEffect, useState } from "react";
import { api, type ToolProgress, type ToolStatus } from "./api";

/** Jeda polling kemajuan selama tool dipasang atau diperbarui. */
export const PROGRESS_POLL_MS = 400;

/**
 * Membaca kemajuan pemasangan selama `active`. Pemasangan berjalan di dalam
 * satu request panjang, jadi kemajuannya dibaca terpisah; tanpa ini unduhan
 * FFmpeg ratusan MB terlihat macet. Kembali ke `{}` begitu `active` berhenti.
 */
export function useToolProgress(active: boolean): Record<string, ToolProgress> {
  const [progress, setProgress] = useState<Record<string, ToolProgress>>({});

  useEffect(() => {
    if (!active) return;
    let alive = true;
    const timer = setInterval(() => {
      api
        .tools()
        .then((res) => alive && setProgress(res.progress ?? {}))
        .catch(() => {});
    }, PROGRESS_POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
      setProgress({});
    };
  }, [active]);

  return progress;
}

/**
 * Tool yang bisa dipasang aplikasi dan sedang tidak tersedia, yt-dlp lebih
 * dulu. ffprobe ikut terpasang dari arsip FFmpeg, jadi ia dihitung sebagai
 * baris FFmpeg.
 */
export function missingInstallables(tools: Record<string, ToolStatus>): ("yt-dlp" | "ffmpeg")[] {
  const missing: ("yt-dlp" | "ffmpeg")[] = [];
  if (!tools["yt-dlp"]?.available) missing.push("yt-dlp");
  if (!tools["ffmpeg"]?.available || !tools["ffprobe"]?.available) missing.push("ffmpeg");
  return missing;
}
