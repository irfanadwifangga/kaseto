# Kaseto v0.5.0 Rebrand Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the calm editorial identity (R1 logo, palette, fonts) across the Kaseto app and website, and fix the first-run, error, offline, loading and empty states.

**Architecture:** The Go `scripts/icon` command becomes the generator of the `packaging/icons/` master set and keeps its existing copy step. The SPA swaps token values and fonts in place, gains one new component (`SetupCard`), and gets small state changes in `Capture`, `JobsTable` and `App`. The website (separate repo `../yt-to-mp3-site`) restyles its existing Astro components with copied tokens.

**Tech Stack:** Go 1.27 (stdlib only), React + Vite + vitest (npm, `web/`), Astro 7 + vitest (bun, site repo), fontsource variable fonts.

**Spec:** `docs/superpowers/specs/2026-12-16-kaseto-v050-rebrand-design.md`. Read it first. Token values, logo geometry and copy come from there.

## Global Constraints

- App `web/` uses **npm** (lockfile). Website uses **bun**. No other package managers.
- CSP stays `font-src 'self'`: fonts come from `@fontsource-variable/*`, never Google Fonts. Remove `@fontsource-variable/archivo`. Add `@fontsource-variable/newsreader` and `@fontsource-variable/hanken-grotesk`. Keep `@fontsource-variable/jetbrains-mono`.
- Font binary growth target < 1 MB. Import latin + latin-ext subsets only where fontsource offers per-subset CSS.
- Technical name `yt-to-mp3` stays everywhere it is today: data dir, exe, install folder, AppId, `yt2mp3.*` localStorage keys.
- Code comments in this repo are Indonesian (repo convention). Commit messages are English and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Every new i18n key goes into both `web/src/locales/en.json` and `id.json` (app), or both `src/i18n/en.ts` and `id.ts` (site).
- Colour rule: `--ink` = action buttons; `--signal` = selected / focus / progress / links.
- No API or backend change besides the one error pattern in Task 1.
- Do not push or tag. Commits are local only, one per task.

## Review Focus

