import { useEffect, useRef, useSyncExternalStore } from "react";
import { api, type Setting } from "./api";
import { setLocale, type Locale } from "./i18n";
import { loadTheme, saveTheme, type Theme } from "./theme";

/**
 * Preferensi tampilan yang bertahan antar peluncuran.
 *
 * Aplikasi berjalan di port acak, sehingga localStorage kosong setiap kali
 * dibuka. Setelan server menjadi sumber kebenaran; localStorage hanya
 * cadangan selama sesi yang sama.
 */

export type View = "list" | "grid";
const VIEW_KEY = "yt2mp3.view";

type PrefKey =
  "ui_theme" | "ui_locale" | "ui_view" | "ui_dismissed_version" | "ui_seen_version";

let values: Partial<Record<PrefKey, string>> = {};
/** Kunci yang diubah pengguna; nilai server yang datang belakangan diabaikan. */
let touched = new Set<string>();
let hydrated = false;
let revision = 0;
const listeners = new Set<() => void>();

function emit() {
  revision++;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Membuat komponen dirender ulang setiap kali preferensi berubah. */
export function usePrefs(): void {
  useSyncExternalStore(subscribe, () => revision);
}

/** Menerapkan nilai ke tampilan tanpa menuliskannya kembali ke server. */
function apply(key: PrefKey, value: string) {
  values[key] = value;
  if (key === "ui_theme") saveTheme(value as Theme);
  if (key === "ui_locale") setLocale(value as Locale);
  if (key === "ui_view") {
    try {
      localStorage.setItem(VIEW_KEY, value);
    } catch {
      // Tanpa penyimpanan, pilihan tetap ada di memori.
    }
  }
}

export function hydratePrefs(settings: Setting[]): void {
  if (hydrated) return;
  for (const { key, value } of settings) {
    if (key.startsWith("ui_") && value && !touched.has(key)) apply(key as PrefKey, value);
  }
  hydrated = true;
  emit();
}

export function isHydrated(): boolean {
  return hydrated;
}

/**
 * Memuat preferensi sekali per sesi. Selama belum berhasil, dicoba lagi
 * setiap kali `retry` berubah.
 */
export function useHydratePrefs(retry: unknown): void {
  const loading = useRef(false);
  useEffect(() => {
    if (hydrated || loading.current) return;
    loading.current = true;
    api
      .settings()
      .then((res) => hydratePrefs(res.settings))
      .catch(() => {})
      .finally(() => {
        loading.current = false;
      });
  }, [retry]);
}

let writes: Promise<unknown> = Promise.resolve();

/** Penulisan diantrekan; tanpa ini dua klik cepat bisa tiba terbalik di server. */
function persist(key: PrefKey, value: string) {
  writes = writes
    .then(() => api.updateSettings({ [key]: value }))
    // Gagal menyimpan tidak boleh merusak UI; pilihan tetap berlaku sesi ini.
    .catch(() => {});
}

function choose(key: PrefKey, value: string) {
  touched.add(key);
  apply(key, value);
  emit();
  persist(key, value);
}

export const chooseTheme = (theme: Theme) => choose("ui_theme", theme);
export const chooseLocale = (next: Locale) => choose("ui_locale", next);
export const chooseView = (view: View) => choose("ui_view", view);
export const dismissVersion = (version: string) => choose("ui_dismissed_version", version);
export const markSeen = (version: string) => choose("ui_seen_version", version);

export function currentTheme(): Theme {
  return (values.ui_theme as Theme | undefined) ?? loadTheme();
}

export function currentView(): View {
  if (values.ui_view) return values.ui_view as View;
  try {
    return localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list";
  } catch {
    // Penyimpanan bisa diblokir browser; jatuh ke tampilan daftar.
    return "list";
  }
}

export const dismissedVersion = () => values.ui_dismissed_version ?? "";
export const seenVersion = () => values.ui_seen_version ?? "";

/** Hanya untuk test: mengembalikan keadaan seperti aplikasi baru dibuka. */
export function resetPrefs(): void {
  values = {};
  touched = new Set();
  hydrated = false;
  writes = Promise.resolve();
  emit();
}
