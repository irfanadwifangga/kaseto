import { useEffect, useRef, useState } from "react";
import { api, type Health, type Release } from "./api";
import { locale, t } from "./i18n";
import { Modal } from "./Modal";
import {
  dismissedVersion,
  dismissVersion,
  isHydrated,
  markSeen,
  seenVersion,
  usePrefs,
} from "./prefs";
import { notesSection, ReleaseNotes } from "./ReleaseNotes";

/** Cek rilis berjalan di latar saat aplikasi dibuka; daftarnya bisa menyusul. */
const ATTEMPTS = 5;
const RETRY_MS = 2000;

type Kind = "update" | "news";

interface Notice {
  kind: Kind;
  version: string;
  /** Tidak ada bila daftar rilis belum memuat versi ini. */
  release?: Release;
}

/** Build pengembangan dan snapshot tidak cocok dengan pola ini. */
function parseVersion(version: string): number[] | null {
  return /^\d+\.\d+\.\d+$/.test(version) ? version.split(".").map(Number) : null;
}

function isNewer(version: string, than: string): boolean {
  const next = parseVersion(version);
  const previous = parseVersion(than);
  if (!next) return false;
  if (!previous) return true;
  const i = next.findIndex((part, n) => part !== previous[n]);
  return i >= 0 && next[i]! > previous[i]!;
}

/** Modal "versi baru" dan "apa yang baru"; paling banyak satu kali per sesi. */
export function UpdateModal({
  health,
  toolsReady,
  blocked,
}: {
  health: Health | null;
  toolsReady: boolean;
  /** SetupCard masih tampil. */
  blocked: boolean;
}) {
  usePrefs();
  const [candidate, setCandidate] = useState<Notice | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const shown = useRef(false);

  const hydrated = isHydrated();
  const update = health?.app_update;
  const current = update?.current ?? "";

  let kind: Kind | null = null;
  let version = "";
  if (hydrated && toolsReady && update) {
    if (update.update_available && update.latest && update.latest !== dismissedVersion()) {
      kind = "update";
      version = update.latest;
    } else if (isNewer(current, seenVersion())) {
      kind = "news";
      version = current;
    }
  }

  // Pemasangan baru: belum ada yang "baru" bagi pengguna, cukup dicatat.
  const freshInstall =
    hydrated &&
    !toolsReady &&
    Object.keys(health?.tools ?? {}).length > 0 &&
    !seenVersion() &&
    parseVersion(current) !== null;
  useEffect(() => {
    if (freshInstall) markSeen(current);
  }, [freshInstall, current]);

  useEffect(() => {
    if (!kind || shown.current) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    async function load(kind: Kind) {
      attempt++;
      let release: Release | undefined;
      try {
        release = (await api.releases()).releases.find((r) => r.version === version);
      } catch {
        // Dicoba lagi di bawah.
      }
      if (disposed) return;
      if (!release && attempt < ATTEMPTS) {
        timer = setTimeout(() => void load(kind), RETRY_MS);
        return;
      }
      setCandidate({ kind, version, release });
    }
    void load(kind);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [kind, version]);

  // Sengaja tanpa daftar dependency: setiap render (polling health) memeriksa
  // lagi apakah dialog lain sudah ditutup.
  useEffect(() => {
    if (shown.current || blocked || !candidate) return;
    if (candidate.kind !== kind || candidate.version !== version) return;
    // "Apa yang baru" tanpa catatan dilewati dan tidak dicatat, supaya bisa
    // muncul di peluncuran berikutnya.
    if (candidate.kind === "news" && !notesSection(candidate.release?.notes ?? "", locale)) return;
    if (document.querySelector("dialog[open]")) return;
    shown.current = true;
    setNotice(candidate);
  });

  if (!notice) return null;

  const notes = notesSection(notice.release?.notes ?? "", locale);
  const url = notice.release?.url ?? update?.release_url;
  const isUpdate = notice.kind === "update";

  function close() {
    if (isUpdate) dismissVersion(notice!.version);
    else markSeen(notice!.version);
    setNotice(null);
  }

  return (
    <Modal
      className="narrow"
      title={t(isUpdate ? "app.updateAvailable" : "updateModal.newTitle", {
        version: notice.version,
      })}
      onClose={close}>
      <div className="update-modal" data-update-modal>
        {isUpdate && <p className="hint">{t("updateModal.current", { version: current })}</p>}
        {notes ? (
          <ReleaseNotes notes={notes} />
        ) : (
          <p>
            {t("updateModal.noNotes")}{" "}
            {url && (
              <a href={url} target="_blank" rel="noopener noreferrer">
                {t("updateModal.releasePage")}
              </a>
            )}
          </p>
        )}
        <div className="update-actions">
          {isUpdate ? (
            <>
              <button type="button" className="btn" onClick={close}>
                {t("updateModal.later")}
              </button>
              {url && (
                <a
                  className="btn primary"
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={close}>
                  {t("settings.about.download", { version: notice.version })}
                </a>
              )}
            </>
          ) : (
            <button type="button" className="btn primary" onClick={close}>
              {t("updateModal.close")}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
