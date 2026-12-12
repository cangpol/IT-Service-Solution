<?php

declare(strict_types=1);

namespace App\Libraries;

use CodeIgniter\I18n\Time;

/**
 * Aturan bisnis permintaan laptop:
 *   submitted (Diajukan) -> verified (Spesifikasi diverifikasi) -> approved (Disetujui) | rejected (Ditolak)
 *   Pemohon dapat membatalkan selama belum diputuskan.
 */
class LaptopRequestService
{
    public const STATUSES = [
        'submitted' => 'Diajukan',
        'verified'  => 'Spesifikasi diverifikasi',
        'approved'  => 'Disetujui',
        'rejected'  => 'Ditolak',
        'cancelled' => 'Dibatalkan',
    ];

    public const STAFF_TYPES = ['dosen' => 'Dosen', 'tendik' => 'Tenaga Kependidikan'];

    public const USAGE_TYPES = [
        'administrasi' => 'Administrasi & perkantoran',
        'pengajaran'   => 'Pengajaran & presentasi',
        'riset'        => 'Penelitian & analisis data',
        'multimedia'   => 'Desain grafis / multimedia',
        'pemrograman'  => 'Pemrograman / pengembangan sistem',
        'lainnya'      => 'Lainnya',
    ];

    /** Paket spesifikasi acuan; Admin bisa menyesuaikan setiap kolom. */
    public const SPEC_TIERS = [
        'standar' => [
            'label'   => 'Standar (administrasi & pengajaran)',
            'cpu'     => 'Intel Core i5 / AMD Ryzen 5 generasi terbaru',
            'ram'     => '8 GB DDR4/DDR5',
            'storage' => 'SSD NVMe 512 GB',
            'display' => '14 inci Full HD (1920x1080)',
            'gpu'     => 'Grafis terintegrasi',
            'os'      => 'Windows 11 Pro (lisensi resmi)',
            'other'   => "Wi-Fi 6, webcam HD, port HDMI & USB-C\nGaransi resmi minimal 2 tahun",
        ],
        'menengah' => [
            'label'   => 'Menengah (riset & multitasking)',
            'cpu'     => 'Intel Core i7 / AMD Ryzen 7 generasi terbaru',
            'ram'     => '16 GB DDR5',
            'storage' => 'SSD NVMe 512 GB - 1 TB',
            'display' => '14-15,6 inci Full HD IPS',
            'gpu'     => 'Grafis terintegrasi (Iris Xe / Radeon)',
            'os'      => 'Windows 11 Pro (lisensi resmi)',
            'other'   => "Wi-Fi 6, webcam HD, port HDMI & USB-C\nGaransi resmi minimal 2 tahun",
        ],
        'tinggi' => [
            'label'   => 'Tinggi (multimedia & pemrograman)',
            'cpu'     => 'Intel Core i7/i9 / AMD Ryzen 7/9 seri H',
            'ram'     => '32 GB DDR5',
            'storage' => 'SSD NVMe 1 TB',
            'display' => '15,6-16 inci QHD, 100% sRGB',
            'gpu'     => 'GPU diskrit NVIDIA RTX 4060 8 GB atau setara',
            'os'      => 'Windows 11 Pro (lisensi resmi)',
            'other'   => "Wi-Fi 6E, webcam HD, port HDMI & USB-C/Thunderbolt\nGaransi resmi minimal 2 tahun",
        ],
        'kustom' => [
            'label'   => 'Kustom (isi manual)',
            'cpu'     => '', 'ram' => '', 'storage' => '', 'display' => '', 'gpu' => '', 'os' => '', 'other' => '',
        ],
    ];

    /** Kolom spesifikasi wajib sebelum permintaan dapat disetujui. */
    public const REQUIRED_SPEC = ['spec_cpu', 'spec_ram', 'spec_storage', 'spec_display', 'spec_os'];

    public static function statusLabel(string $s): string
    {
        return self::STATUSES[$s] ?? $s;
    }

    /** Admin masih boleh mengubah spesifikasi / memutuskan. */
    public function isOpen(array $r): bool
    {
        return in_array($r['status'], ['submitted', 'verified'], true);
    }

    public function canCancel(array $r): bool
    {
        return $this->isOpen($r);
    }

    public function hasCompleteSpec(array $r): bool
    {
        foreach (self::REQUIRED_SPEC as $k) {
            if (trim((string) ($r[$k] ?? '')) === '') {
                return false;
            }
        }

        return true;
    }

    /** Surat hanya dapat diunduh untuk permintaan yang disetujui dan sudah bernomor. */
    public function canExportLetter(array $r): bool
    {
        return $r['status'] === 'approved' && ! empty($r['letter_number']) && ! empty($r['verify_code']);
    }

    public static function romanMonth(int $month): string
    {
        return ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][$month - 1];
    }

    /** Contoh: 007/REK-LPT/BTI/XII/2026 */
    public function letterNumber(int $seq, Time $date, string $code): string
    {
        return sprintf('%03d/%s/%s/%d', $seq, $code, self::romanMonth((int) $date->getMonth()), (int) $date->getYear());
    }

    /** Kode verifikasi acak yang dicetak di surat (QR) dan dicek di /verifikasi/{kode}. */
    public function newVerifyCode(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $code     = '';
        for ($i = 0; $i < 20; $i++) {
            $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }

        return $code;
    }

    /** Nomor permintaan berurutan per tahun: LPT-2026-0001. */
    public function nextRequestNumber(): string
    {
        $year   = (int) date('Y');
        $prefix = "LPT-{$year}-";
        $last   = db_connect()->table('laptop_requests')->select('request_number')
            ->like('request_number', $prefix, 'after')->orderBy('id', 'DESC')->get(1)->getRowArray();
        $n = $last ? ((int) substr($last['request_number'], strlen($prefix))) + 1 : 1;

        return $prefix . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
    }

    /**
     * Setujui permintaan: beri nomor surat & kode verifikasi, dan simpan salinan identitas
     * penandatangan saat ini agar surat lama tidak berubah bila Kepala Biro IT berganti.
     *
     * @return array<string, mixed> kolom yang harus disimpan
     */
    public function approvalFields(Time $now): array
    {
        $letter = config('Letter');
        $year   = (int) $now->getYear();
        $max    = db_connect()->table('laptop_requests')->selectMax('letter_seq', 'm')->where('letter_year', $year)->get()->getRowArray();
        $seq    = ((int) ($max['m'] ?? 0)) + 1;

        return [
            'status'           => 'approved',
            'decided_at'       => $now->toDateTimeString(),
            'letter_year'      => $year,
            'letter_seq'       => $seq,
            'letter_number'    => $this->letterNumber($seq, $now, (string) setting('Letter.letterCode') ?: $letter->letterCode),
            'verify_code'      => $this->newVerifyCode(),
            'signer_name'      => (string) setting('Letter.signerName'),
            'signer_nip'       => (string) setting('Letter.signerNip'),
            'signer_title'     => (string) setting('Letter.signerTitle'),
            'signer_signature' => (string) setting('Letter.signerSignature'),
        ];
    }

    /** Penandatangan siap bila nama dan gambar tanda tangan sudah diatur Superadmin. */
    public function signerReady(): bool
    {
        $file = (string) setting('Letter.signerSignature');

        return trim((string) setting('Letter.signerName')) !== '' && $file !== '' && is_file(self::signaturePath($file));
    }

    public static function signaturePath(string $file): string
    {
        return WRITEPATH . 'uploads/signatures/' . basename($file);
    }
}
