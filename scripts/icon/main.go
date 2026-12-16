// Command icon menggambar set ikon master Kaseto dari satu definisi
// geometri, lalu membagikannya ke tempat pemakaiannya.
//
//	go run ./scripts/icon -o packaging/windows/yt-to-mp3.ico -png-dir web/public -svg web/public/favicon.svg
//
// Tanda mereknya kaset R1 (badan kaset berjendela dengan huruf K dan o di
// dalamnya) berwarna terang di atas tile biru tua bersudut bulat. Ukuran
// 24 px ke bawah memakai R3, versi tanpa trapesium bawah yang lebih pendek,
// supaya K dan o tetap terbaca. Geometrinya sama dengan logo di spec (viewBox
// 64) dan di UI.
//
// Langkahnya dua: writeMaster menulis set master ke packaging/icons (SVG, ICO,
// dan PNG semua ukuran), lalu distribute menyalinnya ke packaging/windows dan
// web/public. Set master dihasilkan di sini, jangan diedit manual. Hasilnya
// di-commit; jalankan ulang (make icon) hanya bila tanda merek berubah.
package main

import (
	"bytes"
	"encoding/binary"
	"flag"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"strings"
)

var (
	// tile adalah latar ikon, biru tua yang terbaca di taskbar terang maupun
	// gelap.
	tile = color.NRGBA{R: 0x2e, G: 0x4a, B: 0x6b, A: 0xff}
	// mark adalah warna kaset.
	mark = color.NRGBA{R: 0xf4, G: 0xf5, B: 0xf1, A: 0xff}
)

const (
	// cornerRadius dalam satuan sisi tile.
	cornerRadius = 0.2
	// Sisi kotak logo (viewBox 64) dalam satuan sisi tile.
	boxRounded   = 0.74 // tile bulat dan full-bleed
	boxMaskable  = 0.60 // dalam ruang aman 80%
	boxSmall     = 0.86 // ukuran kecil, logo dibuat lebih besar
	smallMaxSize = 24   // sampai ukuran ini memakai R3 dan boxSmall
)

// sizes adalah ukuran entri ICO: Explorer, taskbar, dan Start Menu pada
// berbagai skala DPI.
var sizes = []int{16, 24, 32, 48, 64, 128, 256}

// pngSizes adalah PNG polos di set master. Namanya dipakai manifest dan
// index.html, jadi jangan diganti.
var pngSizes = []int{16, 32, 48, 64, 128, 180, 192, 256, 512, 1024}

// variant memilih bentuk tile dan ukuran logo.
type variant int

const (
	variantRounded   variant = iota // tile bersudut bulat, latar luar transparan
	variantMaskable                 // tile penuh, logo di ruang aman
	variantFullBleed                // tile penuh, OS yang memotong sendiri
)

func main() {
	out := flag.String("o", "packaging/windows/yt-to-mp3.ico", "berkas ICO keluaran")
	pngDir := flag.String("png-dir", "", "direktori untuk icon-*.png dan favicon.ico (opsional)")
	svgOut := flag.String("svg", "", "berkas favicon SVG (opsional)")
	preview := flag.String("preview", "", "PNG pratinjau di latar terang dan gelap (opsional)")
	flag.Parse()

	const master = "packaging/icons"
	if err := writeMaster(master); err != nil {
		fail("tulis set master", err)
	}
	if err := distribute(master, *out, *pngDir, *svgOut); err != nil {
		fail("bagikan ikon", err)
	}
	if *preview != "" {
		if err := write(*preview, encodePNG(previewSheet())); err != nil {
			fail("tulis pratinjau", err)
		}
	}
}

// write menulis berkas dan membuat direktorinya bila belum ada.
func write(path string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	if err := os.WriteFile(path, data, 0o644); err != nil {
		return err
	}
	fmt.Printf("%s: %d byte\n", path, len(data))
	return nil
}

func fail(what string, err error) {
	fmt.Fprintf(os.Stderr, "%s: %v\n", what, err)
	os.Exit(1)
}

func encodePNG(img image.Image) []byte {
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		fail("susun PNG", err)
	}
	return buf.Bytes()
}

