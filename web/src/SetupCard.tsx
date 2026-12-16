import { useEffect, useState } from "react";
import { api, type ToolStatus } from "./api";
import { t } from "./i18n";
import { BrandMark, CheckIcon } from "./icons";
import { messageFor } from "./messages";
import { ToolProgressBar } from "./ToolProgressBar";
import { missingInstallables, useToolProgress } from "./toolInstall";

type ToolName = "yt-dlp" | "ffmpeg";

/** Cukup lama untuk membaca status "Terpasang" sebelum kartu ditutup. */
const DONE_LINGER_MS = 1500;

type RowState =
  | { status: "waiting" }
  | { status: "installing" }
  | { status: "done" }
  | { status: "failed"; message: string };

const DISPLAY_NAME: Record<ToolName, string> = { "yt-dlp": "yt-dlp", ffmpeg: "FFmpeg" };

interface Props {
  tools: Record<string, ToolStatus>;
  /** Dipanggil setelah satu tool berhasil dipasang, supaya health dimuat ulang. */
  onChanged: () => void;
  onOpenSettings: () => void;
  /** Dipanggil saat kartu sudah boleh ditutup; harus stabil antar render. */
  onDone: () => void;
}

/**
 * Kartu pemasangan tool di layar pertama. Menempati slot kartu Capture selama
 * yt-dlp atau FFmpeg belum tersedia; App berhenti merender kartu ini setelah
 * onDone dipanggil.
 */
export function SetupCard({ tools, onChanged, onOpenSettings, onDone }: Props) {
  // Daftar tool dibekukan saat tombol ditekan, supaya baris yang sudah selesai
  // tidak hilang ketika health berubah di tengah pemasangan.
  const [items, setItems] = useState<ToolName[] | null>(null);
  const [rows, setRows] = useState<Partial<Record<ToolName, RowState>>>({});
  const [running, setRunning] = useState(false);
  const progress = useToolProgress(running);

  // Tombol utama mengikuti yang masih kurang sekarang, bukan daftar beku.
  const missing = missingInstallables(tools);

  const complete = missing.length === 0 && !running;
  // Tanpa baris pemasangan (tool dipasang dari tempat lain) tidak ada yang
  // perlu dibaca, jadi kartu langsung ditutup.
  const linger = items ? DONE_LINGER_MS : 0;
  useEffect(() => {
    if (!complete) return;
    const timer = setTimeout(onDone, linger);
    return () => clearTimeout(timer);
  }, [complete, linger, onDone]);

  function setRow(name: ToolName, state: RowState) {
    setRows((prev) => ({ ...prev, [name]: state }));
  }

  async function install(name: ToolName) {
    setRow(name, { status: "installing" });
    try {
      await api.installTool(name);
      setRow(name, { status: "done" });
      onChanged();
    } catch (err) {
      setRow(name, { status: "failed", message: messageFor(err, t("tools.installFailed")) });
    }
  }

  async function installMissing() {
    // Dihitung saat klik: tool yang sudah terpasang tidak diulang.
    const queue = missingInstallables(tools);
    setItems(queue);
    setRows(Object.fromEntries(queue.map((name) => [name, { status: "waiting" }])));
    setRunning(true);
    try {
      // Berurutan: satu unduhan besar sekaligus, yt-dlp dulu.
      for (const name of queue) await install(name);
    } finally {
      setRunning(false);
    }
  }

  async function retry(name: ToolName) {
    setRunning(true);
    try {
      await install(name);
    } finally {
      setRunning(false);
    }
  }

  const mainLabel =
    missing.length === 1
      ? t("setup.installOne", { name: DISPLAY_NAME[missing[0]!] })
      : t("setup.installAll");

  return (
    <section className="setup-card" aria-labelledby="setup-title">
      <BrandMark className="setup-mark" />
      <h2 id="setup-title" className="setup-title">
        {t("setup.title")}
      </h2>
      <p className="setup-body">{t("setup.body")}</p>

      {items && (
        <ul className="setup-rows">
          {items.map((name) => {
            const row = rows[name] ?? { status: "waiting" };
            return (
              <li key={name} aria-busy={row.status === "installing"}>
                <span className="setup-row-name">{DISPLAY_NAME[name]}</span>
                <SetupRowStatus
                  state={row}
                  phase={progress[name]?.phase}
                  disabled={running}
                  onRetry={() => void retry(name)}
                />
                {row.status === "installing" && progress[name]?.phase === "downloading" && (
                  <ToolProgressBar progress={progress[name]} />
                )}
                {row.status === "failed" && (
                  <p className="alert small" role="alert">
                    {row.message}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="setup-actions">
        {missing.length > 0 && (
          <button
            type="button"
            className="btn primary"
            disabled={running}
            onClick={() => void installMissing()}>
            {mainLabel}
          </button>
        )}
        <button type="button" className="btn ghost" onClick={onOpenSettings}>
          {t("setup.openSettings")}
        </button>
      </div>
    </section>
  );
}

function SetupRowStatus({
  state,
  phase,
  disabled,
  onRetry,
}: {
  state: RowState;
  phase: "downloading" | "extracting" | undefined;
  disabled: boolean;
  onRetry: () => void;
}) {
  switch (state.status) {
    case "waiting":
      return <span className="hint">{t("setup.waiting")}</span>;
    case "installing":
      // Fase unduhan memakai bar kemajuan di bawah baris; selain itu teks saja.
      return phase === "downloading" ? null : <span className="hint">{t("setup.installing")}</span>;
    case "done":
      return (
        <span className="setup-done">
          <CheckIcon />
          {t("setup.done")}
        </span>
      );
    case "failed":
      return (
        <button type="button" className="btn small" disabled={disabled} onClick={onRetry}>
          {t("capture.retry")}
        </button>
      );
  }
}
