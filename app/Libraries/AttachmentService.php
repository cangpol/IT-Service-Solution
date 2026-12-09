<?php

declare(strict_types=1);

namespace App\Libraries;

use App\Models\AttachmentModel;
use CodeIgniter\HTTP\Files\UploadedFile;
use CodeIgniter\I18n\Time;

/**
 * Upload aman. File disimpan di folder aplikasi (writable/uploads, di luar webroot) dengan nama acak;
 * database hanya menyimpan nama file (stored_name) dan metadata, bukan isi file.
 *
 *  - ekstensi + MIME terdeteksi server (finfo) harus cocok whitelist
 *  - gambar wajib benar-benar gambar (getimagesize) dan dibatasi dimensi
 *  - ekstensi file di disk ditentukan server, bukan dari klien
 */
class AttachmentService
{
    public const MAX_FILES     = 10;
    public const MAX_SIZE      = 5 * 1024 * 1024;
    public const MAX_TOTAL     = 30 * 1024 * 1024;
    public const MAX_DIMENSION = 12000;

    /** ekstensi klien => [mime yang diizinkan, ekstensi simpan] */
    private const ALLOWED = [
        'jpg'  => [['image/jpeg'], 'jpg'],
        'jpeg' => [['image/jpeg'], 'jpg'],
        'png'  => [['image/png'], 'png'],
        'webp' => [['image/webp'], 'webp'],
        'pdf'  => [['application/pdf'], 'pdf'],
        'txt'  => [['text/plain'], 'txt'],
        'log'  => [['text/plain'], 'txt'],
    ];

    public const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

    /**
     * @param list<UploadedFile> $files
     *
     * @return string|null pesan error, null jika sukses
     */
    public function store(array $files, int $ticketId, ?int $messageId, bool $internal = false): ?string
    {
        $files = array_values(array_filter($files, static fn ($f) => $f instanceof UploadedFile && $f->getError() !== UPLOAD_ERR_NO_FILE));
        if ($files === []) {
            return null;
        }
        if (count($files) > self::MAX_FILES) {
            return 'Maksimal ' . self::MAX_FILES . ' file per kiriman.';
        }

        $total = 0;
        $plan  = [];
        foreach ($files as $f) {
            if (! $f->isValid()) {
                return 'Salah satu file gagal diunggah (' . $this->uploadError($f) . ').';
            }
            $size   = $f->getSize();
            $total += $size;
            if ($size > self::MAX_SIZE) {
                return 'Setiap file maksimal ' . (self::MAX_SIZE / 1048576) . ' MB.';
            }
            $clientExt = strtolower($f->getClientExtension());
            $mime      = (string) $f->getMimeType();
            if (! isset(self::ALLOWED[$clientExt]) || ! in_array($mime, self::ALLOWED[$clientExt][0], true)) {
                return 'Tipe file tidak diizinkan (hanya JPG, PNG, WEBP, PDF, TXT, LOG).';
            }
            if (in_array($mime, self::IMAGE_MIMES, true)) {
                $info = @getimagesize($f->getRealPath());
                if ($info === false || $info[0] < 1 || $info[1] < 1 || $info[0] > self::MAX_DIMENSION || $info[1] > self::MAX_DIMENSION) {
                    return 'Gambar tidak valid atau dimensinya terlalu besar.';
                }
            }
            $plan[] = [$f, $mime, $size, self::ALLOWED[$clientExt][1]];
        }
        if ($total > self::MAX_TOTAL) {
            return 'Total ukuran file maksimal ' . (self::MAX_TOTAL / 1048576) . ' MB per kiriman.';
        }

        $dir = WRITEPATH . 'uploads';
        if (! is_dir($dir)) {
            mkdir($dir, 0750, true);
        }
        $model = model(AttachmentModel::class);
        foreach ($plan as [$f, $mime, $size, $ext]) {
            $stored = bin2hex(random_bytes(16)) . '.' . $ext;
            $name   = preg_replace('/[^\w.\- ]/u', '_', $f->getClientName()) ?: 'file';
            $f->move($dir, $stored);
            $model->insert([
                'ticket_id' => $ticketId, 'message_id' => $messageId,
                'original_name' => mb_substr($name, 0, 190), 'stored_name' => $stored,
                'mime' => $mime, 'size' => $size, 'is_internal' => $internal ? 1 : 0,
                'created_at' => Time::now()->toDateTimeString(),
            ]);
        }

        return null;
    }

    private function uploadError(UploadedFile $f): string
    {
        return match ($f->getError()) {
            UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'ukuran melebihi batas server',
            UPLOAD_ERR_PARTIAL => 'terunggah sebagian',
            default => 'kesalahan upload',
        };
    }
}
