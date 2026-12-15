//! PDF surat rekomendasi pengadaan laptop: kop surat, data pemohon, alasan, spesifikasi,
//! watermark "DISETUJUI", gambar tanda tangan Kepala Biro IT, dan QR verifikasi keaslian.

use printpdf::{
    image_crate, Color, Image, ImageTransform, IndirectFontRef, Line, Mm, PdfDocument,
    PdfDocumentReference, PdfLayerReference, Point, Pt, Rect, Rgb, TextMatrix,
};
use printpdf::path::PaintMode;
use qrcode::{Color as QrColor, QrCode};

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
    doc: PdfDocumentReference,
    layer: PdfLayerReference,
    regular: IndirectFontRef,
    bold: IndirectFontRef,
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

    fn put(&self, text: &str, size: f32, x: f32, y_top: f32, bold: bool, c: Rgb3) {
        self.layer.set_fill_color(color(c));
        let font = if bold { &self.bold } else { &self.regular };
        // y_top = batas atas baris; baseline kira-kira 0.8 x ukuran huruf di bawahnya.
        self.layer.use_text(text, size, Mm(x), Mm(PAGE_H - y_top - size * PT_TO_MM * 0.95), font);
    }

    fn rect(&self, x: f32, y_top: f32, w: f32, h: f32, fill: Option<Rgb3>, stroke: Option<Rgb3>) {
        let r = Rect::new(Mm(x), Mm(PAGE_H - y_top - h), Mm(x + w), Mm(PAGE_H - y_top));
        match (fill, stroke) {
            (Some(f), Some(s)) => {
                self.layer.set_fill_color(color(f));
                self.layer.set_outline_color(color(s));
                self.layer.set_outline_thickness(0.6);
                self.layer.add_rect(r.with_mode(PaintMode::FillStroke));
            }
            (Some(f), None) => {
                self.layer.set_fill_color(color(f));
                self.layer.add_rect(r.with_mode(PaintMode::Fill));
            }
            (None, Some(s)) => {
                self.layer.set_outline_color(color(s));
                self.layer.set_outline_thickness(0.6);
                self.layer.add_rect(r.with_mode(PaintMode::Stroke));
            }
            (None, None) => {}
        }
    }

    fn hline(&self, x1: f32, x2: f32, y: f32, thickness: f32, c: Rgb3) {
        self.layer.set_outline_color(color(c));
        self.layer.set_outline_thickness(thickness);
        self.layer.add_line(Line {
            points: vec![
                (Point::new(Mm(x1), Mm(PAGE_H - y)), false),
                (Point::new(Mm(x2), Mm(PAGE_H - y)), false),
            ],
            is_closed: false,
        });
    }

    fn image(&self, bytes: &[u8], x: f32, y_top: f32, max_w: f32, max_h: f32) {
        let Ok(img) = image_crate::load_from_memory(bytes) else { return };
        // Ratakan transparansi ke latar putih (alpha PNG tidak selalu dirender benar oleh penampil PDF).
        let img = if img.color().has_alpha() {
            let rgba = img.to_rgba8();
            let mut rgb = image_crate::RgbImage::new(rgba.width(), rgba.height());
            for (x, y, p) in rgba.enumerate_pixels() {
                let a = p[3] as f32 / 255.0;
                let blend = |c: u8| (c as f32 * a + 255.0 * (1.0 - a)).round() as u8;
                rgb.put_pixel(x, y, image_crate::Rgb([blend(p[0]), blend(p[1]), blend(p[2])]));
            }
            image_crate::DynamicImage::ImageRgb8(rgb)
        } else {
            image_crate::DynamicImage::ImageRgb8(img.to_rgb8())
        };
        let (pw, ph) = (img.width() as f32, img.height() as f32);
        if pw < 1.0 || ph < 1.0 {
            return;
        }
        let scale = (max_w / pw).min(max_h / ph); // mm per piksel
        let h = ph * scale;
        let dpi = 25.4 / scale;
        Image::from_dynamic_image(&img).add_to_layer(
            self.layer.clone(),
            ImageTransform {
                translate_x: Some(Mm(x)),
                translate_y: Some(Mm(PAGE_H - y_top - h)),
                dpi: Some(dpi),
                ..Default::default()
            },
        );
    }

    fn qr(&self, data: &str, x: f32, y_top: f32, size: f32) {
        let Ok(code) = QrCode::new(data.as_bytes()) else { return };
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
    }

    /// Watermark diagonal dan catatan kaki; digambar pertama agar berada di bawah isi surat.
    fn decorate_page(&self) {
        let big = 70.0;
        let w = self.text_width("DISETUJUI", big, true);
        // Rotasi 35 derajat mengelilingi titik awal teks; posisikan agar berada di tengah halaman.
        let angle: f32 = 35.0;
        let (cx, cy) = (PAGE_W / 2.0, PAGE_H / 2.0);
        let rad = angle.to_radians();
        let sx = cx - (w / 2.0) * rad.cos();
        let sy = cy - (w / 2.0) * rad.sin();
        self.layer.set_fill_color(color(WATERMARK));
        self.layer.begin_text_section();
        self.layer.set_font(&self.bold, big);
        self.layer.set_text_matrix(TextMatrix::TranslateRotate(Pt::from(Mm(sx)), Pt::from(Mm(sy)), angle));
        self.layer.write_text("DISETUJUI", &self.bold);
        self.layer.end_text_section();

        let small = 14.0;
        let w2 = self.text_width(&self.watermark, small, true);
        let sx2 = cx - (w2 / 2.0) * rad.cos() + 12.0 * rad.sin();
        let sy2 = cy - (w2 / 2.0) * rad.sin() - 12.0 * rad.cos();
        self.layer.begin_text_section();
        self.layer.set_font(&self.bold, small);
        self.layer.set_text_matrix(TextMatrix::TranslateRotate(Pt::from(Mm(sx2)), Pt::from(Mm(sy2)), angle));
        self.layer.write_text(self.watermark.clone(), &self.bold);
        self.layer.end_text_section();

        // Catatan kaki
        self.hline(MARGIN_L, PAGE_W - MARGIN_R, PAGE_H - 17.0, 0.4, LINE);
        let mut fy = PAGE_H - 15.5;
        for l in self.wrap(&self.footer, 7.0, CONTENT_W, false) {
            self.put(&l, 7.0, MARGIN_L, fy, false, MUTED);
            fy += Self::line_h(7.0);
        }
    }

    fn new_page(&mut self) {
        let (page, layer) = self.doc.add_page(Mm(PAGE_W), Mm(PAGE_H), "Isi");
        self.layer = self.doc.get_page(page).get_layer(layer);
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
    let (doc, page, layer) = PdfDocument::new(format!("Surat Rekomendasi {}", d.letter_number), Mm(PAGE_W), Mm(PAGE_H), "Isi");
    let regular = doc.add_external_font(FONT_REGULAR).map_err(|e| e.to_string())?;
    let bold = doc.add_external_font(FONT_BOLD).map_err(|e| e.to_string())?;
    let layer = doc.get_page(page).get_layer(layer);

    let mut w = Writer {
        doc,
        layer,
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
    w.qr(&d.verify_url, MARGIN_L, top, 24.0);
    w.put("Pindai untuk verifikasi keaslian", 7.5, MARGIN_L, top + 25.5, false, MUTED);
    w.put(&format!("Kode: {}", d.verify_code), 7.5, MARGIN_L, top + 29.0, true, MUTED);

    let sx = MARGIN_L + CONTENT_W * 0.55;
    let mut sy = top;
    w.put(&date_line, size, sx, sy, false, INK);
    sy += lh;
    w.put(&format!("{},", d.signer_title), size, sx, sy, false, INK);
    sy += lh + 1.0;
    if let Some(sig) = &d.signature_image {
        w.image(sig, sx, sy, 42.0, 16.0);
    }
    sy += 17.0;
    let name = if d.signer_name.trim().is_empty() { "........................................" } else { d.signer_name.as_str() };
    w.put(name, size, sx, sy, true, INK);
    let nw = w.text_width(name, size, true);
    w.hline(sx, sx + nw, sy + size * PT_TO_MM * 1.15, 0.4, INK);
    sy += lh;
    if !d.signer_nip.trim().is_empty() {
        w.put(&format!("NIP. {}", d.signer_nip), size, sx, sy, false, INK);
    }

    w.doc.save_to_bytes().map_err(|e| e.to_string())
}
