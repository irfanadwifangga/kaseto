import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, type ToolStatus, type ToolsPayload } from "./api";
import { t } from "./i18n";
import { SetupCard } from "./SetupCard";
import { missingInstallables } from "./toolInstall";

vi.mock("./api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./api")>();
  return { ...actual, api: { installTool: vi.fn(), tools: vi.fn() } };
});

const ok: ToolStatus = { available: true, version: "1", update_available: false, updatable: false };
const missing: ToolStatus = { available: false, version: "", update_available: false, updatable: false };
const payload: ToolsPayload = { tools: {}, progress: {} };

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => (resolve = res));
  return { promise, resolve };
}

beforeEach(() => {
  vi.mocked(api.installTool).mockReset();
  vi.mocked(api.tools).mockReset().mockResolvedValue(payload);
});

describe("SetupCard", () => {
  it("lists only missing tools and names the single one", () => {
    render(
      <SetupCard
        tools={{ "yt-dlp": ok, ffmpeg: missing, ffprobe: missing }}
        onChanged={vi.fn()}
        onOpenSettings={vi.fn()}
        onDone={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("button", {
        name: t("setup.installOne", { name: "FFmpeg" }),
      }),
    ).toBeTruthy();
    expect(screen.queryByText("yt-dlp")).toBeNull();
  });

  it("folds ffprobe into the FFmpeg row", async () => {
    vi.mocked(api.installTool).mockResolvedValue(payload);
    render(
      <SetupCard
        tools={{ "yt-dlp": ok, ffmpeg: ok, ffprobe: missing }}
        onChanged={vi.fn()}
        onOpenSettings={vi.fn()}
        onDone={vi.fn()}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: t("setup.installOne", { name: "FFmpeg" }),
      }),
    );
    await waitFor(() => expect(api.installTool).toHaveBeenCalledWith("ffmpeg"));
  });

  it("installs yt-dlp before FFmpeg, one at a time", async () => {
    const first = deferred<ToolsPayload>();
    vi.mocked(api.installTool)
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue(payload);
    render(
      <SetupCard
        tools={{ "yt-dlp": missing, ffmpeg: missing, ffprobe: missing }}
        onChanged={vi.fn()}
        onOpenSettings={vi.fn()}
        onDone={vi.fn()}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: t("setup.installAll") }),
    );
    expect(api.installTool).toHaveBeenCalledTimes(1);
    expect(api.installTool).toHaveBeenLastCalledWith("yt-dlp");
    first.resolve(payload);
    await waitFor(() => expect(api.installTool).toHaveBeenCalledTimes(2));
    expect(api.installTool).toHaveBeenLastCalledWith("ffmpeg");
    await screen.findAllByText(t("setup.done"));
  });

  it("keeps going when one tool fails and offers retry for it", async () => {
    vi.mocked(api.installTool).mockImplementation((name) =>
      name === "yt-dlp"
        ? Promise.reject(new ApiError("TOOL_INSTALL_FAILED", 500))
        : Promise.resolve(payload),
    );
    const onChanged = vi.fn();
    render(
      <SetupCard
        tools={{ "yt-dlp": missing, ffmpeg: missing, ffprobe: missing }}
        onChanged={onChanged}
        onOpenSettings={vi.fn()}
        onDone={vi.fn()}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: t("setup.installAll") }),
    );
    expect(
      await screen.findByText(t("error.TOOL_INSTALL_FAILED")),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: t("capture.retry") }),
    ).toBeTruthy();
    await waitFor(() => expect(api.installTool).toHaveBeenCalledWith("ffmpeg"));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it("names only what is still missing after a partial install", async () => {
    vi.mocked(api.installTool).mockImplementation((name) =>
      name === "ffmpeg"
        ? Promise.reject(new ApiError("TOOL_INSTALL_FAILED", 500))
        : Promise.resolve(payload),
    );
    const props = { onChanged: vi.fn(), onOpenSettings: vi.fn(), onDone: vi.fn() };
    const { rerender } = render(
      <SetupCard tools={{ "yt-dlp": missing, ffmpeg: missing, ffprobe: missing }} {...props} />,
    );
    await userEvent.click(screen.getByRole("button", { name: t("setup.installAll") }));
    await screen.findByText(t("error.TOOL_INSTALL_FAILED"));

    rerender(<SetupCard tools={{ "yt-dlp": ok, ffmpeg: missing, ffprobe: missing }} {...props} />);

    expect(
      screen.getByRole("button", { name: t("setup.installOne", { name: "FFmpeg" }) }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: t("setup.installAll") })).toBeNull();
  });

  it("reports done 1.5 s after the last install, and not after unmount", async () => {
    vi.mocked(api.installTool).mockResolvedValue(payload);
    const onDone = vi.fn();
    const props = { onChanged: vi.fn(), onOpenSettings: vi.fn(), onDone };
    const none = { "yt-dlp": missing, ffmpeg: missing, ffprobe: missing };
    const all = { "yt-dlp": ok, ffmpeg: ok, ffprobe: ok };
    const first = render(<SetupCard tools={none} {...props} />);
    await userEvent.click(screen.getByRole("button", { name: t("setup.installAll") }));
    await waitFor(() => expect(screen.getAllByText(t("setup.done"))).toHaveLength(2));

    vi.useFakeTimers();
    try {
      first.rerender(<SetupCard tools={all} {...props} />);
      act(() => vi.advanceTimersByTime(1499));
      expect(onDone).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(1));
      expect(onDone).toHaveBeenCalledTimes(1);
      first.unmount();

      onDone.mockClear();
      const second = render(<SetupCard tools={all} {...props} />);
      second.unmount();
      expect(vi.getTimerCount()).toBe(0);
      act(() => vi.advanceTimersByTime(5000));
      expect(onDone).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not render when all tools are available", () => {
    expect(
      missingInstallables({ "yt-dlp": ok, ffmpeg: ok, ffprobe: ok }),
    ).toEqual([]);
  });
});