// writeMaster menulis set master ke dir: icon.svg (R1), favicon.svg (R3),
// icon.ico, PNG polos, icon-512-maskable.png, dan icon-1024-fullbleed.png.
func writeMaster(dir string) error {
	ico, err := buildICO(sizes)
	if err != nil {
		return err
	}
	// Slice, bukan map, supaya urutan penulisan (dan log-nya) tetap.
	files := []struct {
		name string
		data []byte
	}{
		{"icon.svg", []byte(buildSVG(false))},
		// Browser menampilkan favicon di 16 px, jadi memakai R3.
		{"favicon.svg", []byte(buildSVG(true))},
		{"icon.ico", ico},
		{"icon-512-maskable.png", encodePNG(render(512, variantMaskable))},
		{"icon-1024-fullbleed.png", encodePNG(render(1024, variantFullBleed))},
	}
	for _, s := range pngSizes {
		files = append(files, struct {
			name string
			data []byte
		}{fmt.Sprintf("icon-%d.png", s), encodePNG(render(s, variantRounded))})
	}
	for _, file := range files {
		if err := write(filepath.Join(dir, file.name), file.data); err != nil {
			return err
		}
	}
	return nil
}

// distribute menyalin set master ke tempat pemakaiannya: ICO ke out (dan
// icon.ico di sebelahnya), PNG dan favicon.ico ke pngDir, favicon SVG ke
// svgOut.
// pngDir dan svgOut boleh kosong.
func distribute(master, icoOut, pngDir, svgOut string) error {
	icoData, err := os.ReadFile(filepath.Join(master, "icon.ico"))
	if err != nil {
		return err
	}
	if err := write(icoOut, icoData); err != nil {
		return err
	}
	if err := write(filepath.Join(filepath.Dir(icoOut), "icon.ico"), icoData); err != nil {
		return err
	}

	if pngDir != "" {
		entries, err := os.ReadDir(master)
		if err != nil {
			return err
		}
		for _, e := range entries {
			if e.IsDir() || !strings.HasPrefix(e.Name(), "icon-") || !strings.HasSuffix(e.Name(), ".png") {
				continue
			}
			b, err := os.ReadFile(filepath.Join(master, e.Name()))
			if err != nil {
				return err
			}
			if err := write(filepath.Join(pngDir, e.Name()), b); err != nil {
				return err
			}
		}
		if err := write(filepath.Join(pngDir, "favicon.ico"), icoData); err != nil {
			return err
		}
	}
	if svgOut != "" {
		svgData, err := os.ReadFile(filepath.Join(master, "favicon.svg"))
		if err != nil {
			return err
		}
		if err := write(svgOut, svgData); err != nil {
			return err
		}
	}
	return nil
}

// Primitif logo, semuanya dalam koordinat viewBox 64.

type seg struct{ x1, y1, x2, y2 float64 }

// Garis K dan trapesium memakai segmen berujung bulat.
var (
	trapezoid = []seg{{18.5, 56, 22.5, 46}, {22.5, 46, 41.5, 46}, {41.5, 46, 45.5, 56}}
	kR1       = []seg{{17.5, 20, 17.5, 35}, {19.4, 27.5, 26.5, 20}, {19.4, 27.5, 26.5, 35}}
	kR3       = []seg{{17.5, 24.5, 17.5, 39.5}, {19.4, 32, 26.5, 24.5}, {19.4, 32, 26.5, 39.5}}
)

const (
	trapezoidWidth = 3.0
	kWidth         = 4.2
	oRadius        = 6.4
)

// glyphAt melaporkan apakah titik (gx, gy) di viewBox 64 berada di dalam
// tanda. compact memilih R3 (tanpa trapesium bawah) alih-alih R1. Badan
// dikurangi jendela (dan trapesium di R1); K dan o berdiri di dalam jendela.
func glyphAt(gx, gy float64, compact bool) bool {
	if compact {
		if insideRounded(gx, gy, 3, 11, 61, 53, 9) && !insideRounded(gx, gy, 9, 20.5, 55, 43.5, 5.5) {
			return true
		}
		return anyCapsule(gx, gy, kR3, kWidth/2) || insideCircle(gx, gy, 42.5, 32, oRadius)
	}
	if insideRounded(gx, gy, 3, 8, 61, 56, 9) &&
		!insideRounded(gx, gy, 9, 16, 55, 39, 5.5) &&
		!anyCapsule(gx, gy, trapezoid, trapezoidWidth/2) {
		return true
	}
	return anyCapsule(gx, gy, kR1, kWidth/2) || insideCircle(gx, gy, 42.5, 27.5, oRadius)
}

