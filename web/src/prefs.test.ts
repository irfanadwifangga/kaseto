import { beforeEach, expect, it, vi } from "vitest";
import { api, type Setting } from "./api";
import { locale, setLocale } from "./i18n";
import {
  chooseLocale,
  chooseTheme,
  chooseView,
  currentTheme,
  currentView,
  dismissVersion,
  dismissedVersion,
  hydratePrefs,
  isHydrated,
  markSeen,
  resetPrefs,
  seenVersion,
} from "./prefs";

vi.mock("./api", async (original) => ({
  ...(await original<typeof import("./api")>()),
  api: { updateSettings: vi.fn() },
}));

const stored = (values: Record<string, string>): Setting[] =>
  Object.entries(values).map(([key, value]) => ({
    key,
    value,
    kind: "string",
    requires_restart: false,
  }));

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  setLocale("en");
  resetPrefs();
  vi.mocked(api.updateSettings).mockResolvedValue({ settings: [] });
});

it("applies the stored preferences without writing them back", async () => {
  hydratePrefs(
    stored({
      ui_theme: "dark",
      ui_locale: "id",
      ui_view: "grid",
      ui_dismissed_version: "0.6.0",
      ui_seen_version: "0.5.0",
    }),
  );
  expect(isHydrated()).toBe(true);
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(currentTheme()).toBe("dark");
  expect(locale).toBe("id");
  expect(currentView()).toBe("grid");
  expect(dismissedVersion()).toBe("0.6.0");
  expect(seenVersion()).toBe("0.5.0");
  expect(api.updateSettings).not.toHaveBeenCalled();
});

it("keeps a choice made before hydration", async () => {
  chooseTheme("light");
  chooseLocale("en");
  chooseView("list");
  hydratePrefs(stored({ ui_theme: "dark", ui_locale: "id", ui_view: "grid" }));
  expect(currentTheme()).toBe("light");
  expect(locale).toBe("en");
  expect(currentView()).toBe("list");
});

it("writes each user change through, sending the system theme explicitly", async () => {
  chooseTheme("system");
  chooseLocale("id");
  chooseView("grid");
  dismissVersion("0.6.0");
  markSeen("0.5.0");
  await vi.waitFor(() =>
    expect(
      vi.mocked(api.updateSettings).mock.calls.map(([values]) => values),
    ).toEqual([
      { ui_theme: "system" },
      { ui_locale: "id" },
      { ui_view: "grid" },
      { ui_dismissed_version: "0.6.0" },
      { ui_seen_version: "0.5.0" },
    ]),
  );
});

it("keeps the choice when the write fails", async () => {
  vi.mocked(api.updateSettings).mockRejectedValue(new TypeError("offline"));
  chooseTheme("dark");
  await Promise.resolve();
  expect(currentTheme()).toBe("dark");
  expect(document.documentElement.dataset.theme).toBe("dark");
});

it("sends writes one at a time so the last choice wins on the server", async () => {
  let release = () => {};
  const update = vi.mocked(api.updateSettings);
  update.mockClear();
  update.mockImplementationOnce(
    () => new Promise((resolve) => (release = () => resolve({ settings: [] }))),
  );
  update.mockResolvedValue({ settings: [] });

  chooseTheme("dark");
  chooseTheme("light");
  await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  release();

  await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(2));
  expect(update).toHaveBeenLastCalledWith({ ui_theme: "light" });
});
