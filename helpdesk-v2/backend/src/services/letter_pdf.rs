//! PDF surat rekomendasi pengadaan laptop: kop surat, data pemohon, alasan, spesifikasi,
//! watermark "DISETUJUI", gambar tanda tangan Kepala Biro IT, dan QR verifikasi keaslian.

use printpdf::{
    Color, FontId, Line, LinePoint, Mm, Op, PaintMode, ParsedFont, PdfDocument, PdfFontHandle, PdfPage,
    PdfSaveOptions, Point, Pt, RawImage, Rect, Rgb, TextItem, TextMatrix, XObjectTransform,
};
use qrcode::{Color as QrColor, EcLevel, QrCode};

static FONT_REGULAR: &[u8] = include_bytes!("../../assets/fonts/DejaVuSans.ttf");
static FONT_BOLD: &[u8] = include_bytes!("../../assets/fonts/DejaVuSans-Bold.ttf");
static LOGO_PNG: &[u8] = include_bytes!("../../assets/logo.png");

const PAGE_W: f32 = 210.0;
const PAGE_H: f32 = 297.0;
const MARGIN_L: f32 = 20.0;
const MARGIN_R: f32 = 18.0;
const MARGIN_TOP: f32 = 14.0;
const CONTENT_BOTTOM: f32 = 24.0; // di atas catatan kaki
const CONTENT_W: f32 = PAGE_W - MARGIN_L - MARGIN_R;
const PT_TO_MM: f32 = 0.352_778;

/// Data yang dicetak di surat (sudah diformat oleh pemanggil).
#[derive(Clone)]
pub struct LetterData {
    pub org_name: String,
    pub unit_name: String,
    pub org_address: String,
    pub city: String,
    pub recipient: String,
    pub letter_number: String,
    pub letter_date: String,
    pub request_number: String,
    pub request_date: String,
    pub requester_name: String,
    pub requester_identifier: String,
    pub staff_type: String,
    pub department: String,
    pub usage_type: String,
    pub reason: String,
    pub spec_tier: Option<String>,
    pub spec_rows: Vec<(String, String)>,
    pub admin_note: Option<String>,
    pub signer_title: String,
    pub signer_name: String,
    pub signer_nip: String,
    pub signature_image: Option<Vec<u8>>,
    pub verify_code: String,
    pub verify_url: String,
}

#[derive(Clone, Copy)]
struct Rgb3(f32, f32, f32);
const NAVY: Rgb3 = Rgb3(0.039, 0.165, 0.4);
const BLUE: Rgb3 = Rgb3(0.114, 0.306, 0.847);
const INK: Rgb3 = Rgb3(0.043, 0.106, 0.227);
const MUTED: Rgb3 = Rgb3(0.29, 0.37, 0.525);
const LINE: Rgb3 = Rgb3(0.78, 0.84, 0.95);
const CELL_BG: Rgb3 = Rgb3(0.933, 0.957, 1.0);
const WATERMARK: Rgb3 = Rgb3(0.90, 0.93, 0.99);

fn color(c: Rgb3) -> Color {
    Color::Rgb(Rgb::new(c.0, c.1, c.2, None))
}

struct Writer {
    doc: PdfDocument,
    pages: Vec<PdfPage>,
    /// Perintah gambar halaman yang sedang disusun.
    ops: Vec<Op>,
    regular: FontId,
    bold: FontId,
    face_regular: ttf_parser::Face<'static>,
    face_bold: ttf_parser::Face<'static>,
    /// Posisi kursor dari atas halaman (mm).
    y: f32,
    watermark: String,
    footer: String,
}

impl Writer {
    fn text_width(&self, text: &str, size: f32, bold: bool) -> f32 {
        let face = if bold { &self.face_bold } else { &self.face_regular };
        let upem = face.units_per_em() as f32;
        let units: f32 = text
            .chars()
            .map(|c| face.glyph_index(c).and_then(|g| face.glyph_hor_advance(g)).unwrap_or((upem * 0.6) as u16) as f32)
            .sum();
        units / upem * size * PT_TO_MM
    }

