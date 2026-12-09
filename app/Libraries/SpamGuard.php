<?php

declare(strict_types=1);

namespace App\Libraries;

use CodeIgniter\I18n\Time;

/**
 * Penyaringan laporan palsu/spam.
 *
 *  - Penolakan langsung  : diblokir, batas harian, duplikat, terlalu cepat (bot).
 *  - Penilaian (skor)    : tanda-tanda mencurigakan; skor >= THRESHOLD ditandai
 *                          "mencurigakan" untuk ditinjau admin (tidak dikirimi email).
 */
class SpamGuard
{
    public const THRESHOLD       = 50;
    public const MIN_FILL_SECONDS = 5;
    public const MAX_PER_EMAIL_DAY = 5;
    public const MAX_PER_IP_DAY    = 10;

    private const KEYWORDS = [
        'judi', 'slot gacor', 'togel', 'casino', 'poker online', 'viagra', 'cialis', 'pinjol', 'pinjaman cepat',
        'bitcoin', 'crypto', 'investasi cepat', 'forex', 'bokep', 'porn', 'xxx', 'seo service', 'backlink',
        'click here', 'klik disini', 'klik di sini', 'whatsapp.com/', 'wa.me/', 't.me/', 'bit.ly', 'tinyurl',
    ];

    private const DISPOSABLE = [
        'mailinator.com', 'guerrillamail.com', 'tempmail.com', '10minutemail.com', 'yopmail.com', 'trashmail.com',
        'sharklasers.com', 'getnada.com', 'dispostable.com', 'maildrop.cc', 'throwawaymail.com',
    ];

    /** @return string|null alasan penolakan (aman ditampilkan ke pengguna), null jika boleh lanjut */
    public function reject(string $email, string $ip, string $title, ?int $filledSeconds, bool $trusted = false): ?string
    {
        $db = db_connect();

        $blocked = $db->table('blocklist')->groupStart()
            ->groupStart()->where('type', 'email')->where('value', strtolower($email))->groupEnd()
            ->orGroupStart()->where('type', 'ip')->where('value', $ip)->groupEnd()
            ->groupEnd()->countAllResults();
        if ($blocked > 0) {
            return 'Laporan dari akun/alamat ini tidak dapat diterima. Silakan hubungi Biro IT secara langsung.';
        }

        if ($filledSeconds === null || $filledSeconds < self::MIN_FILL_SECONDS) {
            return 'Form terkirim terlalu cepat. Mohon periksa isian Anda lalu kirim kembali.';
        }

        $since = Time::now()->subHours(24)->toDateTimeString();
        $byEmail = $db->table('tickets')->where('requester_email', strtolower($email))->where('created_at >=', $since)->countAllResults();
        if ($byEmail >= ($trusted ? 15 : self::MAX_PER_EMAIL_DAY)) {
            return 'Batas pengiriman laporan harian untuk email ini tercapai. Coba lagi besok atau hubungi Biro IT.';
        }
        $byIp = $db->table('tickets')->where('submit_ip', $ip)->where('created_at >=', $since)->countAllResults();
        if (! $trusted && $byIp >= self::MAX_PER_IP_DAY) {
            return 'Terlalu banyak laporan dari jaringan Anda hari ini. Coba lagi nanti.';
        }

        $dupe = $db->table('tickets')->where('requester_email', strtolower($email))->where('title', $title)->where('created_at >=', $since)->countAllResults();
        if ($dupe > 0) {
            return 'Laporan dengan judul yang sama sudah Anda kirim dalam 24 jam terakhir. Gunakan Lacak Tiket untuk memantaunya.';
        }

        return null;
    }

    /** @return array{score:int,flags:list<string>} */
    public function score(string $title, string $description, string $email, ?string $phone): array
    {
        $score = 0;
        $flags = [];
        $text  = mb_strtolower($title . ' ' . $description);

        foreach (self::KEYWORDS as $k) {
            if (str_contains($text, $k)) {
                $score += 60;
                $flags[] = "kata terlarang: {$k}";
                break;
            }
        }

        $links = preg_match_all('~(https?://|www\.)~i', $text);
        if ($links >= 2) {
            $score += 35;
            $flags[] = "banyak tautan ({$links})";
        } elseif ($links === 1) {
            $score += 10;
            $flags[] = 'berisi tautan';
        }

        $domain = strtolower(substr(strrchr($email, '@') ?: '', 1));
        if (in_array($domain, self::DISPOSABLE, true)) {
            $score += 40;
            $flags[] = 'email sekali-pakai';
        }

        if (mb_strtolower(trim($title)) === mb_strtolower(trim($description))) {
            $score += 25;
            $flags[] = 'judul sama dengan uraian';
        }

        if (preg_match('/(.)\1{7,}/u', $text)) {
            $score += 25;
            $flags[] = 'karakter berulang';
        }

        $letters = preg_replace('/[^a-z]/', '', $text) ?? '';
        if (strlen($letters) >= 20) {
            $vowels = preg_match_all('/[aeiou]/', $letters);
            if ($vowels / strlen($letters) < 0.18) {
                $score += 30;
                $flags[] = 'teks seperti acak';
            }
        }

        $alpha = preg_replace('/[^A-Za-z]/', '', $title . $description) ?? '';
        if (strlen($alpha) >= 25 && strtoupper($alpha) === $alpha) {
            $score += 15;
            $flags[] = 'HURUF KAPITAL SEMUA';
        }

        if (mb_strlen($description) < 25) {
            $score += 10;
            $flags[] = 'uraian sangat singkat';
        }

        if ($phone !== null && preg_match('/^(\d)\1{6,}$/', preg_replace('/\D/', '', $phone) ?? '')) {
            $score += 15;
            $flags[] = 'nomor telepon tidak wajar';
        }

        return ['score' => min($score, 100), 'flags' => $flags];
    }

    public function block(string $type, string $value, string $reason, string $actor): void
    {
        $value = $type === 'email' ? strtolower(trim($value)) : trim($value);
        if ($value === '') {
            return;
        }
        $db = db_connect();
        if ($db->table('blocklist')->where('type', $type)->where('value', $value)->countAllResults() === 0) {
            $db->table('blocklist')->insert([
                'type' => $type, 'value' => mb_substr($value, 0, 190), 'reason' => mb_substr($reason, 0, 255),
                'created_by' => mb_substr($actor, 0, 120), 'created_at' => Time::now()->toDateTimeString(),
            ]);
        }
    }
}
