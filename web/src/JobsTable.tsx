import { Select } from "./Select";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { api, downloadFile, isTerminal, updateYtdlpAndRetry, type Job, type Preset } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { Cover } from "./Cover";
import { gridLayout } from "./gridLayout";
import {
  BrandMark,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadIcon,
  FolderIcon,
  GridIcon,
  ListIcon,
  RetryIcon,
  SearchIcon,
  TrashIcon,
} from "./icons";
import { t } from "./i18n";
import {
  formatBytes,
  formatDuration,
  messageFor,
  messageForCode,
  presetFullLabel,
  statusLabel,
} from "./messages";
import { useJobStream } from "./useJobStream";
import { chooseView, currentView, usePrefs } from "./prefs";
import { estimateConstantBytes } from "./estimate";

const STATUSES = [
  "active",
  "queued",
  "downloading",
  "converting",
  "completed",
  "failed",
  "cancelled",
];
const PERMANENT = new Set([
  "VIDEO_PRIVATE",
  "VIDEO_UNAVAILABLE",
  "GEO_BLOCKED",
  "AGE_RESTRICTED",
  "LIVE_NOT_SUPPORTED",
  "UNSUPPORTED_URL",
  "INVALID_URL",
  "INVALID_TRIM",
]);

export function JobsTable({
  presets,
  refreshKey = 0,
  connected = true,
}: {
  presets: Preset[];
  refreshKey?: number;
  /** False saat server tidak terjangkau; banner di App sudah mewakili error muat. */
  connected?: boolean;
}) {
  const [rows, setRows] = useState<Job[]>([]);
  const rowsRef = useRef<Job[]>([]);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  usePrefs();
  const view = currentView();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updates, setUpdates] = useState(false);
  const [revision, setRevision] = useState(0);
  const changed = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    let disposed = false;
    let request: AbortController | undefined;
    async function load(replace: boolean) {
      if (request) return;
      const controller = new AbortController();
      request = controller;
      if (replace) setLoading(true);
      try {
        const result = await api.jobsPage(
          { page, page_size: pageSize, q: query, status, kind },
          controller.signal,
        );
        if (disposed) return;
        setTotal(result.total);
        if (result.page !== page) {
          setPage(result.page);
          return;
        }
        const idsChanged =
          result.jobs.map((j) => j.id).join() !== rowsRef.current.map((j) => j.id).join();
        if (replace || !idsChanged) {
          rowsRef.current = result.jobs;
          setRows(result.jobs);
          setUpdates(false);
        } else {
          // New tasks should not move the row a user is reading or about to act on.
          const fresh = new Map(result.jobs.map((j) => [j.id, j]));
          rowsRef.current = rowsRef.current.map((j) => fresh.get(j.id) ?? j);
          setRows(rowsRef.current);
          setUpdates(true);
        }
        setError("");
      } catch (err) {
        if (!disposed) setError(messageFor(err));
      } finally {
        request = undefined;
        if (!disposed) setLoading(false);
      }
    }
    function resume() {
      if (document.visibilityState === "hidden") return;
      request?.abort();
      // The next tick retries after the aborted request has released its slot.
      setRevision((n) => n + 1);
    }
    void load(true);
    const timer = setInterval(() => void load(false), 3000);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    return () => {
      disposed = true;
      clearInterval(timer);
      request?.abort();
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
    };
  }, [page, pageSize, query, status, kind, refreshKey, revision]);
  // Mengikuti query yang benar-benar dikirim, bukan teks yang masih diketik.
  const filtered = Boolean(query || status || kind);
  function clearFilters() {
    setSearch("");
    setQuery("");
    setStatus("");
    setKind("");
    setPage(1);
    // Tombolnya hilang setelah ini; tanpa ini fokus jatuh ke body.
    searchRef.current?.focus();
  }
  const grid = view === "grid";
  const scrollRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = scrollRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() =>
      setArea({ width: element.clientWidth, height: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const fit = grid ? gridLayout(area.width, area.height, pageSize) : null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const firstPage = Math.max(1, Math.min(page - 2, pages - 4));
  const pageNumbers = Array.from({ length: Math.min(5, pages) }, (_, i) => firstPage + i);
  return (
    <section className="queue-workspace" aria-labelledby="jobs-heading">
      <div className="queue-toolbar">
        <h2 id="jobs-heading">
          {t("jobs.title")} <span className="count">{total}</span>
        </h2>
        <form
          className="queue-search"
          role="search"
          aria-label={t("jobs.search")}
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search.trim());
            setPage(1);
          }}>
          <button type="submit" className="queue-search-submit" aria-label={t("jobs.search")}>
            <SearchIcon />
          </button>
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("jobs.search")}
            aria-label={t("jobs.search")}
            type="search"
            maxLength={200}
          />
          {search && (
            <button
              type="button"
              className="icon-btn"
              aria-label={t("capture.clearInput")}
              onClick={() => {
                setSearch("");
                setQuery("");
                setPage(1);
              }}>
              <CloseIcon />
            </button>
          )}
        </form>
        <Select
          value={status}
          aria-label={t("jobs.status")}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}>
          <option value="">{t("jobs.allStatuses")}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === "active" ? t("queue.title") : statusLabel(s)}
            </option>
          ))}
        </Select>
        <Select
          value={kind}
          aria-label={t("capture.kind")}
          onChange={(e) => {
            setKind(e.target.value);
            setPage(1);
          }}>
          <option value="">{t("jobs.allKinds")}</option>
          <option value="audio">{t("capture.kindAudio")}</option>
          <option value="video">{t("capture.kindVideo")}</option>
        </Select>
        <div className="view-toggle" role="group" aria-label={t("jobs.view")}>
          {(
            [
              ["list", "jobs.viewList", ListIcon],
              ["grid", "jobs.viewGrid", GridIcon],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              type="button"
              key={value}
              className="toolbar-icon"
              aria-label={t(label)}
              data-tooltip={t(label)}
              aria-pressed={view === value}
              onClick={() => chooseView(value)}>
              <Icon />
            </button>
          ))}
        </div>
      </div>
      {error && connected && (
        <p className="alert" role="alert">
          {error}{" "}
          <button type="button" className="link" onClick={changed}>
            {t("capture.retry")}
          </button>
        </p>
      )}
      {updates && (
        <button className="list-update" type="button" onClick={changed}>
          {t("jobs.updated")}
        </button>
      )}
      {/* --page-size dipakai CSS untuk membagi tinggi area menjadi tinggi baris. */}
      <div
        ref={scrollRef}
        className="queue-table-scroll"
        aria-busy={loading}
        style={
          {
            "--page-size": pageSize,
            "--grid-columns": fit?.columns,
            "--cover-h": fit ? `${fit.coverHeight}px` : undefined,
          } as CSSProperties
        }>
        {/* Grid memakai elemen yang sama dengan daftar supaya baris tidak dipasang
            ulang (stream dan konfirmasi hapus bertahan); hanya CSS dan role beda. */}
        <table
          className={`queue-table ${grid ? "is-grid" : "is-list"}${fit ? " is-fitted" : ""}${fit?.compact ? " is-compact" : ""}`}
          role={grid ? "presentation" : undefined}>
          {!grid && (
            <thead>
              <tr>
                <th>{t("capture.tagTitle")}</th>
                <th>{t("capture.format")}</th>
                <th>{t("jobs.duration")}</th>
                <th>{t("jobs.size")}</th>
                <th>{t("jobs.status")}</th>
                <th>{t("jobs.actions")}</th>
              </tr>
            </thead>
          )}
          <tbody role={grid ? "list" : undefined}>
            {rows.map((job) => (
              <JobRow
                key={job.id}
                grid={grid}
                job={job}
                preset={presets.find((p) => p.id === job.preset_id)}
                onChanged={changed}
                connected={connected}
              />
            ))}
          </tbody>
        </table>
        {/* Daftar kosong karena gagal dimuat bukan berarti belum ada unduhan. */}
        {rows.length === 0 && (loading || !error) && (
          <p className="empty" role="status">
            {!loading && <BrandMark className="empty-mark" />}
            <span>
              {loading
                ? t("jobs.loading")
                : filtered
                  ? t("jobs.noMatch")
                  : t("queue.empty")}
            </span>
            {!loading && filtered && (
              <button type="button" className="btn small" onClick={clearFilters}>
                {t("jobs.clearFilters")}
              </button>
            )}
          </p>
        )}
      </div>
      <footer className="queue-pagination">
        <span className="hint">
          {t("jobs.range", {
            start: total === 0 ? 0 : (page - 1) * pageSize + 1,
            end: Math.min(page * pageSize, total),
            total,
          })}
        </span>
        <label>
          {t("jobs.perPage")}{" "}
          <Select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}>
            {[10, 25, 50].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
        </label>
        <nav aria-label={t("jobs.pagination")}>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("jobs.previous")}
            disabled={page <= 1 || loading}
            onClick={() => setPage((n) => n - 1)}>
            <ChevronLeftIcon />
          </button>
          {pageNumbers.map((n) => (
            <button
              type="button"
              key={n}
              className="page-button"
              aria-current={n === page ? "page" : undefined}
              onClick={() => setPage(n)}
              disabled={loading}>
              {n}
            </button>
          ))}
          <button
            type="button"
            className="icon-btn"
            aria-label={t("jobs.next")}
            disabled={page >= pages || loading}
            onClick={() => setPage((n) => n + 1)}>
            <ChevronRightIcon />
          </button>
        </nav>
      </footer>
    </section>
  );
}