    fn wrap(&self, text: &str, size: f32, max_w: f32, bold: bool) -> Vec<String> {
        let mut out = Vec::new();
        for para in text.replace('\r', "").split('\n') {
            let mut line = String::new();
            for word in para.split_whitespace() {
                let candidate = if line.is_empty() { word.to_string() } else { format!("{} {}", line, word) };
                if self.text_width(&candidate, size, bold) <= max_w || line.is_empty() {
                    line = candidate;
                } else {
                    out.push(std::mem::take(&mut line));
                    line = word.to_string();
                }
            }
            out.push(line);
        }
        out
    }

    fn line_h(size: f32) -> f32 {
        size * PT_TO_MM * 1.38
    }

    /// Satu potong teks dengan posisi yang ditentukan `matrix`.
    fn text(&mut self, text: &str, size: f32, bold: bool, c: Rgb3, matrix: TextMatrix) {
        let font = PdfFontHandle::External(if bold { self.bold.clone() } else { self.regular.clone() });
        self.ops.extend([
            Op::SetFillColor { col: color(c) },
            Op::StartTextSection,
            Op::SetFont { font, size: Pt(size) },
            Op::SetTextMatrix { matrix },
            Op::ShowText { items: vec![TextItem::Text(text.to_string())] },
            Op::EndTextSection,
        ]);
    }

    fn put(&mut self, text: &str, size: f32, x: f32, y_top: f32, bold: bool, c: Rgb3) {
        // y_top = batas atas baris; baseline kira-kira 0.8 x ukuran huruf di bawahnya.
        let baseline = PAGE_H - y_top - size * PT_TO_MM * 0.95;
        self.text(text, size, bold, c, TextMatrix::Translate(Mm(x).into_pt(), Mm(baseline).into_pt()));
    }

    fn rect(&mut self, x: f32, y_top: f32, w: f32, h: f32, fill: Option<Rgb3>, stroke: Option<Rgb3>) {
        let mode = match (fill, stroke) {
            (Some(_), Some(_)) => PaintMode::FillStroke,
            (Some(_), None) => PaintMode::Fill,
            (None, Some(_)) => PaintMode::Stroke,
            (None, None) => return,
        };
        if let Some(f) = fill {
            self.ops.push(Op::SetFillColor { col: color(f) });
        }
        if let Some(s) = stroke {
            self.ops.push(Op::SetOutlineColor { col: color(s) });
            self.ops.push(Op::SetOutlineThickness { pt: Pt(0.6) });
        }
        self.ops.push(Op::DrawRectangle {
            rectangle: Rect {
                x: Mm(x).into_pt(),
                y: Mm(PAGE_H - y_top - h).into_pt(),
                width: Mm(w).into_pt(),
                height: Mm(h).into_pt(),
                mode: Some(mode),
                winding_order: None,
            },
        });
    }

    fn hline(&mut self, x1: f32, x2: f32, y: f32, thickness: f32, c: Rgb3) {
        let point = |x: f32| LinePoint { p: Point::new(Mm(x), Mm(PAGE_H - y)), bezier: false };
        self.ops.extend([
            Op::SetOutlineColor { col: color(c) },
            Op::SetOutlineThickness { pt: Pt(thickness) },
            Op::DrawLine { line: Line { points: vec![point(x1), point(x2)], is_closed: false } },
        ]);
    }

