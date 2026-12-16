# Update notes, update modal and persistent UI preferences (v0.6.0)

Approved by the owner on 2026-12-17.

## Intent
People should learn about a new app version when they open the app, read what changed, and browse past releases. The app still never installs itself.

## Behaviour
1. **Update modal.** When `app_update.update_available` is true, the tools are ready and no other dialog is open, show a modal once: title "Version X available", current version, release notes of X in the UI language, buttons "Later" and "Download X" (opens the release page). "Later" (or closing) records X as dismissed; it never shows again for X. The topbar chip stays.
2. **What's new.** On the first launch of a release version newer than `ui_seen_version`, show the same modal for the running version with a single "Close" button. A fresh install (tools not yet installed) records the version silently. An empty `ui_seen_version` with tools already installed counts as an upgrade. Development builds never show it. If both apply, the update modal wins.
3. **Update log.** A section in Settings lists the last 10 stable releases (version, date, notes), newest first, with a "Check now" button and an empty state. Readable offline from cache.
4. **Daily check.** The existing opt-out update check runs daily instead of weekly (label and hint updated).
5. **UI preferences survive restarts.** The app listens on a random port, so `localStorage` is lost on each launch. Theme, language, queue view, dismissed version and seen version are stored by the backend (settings store). `localStorage` stays only as a same-session cache.

## Parts
- Go: the tool manager lists releases from `GET /repos/{version.Repo}/releases?per_page=10` (drafts, prereleases and non `vX.Y.Z` tags dropped; notes capped at 8 KB each). `ToolService.CheckUpdates` stores them in `tool-updates.json`; a failed fetch keeps the old list. New `GET /api/releases` returns `{releases:[{version,published_at,notes,url}]}`. `url` is built from `version.Repo` and the validated tag, never taken from the response.
- Settings keys: `ui_theme`, `ui_locale`, `ui_view`, `ui_dismissed_version`, `ui_seen_version`, validated, empty by default.
- Web: notes are GitHub release bodies. Take the section under `## English` or `## Bahasa Indonesia` (fallback: whole body), stop at the first `---` line. Render only headings, bullets, paragraphs, bold and code as React elements; no HTML, no links, no new dependency.

## Approaches considered
- Release notes from GitHub (chosen): one place to write, can describe a version that is not installed. Needs consistent note headings.
- Changelog file in the app: works offline, but cannot describe a newer version.
- Self-updating installer: rejected; binaries are unsigned and replacing a running executable on three systems is fragile.

## Out of scope
Self-update, push to the remote, and releasing v0.6.0.
