package main

import (
	"bytes"
	"encoding/binary"
	"image/png"
	"os"
	"path/filepath"
	"testing"
)

func TestBuildICO(t *testing.T) {
	data, err := buildICO(sizes)
	if err != nil {
		t.Fatalf("buildICO() error = %v", err)
	}

	r := bytes.NewReader(data)
	var header [3]uint16
	if err := binary.Read(r, binary.LittleEndian, &header); err != nil {
		t.Fatal(err)
	}
	if header[1] != 1 || int(header[2]) != len(sizes) {
		t.Fatalf("header = %v, mau tipe 1 dengan %d gambar", header, len(sizes))
	}

	for i, want := range sizes {
		var e icoEntry
		if err := binary.Read(r, binary.LittleEndian, &e); err != nil {
			t.Fatal(err)
		}
		img, err := png.Decode(bytes.NewReader(data[e.Offset : e.Offset+e.Size]))
		if err != nil {
			t.Fatalf("gambar %d bukan PNG: %v", i, err)
		}
		if b := img.Bounds(); b.Dx() != want || b.Dy() != want {
			t.Errorf("gambar %d = %dx%d, mau %d", i, b.Dx(), b.Dy(), want)
		}
	}
}

func TestGlyphR1(t *testing.T) {
	cases := []struct {
		name string
		x, y float64
		want bool
	}{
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
	if err := writeMaster(dir); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"icon.svg", "icon.ico", "icon-16.png", "icon-180.png",
		"icon-512-maskable.png", "icon-1024-fullbleed.png"} {
		if _, err := os.Stat(filepath.Join(dir, name)); err != nil {
			t.Errorf("%s: %v", name, err)
		}
	}
	// Ukuran PNG harus sesuai nama.
	f, _ := os.Open(filepath.Join(dir, "icon-180.png"))
	defer f.Close()
	img, err := png.Decode(f)
	if err != nil || img.Bounds().Dx() != 180 {
		t.Errorf("icon-180.png salah ukuran: %v", err)
	}
}