func insideCircle(x, y, cx, cy, r float64) bool {
	dx, dy := x-cx, y-cy
	return dx*dx+dy*dy <= r*r
}

func anyCapsule(x, y float64, segs []seg, r float64) bool {
	for _, s := range segs {
		if insideSeg(x, y, s, r) {
			return true
		}
	}
	return false
}

// insideSeg melaporkan apakah titik berjarak paling jauh r dari segmen.
func insideSeg(x, y float64, s seg, r float64) bool {
	dx, dy := s.x2-s.x1, s.y2-s.y1
	t := 0.0
	if l2 := dx*dx + dy*dy; l2 > 0 {
		t = math.Min(1, math.Max(0, ((x-s.x1)*dx+(y-s.y1)*dy)/l2))
	}
	return insideCircle(x, y, s.x1+t*dx, s.y1+t*dy, r)
}

// logoBox mengembalikan sisi kotak logo dalam satuan sisi tile.
func logoBox(size int, v variant) float64 {
	switch {
	case size <= smallMaxSize:
		return boxSmall
	case v == variantMaskable:
		return boxMaskable
	}
	return boxRounded
}

// render menggambar ikon pada kanvas persegi berukuran size.
func render(size int, v variant) *image.NRGBA {
	img := image.NewNRGBA(image.Rect(0, 0, size, size))
	fs := float64(size)
	box := logoBox(size, v) * fs
	origin := (fs - box) / 2
	scale := 64 / box
	compact := size <= smallMaxSize
	radius := fs * cornerRadius

	// Supersampling per piksel untuk tepi yang halus: warna dirata-rata dari
	// sampel yang mengenai ikon, alpha dari porsi sampel itu.
	const ss = 4
	for py := range size {
		for px := range size {
			var r, g, b, hit int
			for sy := range ss {
				for sx := range ss {
					x := float64(px) + (float64(sx)+0.5)/ss
					y := float64(py) + (float64(sy)+0.5)/ss
					if v == variantRounded && !insideRounded(x, y, 0, 0, fs, fs, radius) {
						continue
					}
					c := tile
					if glyphAt((x-origin)*scale, (y-origin)*scale, compact) {
						c = mark
					}
					r, g, b, hit = r+int(c.R), g+int(c.G), b+int(c.B), hit+1
				}
			}
			if hit == 0 {
				continue
			}
			img.SetNRGBA(px, py, color.NRGBA{
				R: uint8(r / hit), G: uint8(g / hit), B: uint8(b / hit),
				A: uint8(255 * hit / (ss * ss)),
			})
		}
	}
	return img
}

// buildSVG menulis tile bulat dengan logo sebagai ikon vektor: R1, atau R3
// bila compact. Jendela dan trapesium adalah lubang sungguhan lewat mask.
func buildSVG(compact bool) string {
	hex := func(c color.NRGBA) string { return fmt.Sprintf("#%02x%02x%02x", c.R, c.G, c.B) }
	boxSide := boxRounded
	body := `x="3" y="8" width="58" height="48" rx="9"`
	window := `x="9" y="16" width="46" height="23" rx="5.5"`
	k := "M17.5 20 V35 M19.4 27.5 L26.5 20 M19.4 27.5 L26.5 35"
	oy := 27.5
	if compact {
		boxSide = boxSmall
		body = `x="3" y="11" width="58" height="42" rx="9"`
		window = `x="9" y="20.5" width="46" height="23" rx="5.5"`
		k = "M17.5 24.5 V39.5 M19.4 32 L26.5 24.5 M19.4 32 L26.5 39.5"
		oy = 32
	}
	box := boxSide * 64
	origin := (64 - box) / 2
	scale := box / 64

	var s strings.Builder
	s.WriteString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` + "\n")
	s.WriteString("  <!-- Dibuat scripts/icon; ubah geometrinya di sana, bukan di berkas ini. -->\n")
	fmt.Fprintf(&s, `  <rect width="64" height="64" rx="%.1f" fill="%s"/>`+"\n", 64*cornerRadius, hex(tile))
	fmt.Fprintf(&s, `  <g transform="translate(%.2f %.2f) scale(%.2f)">`+"\n", origin, origin, scale)
	s.WriteString(`    <mask id="holes" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">` + "\n")
	s.WriteString(`      <rect width="64" height="64" fill="#fff"/>` + "\n")
	fmt.Fprintf(&s, `      <rect %s fill="#000"/>`+"\n", window)
	if !compact {
		s.WriteString(`      <path d="M18.5 56 L22.5 46 H41.5 L45.5 56" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` + "\n")
	}
	s.WriteString("    </mask>\n")
	fmt.Fprintf(&s, `    <rect %s fill="%s" mask="url(#holes)"/>`+"\n", body, hex(mark))
	fmt.Fprintf(&s, `    <path d="%s" fill="none" stroke="%s" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>`+"\n", k, hex(mark))
	fmt.Fprintf(&s, `    <circle cx="42.5" cy="%g" r="6.4" fill="%s"/>`+"\n", oy, hex(mark))
	s.WriteString("  </g>\n</svg>\n")
	return s.String()
}

