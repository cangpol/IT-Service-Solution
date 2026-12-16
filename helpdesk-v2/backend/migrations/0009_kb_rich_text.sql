-- Isi artikel blog: teks polos (artikel lama) atau HTML dari editor rich text (disanitasi saat disimpan).
ALTER TABLE kb_articles ADD COLUMN IF NOT EXISTS body_format VARCHAR(4) NOT NULL DEFAULT 'text'
    CHECK (body_format IN ('text', 'html'));