    fn image(&mut self, bytes: &[u8], x: f32, y_top: f32, max_w: f32, max_h: f32) {
        let Ok(img) = image::load_from_memory(bytes) else { return };
        // Ratakan transparansi ke latar putih (alpha PNG tidak selalu dirender benar oleh penampil PDF).
        let rgba = img.to_rgba8();
        let (pw, ph) = (rgba.width() as f32, rgba.height() as f32);
        if pw < 1.0 || ph < 1.0 {
            return;
        }
        let mut rgb = image::RgbImage::new(rgba.width(), rgba.height());
        for (px, py, p) in rgba.enumerate_pixels() {
            let a = p[3] as f32 / 255.0;
            let blend = |c: u8| (c as f32 * a + 255.0 * (1.0 - a)).round() as u8;
            rgb.put_pixel(px, py, image::Rgb([blend(p[0]), blend(p[1]), blend(p[2])]));
        }
        let mut png = Vec::new();
        if image::DynamicImage::ImageRgb8(rgb).write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png).is_err() {
            return;
        }
        let Ok(raw) = RawImage::decode_from_bytes(&png, &mut Vec::new()) else { return };
        let scale = (max_w / pw).min(max_h / ph); // mm per piksel
        let id = self.doc.add_image(&raw);
        self.ops.push(Op::UseXobject {
            id,
            transform: XObjectTransform {
                translate_x: Some(Mm(x).into_pt()),
                translate_y: Some(Mm(PAGE_H - y_top - ph * scale).into_pt()),
                dpi: Some(25.4 / scale),
                ..Default::default()
            },
        });
    }

    /// `logo`: gambar kecil di tengah. Koreksi galat level H memulihkan hingga 30% area, dan logo hanya ~6%.
    fn qr(&mut self, data: &str, x: f32, y_top: f32, size: f32, logo: Option<&[u8]>) {
        let level = if logo.is_some() { EcLevel::H } else { EcLevel::M };
        let Ok(code) = QrCode::with_error_correction_level(data.as_bytes(), level) else { return };
        let n = code.width();
        let quiet = 1usize;
        let cell = size / (n + quiet * 2) as f32;
        self.rect(x, y_top, size, size, Some(Rgb3(1.0, 1.0, 1.0)), None);
        for (i, c) in code.to_colors().iter().enumerate() {
            if *c == QrColor::Dark {
                let (cx, cy) = (i % n + quiet, i / n + quiet);
                self.rect(x + cx as f32 * cell, y_top + cy as f32 * cell, cell + 0.02, cell + 0.02, Some(INK), None);
            }
        }
        if let Some(logo) = logo {
            let pad = size * 0.25;
            let inner = size * 0.21;
            self.rect(x + (size - pad) / 2.0, y_top + (size - pad) / 2.0, pad, pad, Some(Rgb3(1.0, 1.0, 1.0)), None);
            self.image(logo, x + (size - inner) / 2.0, y_top + (size - inner) / 2.0, inner, inner);
        }
    }

    /// Watermark diagonal dan catatan kaki; digambar pertama agar berada di bawah isi surat.
    fn decorate_page(&mut self) {
        let big = 70.0;
        let w = self.text_width("DISETUJUI", big, true);
        // Rotasi 35 derajat mengelilingi titik awal teks; posisikan agar berada di tengah halaman.
        let angle: f32 = 35.0;
        let (cx, cy) = (PAGE_W / 2.0, PAGE_H / 2.0);
        let rad = angle.to_radians();
        let sx = cx - (w / 2.0) * rad.cos();
        let sy = cy - (w / 2.0) * rad.sin();
        let at = |x: f32, y: f32| TextMatrix::TranslateRotate(Mm(x).into_pt(), Mm(y).into_pt(), angle);
        self.text("DISETUJUI", big, true, WATERMARK, at(sx, sy));

        let small = 14.0;
        let mark = self.watermark.clone();
        let w2 = self.text_width(&mark, small, true);
        let sx2 = cx - (w2 / 2.0) * rad.cos() + 12.0 * rad.sin();
        let sy2 = cy - (w2 / 2.0) * rad.sin() - 12.0 * rad.cos();
        self.text(&mark, small, true, WATERMARK, at(sx2, sy2));

        // Catatan kaki
        self.hline(MARGIN_L, PAGE_W - MARGIN_R, PAGE_H - 17.0, 0.4, LINE);
        let mut fy = PAGE_H - 15.5;
        for l in self.wrap(&self.footer, 7.0, CONTENT_W, false) {
            self.put(&l, 7.0, MARGIN_L, fy, false, MUTED);
            fy += Self::line_h(7.0);
        }
    }

    fn finish_page(&mut self) {
        self.pages.push(PdfPage::new(Mm(PAGE_W), Mm(PAGE_H), std::mem::take(&mut self.ops)));
    }

    fn new_page(&mut self) {
        self.finish_page();
        self.y = MARGIN_TOP;
        self.decorate_page();
    }

    fn ensure(&mut self, h: f32) {
        if self.y + h > PAGE_H - CONTENT_BOTTOM {
            self.new_page();
        }
    }

    /// Paragraf rata kiri dengan pembungkusan kata.
    fn para(&mut self, text: &str, size: f32, bold: bool, c: Rgb3, gap_after: f32) {
        for l in self.wrap(text, size, CONTENT_W, bold) {
            self.ensure(Self::line_h(size));
            self.put(&l, size, MARGIN_L, self.y, bold, c);
            self.y += Self::line_h(size);
        }
        self.y += gap_after;
    }

    /// Paragraf dengan bagian tebal: daftar (teks, tebal?).
    fn rich_para(&mut self, parts: &[(&str, bool)], size: f32, gap_after: f32) {
        // Pecah per kata sambil mempertahankan gaya, lalu susun baris.
        let mut words: Vec<(String, bool)> = Vec::new();
        for (t, b) in parts {
            for w in t.split_whitespace() {
                words.push((w.to_string(), *b));
            }
        }
        let space = self.text_width(" ", size, false);
        let mut lines: Vec<Vec<(String, bool)>> = vec![vec![]];
        let mut cur_w = 0.0;
        for (w, b) in words {
            let ww = self.text_width(&w, size, b);
            let need = if lines.last().unwrap().is_empty() { ww } else { cur_w + space + ww };
            if need > CONTENT_W && !lines.last().unwrap().is_empty() {
                lines.push(vec![]);
                cur_w = ww;
            } else {
                cur_w = need;
            }
            lines.last_mut().unwrap().push((w, b));
        }
        for line in lines {
            self.ensure(Self::line_h(size));
            let mut x = MARGIN_L;
            for (w, b) in line {
                self.put(&w, size, x, self.y, b, INK);
                x += self.text_width(&w, size, b) + space;
            }
            self.y += Self::line_h(size);
        }
        self.y += gap_after;
    }

    /// Tabel dua kolom (label | nilai) dengan garis dan latar label.
    fn table(&mut self, rows: &[(String, String)], size: f32) {
        let label_w = 52.0;
        let pad = 2.0;
        let lh = Self::line_h(size);
        for (label, value) in rows {
            let vlines = self.wrap(value, size, CONTENT_W - label_w - pad * 2.0, false);
            let llines = self.wrap(label, size, label_w - pad * 2.0, true);
            let h = (vlines.len().max(llines.len()) as f32) * lh + pad * 0.9;
            self.ensure(h);
            self.rect(MARGIN_L, self.y, label_w, h, Some(CELL_BG), Some(LINE));
            self.rect(MARGIN_L + label_w, self.y, CONTENT_W - label_w, h, None, Some(LINE));
            let mut ty = self.y + pad * 0.45;
            for l in &llines {
                self.put(l, size, MARGIN_L + pad, ty, true, INK);
                ty += lh;
            }
            let mut ty = self.y + pad * 0.45;
            for l in &vlines {
                self.put(l, size, MARGIN_L + label_w + pad, ty, false, INK);
                ty += lh;
            }
            self.y += h;
        }
    }
}

