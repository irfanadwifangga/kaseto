import { stubDialog } from "./test/dialog";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { api, ApiError, type Job } from "./api";
import { JobsTable } from "./JobsTable";
import { t } from "./i18n";
import { statusLabel } from "./messages";
import { hydratePrefs, resetPrefs } from "./prefs";

vi.mock("./api", async (original) => ({
  ...(await original<typeof import("./api")>()),
  api: { jobsPage: vi.fn(), deleteJob: vi.fn() },
}));
vi.mock("./useJobStream", () => ({ useJobStream: () => ({ done: false }) }));
const job: Job = {
  id: "one",
  source_url: "",
  source_key: "youtube:aaaaaaaaaaa",
  title: "Recording",
  status: "cancelled",
  preset_id: "mp3",
  filename_mode: "title",
  progress: null,
  attempt_count: 0,
  created_at: "2026-10-29T00:00:00Z",
};

beforeEach(() => {
  localStorage.clear();
  resetPrefs();
});

stubDialog();

it("queries the server for search and numbered pages", async () => {
  vi.mocked(api.jobsPage).mockImplementation(async (params) => ({
    jobs: [job],
    total: 23,
    page: params.page,
    page_size: params.page_size,
  }));
  render(<JobsTable presets={[]} />);
  await screen.findByText("Recording");
  fireEvent.click(screen.getByRole("button", { name: t("jobs.next") }));
  await waitFor(() =>
    expect(api.jobsPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
      expect.any(AbortSignal),
    ),
  );
  fireEvent.change(screen.getByRole("searchbox", { name: t("jobs.search") }), {
    target: { value: "old recording" },
  });
  await waitFor(() =>
    expect(api.jobsPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: "old recording", page: 1 }),
      expect.any(AbortSignal),
    ),
  );
  fireEvent.change(screen.getByRole("searchbox", { name: t("jobs.search") }), {
    target: { value: "another recording" },
  });
  fireEvent.submit(screen.getByRole("search", { name: t("jobs.search") }));
  await waitFor(() =>
    expect(api.jobsPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: "another recording", page: 1 }),
      expect.any(AbortSignal),
    ),
  );
  expect(screen.getByRole("button", { name: t("jobs.search") }).getAttribute("type")).toBe(
    "submit",
  );
  fireEvent.click(screen.getByRole("button", { name: t("capture.clearInput") }));
  await waitFor(() =>
    expect(api.jobsPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: "", page: 1 }),
      expect.any(AbortSignal),
    ),
  );
  expect(
    (screen.getByRole("searchbox", { name: t("jobs.search") }) as HTMLInputElement).value,
  ).toBe("");
});

it("ignores a previous filter response arriving after the current response", async () => {
  let finish!: (value: { jobs: Job[]; total: number; page: number; page_size: number }) => void;
  vi.mocked(api.jobsPage).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  vi.mocked(api.jobsPage).mockResolvedValue({
    jobs: [{ ...job, title: "Current filter" }],
    total: 1,
    page: 1,
    page_size: 10,
  });
  render(<JobsTable presets={[]} />);
  fireEvent.change(screen.getByRole("combobox", { name: t("jobs.status") }), {
    target: { value: "cancelled" },
  });
  await screen.findByText("Current filter");
  await act(async () =>
    finish({ jobs: [{ ...job, title: "Stale response" }], total: 1, page: 1, page_size: 10 }),
  );
  expect(screen.queryByText("Stale response")).toBeNull();
});

it("hides the load error while disconnected", async () => {
  vi.mocked(api.jobsPage).mockRejectedValue(new ApiError("INTERNAL", 500));
  const { rerender } = render(<JobsTable presets={[]} connected={false} />);
  await waitFor(() => expect(api.jobsPage).toHaveBeenCalled());
  await act(async () => {});
  expect(screen.queryByRole("alert")).toBeNull();

  rerender(<JobsTable presets={[]} />);
  expect(await screen.findByRole("alert")).toBeTruthy();
});