// previewSheet menampilkan ikon pada ukuran kecil yang diperbesar tanpa
// penghalusan, di atas latar taskbar terang dan gelap.
func previewSheet() *image.NRGBA {
	previewSizes := []int{16, 24, 32, 48}
	const scale, gap = 6, 24
	backgrounds := []color.NRGBA{{0xf3, 0xf3, 0xf3, 0xff}, {0x20, 0x20, 0x20, 0xff}}

	width := gap
	for _, s := range previewSizes {
		width += s*scale + gap
	}
	rowH := 48*scale + 2*gap
	sheet := image.NewNRGBA(image.Rect(0, 0, width, rowH*len(backgrounds)))

	for row, bg := range backgrounds {
		for y := row * rowH; y < (row+1)*rowH; y++ {
			for x := range width {
				sheet.SetNRGBA(x, y, bg)
			}
		}
		x := gap
		for _, s := range previewSizes {
			icon := render(s, variantRounded)
			top := row*rowH + gap + (48-s)*scale/2
			for iy := range s * scale {
				for ix := range s * scale {
					c := icon.NRGBAAt(ix/scale, iy/scale)
					sheet.SetNRGBA(x+ix, top+iy, blend(bg, c))
				}
			}
			x += s*scale + gap
		}
	}
	return sheet
}

func blend(bg, fg color.NRGBA) color.NRGBA {
	a := int(fg.A)
	ch := func(b, f uint8) uint8 { return uint8((int(f)*a + int(b)*(255-a)) / 255) }
	return color.NRGBA{R: ch(bg.R, fg.R), G: ch(bg.G, fg.G), B: ch(bg.B, fg.B), A: 0xff}
}

// insideRounded melaporkan apakah titik berada di dalam persegi bersudut
// membulat.
func insideRounded(x, y, x0, y0, x1, y1, r float64) bool {
	if x < x0 || x > x1 || y < y0 || y > y1 {
		return false
	}
	cx := math.Min(math.Max(x, x0+r), x1-r)
	cy := math.Min(math.Max(y, y0+r), y1-r)
	dx, dy := x-cx, y-cy
	return dx*dx+dy*dy <= r*r
}

// icoEntry adalah satu entri direktori ICO.
type icoEntry struct {
	Width, Height   uint8 // 0 berarti 256
	Colors, Reserve uint8
	Planes          uint16
	BitCount        uint16
	Size, Offset    uint32
}

// buildICO menyusun berkas ICO berisi PNG untuk setiap ukuran. Entri PNG
// didukung sejak Windows Vista dan jauh lebih kecil daripada bitmap mentah.
func buildICO(sizes []int) ([]byte, error) {
	images := make([][]byte, len(sizes))
	for i, s := range sizes {
		if s < 1 || s > 256 {
			return nil, fmt.Errorf("ukuran %d di luar 1..256", s)
		}
		images[i] = encodePNG(render(s, variantRounded))
	}

	var out bytes.Buffer
	le := binary.LittleEndian
	// ICONDIR: reserved, type 1 (ikon), jumlah gambar.
	_ = binary.Write(&out, le, [3]uint16{0, 1, uint16(len(sizes))})

	offset := 6 + 16*len(sizes)
	for i, s := range sizes {
		dim := uint8(s % 256)
		_ = binary.Write(&out, le, icoEntry{
			Width: dim, Height: dim, Planes: 1, BitCount: 32,
			Size: uint32(len(images[i])), Offset: uint32(offset),
		})
		offset += len(images[i])
	}
	for _, img := range images {
		out.Write(img)
	}
	return out.Bytes(), nil
}