/** Satu job; di tampilan grid baris yang sama ditata sebagai kartu lewat CSS. */
function JobRow({
  job,
  preset,
  onChanged,
  grid,
  connected,
}: {
  job: Job;
  preset?: Preset;
  onChanged: () => void;
  grid: boolean;
  connected: boolean;
}) {
  const stream = useJobStream(job.id, !isTerminal(job.status));
  const status = isTerminal(job.status) ? job.status : (stream.status ?? job.status);
  const progress = isTerminal(job.status) ? job.progress : (stream.percent ?? job.progress);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (stream.done) onChanged();
  }, [stream.done, onChanged]);
  async function run(action: () => Promise<unknown>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      onChanged();
    } catch (err) {
      setError(messageFor(err));
    } finally {
      busyRef.current = false;
      setBusy(false);
      setConfirm(false);
    }
  }
  const title = job.title || job.source_key;
  const hasFile = status === "completed" && Boolean(job.file_id);
  const estimatedSize =
    preset && job.duration_ms ? estimateConstantBytes(preset, job.duration_ms) : null;
  return (
    <tr role={grid ? "listitem" : undefined}>
      <td>
        <div className="queue-title">
          <Cover sourceKey={job.source_key} state={status === "completed" ? "done" : "dim"} />
          <div>
            <strong title={title}>{title}</strong>
            {job.file_name && <span className="hint queue-file">{job.file_name}</span>}
            {error && connected && (
              <span className="item-error" role="alert">
                {error}
              </span>
            )}
            {job.error_code && <span className="item-error">{messageForCode(job.error_code)}</span>}
            {status === "completed" && !hasFile && (
              <span className="hint">{t("history.missing")}</span>
            )}
          </div>
        </div>
      </td>
      <td title={preset ? presetFullLabel(preset) : job.preset_id}>
        {preset ? presetFullLabel(preset) : job.preset_id}
      </td>
      <td className="mono">{job.duration_ms ? formatDuration(job.duration_ms) : "—"}</td>
      <td className="mono" title={job.file_size_bytes ? undefined : t("estimate.hint")}>
        {job.file_size_bytes
          ? formatBytes(job.file_size_bytes)
          : estimatedSize !== null
            ? `≈ ${formatBytes(estimatedSize)}`
            : "—"}
      </td>
      <td>
        <span className={`job-status status-${status}`}>
          {status === "completed" && <CheckIcon />}
          {statusLabel(status)}
        </span>
        {!isTerminal(status) && status !== "queued" && (
          <span className="job-progress">
            <progress
              max={100}
              value={progress ?? undefined}
              aria-label={t("queue.progressLabel", { title })}
            />
            {progress != null && <span className="mono">{Math.round(progress)}%</span>}
          </span>
        )}
        {job.retry_at && status === "queued" && (
          <span className="hint">
            {t("queue.retryScheduled", {
              seconds: Math.max(0, Math.ceil((Date.parse(job.retry_at) - Date.now()) / 1000)),
              attempt: job.attempt_count,
              max: 3,
            })}
          </span>
        )}
      </td>
      <td>
        <div className="queue-actions">
          {!isTerminal(status) ? (
            <button
              type="button"
              className="btn small ghost"
              disabled={busy || status === "cancelling"}
              onClick={() => void run(() => api.cancelJob(job.id))}>
              <CloseIcon />
              {t("queue.cancel")}
            </button>
          ) : (
            <>
              {hasFile && (
                <>
                  <button
                    type="button"
                    className="btn small"
                    disabled={busy}
                    onClick={() => void run(() => api.revealFile(job.file_id!))}>
                    <FolderIcon />
                    {t("history.reveal")}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={busy}
                    title={t("history.saveCopy")}
                    aria-label={t("history.saveCopy")}
                    onClick={() =>
                      void run(() =>
                        downloadFile(
                          job.file_id!,
                          job.file_name || `${title}.${preset?.format ?? "mp3"}`,
                        ),
                      )
                    }>
                    <DownloadIcon />
                  </button>
                </>
              )}
              {status !== "completed" && !PERMANENT.has(job.error_code ?? "") && (
                <button
                  type="button"
                  className="btn small"
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      job.error_code === "TOOL_OUTDATED"
                        ? updateYtdlpAndRetry(job.id)
                        : api.retryJob(job.id),
                    )
                  }>
                  <RetryIcon />
                  {t(
                    job.error_code === "TOOL_OUTDATED" ? "history.updateAndRetry" : "history.retry",
                  )}
                </button>
              )}
              <button
                type="button"
                className="icon-btn quiet-danger"
                disabled={busy}
                title={t("history.delete")}
                aria-label={t("history.delete")}
                aria-haspopup="dialog"
                onClick={() => setConfirm(true)}>
                <TrashIcon />
              </button>
            </>
          )}
        </div>
        {confirm && isTerminal(status) && (
          <ConfirmDialog
            title={t("history.confirmTitle")}
            icon={<TrashIcon />}
            busy={busy}
            onCancel={() => setConfirm(false)}
            actions={
              hasFile ? (
                <>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => void run(() => api.deleteJob(job.id))}>
                    {t("history.removeOnly")}
                  </button>
                  <button
                    type="button"
                    className="btn danger"
                    disabled={busy}
                    onClick={() => void run(() => api.deleteJob(job.id, true))}>
                    {t("history.removeWithFile")}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn danger"
                  disabled={busy}
                  onClick={() => void run(() => api.deleteJob(job.id))}>
                  {t("history.confirmYes")}
                </button>
              )
            }>
            <strong>{title}</strong>
            <p>{t(hasFile ? "history.confirmDeleteWithFile" : "history.confirmDeleteNoFile")}</p>
          </ConfirmDialog>
        )}
      </td>
    </tr>
  );
}
