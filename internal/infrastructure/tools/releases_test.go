package tools

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/irfanadwifangga/kaseto/internal/version"
)

func fakeReleases(t *testing.T, status int, body any) *Manager {
	t.Helper()
	mux := http.NewServeMux()
	mux.HandleFunc("/repos/"+version.Repo+"/releases", func(w http.ResponseWriter, r *http.Request) {
		if got := r.URL.Query().Get("per_page"); got != "10" {
			t.Errorf("per_page = %q, mau 10", got)
		}
		w.WriteHeader(status)
		_ = json.NewEncoder(w).Encode(body)
	})
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return &Manager{
		log:       slog.New(slog.NewTextHandler(io.Discard, nil)),
		client:    srv.Client(),
		githubAPI: srv.URL,
	}
}

func TestReleases(t *testing.T) {
	m := fakeReleases(t, http.StatusOK, []map[string]any{
		{"tag_name": "v0.5.0", "published_at": "2026-12-16T08:00:00Z", "body": "## English\r\n- a",
			"html_url": "https://evil.example/x"},
		{"tag_name": "v0.7.0", "published_at": "2026-12-19T08:00:00Z", "body": "draf", "draft": true},
		{"tag_name": "v0.6.1", "published_at": "2026-12-18T08:00:00Z", "body": "pra", "prerelease": true},
		{"tag_name": "v0.6.0-rc.1", "published_at": "2026-12-18T07:00:00Z", "body": "rc"},
		{"tag_name": "nightly", "published_at": "2026-12-18T06:00:00Z", "body": "x"},
		{"tag_name": "v0.6.0", "published_at": "2026-12-17T08:00:00Z", "body": nil},
	})

	got, err := m.Releases(context.Background())
	if err != nil {
		t.Fatalf("Releases() error = %v", err)
	}
	if len(got) != 2 || got[0].Version != "0.6.0" || got[1].Version != "0.5.0" {
		t.Fatalf("Releases() = %+v, mau 0.6.0 lalu 0.5.0", got)
	}
	if got[0].Notes != "" || got[1].Notes != "## English\n- a" {
		t.Errorf("catatan = %q, %q", got[0].Notes, got[1].Notes)
	}
	if want := "https://github.com/" + version.Repo + "/releases/tag/v0.5.0"; got[1].URL != want {
		t.Errorf("url = %q, mau %q", got[1].URL, want)
	}
	if want := time.Date(2026, 12, 16, 8, 0, 0, 0, time.UTC); !got[1].PublishedAt.Equal(want) {
		t.Errorf("published_at = %v", got[1].PublishedAt)
	}
}

// Catatan dipotong pada batas karakter, bukan di tengah rune.
func TestReleasesMemotongCatatan(t *testing.T) {
	m := fakeReleases(t, http.StatusOK, []map[string]any{
		{"tag_name": "v1.0.0", "body": "a" + strings.Repeat("é", maxNotesBytes)},
	})
	got, err := m.Releases(context.Background())
	if err != nil || len(got) != 1 {
		t.Fatalf("Releases() = %+v, %v", got, err)
	}
	n := got[0].Notes
	if len(n) > maxNotesBytes || len(n) < maxNotesBytes-utf8.UTFMax || !utf8.ValidString(n) {
		t.Errorf("panjang %d, valid %v", len(n), utf8.ValidString(n))
	}
}

func TestReleasesGagal(t *testing.T) {
	m := fakeReleases(t, http.StatusNotFound, map[string]string{"message": "Not Found"})
	if _, err := m.Releases(context.Background()); err == nil {
		t.Error("404 seharusnya error")
	}
}
