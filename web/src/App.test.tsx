import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api, ApiError, type Health } from "./api";
import { App } from "./App";
import { t } from "./i18n";

vi.mock("./api", async (original) => ({
  ...(await original<typeof import("./api")>()),
  api: {
    health: vi.fn(),
    jobs: vi.fn(),
    presets: vi.fn(),
    settings: vi.fn(),
    shutdown: vi.fn(),
    tools: vi.fn(),
    installTool: vi.fn(),
  },
}));
vi.mock("./Capture", () => ({ Capture: () => null }));
vi.mock("./JobsTable", () => ({ JobsTable: () => null }));
vi.mock("./SettingsDialog", () => ({ SettingsDialog: () => null }));

it("resynchronizes on focus and discards a health response from before resume", async () => {
  const health: Health = {
    app: "yt-to-mp3",
    version: "test",
    commit: "test",
    status: "ok",
    uptime_seconds: 1,
    spa_built: true,
    output_dir: "D:/current",
    tools: {},
    queue: { active: 0, queued: 0, capacity: 2 },
    app_update: { current: "test", update_available: false },
  };
  let stale!: (value: Health) => void;
  vi.mocked(api.health)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          stale = resolve;
        }),
    )
    .mockResolvedValue(health);
  vi.mocked(api.jobs).mockResolvedValue({ jobs: [] });
  vi.mocked(api.presets).mockResolvedValue({ presets: [] });
  vi.mocked(api.settings).mockResolvedValue({ settings: [] });
  render(<App />);
  await waitFor(() => expect(api.health).toHaveBeenCalledTimes(1));
  const signal = vi.mocked(api.health).mock.calls[0]![0]!;
  await act(async () => window.dispatchEvent(new Event("focus")));
  await screen.findByText("D:/current");
  expect(signal.aborted).toBe(true);
  await act(async () => stale({ ...health, output_dir: "D:/stale" }));
  expect(screen.queryByText("D:/stale")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Bahasa Indonesia" }));
  expect(
    screen.getByRole("button", { name: "Bahasa Indonesia" }).getAttribute("aria-pressed"),
  ).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  expect(screen.getByRole("button", { name: "English" }).getAttribute("aria-pressed")).toBe("true");
  const close = vi.spyOn(window, "close").mockImplementation(() => {});
  vi.mocked(api.shutdown).mockResolvedValue({ status: "ok" });
  fireEvent.click(screen.getByRole("button", { name: t("app.quit") }));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(api.shutdown).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(t("app.stopped.title"))).toBeNull();
  close.mockRestore();
});

it("renders the inline brand mark, not the old icon image", async () => {
  const health: Health = {
    app: "yt-to-mp3",
    version: "test",
    commit: "test",
    status: "ok",
    uptime_seconds: 1,
    spa_built: true,
    output_dir: "D:/brand",
    tools: {},
    queue: { active: 0, queued: 0, capacity: 2 },
    app_update: { current: "test", update_available: false },
  };
  vi.mocked(api.health).mockReset().mockResolvedValue(health);
  vi.mocked(api.jobs).mockResolvedValue({ jobs: [] });
  vi.mocked(api.presets).mockResolvedValue({ presets: [] });
  vi.mocked(api.settings).mockResolvedValue({ settings: [] });
  const { container } = render(<App />);
  await screen.findByText("D:/brand");
  expect(container.querySelector(".brand svg")).not.toBeNull();
  expect(container.querySelector(".brand img")).toBeNull();
});

it("shows the setup card instead of the tools chip when a tool is missing", async () => {
  const health: Health = {
    app: "yt-to-mp3",
    version: "test",
    commit: "test",
    status: "ok",
    uptime_seconds: 1,
    spa_built: true,
    output_dir: "D:/setup",
    tools: { "yt-dlp": { available: false, version: "", update_available: false, updatable: false } },
    queue: { active: 0, queued: 0, capacity: 2 },
    app_update: { current: "test", update_available: false },
  };
  vi.mocked(api.health).mockReset().mockResolvedValue(health);
  vi.mocked(api.jobs).mockResolvedValue({ jobs: [] });
  vi.mocked(api.presets).mockResolvedValue({ presets: [] });
  vi.mocked(api.settings).mockResolvedValue({ settings: [] });
  render(<App />);
  expect(await screen.findByRole("heading", { name: t("setup.title") })).toBeTruthy();
  expect(screen.queryByRole("button", { name: t("app.toolsMissing") })).toBeNull();
});

it("shows a single amber reconnecting status when the server is unreachable", async () => {
  const health: Health = {
    app: "yt-to-mp3",
    version: "test",
    commit: "test",
    status: "ok",
    uptime_seconds: 1,
    spa_built: true,
    output_dir: "D:/offline",
    tools: {},
    queue: { active: 0, queued: 0, capacity: 2 },
    app_update: { current: "test", update_available: false },
  };
  vi.mocked(api.health)
    .mockReset()
    .mockResolvedValueOnce(health)
    .mockRejectedValue(new TypeError("fetch failed"));
  vi.mocked(api.jobs).mockResolvedValue({ jobs: [] });
  vi.mocked(api.presets).mockResolvedValue({ presets: [] });
  vi.mocked(api.settings).mockResolvedValue({ settings: [] });
  const { container } = render(<App />);
  await screen.findByText("D:/offline");
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
  });
  const alerts = await screen.findAllByRole("alert");
  expect(alerts).toHaveLength(1);
  expect(alerts[0]!.textContent).toBe(t("app.connectionLost"));
  expect(container.querySelector(".connection-status")!.classList.contains("is-reconnecting")).toBe(
    true,
  );
});

it("does not claim to be reconnecting when the session expired or quitting failed", async () => {
  const health: Health = {
    app: "yt-to-mp3",
    version: "test",
    commit: "test",
    status: "ok",
    uptime_seconds: 1,
    spa_built: true,
    output_dir: "D:/expired",
    tools: {},
    queue: { active: 0, queued: 0, capacity: 2 },
    app_update: { current: "test", update_available: false },
  };
  vi.mocked(api.health).mockReset().mockResolvedValue(health);
  vi.mocked(api.jobs).mockResolvedValue({ jobs: [] });
  vi.mocked(api.presets).mockResolvedValue({ presets: [] });
  vi.mocked(api.settings).mockResolvedValue({ settings: [] });
  vi.mocked(api.shutdown).mockReset().mockRejectedValue(new ApiError("INTERNAL", 500));
  const { container } = render(<App />);
  await screen.findByText("D:/expired");
  const status = () => container.querySelector(".connection-status")!;

  fireEvent.click(screen.getByRole("button", { name: t("app.quit") }));
  await screen.findByRole("alert");
  expect(status().classList.contains("is-reconnecting")).toBe(false);
  expect(status().textContent).toBe(t("app.connected"));

  vi.mocked(api.health).mockRejectedValue(new ApiError("UNAUTHORIZED", 401));
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
  });
  await screen.findByText(t("app.sessionExpired"));
  expect(status().classList.contains("is-reconnecting")).toBe(false);
  expect(status().textContent).toBe(t("app.connected"));
});
