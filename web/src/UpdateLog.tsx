import { useCallback, useEffect, useState } from "react";
import { api, type Release } from "./api";
import { dateLocale, locale, t } from "./i18n";
import { ChevronRightIcon } from "./icons";
import { messageFor } from "./messages";
import { Modal } from "./Modal";
import { notesSection, ReleaseNotes } from "./ReleaseNotes";
import { CheckResult, useUpdateCheck } from "./useUpdateCheck";

const LIMIT = 10;

function releaseDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(dateLocale, { year: "numeric", month: "long", day: "numeric" });
}

/** Riwayat rilis di dialog setelan; dibaca dari cache server, jadi bisa offline. */
export function UpdateLog({
  open,
  current,
  onChanged,
}: {
  open: boolean;
  /** Versi yang sedang berjalan, untuk menandai barisnya. */
  current?: string;
  onChanged: () => void;
}) {
  const [releases, setReleases] = useState<Release[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Release | null>(null);
  const update = useUpdateCheck(t("tools.checkFailed"));

  const load = useCallback(async () => {
    const res = await api.releases();
    setReleases(res.releases.slice(0, LIMIT));
    setLoadError(null);
  }, []);

  useEffect(() => {
    if (!open) {
      setSelected(null);
      return;
    }
    load().catch((err) => setLoadError(messageFor(err)));
  }, [open, load]);

  const { dismiss } = update;
  const dismissError = useCallback(() => {
    dismiss();
    setLoadError(null);
  }, [dismiss]);

  async function check() {
    if (!(await update.check())) return;
    await load().catch((err) => setLoadError(messageFor(err)));
    onChanged();
  }

  const notes = selected ? notesSection(selected.notes, locale) : "";

  return (
    <div className="update-log">
      {releases?.length === 0 && (
        <p className="empty" role="status">
          {t("updateLog.empty")}
        </p>
      )}
      {releases && releases.length > 0 && (
        <ul>
          {releases.map((release) => (
            <li key={release.version}>
              <button type="button" aria-haspopup="dialog" onClick={() => setSelected(release)}>
                <span>{t("updateLog.version", { version: release.version })}</span>
                <span className="hint">{releaseDate(release.published_at)}</span>
                {release.version === current && (
                  <span className="release-installed">{t("updateLog.installed")}</span>
                )}
                <ChevronRightIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="btn small"
        disabled={update.checking}
        onClick={() => void check()}>
        {update.checking ? t("tools.checking") : t("updateLog.checkNow")}
      </button>
      <CheckResult
        result={update.result}
        error={update.error ?? loadError}
        onDismiss={dismissError}
      />
      {selected && (
        <Modal
          className="narrow release-modal"
          title={t("updateLog.version", { version: selected.version })}
          onClose={() => setSelected(null)}>
          <p className="hint">{releaseDate(selected.published_at)}</p>
          {notes ? (
            <ReleaseNotes notes={notes} />
          ) : (
            <p className="hint">{t("updateModal.noNotes")}</p>
          )}
          {selected.url && (
            <p>
              <a href={selected.url} target="_blank" rel="noopener noreferrer">
                {t("updateModal.releasePage")}
              </a>
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
