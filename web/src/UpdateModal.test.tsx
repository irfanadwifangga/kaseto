import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { api, type Health, type Release, type Setting } from "./api";
import { App } from "./App";
import { setLocale, t } from "./i18n";
import { resetPrefs } from "./prefs";
import { stubDialog } from "./test/dialog";

vi.mock("./api", async (original) => ({
  ...(await original<typeof import("./api")>()),
  api: {
    health: vi.fn(),
    jobs: vi.fn(),
    presets: vi.fn(),
    settings: vi.fn(),
    updateSettings: vi.fn(),
    releases: vi.fn(),
  },
}));
vi.mock("./Capture", () => ({ Capture: () => null }));
vi.mock("./JobsTable", () => ({ JobsTable: () => null }));
vi.mock("./SettingsDialog", () => ({ SettingsDialog: () => null }));
vi.mock("./LogsPanel", () => ({ LogsPanel: () => null }));

stubDialog();

const release = (
  version: string,
  notes = `## English\n- Notes of ${version}`,
): Release => ({
  version,
  published_at: "2026-12-17T08:00:00Z",
  notes,
  url: `https://example.test/v${version}`,
});

function health({
  current = "0.6.0",
  latest,
  ready = true,
}: { current?: string; latest?: string; ready?: boolean } = {}): Health {
  const tool = {
    available: ready,
    version: "",
    update_available: false,
    updatable: false,
  };
  return {
    app: "yt-to-mp3",
    version: current,
    commit: "test",
    status: "ok",
    uptime_seconds: 1,
    spa_built: true,
    output_dir: "D:/out",
    tools: { "yt-dlp": tool, ffmpeg: tool },
    queue: { active: 0, queued: 0, capacity: 2 },
    app_update: {
      current,
      latest,
      update_available: latest !== undefined,
      release_url: "https://example.test/latest",
    },
  };
}

function server(
  h: Health,
  prefs: Record<string, string> = {},
  releases: Release[] = [release("0.7.0"), release("0.6.0")],
) {
  vi.mocked(api.health).mockResolvedValue(h);
  vi.mocked(api.settings).mockResolvedValue({
    settings: Object.entries(prefs).map(([key, value]): Setting => ({
      key,
      value,
      kind: "string",
      requires_restart: false,
    })),
  });
  vi.mocked(api.releases).mockResolvedValue({ releases });
}

/** Menjalankan polling dan percobaan ulang tanpa menunggu waktu nyata. */
const advance = (ms = 100) => act(() => vi.advanceTimersByTimeAsync(ms));

async function start() {
  render(<App />);
  await advance();
}

const updateTitle = () => t("app.updateAvailable", { version: "0.7.0" });
const newsTitle = () => t("updateModal.newTitle", { version: "0.6.0" });
const written = () =>
  vi.mocked(api.updateSettings).mock.calls.map(([values]) => values);
const dialog = () => screen.queryByRole("dialog");

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  setLocale("en");
  resetPrefs();
  vi.mocked(api.jobs).mockResolvedValue({ jobs: [] });
  vi.mocked(api.presets).mockResolvedValue({ presets: [] });
  vi.mocked(api.updateSettings).mockResolvedValue({ settings: [] });
});

it("offers the newer version once and records Later as dismissed", async () => {
  server(health({ latest: "0.7.0" }), { ui_seen_version: "0.5.0" });
  await start();
  expect(screen.getByRole("dialog", { name: updateTitle() })).toBeTruthy();
  expect(screen.getByText("Notes of 0.7.0")).toBeTruthy();
  expect(
    screen.getByText(t("updateModal.current", { version: "0.6.0" })),
  ).toBeTruthy();
  const download = screen.getByRole("link", {
    name: t("settings.about.download", { version: "0.7.0" }),
  });
  expect(download.getAttribute("href")).toBe("https://example.test/v0.7.0");

  fireEvent.click(screen.getByRole("button", { name: t("updateModal.later") }));
  await vi.waitFor(() =>
    expect(written()).toEqual([{ ui_dismissed_version: "0.7.0" }]),
  );
  await advance(10_000);
  expect(dialog()).toBeNull();
});

it("treats Escape as Later", async () => {
  server(health({ latest: "0.7.0" }), { ui_seen_version: "0.6.0" });
  await start();
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { cancelable: true }),
  );
  expect(dialog()).toBeNull();
  await vi.waitFor(() =>
    expect(written()).toEqual([{ ui_dismissed_version: "0.7.0" }]),
  );
});

