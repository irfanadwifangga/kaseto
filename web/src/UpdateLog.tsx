import { useCallback, useEffect, useState } from "react";
import { api, type Release } from "./api";
import { dateLocale, locale, t } from "./i18n";
import { messageFor } from "./messages";
import { notesSection, ReleaseNotes } from "./ReleaseNotes";

const LIMIT = 10;

function releaseDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(dateLocale, { year: "numeric", month: "long", day: "numeric" });
}

/** Riwayat rilis di dialog setelan; dibaca dari cache server, jadi bisa offline. */
export function UpdateLog({ open, onChanged }: { open: boolean; onChanged: () => void }) {
  const [releases, setReleases] = useState<Release[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const load = useCallback(async () => {
    const res = await api.releases();
    setReleases(res.releases.slice(0, LIMIT));
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(null);
    load().catch((err) => setError(messageFor(err)));
  }, [open, load]);

  async function check() {
    setChecking(true);
    setError(null);
    try {
      await api.checkToolUpdates();
      await load();
      onChanged();
    } catch (err) {
      setError(messageFor(err, t("tools.checkFailed")));
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="update-log">
      {error && (
        <p className="alert small" role="alert">
          {error}
        </p>
      )}
      {releases?.length === 0 && (
        <p className="empty" role="status">
          {t("updateLog.empty")}
        </p>
      )}
      {releases?.map((release, i) => {
        const notes = notesSection(release.notes, locale);
        return (
          <details key={release.version} open={i === 0}>
            <summary>
              <span>{t("updateLog.version", { version: release.version })}</span>
              <span className="hint">{releaseDate(release.published_at)}</span>
            </summary>
            {notes ? (
              <ReleaseNotes notes={notes} />
            ) : (
              <p className="hint">{t("updateModal.noNotes")}</p>
            )}
          </details>
        );
      })}
      <button type="button" className="btn small" disabled={checking} onClick={() => void check()}>
        {checking ? t("tools.checking") : t("updateLog.checkNow")}
      </button>
    </div>
  );
}