1. **Tools present only on PATH** (for example, the user's own ffmpeg and yt-dlp). Health reports them as available, so the setup card must not appear. Pinned in Task 4 test "does not render when all tools are available".
2. **Only ffprobe missing while ffmpeg reports available.** It counts as the FFmpeg row, and the button installs `ffmpeg`. Pinned in Task 4 test "folds ffprobe into the FFmpeg row".
3. **A link pasted with surrounding whitespace or without a scheme** (`youtu.be/abc`). It must not be rejected as "not a link"; only text that is not a URL at all is rejected. Pinned in Task 5 test "accepts a bare youtu.be link".
4. **Connection lost while a capture error is already showing.** The error hides while offline and the single banner remains. Pinned in Task 6.
5. **The search box has text but no status or kind filter.** "Clear filters" must clear the search too. Pinned in Task 7.

**Process note (ui-consistency):** before Task 3 is handed out, run `ui-consistency:finding-patterns` on `web/src` and keep its checklist next to this plan. After Task 7 and after Task 9, run `ui-consistency:verifying`.

---

### Task 1: Classify "This video is unavailable" as permanent

**Files:**
- Modify: `internal/infrastructure/ytdlp/errors.go` (patterns table)
- Test: `internal/infrastructure/ytdlp/ytdlp_test.go` (`TestMapStderr` table)

**Interfaces:** none. `mapStderr` behaviour only.

- [ ] **Step 1: Add the failing test case** to the `TestMapStderr` table:

```go
{
	"video tidak tersedia",
	"ERROR: [youtube] AAAAAAAAAAA: This video is unavailable",
	domain.CodeVideoUnavailable, false,
},
```

- [ ] **Step 2: Run it and confirm it fails.** Run `go test ./internal/infrastructure/ytdlp -run TestMapStderr`. Expected: FAIL with `kode = DOWNLOAD_FAILED, mau VIDEO_UNAVAILABLE`.
- [ ] **Step 3: Add the pattern.** In `patterns`, next to `"video unavailable"`, add `{"video is unavailable", domain.CodeVideoUnavailable, domain.ClassPermanent}`.
- [ ] **Step 4: Run the test and confirm it passes.** Run `go test ./internal/infrastructure/ytdlp`. Expected: ok.
- [ ] **Step 5: Commit.** Message: `fix(ytdlp): treat "video is unavailable" as a permanent error`.

---

### Task 2: Generate the R1 icon master set

**Files:**
- Modify: `scripts/icon/main.go` (replace the old geometry, add the master writer, keep distribution)
- Modify: `scripts/icon/main_test.go` (replace the old brand tests)
- Modify: `packaging/icons/BACA-SAYA.txt`
- Regenerated output (commit it): `packaging/icons/*`, `packaging/windows/yt-to-mp3.ico`, `packaging/windows/icon.ico`, `web/public/icon-*.png`, `web/public/favicon.ico`, `web/public/favicon.svg`, `web/public/icon.svg`

**Interfaces:**
- Produces:
  - Package vars `tile` and `mark` (`color.NRGBA`, values below).
  - `func glyphAt(gx, gy float64, compact bool) bool`. True when point (gx, gy), in the 64-unit logo viewBox, is inside the mark. `compact` selects R3 instead of R1.
  - `type variant int` with constants `variantRounded`, `variantMaskable`, `variantFullBleed`.
  - `func render(size int, v variant) *image.NRGBA`
  - `func buildSVG() string`. The rounded-tile icon used for `icon.svg` and `favicon.svg`.
  - `func writeMaster(dir string) error`
  - `func distribute(master, icoOut, pngDir, svgOut string) error`. Today's copy logic, moved here.
  - `make icon` keeps its current command line.

**Values:**
- Colours: `tile = #2e4a6b`, `mark = #f4f5f1`.
- Rounded tile corner radius: 0.2 × size.
- Logo box side, centred:
  - Rounded and full-bleed: 0.74 × size.
  - Maskable: 0.60 × size.
  - Sizes ≤ 24: 0.86 × size.
- R3 is used for sizes ≤ 24.
- Geometry: copy verbatim from the spec, section "Logo".
- Strokes are capsules with radius = stroke/2. Holes are subtracted from the body.
- The trapezoid is the stroked polyline `(18.5,56)→(22.5,46)→(41.5,46)→(45.5,56)` with width 3. Implement it as three capsules.
- Antialiasing: reuse the existing per-pixel approach in `render`.

**Master set file names (unchanged):**
- `icon.svg`, `icon.ico`.
- `icon-{16,32,48,64,128,180,192,256,512,1024}.png`.
- `icon-512-maskable.png`, `icon-1024-fullbleed.png`.

**Steps:**

- [ ] **Step 1: Replace the old brand tests with failing geometry and render tests.** Remove `TestRenderMengikutiTandaMerek` and `TestBuildSVG`, and keep `TestBuildICO`. Add:

```go
func TestGlyphR1(t *testing.T) {
	cases := []struct{ name string; x, y float64; want bool }{
		{"di luar badan", 1, 1, false},
		{"badan padat di kiri jendela", 6, 30, true},
		{"batang K", 17.5, 27.5, true},
		{"lingkaran o", 42.5, 27.5, true},
		{"jendela kosong di antara K dan o", 32, 27.5, false},
		{"garis trapesium dilubangi", 32, 46, false},
		{"badan padat di bawah trapesium", 32, 50, true},
	}
	for _, c := range cases {
		if got := glyphAt(c.x, c.y, false); got != c.want {
			t.Errorf("%s (%v,%v) = %v, mau %v", c.name, c.x, c.y, got, c.want)
		}
	}
}

func TestGlyphR3TanpaTrapesium(t *testing.T) {
	if !glyphAt(32, 46, true) {
		t.Error("R3 seharusnya padat di (32,46)")
	}
}

func TestRenderVarian(t *testing.T) {
	if img := render(64, variantRounded); img.NRGBAAt(0, 0).A != 0 {
		t.Error("sudut tile bulat harus transparan")
	}
	if got := render(64, variantMaskable).NRGBAAt(0, 0); got != tile {
		t.Errorf("maskable sudut = %v, mau tile penuh", got)
	}
	if got := render(64, variantRounded).NRGBAAt(32, 32); got != tile {
		t.Errorf("tengah jendela = %v, mau warna tile", got)
	}
}

func TestWriteMasterMenulisSetLengkap(t *testing.T) {
	dir := t.TempDir()
	if err := writeMaster(dir); err != nil { t.Fatal(err) }
	for _, name := range []string{"icon.svg", "icon.ico", "icon-16.png", "icon-180.png",
		"icon-512-maskable.png", "icon-1024-fullbleed.png"} {
		if _, err := os.Stat(filepath.Join(dir, name)); err != nil { t.Errorf("%s: %v", name, err) }
	}
	// Ukuran PNG harus sesuai nama.
	f, _ := os.Open(filepath.Join(dir, "icon-180.png")); defer f.Close()
	img, err := png.Decode(f)
	if err != nil || img.Bounds().Dx() != 180 { t.Errorf("icon-180.png salah ukuran: %v", err) }
}
```

- [ ] **Step 2: Run the tests and confirm they fail.** Run `go test ./scripts/icon`. Expected: build failure (`glyphAt`, `variantRounded` and `writeMaster` are undefined).
- [ ] **Step 3: Implement the generator.**
  - Implement `glyphAt`, `render(size, v)`, `buildSVG()` and `writeMaster` with the values above.
  - Move the copy block from `main` into `distribute`.
  - Change `main` to call `writeMaster("packaging/icons")` and then `distribute(...)` unconditionally, removing the early return.
  - Keep the `-preview` flag working through `previewSheet`.
  - Rewrite the package doc comment so it describes R1 and the master set.
- [ ] **Step 4: Run the tests and confirm they pass.** Run `go test ./scripts/icon`. Expected: ok.
- [ ] **Step 5: Regenerate the assets and inspect them.**
  - Run `make icon` and `go run ./scripts/icon -preview %TEMP%/icon-preview.png`.
  - Open the preview. 16, 24, 32 and 48 px must read as a cassette with a K and an o.
  - Confirm `git status` lists only icon assets and the two Go files.
- [ ] **Step 6: Update `packaging/icons/BACA-SAYA.txt`.** The set is now generated by `make icon` and must not be edited by hand.
- [ ] **Step 7: Commit.** Message: `feat(icon): generate the R1 cassette icon set from scripts/icon`.

---

### Task 3: Editorial tokens, fonts and brand mark

**Files:**
- Modify: `web/package.json`, `web/package-lock.json` (via npm)
- Modify: `web/src/main.tsx` (font imports)
- Modify: `web/src/index.css` (token blocks, light and both dark forms)
- Modify: `web/src/studio.css` (delete the dark `--signal` override block at about lines 535–546; replace hard-coded `#24b978` with `var(--ok)`; replace the `#080b10`, `#172033` and `#64748b` literals with tokens)
- Modify: `web/src/local-preview.css` (`#080b10` → token)
- Modify: `web/src/icons.tsx` (add `BrandMark`)
- Modify: `web/src/App.tsx` (header uses `BrandMark`)
- Test: `web/src/App.test.tsx`

**Interfaces:**
- Produces:
  - `export function BrandMark(props: { className?: string }): JSX.Element`. Inline R1 SVG using `currentColor`, `aria-hidden="true"`, with a mask id from `useId()`.
  - CSS custom properties `--line-strong`, `--ok` and `--font-serif`, defined in `:root` and in both dark blocks.

**Steps:**

- [ ] **Step 1: Write a failing test.** In `App.test.tsx`, add `it("renders the inline brand mark, not the old icon image")`: after health loads, assert `container.querySelector(".brand svg")` is not null and `container.querySelector(".brand img")` is null.
- [ ] **Step 2: Run it and confirm it fails.** Run `npm --prefix web run test -- App.test`. Expected: FAIL.
- [ ] **Step 3: Update fonts.** Run `npm --prefix web uninstall @fontsource-variable/archivo` and `npm --prefix web install @fontsource-variable/newsreader @fontsource-variable/hanken-grotesk`. In `main.tsx`, import the latin and latin-ext CSS of both new fonts in place of Archivo. Use the `opsz` axis file for Newsreader if fontsource provides it.
- [ ] **Step 4: Swap the tokens.**
  - Replace the token values in `index.css` with the spec table, including `--line-strong`, `--shadow: none` and `--radius: 8px`.
  - Add `--ok`: light `#2f7a4f`, dark `#5fbf86`. Both must be ≥ 3:1 against `--surface`; verify with any contrast calculator before committing.
  - Set `--font-ui: "Hanken Grotesk Variable", "Segoe UI", system-ui, sans-serif` and `--font-serif: "Newsreader Variable", Georgia, serif`.
- [ ] **Step 5: Add `BrandMark` and use it in the header.** Add `BrandMark` with the R1 geometry from the spec and use it in place of `<img className="brand-logo" src="/icon.svg">`.
- [ ] **Step 6: Clean up `studio.css` and `local-preview.css`.** Apply the edits listed under Files.
- [ ] **Step 7: Run the checks and confirm they pass.** Run `npm --prefix web run typecheck`, `npm --prefix web run test` and `npm --prefix web run build`. Expected: all pass. The build output must contain no `fonts.googleapis` reference; check with `grep -r googleapis web/dist`, which must return nothing.
- [ ] **Step 8: Commit.** Message: `feat(web): editorial palette, Newsreader/Hanken fonts and R1 brand mark`.

---

### Task 4: First-run setup card

**Files:**
- Create: `web/src/toolInstall.ts` (progress polling hook, extracted from `SettingsDialog.tsx`)
- Create: `web/src/ToolProgressBar.tsx` (moved out of `SettingsDialog.tsx`, unchanged behaviour)
- Create: `web/src/SetupCard.tsx`
- Create: `web/src/SetupCard.test.tsx`
- Modify: `web/src/SettingsDialog.tsx` (use the extracted hook and bar)
- Modify: `web/src/App.tsx`:
  - Replace the `.setup` banner with `SetupCard`.
  - Hide the tools chip while `!toolsReady`.
  - Set `canAnalyze` to `health ? toolsReady : null`.
- Modify: `web/src/Capture.tsx`. When `ready === false`, render only the portaled URL form (disabled) and no card section.
- Modify: `web/src/Capture.test.tsx`
- Modify: `web/src/locales/en.json`, `web/src/locales/id.json`:
  - Add the `setup.*` keys.
  - Remove `app.setupTitle`, `app.setupHint`, `app.setupAction` and `capture.needTool` if they become unused.
- Modify: `web/src/studio.css` (setup card styles)

**Interfaces:**
- Consumes: `api.installTool(name)`, `api.tools()`, `ToolStatus`, `ToolProgress`, `messageFor`, `BrandMark` (optional).
- Produces:
  - `export function useToolProgress(active: boolean): Record<string, ToolProgress>` in `toolInstall.ts`. It polls `api.tools()` every 400 ms while `active` and resets to `{}` when it stops.
  - `export function ToolProgressBar({ progress }: { progress: ToolProgress })`.
  - `export function missingInstallables(tools: Record<string, ToolStatus>): ("yt-dlp" | "ffmpeg")[]`. Order is yt-dlp first. `ffmpeg` is included when either `ffmpeg` or `ffprobe` is unavailable.
  - `export function SetupCard(props: { tools: Record<string, ToolStatus>; onChanged: () => void; onOpenSettings: () => void })`.

**Copy (EN / ID):**

| Key | EN | ID |
|---|---|---|
| `setup.title` | Set up Kaseto | Siapkan Kaseto |
| `setup.body` | Kaseto uses two free tools: yt-dlp to fetch videos and FFmpeg to convert them. Both are downloaded from their official sources and checked against a checksum. | Kaseto memakai dua tool gratis: yt-dlp untuk mengambil video dan FFmpeg untuk mengonversi. Keduanya diunduh dari sumber resminya dan diperiksa checksum-nya. |
| `setup.installAll` | Install both | Pasang keduanya |
| `setup.installOne` | Install {{name}} | Pasang {{name}} |
| `setup.waiting` | Waiting | Menunggu |
| `setup.installing` | Installing… | Memasang… |
| `setup.done` | Installed | Terpasang |
| `setup.openSettings` | Open tool settings | Buka pengaturan tool |

The `downloading` phase reuses `ToolProgressBar`. The `extracting` phase shows `setup.installing`.

**Steps:**

- [ ] **Step 1: Write failing tests** in `SetupCard.test.tsx`. Mock `./api` as `Capture.test.tsx` does. Name the tools in assertions with `FFmpeg` / `yt-dlp`.
  - `it("lists only missing tools and names the single one")`: tools `{yt-dlp: available, ffmpeg: missing, ffprobe: missing}`. A button with `t("setup.installOne", { name: "FFmpeg" })` exists, and there is no text `yt-dlp`.
  - `it("folds ffprobe into the FFmpeg row")`: `{yt-dlp: ok, ffmpeg: ok, ffprobe: missing}`. Clicking the button calls `api.installTool` with `"ffmpeg"`.
  - `it("installs yt-dlp before FFmpeg, one at a time")`: both missing; the first `installTool` is a `deferred()`. After the click, it is called once with `"yt-dlp"`. After the deferred resolves, it is called with `"ffmpeg"`.
  - `it("keeps going when one tool fails and offers retry for it")`: `"yt-dlp"` rejects with `new ApiError("TOOL_INSTALL_FAILED", 500)` and `"ffmpeg"` resolves. The text `t("error.TOOL_INSTALL_FAILED")` is visible, a retry button `t("capture.retry")` is present, `installTool` was called with `"ffmpeg"`, and `onChanged` was called.
  - `it("does not render when all tools are available")`: `missingInstallables` of all-available returns `[]`.
- [ ] **Step 2: Write a failing Capture test.** In `Capture.test.tsx`, add `it("renders no card when tools are not ready")`: with `ready={false}`, `queryByText(t("capture.emptyTitle"))` is null and the URL input is disabled.
- [ ] **Step 3: Write a failing App test.** In `App.test.tsx`, add `it("shows the setup card instead of the tools chip when a tool is missing")`: with health tools `{ "yt-dlp": { available: false, version: "" } }`, the heading `t("setup.title")` is visible and there is no button named `t("app.toolsMissing")`. Do not mock `SetupCard`.
- [ ] **Step 4: Run the tests and confirm they fail.** Run `npm --prefix web run test -- SetupCard Capture App`. Expected: FAIL.
- [ ] **Step 5: Extract the shared pieces.** Move `useToolProgress` and `ToolProgressBar` out of `SettingsDialog.tsx`, then run its existing tests. Expected: they still pass.
- [ ] **Step 6: Implement the card.**
  - Implement `missingInstallables` and `SetupCard`.
  - The install loop is sequential. Each tool keeps its own status: `waiting`, `installing`, `done`, or `failed` with a message. Call `onChanged()` after each success.
  - Wire the card into `App` and `Capture` as listed under Files.
- [ ] **Step 7: Run the tests and i18n check and confirm they pass.** Run `npm --prefix web run test` and `npm --prefix web run check:i18n`. Expected: all pass.
- [ ] **Step 8: Commit.** Message: `feat(web): one-click tool setup card on first run`.

---

### Task 5: Capture errors, link validation and analysis loading

**Files:**
- Modify: `web/src/messages.ts` (add `isPermanentAnalyzeError`)
- Modify: `web/src/Capture.tsx`
- Modify: `web/src/studio.css` (skeleton, plus a reduced-motion rule)
- Modify: `web/src/Capture.test.tsx`
- Modify: `web/src/locales/en.json`, `web/src/locales/id.json`

**Interfaces:**
- Produces: `export function isPermanentAnalyzeError(code?: string): boolean`. True for `VIDEO_PRIVATE`, `VIDEO_UNAVAILABLE`, `GEO_BLOCKED`, `AGE_RESTRICTED`, `LIVE_NOT_SUPPORTED`, `UNSUPPORTED_URL`, `INVALID_URL`, `PLAYLIST_UNAVAILABLE` and `PLAYLIST_SEED_REQUIRED`.

**Copy (EN / ID):**

| Key | EN | ID |
|---|---|---|
| `capture.readFailed` | Kaseto couldn't read this video. Check your connection and try again. | Kaseto tidak bisa membaca video ini. Periksa koneksi lalu coba lagi. |
| `capture.notALink` | Paste a YouTube link (youtube.com or youtu.be). | Tempel link YouTube (youtube.com atau youtu.be). |
| `capture.reading` | Reading video… | Membaca video… |

**Steps:**

- [ ] **Step 1: Write failing tests** in `Capture.test.tsx`:
  - `it("hides retry for a video that does not exist")`: metadata rejects `new ApiError("VIDEO_UNAVAILABLE", 422)`. `t("error.VIDEO_UNAVAILABLE")` is visible and there is no button `t("capture.retry")`.
  - `it("says the video could not be read, not that a download failed")`: rejects `DOWNLOAD_FAILED`. `t("capture.readFailed")` is visible, `t("error.DOWNLOAD_FAILED")` is not, and the retry button is present.
  - `it("rejects text that is not a link without calling the server")`: type `lagu favorit gw`, then `{Enter}`. `t("capture.notALink")` is visible, `api.metadata` is not called, and the input has `aria-invalid="true"`.
  - `it("accepts a bare youtu.be link")`: type `  youtu.be/fJ9rUzIMcZQ `, then `{Enter}`. `t("capture.notALink")` is absent.
  - `it("shows the reading title while analysing")`: metadata returns a pending `deferred()`. After pasting `LINK`, a heading `t("capture.reading")` is visible.
- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm --prefix web run test -- Capture`. Expected: FAIL.
- [ ] **Step 3: Implement the changes.**
  - Add `noValidate` to the URL form.
  - Validate the input: after trimming, the text must contain no whitespace and must contain a dot or a scheme. Otherwise, set an inline error and `aria-invalid`.
  - Map `DOWNLOAD_FAILED` to `capture.readFailed` in the analyse path only.
  - Hide retry when `isPermanentAnalyzeError(errorCode)`.
  - While `busy === "analyze"`, the title becomes `capture.reading`.
  - The skeleton mirrors the two-column result: a 16:9 block plus 5 field bars on `--sunken`. Shimmer is off under `prefers-reduced-motion: reduce`.
- [ ] **Step 4: Run the tests and i18n check and confirm they pass.** Run `npm --prefix web run test` and `npm --prefix web run check:i18n`. Expected: all pass.
- [ ] **Step 5: Commit.** Message: `fix(web): accurate analyse errors, inline link validation, layout skeleton`.

---

### Task 6: One message when the connection drops

**Files:**
- Modify: `web/src/App.tsx`:
  - Pass `connected={!error}` to `Capture` and `JobsTable`. Use the connection error only: keep the session-expired case as is.
  - Add the `is-reconnecting` class on `.connection-status` while there is an error.
- Modify: `web/src/Capture.tsx`, `web/src/JobsTable.tsx`. Add the prop `connected?: boolean` (default `true`); while it is false, their own `role="alert"` errors are not rendered.
- Modify: `web/src/studio.css` (`.connection-status.is-reconnecting::before { background: var(--amber) }`)
- Test: `web/src/Capture.test.tsx`, `web/src/JobsTable.test.tsx`, `web/src/App.test.tsx`

**Interfaces:**
- Produces: the `connected?: boolean` prop on `Capture` and on `JobsTable`.

**Steps:**

- [ ] **Step 1: Write failing tests.**
  - **Capture:** `it("hides its error while disconnected")`. Metadata rejects `DOWNLOAD_FAILED`, so an alert is visible. `rerender` with `connected={false}`: `queryByRole("alert")` is null. `rerender` with `connected` true: the alert is back.
  - **JobsTable:** `it("hides the load error while disconnected")`. `api.jobs` rejects `new ApiError("INTERNAL", 500)` and the table renders with `connected={false}`, so `queryByRole("alert")` is null.
  - **App:** `it("shows a single amber reconnecting status when the server is unreachable")`. `api.health` rejects `new TypeError("fetch failed")` after the first success. Exactly one `getAllByRole("alert")` has text `t("app.connectionLost")`, and `.connection-status` has the class `is-reconnecting`.
- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm --prefix web run test -- Capture JobsTable App`. Expected: FAIL.
- [ ] **Step 3: Implement the changes** listed under Files.
- [ ] **Step 4: Run the tests and confirm they pass.** Run `npm --prefix web run test`. Expected: all pass.
- [ ] **Step 5: Commit.** Message: `fix(web): collapse offline errors into one banner and an amber status`.

---

### Task 7: Queue states and the remaining restyle

**Files:**
- Modify: `web/src/JobsTable.tsx`:
  - Empty state with a muted `BrandMark`.
  - A "clear filters" button.
  - Percent next to the progress bar.
  - A check icon on `done`.
- Modify: `web/src/icons.tsx` (`CheckIcon` if it is not already there)
- Modify: `web/src/index.css`, `web/src/studio.css`, `web/src/controls.css`, `web/src/playlist.css`, `web/src/local-preview.css`:
  - Serif `var(--font-serif)` for `.brand-name`, the capture title, the queue title, sheet/dialog titles, group titles, Settings section titles and the Logs dialog title.
  - Table headers: mono 11 px, uppercase, `letter-spacing: .09em`, muted.
  - Inputs, selects and number inputs use `border-color: var(--line-strong)`.
  - `.btn.primary` uses `--ink` / `--paper`. The active segmented option uses `--signal`.
  - No `box-shadow` on the card, table, dialog or toast.
  - `.queue-table` uses `table-layout: fixed` with explicit column widths.
  - `.toasts` sits above the status bar: bottom = status bar height + 12px.
  - `.logs-console` and the level colours (`index.css` around line 1453 and lines 1490–1498) move to `--sunken`, `--ink`, `--clip`, `--amber` and `--signal-ink`.
  - The cover placeholder (`.cover-base`, `.cover-fill`, `.groove`) uses `--sunken`, `--line-strong` and `--signal`.
  - The title text over the preview thumbnail gets a top gradient scrim.
- Modify: `web/src/locales/en.json`, `web/src/locales/id.json`
- Test: `web/src/JobsTable.test.tsx`

**Copy (EN / ID):**

| Key | EN | ID |
|---|---|---|
| `queue.empty` (changed) | No downloads yet. Converted files will appear here. | Belum ada unduhan. Hasil konversi akan muncul di sini. |
| `jobs.clearFilters` | Clear filters | Hapus filter |

**Steps:**

- [ ] **Step 1: Write failing tests** in `JobsTable.test.tsx`:
  - `it("shows the empty state with no jobs and no filters")`: `t("queue.empty")` is visible and there is no button `t("jobs.clearFilters")`.
  - `it("clears search and filters from the no-match state")`: type into the search box, `api.jobs` returns `[]`, and the button `t("jobs.clearFilters")` appears. After clicking it, the search input value is `""` and the last `api.jobs` call has no query, status or kind.
  - `it("shows the percent next to a running job's progress")`: a running job with `progress: 42` shows the text `42%`.
- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm --prefix web run test -- JobsTable`. Expected: FAIL.
- [ ] **Step 3: Implement the JobsTable changes and the CSS** listed under Files.
- [ ] **Step 4: Run the checks and confirm they pass.** Run `npm --prefix web run test`, `npm --prefix web run check:i18n` and `npm --prefix web run build`. Expected: all pass.
- [ ] **Step 5: Check visually in the Browser pane.**
  - Light and dark: main screen, analysed result, running and done rows, Settings (every section), Logs, toast.
  - Confirm no old blue (`#1a42c8`, `#4c84ff`, `#60a5fa`) remains: `grep -rniE "1a42c8|4c84ff|60a5fa|2563eb" web/src --include=*.css --include=*.tsx` must be empty.
- [ ] **Step 6: Commit.** Message: `feat(web): editorial restyle of queue, dialogs, logs and empty states`.

---

### Task 8: Website tokens, fonts, favicons and header (site repo)

Working directory for this task and the next: `../yt-to-mp3-site`.

**Files:**
- Modify: `package.json`, `bun.lock`. Run `bun add @fontsource-variable/newsreader @fontsource-variable/hanken-grotesk @fontsource-variable/jetbrains-mono`.
- Modify: `src/layouts/Base.astro` (font imports)
- Modify: `src/styles/global.css`:
  - Tokens identical to the app, including `--line-strong`, `--ok` and `--font-serif`.
  - Shadows set to `none`.
- Modify: `src/components/Header.astro` (inline R1 mark using `currentColor` plus the serif name)
- Replace: `public/favicon.svg`, `public/favicon.ico`, `public/icon-192.png` with copies of `../yt-to-mp3/web/public/favicon.svg`, `favicon.ico` and `icon-192.png` (from Task 2)
- Modify: `src/components/Features.astro`, `Screenshots.astro`, `Verify.astro`, `Downloads.astro`, `Faq.astro`, `Footer.astro`, `LanguageBanner.astro`. Tokens, type and rules only; content stays the same.

**Steps:**

- [ ] **Step 1: Make the changes** listed under Files.
- [ ] **Step 2: Run the site checks and confirm they pass.** Run `bun run check`. Expected: astro check 0 errors, i18n in sync, tests pass, prettier clean, build ok.
- [ ] **Step 3: Confirm the fonts load and come from the site itself.** Run `bun run build` and confirm `dist/` contains `.woff2` files and no `fonts.googleapis`.
- [ ] **Step 4: Commit.** Message: `feat: editorial tokens, bundled fonts and R1 logo`.

---

### Task 9: Website hero J-card, tracklist and FAQ copy (site repo)

**Files:**
- Modify: `src/components/Hero.astro`:
  - Serif headline and ink CTA.
  - J-card "Side A — Audio / Side B — Video" listing the formats, following `../design-preview/kaseto-liner-notes.html`.
  - Below 900px the J-card moves under the hero text and its columns flex.
- Modify: `src/components/HowItWorks.astro` (numbered tracklist layout; the existing steps stay as they are)
- Modify: `src/i18n/en.ts`, `src/i18n/id.ts`:
  - New keys only for J-card text that does not exist yet.
  - Update `faq.a2` (see Copy).
- Test: `src/i18n/index.test.ts` (only if it asserts `faq.a2`)

**Copy:**

| Key | EN | ID |
|---|---|---|
| `faq.a2` | On first launch Kaseto offers to install yt-dlp and FFmpeg with one click. You can also manage them later in Settings → Tools. | Saat pertama dibuka, Kaseto menawarkan memasang yt-dlp dan FFmpeg dengan satu klik. Keduanya juga bisa dikelola nanti di Settings → Tools. |

**Steps:**

- [ ] **Step 1: Make the changes** listed under Files.
- [ ] **Step 2: Run the site checks and confirm they pass.** Run `bun run check`. Expected: all pass.
- [ ] **Step 3: Check visually in the Browser pane** (site preview on 4329): EN and ID, light and dark, widths 1280, 900 and 375. The J-card must not wrap awkwardly at 375.
- [ ] **Step 4: Commit.** Message: `feat: liner-notes hero with J-card and tracklist steps`.

---

### Task 10: Whole-release verification

**Files:** none, unless a check fails.

- [ ] **Step 1: Run the app checks and confirm they pass.** From `yt-to-mp3/`, run `go vet ./...`, `go test ./...`, `npm --prefix web run typecheck`, `npm --prefix web run test`, `npm --prefix web run check:i18n` and `npm --prefix web run build`. Expected: all pass.
- [ ] **Step 2: Rebuild and run the app in the Browser pane**, then confirm each state:
  - **First run:** with an empty `LOCALAPPDATA` copy and a minimal `PATH=C:/Windows/System32;C:/Windows`, the setup card appears. "Install both" installs both tools in order, and the card disappears afterwards.
  - **Missing video:** `https://www.youtube.com/watch?v=AAAAAAAAAAA` shows "The video is unavailable." with no retry button.
  - **Not a link:** typing `lagu favorit gw` shows an inline message.
  - **Offline:** stopping the backend shows one banner and an amber dot. Restarting it recovers on its own.
  - **Conversion:** a 19-second video converts, and the row shows a percent and then a check.
  - Every check above runs in both light and dark themes.
- [ ] **Step 3: Run `ui-consistency:verifying`** on the changed web files.
- [ ] **Step 4: Report back.** Report results and remaining issues to Irfan. Do not tag `v0.5.0` and do not push without his explicit go-ahead.
- [ ] **Step 5: Clean up the spike** (session scratch, not product code).
  - Stop the spike preview servers.
  - Run `git worktree remove` on the scratchpad `app-spike` worktree.
  - Delete the scratchpad `spike-*` folders.