it("waits for the stored preferences before deciding", async () => {
  server(health({ latest: "0.7.0" }), {});
  let resolve!: (value: { settings: Setting[] }) => void;
  vi.mocked(api.settings).mockReturnValue(new Promise((r) => (resolve = r)));
  await start();
  expect(dialog()).toBeNull();
  const stored = (key: string, value: string): Setting => ({
    key,
    value,
    kind: "string",
    requires_restart: false,
  });
  await act(async () =>
    resolve({
      settings: [
        stored("ui_dismissed_version", "0.7.0"),
        stored("ui_seen_version", "0.6.0"),
      ],
    }),
  );
  await advance(10_000);
  expect(dialog()).toBeNull();
});

it("applies the stored language without a reload", async () => {
  server(health(), { ui_locale: "id", ui_seen_version: "0.6.0" });
  await start();
  expect(
    screen
      .getByRole("button", { name: "Bahasa Indonesia" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
});

it("waits for the release list to contain the version", async () => {
  server(health(), { ui_seen_version: "0.5.0" });
  vi.mocked(api.releases).mockResolvedValueOnce({ releases: [] });
  await start();
  expect(dialog()).toBeNull();
  await advance(3000);
  expect(screen.getByRole("dialog", { name: newsTitle() })).toBeTruthy();
});

it("still offers an update whose notes never arrive", async () => {
  server(health({ latest: "0.7.0" }), {}, []);
  await start();
  await advance(15_000);
  expect(screen.getByText(t("updateModal.noNotes"))).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: t("updateModal.releasePage") })
      .getAttribute("href"),
  ).toBe("https://example.test/latest");
});

it("shows what's new after an upgrade and records it on Close", async () => {
  server(health(), {});
  await start();
  expect(screen.getByRole("dialog", { name: newsTitle() })).toBeTruthy();
  expect(screen.getByText("Notes of 0.6.0")).toBeTruthy();
  await vi.waitFor(() => expect(written()).toEqual([]));
  fireEvent.click(screen.getByRole("button", { name: t("updateModal.close") }));
  await vi.waitFor(() =>
    expect(written()).toEqual([{ ui_seen_version: "0.6.0" }]),
  );
  await advance(10_000);
  expect(dialog()).toBeNull();
});

it("skips what's new without notes and does not record it", async () => {
  server(health(), { ui_seen_version: "0.5.0" }, [release("0.6.0", "")]);
  await start();
  await advance(15_000);
  expect(dialog()).toBeNull();
  await vi.waitFor(() => expect(written()).toEqual([]));
});

it("records the version silently on a fresh install", async () => {
  server(health({ ready: false }), {});
  await start();
  await advance(10_000);
  expect(dialog()).toBeNull();
  await vi.waitFor(() =>
    expect(written()).toEqual([{ ui_seen_version: "0.6.0" }]),
  );
});

it("never shows what's new in a development build", async () => {
  server(health({ current: "0.6.0-dev" }), {}, [release("0.6.0-dev")]);
  await start();
  await advance(10_000);
  expect(dialog()).toBeNull();
  await vi.waitFor(() => expect(written()).toEqual([]));
});

it("does not repeat a version that was already seen or follows a downgrade", async () => {
  server(health(), { ui_seen_version: "0.10.0" });
  await start();
  await advance(10_000);
  expect(dialog()).toBeNull();
  await vi.waitFor(() => expect(written()).toEqual([]));
});

it("never stacks over the setup card", async () => {
  server(health({ latest: "0.7.0", ready: false }), {});
  await start();
  await advance(10_000);
  expect(dialog()).toBeNull();
});

it("waits until another dialog is closed", async () => {
  server(health({ latest: "0.7.0" }), {});
  let resolve!: (value: { releases: Release[] }) => void;
  vi.mocked(api.releases).mockReturnValue(new Promise((r) => (resolve = r)));
  await start();
  fireEvent.click(screen.getByRole("button", { name: t("app.logs") }));
  await advance(2000);
  await act(async () => resolve({ releases: [release("0.7.0")] }));
  await advance(5000);
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: t("settings.close") }));
  await advance(2000);
  expect(screen.getByRole("dialog", { name: updateTitle() })).toBeTruthy();
});
