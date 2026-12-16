import { useCallback, useState } from "react";
import { api, type Health, type ToolsPayload } from "./api";
import { t } from "./i18n";
import { messageFor } from "./messages";
import { Toasts } from "./Toasts";

/** Nama bagian cek di server yang berbeda dari yang dikenal pengguna. */
function partName(part: string): string {
  if (part === "yt-to-mp3") return "Kaseto";
  if (part === "releases") return t("check.releaseList");
  return part;
}

export function checkSummary(update: Health["app_update"], payload: ToolsPayload): string[] {
  const lines: string[] = [];
  if (update.update_available && update.latest)
    lines.push(t("check.appAvailable", { version: update.latest }));
  for (const [name, tool] of Object.entries(payload.tools)) {
    // ffprobe satu paket dengan ffmpeg; cukup disebut sekali.
    if (name !== "ffprobe" && tool.update_available && tool.latest_version)
      lines.push(t("check.toolAvailable", { name, version: tool.latest_version }));
  }
  const failed = payload.check_failed ?? [];
  // Daftar rilis hanya mengisi log; versinya sendiri tetap terbaca.
  if (lines.length === 0 && failed.every((part) => part === "releases"))
    lines.push(t("check.upToDate", { version: update.current }));
  if (failed.length > 0)
    lines.push(t("check.incomplete", { parts: failed.map(partName).join(", ") }));
  return lines;
}

/** Cek pembaruan manual beserta hasilnya, dipakai semua tombol "cek". */
export function useUpdateCheck(failure: string) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function check(): Promise<ToolsPayload | undefined> {
    setChecking(true);
    setError(null);
    setResult([]);
    try {
      const payload = await api.checkToolUpdates();
      setResult(checkSummary((await api.health()).app_update, payload));
      return payload;
    } catch (err) {
      setError(messageFor(err, failure));
    } finally {
      setChecking(false);
    }
  }

  const dismiss = useCallback(() => setError(null), []);

  return { checking, result, error, check, dismiss };
}

/**
 * Hasil cek tampil di bawah tombol; kegagalannya jadi toast. Toast dirender di
 * sini, bukan di toast milik App, karena dialog setelan menutupi isi di luarnya.
 */
export function CheckResult({
  result,
  error,
  onDismiss,
}: {
  result: string[];
  error: string | null;
  onDismiss: () => void;
}) {
  const title = t("tools.checkFailed");
  return (
    <>
      {error && (
        <Toasts
          toasts={[
            { id: "update-check", tone: "bad", title, body: error === title ? undefined : error },
          ]}
          onDismiss={onDismiss}
        />
      )}
      {/* Wadahnya selalu ada supaya pembaca layar mendengar perubahan isinya. */}
      <div className="check-result" role="status">
        {result.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </>
  );
}