it("does not claim there are no downloads when the load failed", async () => {
  vi.mocked(api.jobsPage).mockReset().mockRejectedValue(new ApiError("INTERNAL", 500));
  const { rerender } = render(<JobsTable presets={[]} connected={false} />);
  await waitFor(() => expect(api.jobsPage).toHaveBeenCalled());
  await act(async () => {});
  expect(screen.queryByText(t("queue.empty"))).toBeNull();
  expect(screen.queryByText(t("jobs.loading"))).toBeNull();

  rerender(<JobsTable presets={[]} />);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByText(t("queue.empty"))).toBeNull();
});

function page(jobs: Job[]) {
  return async (params: { page: number; page_size: number }) => ({
    jobs,
    total: jobs.length,
    page: params.page,
    page_size: params.page_size,
  });
}

it("shows the empty state with no jobs and no filters", async () => {
  vi.mocked(api.jobsPage).mockImplementation(page([]));
  render(<JobsTable presets={[]} />);
  expect(await screen.findByText(t("queue.empty"))).toBeTruthy();
  expect(screen.queryByRole("button", { name: t("jobs.clearFilters") })).toBeNull();
});

it("clears search and filters from the no-match state", async () => {
  vi.mocked(api.jobsPage).mockImplementation(page([]));
  render(<JobsTable presets={[]} />);
  const searchbox = screen.getByRole("searchbox", { name: t("jobs.search") }) as HTMLInputElement;
  // Search text alone is enough to offer the button.
  fireEvent.change(searchbox, { target: { value: "nothing" } });
  await waitFor(() =>
    expect(api.jobsPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: "nothing" }),
      expect.any(AbortSignal),
    ),
  );
  expect(await screen.findByRole("button", { name: t("jobs.clearFilters") })).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox", { name: t("jobs.status") }), {
    target: { value: "failed" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: t("capture.kind") }), {
    target: { value: "video" },
  });
  fireEvent.click(await screen.findByRole("button", { name: t("jobs.clearFilters") }));
  expect(searchbox.value).toBe("");
  // The button unmounts, so focus must not fall back to the body.
  expect(document.activeElement).toBe(searchbox);
  await waitFor(() =>
    expect(api.jobsPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: "", status: "", kind: "", page: 1 }),
      expect.any(AbortSignal),
    ),
  );
  expect(await screen.findByText(t("queue.empty"))).toBeTruthy();
});

it("does not offer to clear a whitespace-only search", async () => {
  vi.mocked(api.jobsPage).mockImplementation(page([]));
  render(<JobsTable presets={[]} />);
  await screen.findByText(t("queue.empty"));
  fireEvent.change(screen.getByRole("searchbox", { name: t("jobs.search") }), {
    target: { value: "   " },
  });
  expect(screen.getByText(t("queue.empty"))).toBeTruthy();
  expect(screen.queryByRole("button", { name: t("jobs.clearFilters") })).toBeNull();
});

it("adds no row alert while disconnected", async () => {
  vi.mocked(api.jobsPage).mockImplementation(page([job]));
  vi.mocked(api.deleteJob).mockRejectedValue(new ApiError("INTERNAL", 500));
  const { rerender } = render(<JobsTable presets={[]} connected={false} />);
  await screen.findByText("Recording");
  fireEvent.click(screen.getByRole("button", { name: t("history.delete") }));
  await act(async () => {
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t("history.confirmYes") }));
  });
  expect(screen.queryByRole("alert")).toBeNull();

  rerender(<JobsTable presets={[]} />);
  expect(screen.getByRole("alert")).toBeTruthy();
});

it("shows the percent next to a running job's progress", async () => {
  vi.mocked(api.jobsPage).mockImplementation(
    page([{ ...job, status: "downloading", progress: 42 }]),
  );
  render(<JobsTable presets={[]} />);
  expect(await screen.findByText("42%")).toBeTruthy();
});

function viewButton(view: "list" | "grid") {
  return screen.getByRole("button", { name: t(view === "grid" ? "jobs.viewGrid" : "jobs.viewList") });
}

