import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { api, ApiError, type Job, type Metadata, type Preset } from "./api";
import { Capture } from "./Capture";
import { t } from "./i18n";

vi.mock("./api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./api")>();
  return {
    ...actual,
    api: { metadata: vi.fn(), createJob: vi.fn(), updateTool: vi.fn(), revealFile: vi.fn() },
  };
});

const LINK = "https://www.youtube.com/watch?v=fJ9rUzIMcZQ";
const OTHER_LINK = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
vi.mock("./PlaylistDialog", () => ({
  PlaylistDialog: ({ url }: { url: string }) => <p data-testid="playlist-dialog">{url}</p>,
}));

const audio = (id: string, format: string, over: Partial<Preset> = {}): Preset => ({
  id,
  label: "Standard",
  kind: "audio",
  format,
  mode: "cbr",
  bitrate_kbps: 192,
  channels: 2,
  passthrough: false,
  ...over,
});

/** Lima kualitas video yang sama untuk setiap format, seperti seed migrasi. */
const video = (format: string): Preset[] =>
  [360, 720, 1080, 0].map((h) => ({
    id: `${format}_${h || "best"}`,
    label: h ? `${h}p` : "Best",
    kind: "video",
    format,
    mode: "cbr",
    bitrate_kbps: 192,
    channels: 2,
    passthrough: true,
    ...(h ? { max_height: h } : {}),
  }));

const presets: Preset[] = [
  audio("mp3_standard", "mp3"),
  audio("mp3_high", "mp3", { label: "High", bitrate_kbps: 320 }),
  audio("opus_source", "opus", { label: "Original", bitrate_kbps: 160, passthrough: true }),
  audio("wav_pcm16", "wav", { label: "PCM 16-bit", mode: "lossless", bitrate_kbps: undefined }),
  ...video("mp4"),
  ...video("mkv"),
];

function metadata(over: Partial<Metadata> = {}): Metadata {
  return {
    source_key: "youtube:fJ9rUzIMcZQ",
    source_url: LINK,
    title: "Queen – Bohemian Rhapsody (Official Video Remastered)",
    uploader: "Queen Official",
    duration_ms: 355_000,
    thumbnail_url: "",
    source_codec: "opus",
    sample_rate: 48_000,
    video_height: 1080,
    suggested_title: "Bohemian Rhapsody",
    suggested_artist: "Queen",
    previous_conversions: [],
    ...over,
  };
}

const queuedJob: Job = {
  id: "job_1",
  source_url: LINK,
  source_key: "youtube:fJ9rUzIMcZQ",
  title: "",
  status: "queued",
  preset_id: "mp3_standard",
  filename_mode: "title",
  progress: null,
  attempt_count: 0,
  created_at: "2026-09-13T10:00:00Z",
};

function setup(defaultPreset = "mp3_standard") {
  const onQueued = vi.fn();
  const user = userEvent.setup();
  render(<Capture ready presets={presets} defaultPreset={defaultPreset} onQueued={onQueued} />);
  // Label yang sama juga menamai section-nya, jadi dicari lewat peran.
  const input = screen.getByRole("textbox", { name: t("capture.urlLabel") });
  return { onQueued, user, input };
}

