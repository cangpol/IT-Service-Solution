<?php

declare(strict_types=1);

namespace Config;

use CodeIgniter\Config\BaseConfig;

/**
 * Nilai bawaan surat rekomendasi laptop. Superadmin mengubahnya lewat menu
 * Administrasi > Penandatangan Surat (disimpan di tabel `settings`, bukan di sini).
 */
class Letter extends BaseConfig
{
    public string $orgName       = 'Universitas Pignatelli Triputra';
    public string $unitName      = 'Biro Teknologi Informasi';
    public string $orgAddress    = '';
    public string $city          = 'Surakarta';
    public string $signerName    = '';
    public string $signerNip     = '';
    public string $signerTitle   = 'Kepala Biro Teknologi Informasi';
    public string $recipient     = 'Kepala Bagian Pengadaan (Procurement)';
    /** Nama file gambar tanda tangan di writable/uploads/signatures/ (kosong = belum diunggah). */
    public string $signerSignature = '';
    /** Kode surat: {seq}/{code}/{roman}/{year}. */
    public string $letterCode    = 'REK-LPT/BTI';
}