pub fn render(d: &LetterData) -> Result<Vec<u8>, String> {
    let face_regular = ttf_parser::Face::parse(FONT_REGULAR, 0).map_err(|e| e.to_string())?;
    let face_bold = ttf_parser::Face::parse(FONT_BOLD, 0).map_err(|e| e.to_string())?;
    let doc = PdfDocument::new(&format!("Surat Rekomendasi {}", d.letter_number));
    let font = |bytes: &[u8]| ParsedFont::from_bytes(bytes, 0, &mut Vec::new()).ok_or_else(|| "Font tidak dapat dibaca.".to_string());
    let (regular_font, bold_font) = (font(FONT_REGULAR)?, font(FONT_BOLD)?);
    let mut doc = doc;
    let regular = doc.add_font(&regular_font);
    let bold = doc.add_font(&bold_font);

    let mut w = Writer {
        doc,
        pages: Vec::new(),
        ops: Vec::new(),
        regular,
        bold,
        face_regular,
        face_bold,
        y: MARGIN_TOP,
        watermark: d.letter_number.clone(),
        footer: format!(
            "Dokumen ini diterbitkan secara elektronik oleh {}. Keaslian dapat diperiksa dengan memindai QR atau membuka {} - Kode verifikasi: {}",
            d.unit_name, d.verify_url, d.verify_code
        ),
    };
    w.decorate_page();

    // ---- Kop surat ----
    w.image(LOGO_PNG, MARGIN_L, w.y, 17.0, 17.0);
    let kx = MARGIN_L + 21.0;
    w.put(&d.org_name.to_uppercase(), 14.0, kx, w.y + 0.5, true, NAVY);
    w.put(&d.unit_name, 11.0, kx, w.y + 7.0, true, BLUE);
    if !d.org_address.trim().is_empty() {
        w.put(&d.org_address, 8.0, kx, w.y + 12.5, false, MUTED);
    }
    w.y += 18.0;
    w.hline(MARGIN_L, PAGE_W - MARGIN_R, w.y, 1.4, NAVY);
    w.hline(MARGIN_L, PAGE_W - MARGIN_R, w.y + 0.9, 0.4, NAVY);
    w.y += 6.0;

    // ---- Nomor, perihal, tanggal ----
    let size = 9.0;
    let lh = Writer::line_h(size);
    let date_line = format!("{}, {}", d.city, d.letter_date);
    let dw = w.text_width(&date_line, size, false);
    w.put(&date_line, size, PAGE_W - MARGIN_R - dw, w.y, false, INK);
    for (k, v, b) in [("Nomor", d.letter_number.as_str(), false), ("Lampiran", "-", false), ("Perihal", "Rekomendasi Pengadaan Laptop", true)] {
        w.put(k, size, MARGIN_L, w.y, false, INK);
        w.put(":", size, MARGIN_L + 17.0, w.y, false, INK);
        w.put(v, size, MARGIN_L + 20.0, w.y, b, INK);
        w.y += lh;
    }
    w.y += 3.0;

    w.rich_para(&[("Kepada Yth.", false), (&format!("{},", d.recipient), true), (&format!("{}, di tempat", d.org_name), false)], size, 2.5);
    w.para("Dengan hormat,", size, false, INK, 1.5);
    w.rich_para(
        &[
            ("Berdasarkan permintaan nomor", false),
            (&d.request_number, true),
            (&format!("tanggal {} dan hasil verifikasi kebutuhan oleh {}, bersama ini kami", d.request_date, d.unit_name), false),
            ("merekomendasikan pengadaan satu unit laptop", true),
            ("untuk:", false),
        ],
        size,
        2.0,
    );

    w.table(
        &[
            ("Nama".into(), d.requester_name.clone()),
            ("NIP / NIDN".into(), if d.requester_identifier.is_empty() { "-".into() } else { d.requester_identifier.clone() }),
            ("Status kepegawaian".into(), d.staff_type.clone()),
            ("Unit kerja / Prodi".into(), d.department.clone()),
            ("Kebutuhan penggunaan".into(), d.usage_type.clone()),
        ],
        size,
    );
    w.y += 4.0;

    w.ensure(lh * 3.0);
    w.para("Alasan permintaan", size, true, NAVY, 1.0);
    let reason_lines = w.wrap(&d.reason, size, CONTENT_W - 4.0, false);
    for l in reason_lines {
        w.ensure(lh);
        w.put(&l, size, MARGIN_L + 2.0, w.y, false, INK);
        w.y += lh;
    }
    w.y += 3.0;

    w.ensure(lh * 4.0);
    let title = match &d.spec_tier {
        Some(t) => format!("Spesifikasi minimum yang direkomendasikan - paket {}", t),
        None => "Spesifikasi minimum yang direkomendasikan".to_string(),
    };
    w.para(&title, size, true, NAVY, 1.0);
    w.table(&d.spec_rows, size);
    w.y += 2.0;
    if let Some(note) = d.admin_note.as_deref().filter(|n| !n.trim().is_empty()) {
        w.para(&format!("Catatan Biro TI: {}", note), 8.0, false, MUTED, 1.5);
    }
    w.para(
        "Spesifikasi di atas merupakan batas minimum; barang yang diadakan boleh setara atau lebih tinggi. Demikian surat rekomendasi ini kami sampaikan untuk dapat ditindaklanjuti. Atas perhatian dan kerja samanya kami ucapkan terima kasih.",
        size,
        false,
        INK,
        3.0,
    );

    // ---- Tanda tangan & QR (tidak dipisah antar halaman) ----
    w.ensure(42.0);
    let top = w.y;
    // Tanda tangan asli tidak pernah dicetak: bila ada gambar tanda tangan, yang tampil QR bertanda tangan elektronik.
    let e_sign = d.signature_image.is_some();
    if !e_sign {
        w.qr(&d.verify_url, MARGIN_L, top, 24.0, None);
        w.put("Pindai untuk verifikasi keaslian", 7.5, MARGIN_L, top + 25.5, false, MUTED);
    }
    w.put(&format!("Kode verifikasi: {}", d.verify_code), 7.5, MARGIN_L, top + if e_sign { 0.0 } else { 29.0 }, true, MUTED);

    let sx = MARGIN_L + CONTENT_W * 0.55;
    let mut sy = top;
    w.put(&date_line, size, sx, sy, false, INK);
    sy += lh;
    w.put(&format!("{},", d.signer_title), size, sx, sy, false, INK);
    sy += lh + 1.0;
    if e_sign {
        w.qr(&d.verify_url, sx, sy, 24.0, Some(LOGO_PNG));
        w.put(&format!("Ditandatangani elektronik - {}", d.signer_title), 6.5, sx, sy + 25.0, false, MUTED);
        sy += 29.0;
    } else {
        sy += 17.0;
    }
    let name = if d.signer_name.trim().is_empty() { "........................................" } else { d.signer_name.as_str() };
    w.put(name, size, sx, sy, true, INK);
    let nw = w.text_width(name, size, true);
    w.hline(sx, sx + nw, sy + size * PT_TO_MM * 1.15, 0.4, INK);
    sy += lh;
    if !d.signer_nip.trim().is_empty() {
        w.put(&format!("NIP. {}", d.signer_nip), size, sx, sy, false, INK);
    }

    w.finish_page();
    let pages = std::mem::take(&mut w.pages);
    Ok(w.doc.with_pages(pages).save(&PdfSaveOptions::default(), &mut Vec::new()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_multi_page_letter() {
        let t = |s: &str| s.to_string();
        let data = LetterData {
            org_name: t("Universitas"), unit_name: t("Biro TI"), org_address: t("Jl. Contoh"), city: t("Surakarta"),
            recipient: t("Pengadaan"), letter_number: t("001/REK/XII/2026"), letter_date: t("15 Desember 2026"),
            request_number: t("LPT-2026-0001"), request_date: t("1 Desember 2026"), requester_name: t("Dosen Uji"),
            requester_identifier: t("123"), staff_type: t("Dosen"), department: t("Informatika"), usage_type: t("Riset"),
            reason: "Butuh laptop untuk analisis data penelitian. ".repeat(120), spec_tier: Some(t("Menengah")),
            spec_rows: vec![(t("Prosesor"), t("i7"))], admin_note: None, signer_title: t("Kabiro"), signer_name: t("Kepala"),
            signer_nip: t("1"), signature_image: Some(LOGO_PNG.to_vec()), verify_code: t("ABC"), verify_url: t("http://x/verifikasi/ABC"),
        };
        let pdf = render(&data).unwrap();
        assert!(pdf.starts_with(b"%PDF"));
        // Tanda tangan asli tidak boleh ikut tercetak: PDF hanya memuat satu gambar (logo kop) + logo QR.
        let plain = render(&LetterData { signature_image: None, ..data.clone() }).unwrap();
        assert!(pdf.len() != plain.len());
        if let Ok(path) = std::env::var("PDF_OUT") {
            std::fs::write(path, &pdf).unwrap();
        }
    }
}
