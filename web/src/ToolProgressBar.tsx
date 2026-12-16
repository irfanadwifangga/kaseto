import { type ToolProgress } from "./api";
import { t } from "./i18n";
import { formatBytes } from "./messages";

/** Kemajuan unduhan dan pemasangan satu tool. */
export function ToolProgressBar({ progress }: { progress: ToolProgress }) {
  const sized = progress.phase === "downloading" && progress.total_bytes > 0;
  // formatBytes menampilkan "-" untuk nol; di awal unduhan "0 KB" lebih jujur.
  const done = formatBytes(Math.max(progress.done_bytes, 1));
  const label =
    progress.phase === "extracting"
      ? t("tools.extracting")
      : progress.done_bytes === 0
        ? // Sebelum respons pertama tiba, misalnya selama redirect GitHub,
          // "0 KB" terbaca seperti unduhan yang macet.
          t("tools.connecting")
        : sized
          ? t("tools.downloading", { done, total: formatBytes(progress.total_bytes) })
          : t("tools.downloadingUnknown", { done });

  return (
    <div className="tool-progress">
      {/* Tanpa value, elemen progress tampil indeterminate. */}
      <progress
        max={sized ? progress.total_bytes : undefined}
        value={sized ? progress.done_bytes : undefined}
        aria-label={label}
      />
      <span className="hint mono">
        {progress.steps > 1 &&
          `${t("tools.step", { step: progress.step, steps: progress.steps })} · `}
        {label}
      </span>
    </div>
  );
}
