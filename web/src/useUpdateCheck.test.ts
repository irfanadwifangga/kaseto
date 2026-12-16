import { beforeEach, expect, it } from "vitest";
import type { ToolsPayload } from "./api";
import { setLocale, t } from "./i18n";
import { checkSummary } from "./useUpdateCheck";

const current = { current: "0.6.0", latest: "0.6.0", update_available: false };
const payload = (check_failed?: string[]): ToolsPayload => ({
  tools: {},
  progress: {},
  check_failed,
});

beforeEach(() => setLocale("en"));

it("says there is nothing new", () => {
  expect(checkSummary(current, payload())).toEqual([t("check.upToDate", { version: "0.6.0" })]);
});

it("does not claim up to date when the app version could not be read", () => {
  expect(checkSummary(current, payload(["yt-to-mp3"]))).toEqual([
    t("check.incomplete", { parts: "Kaseto" }),
  ]);
});

it("names a newer version", () => {
  const newer = { current: "0.6.0", latest: "0.7.0", update_available: true };
  expect(checkSummary(newer, payload())).toEqual([t("check.appAvailable", { version: "0.7.0" })]);
});