it("switches between list and grid rendering and persists the choice", async () => {
  vi.mocked(api.jobsPage).mockImplementation(page([job]));
  render(<JobsTable presets={[]} />);
  await screen.findByText("Recording");
  expect(screen.getByRole("table")).toBeTruthy();
  expect(viewButton("list").getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(viewButton("grid"));
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  expect(viewButton("grid").getAttribute("aria-pressed")).toBe("true");
  expect(localStorage.getItem("yt2mp3.view")).toBe("grid");

  fireEvent.click(viewButton("list"));
  expect(screen.getByRole("table")).toBeTruthy();
  expect(localStorage.getItem("yt2mp3.view")).toBe("list");
});

it("restores a stored grid view with title, status and actions on the card", async () => {
  localStorage.setItem("yt2mp3.view", "grid");
  vi.mocked(api.jobsPage).mockImplementation(page([job]));
  render(<JobsTable presets={[]} />);
  const card = within(await screen.findByRole("listitem"));
  expect(card.getByText("Recording")).toBeTruthy();
  expect(card.getByText(statusLabel("cancelled"))).toBeTruthy();
  expect(card.getByRole("button", { name: t("history.retry") })).toBeTruthy();
  expect(card.getByRole("button", { name: t("history.delete") })).toBeTruthy();
});

it("falls back to the list for a garbage stored view", async () => {
  localStorage.setItem("yt2mp3.view", "mosaic");
  vi.mocked(api.jobsPage).mockImplementation(page([job]));
  render(<JobsTable presets={[]} />);
  await screen.findByText("Recording");
  expect(screen.getByRole("table")).toBeTruthy();
});

it("keeps working when storage is unavailable", async () => {
  const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.mocked(api.jobsPage).mockImplementation(page([job]));
  render(<JobsTable presets={[]} />);
  await screen.findByText("Recording");
  fireEvent.click(viewButton("grid"));
  expect(screen.getByRole("listitem")).toBeTruthy();
  get.mockRestore();
  set.mockRestore();
});

it("confirms a delete from a grid card", async () => {
  localStorage.setItem("yt2mp3.view", "grid");
  vi.mocked(api.jobsPage).mockImplementation(page([job]));
  vi.mocked(api.deleteJob).mockResolvedValue(undefined as never);
  render(<JobsTable presets={[]} />);
  const card = within(await screen.findByRole("listitem"));
  fireEvent.click(card.getByRole("button", { name: t("history.delete") }));
  expect(screen.getByRole("dialog", { name: t("history.confirmTitle") })).toBeTruthy();
  await act(async () => {
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: t("history.confirmYes") }));
  });
  expect(api.deleteJob).toHaveBeenCalledWith("one");
});

// Baris tidak boleh dipasang ulang saat ganti tampilan: stream job yang
// berjalan, konfirmasi hapus, dan status sibuk ikut bertahan.
it("keeps row state when the view changes", async () => {
  vi.mocked(api.jobsPage).mockImplementation(page([job]));
  render(<JobsTable presets={[]} />);
  await screen.findByText("Recording");
  fireEvent.click(screen.getByRole("button", { name: t("history.delete") }));
  fireEvent.click(viewButton("grid"));
  expect(screen.getByRole("dialog", { name: t("history.confirmTitle") })).toBeTruthy();
});

it("follows the stored queue view once it is loaded", async () => {
  vi.mocked(api.jobsPage).mockResolvedValue({ jobs: [job], total: 1, page: 1, page_size: 10 });
  render(<JobsTable presets={[]} />);
  await screen.findByText("Recording");
  act(() =>
    hydratePrefs([{ key: "ui_view", value: "grid", kind: "enum", requires_restart: false }]),
  );
  expect(
    screen.getByRole("button", { name: t("jobs.viewGrid") }).getAttribute("aria-pressed"),
  ).toBe("true");
});

it("offers to delete the file too, and cancel keeps the job", async () => {
  vi.mocked(api.deleteJob).mockReset();
  vi.mocked(api.jobsPage).mockImplementation(
    page([{ ...job, status: "completed", file_id: "file-1", error_code: undefined }]),
  );
  render(<JobsTable presets={[]} />);
  await screen.findByText("Recording");
  fireEvent.click(screen.getByRole("button", { name: t("history.delete") }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: t("history.confirmNo") }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api.deleteJob).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: t("history.delete") }));
  await act(async () => {
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: t("history.removeWithFile") }),
    );
  });
  expect(api.deleteJob).toHaveBeenCalledWith("one", true);
});