/** Janji yang diselesaikan manual, untuk mengatur urutan respons. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const titleField = () => screen.findByLabelText<HTMLInputElement>(t("capture.tagTitle"));
const artistField = () => screen.getByLabelText<HTMLInputElement>(t("capture.tagArtist"));
const qualityField = () => screen.getByLabelText<HTMLSelectElement>(t("capture.preset"));
const qualityOptions = () => [...qualityField().options].map((o) => o.textContent);
const kindButton = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });
const formatField = () => screen.getByLabelText<HTMLSelectElement>(t("capture.format"));

describe("Capture", () => {
  it("renders no card when tools are not ready", () => {
    render(<Capture ready={false} presets={presets} defaultPreset="mp3_standard" onQueued={vi.fn()} />);
    expect(screen.queryByText(t("capture.emptyTitle"))).toBeNull();
    expect(screen.getByRole("textbox", { name: t("capture.urlLabel") })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("menganalisis tautan lengkap yang diketik, sekali saja", async () => {
    vi.mocked(api.metadata).mockResolvedValue(metadata());
    const { user, input } = setup();

    await user.type(input, LINK);

    await waitFor(() => expect(api.metadata).toHaveBeenCalledWith(LINK), { timeout: 2000 });
    expect(api.metadata).toHaveBeenCalledOnce();
  });

  it("tidak menganalisis tautan yang belum lengkap", async () => {
    const { user, input } = setup();

    await user.type(input, "https://www.youtube.com/watch?v=fJ9r");
    await act(() => new Promise((r) => setTimeout(r, 900)));

    expect(api.metadata).not.toHaveBeenCalled();
  });

  it("mengisi judul dan artis dari saran lalu mengirim suntingannya", async () => {
    vi.mocked(api.metadata).mockResolvedValue(metadata());
    vi.mocked(api.createJob).mockResolvedValue(queuedJob);
    const { user, input, onQueued } = setup();

    await user.click(input);
    await user.paste(LINK);

    const title = await titleField();
    expect(title.value).toBe("Bohemian Rhapsody");
    expect(artistField().value).toBe("Queen");
    // Saran berbeda dari aslinya, jadi judul asli ditampilkan.
    expect(screen.getByText(t("capture.tagOriginal", { title: metadata().title }))).toBeTruthy();

    await user.clear(title);
    await user.type(title, "  Bohemian Rhapsody (Live Aid) ");
    await user.click(screen.getByRole("button", { name: t("capture.convert") }));

    expect(api.createJob).toHaveBeenCalledWith(LINK, "mp3_standard", {
      title: "Bohemian Rhapsody (Live Aid)",
      artist: "Queen",
    });
    expect(onQueued).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Bohemian Rhapsody (Live Aid)" }),
    );
  });

  it("mengembalikan judul dan artis asli", async () => {
    vi.mocked(api.metadata).mockResolvedValue(metadata());
    const { user, input } = setup();

    await user.click(input);
    await user.paste(LINK);
    await titleField();

    await user.click(screen.getByRole("button", { name: t("capture.tagRestore") }));

    expect((await titleField()).value).toBe(metadata().title);
    expect(artistField().value).toBe(metadata().uploader);
    expect(screen.getByText(t("capture.tagHint"))).toBeTruthy();
  });

  it("memperingatkan konversi ganda hanya untuk preset yang sama", async () => {
    vi.mocked(api.metadata).mockResolvedValue(
      metadata({
        previous_conversions: [
          {
            job_id: "job_lama",
            preset_id: "mp3_standard",
            file_id: "file_1",
            file_name: "Bohemian Rhapsody.mp3",
            finished_at: "2026-09-12T10:00:00Z",
          },
        ],
      }),
    );
    vi.mocked(api.revealFile).mockResolvedValue(undefined);
    const { user, input } = setup();

    await user.click(input);
    await user.paste(LINK);

    expect(await screen.findByRole("button", { name: t("capture.convertAgain") })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: t("history.reveal") }));
    expect(api.revealFile).toHaveBeenCalledWith("file_1");

    await user.selectOptions(screen.getByLabelText(t("capture.preset")), "mp3_high");
    expect(screen.getByRole("button", { name: t("capture.convert") })).toBeTruthy();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("menawarkan pembaruan yt-dlp saat analisis gagal karena yt-dlp usang", async () => {
    vi.mocked(api.metadata)
      .mockRejectedValueOnce(new ApiError("TOOL_OUTDATED", 422))
      .mockResolvedValueOnce(metadata());
    vi.mocked(api.updateTool).mockResolvedValue({ tools: {}, progress: {} });
    const { user, input } = setup();

    await user.click(input);
    await user.paste(LINK);

    await user.click(await screen.findByRole("button", { name: t("capture.updateYtdlp") }));

    expect(api.updateTool).toHaveBeenCalledWith("yt-dlp");
    expect(await titleField()).toBeTruthy();
    expect(api.metadata).toHaveBeenCalledTimes(2);
  });

  // Respons lambat untuk tautan lama tidak boleh menimpa pratinjau tautan
  // yang ditempel sesudahnya.
  it("membuang hasil analisis untuk tautan yang sudah diganti", async () => {
    const slow = deferred<Metadata>();
    vi.mocked(api.metadata).mockImplementation((link) =>
      link === LINK
        ? slow.promise
        : Promise.resolve(
            metadata({
              source_key: "youtube:dQw4w9WgXcQ",
              suggested_title: "Never Gonna Give You Up",
            }),
          ),
    );
    const { user, input } = setup();

    await user.click(input);
    await user.paste(LINK);
    await user.clear(input);
    await user.paste(OTHER_LINK);

    expect((await titleField()).value).toBe("Never Gonna Give You Up");

    await act(async () => slow.resolve(metadata()));
    expect((await titleField()).value).toBe("Never Gonna Give You Up");
  });

  it("beralih ke video dan hanya menawarkan kualitas video", async () => {
    vi.mocked(api.metadata).mockResolvedValue(metadata());
    vi.mocked(api.createJob).mockResolvedValue(queuedJob);
    const { user, input } = setup();

    await user.click(input);
    await user.paste(LINK);
    await titleField();

    expect(kindButton(t("capture.kindAudio")).getAttribute("aria-pressed")).toBe("true");
    expect(qualityOptions()).toEqual(["Standard — 192 kbps", "High — 320 kbps"]);

    await user.click(kindButton(t("capture.kindVideo")));

    expect(kindButton(t("capture.kindVideo")).getAttribute("aria-pressed")).toBe("true");
    expect(qualityOptions()).toEqual(["360p", "720p", "1080p", `${t("preset.videoBest")} (1080p)`]);
    // Tanpa preset video bawaan, pilihan awalnya 1080p: tertinggi yang
    // masih H.264 sehingga cukup disalin.
    expect(qualityField().value).toBe("mp4_1080");

    await user.click(screen.getByRole("button", { name: t("capture.convert") }));
    expect(api.createJob).toHaveBeenCalledWith(LINK, "mp4_1080", {
      title: "Bohemian Rhapsody",
      artist: "Queen",
    });
  });

  it("tidak memilih resolusi di atas sumber dan menandainya", async () => {
    vi.mocked(api.metadata).mockResolvedValue(metadata({ video_height: 720 }));
    const { user, input } = setup();

    await user.click(input);
    await user.paste(LINK);
    await titleField();
    await user.click(kindButton(t("capture.kindVideo")));

    expect(qualityField().value).toBe("mp4_720");
    expect(qualityOptions()).toContain(`1080p — ${t("capture.aboveSource", { height: 720 })}`);
    expect(screen.getByText(t("capture.sourceMax", { height: 720 }))).toBeTruthy();
  });

  it("memperingatkan encode ulang untuk video di atas 1080p", async () => {
    vi.mocked(api.metadata).mockResolvedValue(metadata({ video_height: 2160 }));
    const { user, input } = setup();

    await user.click(input);
    await user.paste(LINK);
    await titleField();
    await user.click(kindButton(t("capture.kindVideo")));

    expect(screen.queryByText(t("capture.slowEncode", { height: 2160 }))).toBeNull();
    await user.selectOptions(qualityField(), "mp4_best");
    expect(screen.getByText(t("capture.slowEncode", { height: 2160 }))).toBeTruthy();
  });

  it("mulai dari video bila preset bawaan adalah video", async () => {
    vi.mocked(api.metadata).mockResolvedValue(metadata());
    const { user, input } = setup("mp4_720");

    await user.click(input);
    await user.paste(LINK);
    await titleField();

    expect(kindButton(t("capture.kindVideo")).getAttribute("aria-pressed")).toBe("true");
    expect(qualityField().value).toBe("mp4_720");
    // Judul dan artis masuk ke metadata video, bukan tag ID3.
    await user.click(screen.getByRole("button", { name: t("capture.tagRestore") }));
    expect(screen.getByText(t("capture.tagHintVideo"))).toBeTruthy();

    // Kembali ke audio memakai preset audio pertama, bukan preset video.
    await user.click(kindButton(t("capture.kindAudio")));
    expect(qualityField().value).toBe("mp3_standard");
  });

  it("berganti format video dengan resolusi yang sama", async () => {
    vi.mocked(api.metadata).mockResolvedValue(metadata());
    vi.mocked(api.createJob).mockResolvedValue(queuedJob);
    const { user, input } = setup();

    await user.click(input);
    await user.paste(LINK);
    await titleField();
    await user.click(kindButton(t("capture.kindVideo")));
    await user.selectOptions(qualityField(), "mp4_720");

    expect([...formatField().options].map((o) => o.textContent)).toEqual(["MP4", "MKV"]);
    await user.selectOptions(formatField(), "mkv");

    expect(qualityField().value).toBe("mkv_720");
    expect(screen.getByText(t("formatHint.mkv"))).toBeTruthy();
    // MKV menyalin sumber apa adanya, jadi tidak ada peringatan encode ulang
    // walau resolusinya tinggi.
    await user.selectOptions(qualityField(), "mkv_best");
    expect(screen.queryByRole("note")).toBeNull();

    await user.click(screen.getByRole("button", { name: t("capture.convert") }));
    expect(api.createJob).toHaveBeenCalledWith(LINK, "mkv_best", expect.anything());
  });

  it("menampilkan kualitas yang dipakai untuk format dengan satu pilihan", async () => {
    vi.mocked(api.metadata).mockResolvedValue(metadata());
    vi.mocked(api.createJob).mockResolvedValue(queuedJob);
    const { user, input } = setup();

    await user.click(input);
    await user.paste(LINK);
    await titleField();

    expect([...formatField().options].map((o) => o.textContent)).toEqual(["MP3", "OPUS", "WAV"]);
    await user.selectOptions(formatField(), "wav");

    expect((screen.getByLabelText(t("capture.preset")) as HTMLSelectElement).value).toBe(
      "wav_pcm16",
    );
    expect(screen.getByText(t("formatHint.wav"))).toBeTruthy();

    await user.click(screen.getByRole("button", { name: t("capture.convert") }));
    expect(api.createJob).toHaveBeenCalledWith(LINK, "wav_pcm16", expect.anything());
  });

  it("hides retry for a video that does not exist", async () => {
    vi.mocked(api.metadata).mockRejectedValue(new ApiError("VIDEO_UNAVAILABLE", 422));
    const { user, input } = setup();

    await user.type(input, LINK);

    expect(await screen.findByText(t("error.VIDEO_UNAVAILABLE"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: t("capture.retry") })).toBeNull();
  });

  it("says the video could not be read, not that a download failed", async () => {
    vi.mocked(api.metadata).mockRejectedValue(new ApiError("DOWNLOAD_FAILED", 502));
    const { user, input } = setup();

    await user.type(input, LINK);

    expect(await screen.findByText(t("capture.readFailed"))).toBeTruthy();
    expect(screen.queryByText(t("error.DOWNLOAD_FAILED"))).toBeNull();
    expect(screen.getByRole("button", { name: t("capture.retry") })).toBeTruthy();
  });

  it("hides its error while disconnected", async () => {
    vi.mocked(api.metadata).mockRejectedValue(new ApiError("DOWNLOAD_FAILED", 502));
    const onQueued = vi.fn();
    const user = userEvent.setup();
    const props = { ready: true, presets, defaultPreset: "mp3_standard", onQueued };
    const { rerender } = render(<Capture {...props} />);
    await user.type(screen.getByRole("textbox", { name: t("capture.urlLabel") }), LINK);
    expect(await screen.findByRole("alert")).toBeTruthy();

    rerender(<Capture {...props} connected={false} />);
    expect(screen.queryByRole("alert")).toBeNull();

    rerender(<Capture {...props} connected />);
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("rejects text that is not a link without calling the server", async () => {
    vi.mocked(api.metadata).mockClear();
    const { user, input } = setup();

    await user.type(input, "lagu favorit gw{Enter}");

    expect(screen.getByText(t("capture.notALink"))).toBeTruthy();
    expect(api.metadata).not.toHaveBeenCalled();
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("clears the not-a-link error when a link is pasted", async () => {
    vi.mocked(api.metadata).mockResolvedValue(metadata());
    const { user, input } = setup();

    await user.type(input, "lagu favorit gw{Enter}");
    expect(screen.getByText(t("capture.notALink"))).toBeTruthy();

    await user.click(input);
    await user.paste(LINK);

    expect(screen.queryByText(t("capture.notALink"))).toBeNull();
    expect(input.getAttribute("aria-invalid")).not.toBe("true");
  });

  it("shows the not-a-link error above the hint, right under the input", async () => {
    const { user, input } = setup();

    await user.type(input, "lagu favorit gw{Enter}");

    const error = screen.getByRole("alert");
    for (const later of [
      screen.getByRole("heading", { name: t("capture.emptyTitle") }),
      screen.getByText(t("capture.pasteHint")),
    ]) {
      expect(error.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("adds https to a scheme-less link whose query contains ://", async () => {
    vi.mocked(api.metadata).mockClear().mockResolvedValue(metadata());
    const { user, input } = setup();

    await user.click(input);
    await user.paste("youtu.be/fJ9rUzIMcZQ?ref=https://example.com");

    expect(api.metadata).toHaveBeenCalledWith(
      "https://youtu.be/fJ9rUzIMcZQ?ref=https://example.com",
    );
  });

  it("accepts a bare youtu.be link", async () => {
    vi.mocked(api.metadata).mockClear().mockResolvedValue(metadata());
    const { user, input } = setup();

    await user.type(input, "  youtu.be/fJ9rUzIMcZQ {Enter}");

    expect(screen.queryByText(t("capture.notALink"))).toBeNull();
    expect(api.metadata).toHaveBeenCalledWith("https://youtu.be/fJ9rUzIMcZQ");
  });

  it("analyses a typed link without a scheme once and queues it with https", async () => {
    vi.mocked(api.metadata).mockClear().mockResolvedValue(metadata());
    vi.mocked(api.createJob).mockClear().mockResolvedValue(queuedJob);
    const { user, input } = setup();

    await user.type(input, "www.youtube.com/watch?v=fJ9rUzIMcZQ");
    await titleField();
    await user.click(screen.getByRole("button", { name: t("capture.convert") }));

    expect(api.metadata).toHaveBeenCalledOnce();
    expect(api.metadata).toHaveBeenCalledWith(LINK);
    expect(api.createJob).toHaveBeenCalledWith(LINK, "mp3_standard", expect.anything());
  });

  it("analyses a pasted link without a scheme right away", async () => {
    vi.mocked(api.metadata).mockClear().mockResolvedValue(metadata());
    const { user, input } = setup();

    await user.click(input);
    await user.paste("youtu.be/fJ9rUzIMcZQ");

    expect(api.metadata).toHaveBeenCalledWith("https://youtu.be/fJ9rUzIMcZQ");
  });

  it("shows the reading title while analysing", async () => {
    const pending = deferred<Metadata>();
    vi.mocked(api.metadata).mockReturnValue(pending.promise);
    const { user, input } = setup();

    await user.click(input);
    await user.paste(LINK);

    expect(await screen.findByRole("heading", { name: t("capture.reading") })).toBeTruthy();
    await act(async () => pending.resolve(metadata()));
  });
});

it("keeps trim edits after an explicit analysis and submits their exact range", async () => {
  vi.mocked(api.metadata).mockResolvedValue(metadata());
  vi.mocked(api.createJob).mockResolvedValue(queuedJob);
  const { user, input } = setup();
  await user.type(input, LINK);
  await user.click(screen.getByRole("button", { name: t("capture.analyze") }));
  await titleField();
  await user.click(screen.getByRole("checkbox", { name: t("trim.enable") }));
  const start = screen.getByRole("spinbutton", { name: t("trim.start") });
  const end = screen.getByRole("spinbutton", { name: t("trim.end") });
  await user.clear(start);
  await user.type(start, "1.25");
  await user.clear(end);
  await user.type(end, "3.5");
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 700));
  });
  expect(vi.mocked(api.metadata)).toHaveBeenCalledTimes(1);
  expect((start as HTMLInputElement).value).toBe("1.25");
  await user.click(screen.getByRole("button", { name: t("capture.convert") }));
  await waitFor(() =>
    expect(api.createJob).toHaveBeenCalledWith(
      LINK,
      "mp3_standard",
      expect.objectContaining({ trim_start_ms: 1250, trim_end_ms: 3500 }),
    ),
  );
});

it("opens a pasted playlist directly and keeps mixed video links explicit", async () => {
  vi.mocked(api.metadata).mockResolvedValue(metadata());
  const { user, input } = setup();
  await user.click(input);
  await user.paste("https://youtube.com/playlist?list=PL_test");
  expect(await screen.findByTestId("playlist-dialog")).toHaveProperty(
    "textContent",
    "https://www.youtube.com/playlist?list=PL_test",
  );
  expect(api.metadata).not.toHaveBeenCalled();
});
