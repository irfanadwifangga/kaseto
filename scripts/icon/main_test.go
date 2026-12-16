package main

import (
	"bytes"
	"encoding/binary"
	"encoding/xml"
	"image/png"
	"os"
	"path/filepath"
	"strings"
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

func TestGlyphR3Jendela(t *testing.T) {
	if glyphAt(32, 32, true) {
		t.Error("jendela R3 di antara K dan o harus berlubang")
	}
	if !glyphAt(6, 32, true) {
		t.Error("badan R3 di kiri jendela harus padat")
	}
}

// Badan R1 lebih tinggi daripada R3, jadi tepi atasnya membedakan keduanya.
func TestBatasUkuranKecil(t *testing.T) {
	if logoBox(24, variantRounded) != boxSmall || logoBox(25, variantRounded) != boxRounded {
		t.Error("kotak logo harus berganti di antara 24 dan 25 px")
	}
	if got := render(24, variantRounded).NRGBAAt(12, 4); got != tile {
		t.Errorf("24 px harus memakai R3, piksel atas = %v", got)
	}
	if got := render(25, variantRounded).NRGBAAt(12, 5); got == tile {
		t.Error("25 px harus memakai R1")
	}
}

func TestBuildSVG(t *testing.T) {
	const trapezoidPath = "M18.5 56 L22.5 46"
	full, compact := buildSVG(false), buildSVG(true)
	for name, svg := range map[string]string{"R1": full, "R3": compact} {
		if err := xml.Unmarshal([]byte(svg), new(struct{})); err != nil {
			t.Fatalf("%s bukan XML: %v", name, err)
		}
		if !strings.Contains(svg, `mask="url(#`) {
			t.Errorf("%s: jendela harus berupa lubang lewat mask", name)
		}
		// Warna tile hanya untuk latar; lubang tidak dicat.
		if n := strings.Count(svg, "#2e4a6b"); n != 1 {
			t.Errorf("%s: warna tile dipakai %d kali, mau 1", name, n)
		}
	}
	if !strings.Contains(full, trapezoidPath) {
		t.Error("R1 harus punya trapesium")
	}
	if strings.Contains(compact, trapezoidPath) {
		t.Error("R3 tidak boleh punya trapesium")
	}
}

func TestDistribute(t *testing.T) {
	root := t.TempDir()
	master := filepath.Join(root, "master")
	if err := writeMaster(master); err != nil {
		t.Fatal(err)
	}
	ico := filepath.Join(root, "windows", "app.ico")
	public := filepath.Join(root, "public")
	if err := distribute(master, ico, public, filepath.Join(public, "favicon.svg")); err != nil {
		t.Fatal(err)
	}

	same := func(got, want string) {
		t.Helper()
		g, errGot := os.ReadFile(got)
		w, errWant := os.ReadFile(filepath.Join(master, want))
		if errGot != nil || errWant != nil || !bytes.Equal(g, w) {
			t.Errorf("%s harus sama dengan master %s (%v, %v)", got, want, errGot, errWant)
		}
	}
	same(ico, "icon.ico")
	same(filepath.Join(filepath.Dir(ico), "icon.ico"), "icon.ico")
	same(filepath.Join(public, "favicon.ico"), "icon.ico")
	same(filepath.Join(public, "favicon.svg"), "favicon.svg")
	same(filepath.Join(public, "icon-192.png"), "icon-192.png")
	if _, err := os.Stat(filepath.Join(public, "icon.svg")); !os.IsNotExist(err) {
		t.Errorf("icon.svg tidak boleh disalin ke web/public: %v", err)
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
	for _, name := range []string{"icon.svg", "favicon.svg", "icon.ico", "icon-16.png", "icon-180.png",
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
