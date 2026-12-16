import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { api, ApiError, type Release, type Health, type Setting } from "./api";
import { dateLocale, setLocale, t } from "./i18n";
import { resetPrefs } from "./prefs";
import { SettingsDialog } from "./SettingsDialog";
import { stubDialog } from "./test/dialog";

vi.mock("./api", async (original) => ({
  ...(await original<typeof import("./api")>()),
  api: {
    settings: vi.fn(),
    updateSettings: vi.fn(),
    tools: vi.fn(),
    releases: vi.fn(),
    health: vi.fn(),
    checkToolUpdates: vi.fn(),
  },
}));

stubDialog();

const release = (version: string): Release => ({
  version,
  published_at: "2026-12-17T08:00:00Z",
  notes: `## English\n- Notes of ${version}`,
  url: `https://example.test/v${version}`,
});

const setting = (key: string, value = ""): Setting => ({
  key,
  value,
  kind: "string",
  requires_restart: false,
});

const open = () =>
  render(
    <SettingsDialog
      section="about"
      health={null}
      presets={[]}
      onClose={() => {}}
      onChanged={() => {}}
    />,
  );

beforeEach(() => {
  localStorage.clear();
  setLocale("en");
  resetPrefs();
  Element.prototype.scrollIntoView = () => {};
  vi.mocked(api.settings).mockResolvedValue({ settings: [] });
  vi.mocked(api.tools).mockResolvedValue({ tools: {}, progress: {} });
  vi.mocked(api.releases).mockResolvedValue({ releases: [] });
  vi.mocked(api.health).mockResolvedValue({
    app_update: { current: "0.6.0", latest: "0.6.0", update_available: false },
  } as Health);
  vi.mocked(api.updateSettings).mockResolvedValue({ settings: [] });
});

it("keeps the stored UI preferences out of the form", async () => {
  vi.mocked(api.settings).mockResolvedValue({
    settings: [
      setting("future_setting"),
      setting("ui_theme"),
      setting("ui_seen_version"),
    ],
  });
  open();
  expect(await screen.findByLabelText("future_setting")).toBeTruthy();
  expect(screen.queryByLabelText("ui_theme")).toBeNull();
  expect(screen.queryByLabelText("ui_seen_version")).toBeNull();
});

it("writes the chosen theme through, including the system theme", async () => {
  open();
  fireEvent.click(
    screen.getByRole("radio", { name: t("settings.theme.dark") }),
  );
  fireEvent.click(
    screen.getByRole("radio", { name: t("settings.theme.system") }),
  );
  await vi.waitFor(() =>
    expect(
      vi.mocked(api.updateSettings).mock.calls.map(([values]) => values),
    ).toEqual([{ ui_theme: "dark" }, { ui_theme: "system" }]),
  );
});

it("lists the last releases and opens the notes in a modal", async () => {
  const versions = Array.from({ length: 11 }, (_, i) => `0.${20 - i}.0`);
  vi.mocked(api.releases).mockResolvedValue({ releases: versions.map(release) });
  const { container } = open();
  const newest = await screen.findByText(t("updateLog.version", { version: "0.20.0" }));
  expect(container.querySelectorAll(".update-log li")).toHaveLength(10);
  expect(screen.queryByText("Notes of 0.20.0")).toBeNull();

  fireEvent.click(newest.closest("button")!);
  const modal = within(
    screen.getByRole("dialog", {
      name: t("updateLog.version", { version: "0.20.0" }),
      hidden: true,
    }),
  );
  expect(modal.getByText("Notes of 0.20.0")).toBeTruthy();
  const date = new Date("2026-12-17T08:00:00Z").toLocaleDateString(dateLocale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  expect(modal.getByText(date)).toBeTruthy();
});

it("checks now, then reloads the list", async () => {
  open();
  expect(await screen.findByText(t("updateLog.empty"))).toBeTruthy();
  vi.mocked(api.checkToolUpdates).mockResolvedValue({
    tools: {},
    progress: {},
  });
  vi.mocked(api.releases).mockResolvedValue({ releases: [release("0.6.0")] });
  fireEvent.click(
    screen.getByRole("button", { name: t("updateLog.checkNow") }),
  );
  expect(await screen.findByText(t("updateLog.version", { version: "0.6.0" }))).toBeTruthy();
  expect(screen.getByText(t("check.upToDate", { version: "0.6.0" }))).toBeTruthy();
  expect(api.checkToolUpdates).toHaveBeenCalledTimes(1);
});

it("marks the installed release", async () => {
  vi.mocked(api.releases).mockResolvedValue({ releases: [release("0.6.0"), release("0.5.0")] });
  render(
    <SettingsDialog
      section="updates"
      health={{ tools: {}, app_update: { current: "0.5.0", update_available: false } } as never}
      presets={[]}
      onClose={() => {}}
      onChanged={() => {}}
    />,
  );
  const label = await screen.findByText(t("updateLog.installed"));
  expect(label.closest("button")!.textContent).toContain("0.5.0");
});

it("reports a failed check", async () => {
  open();
  await screen.findByText(t("updateLog.empty"));
  vi.mocked(api.checkToolUpdates).mockRejectedValue(
    new ApiError("TOOL_UPDATE_CHECK_FAILED", 502),
  );
  fireEvent.click(
    screen.getByRole("button", { name: t("updateLog.checkNow") }),
  );
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toContain(t("error.TOOL_UPDATE_CHECK_FAILED")),
  );
  fireEvent.click(screen.getByRole("button", { name: t("toast.close") }));
  expect(screen.queryByRole("alert")).toBeNull();
});
