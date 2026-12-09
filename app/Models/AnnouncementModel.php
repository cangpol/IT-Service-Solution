<?php

declare(strict_types=1);

namespace App\Models;

use CodeIgniter\Model;

class AnnouncementModel extends Model
{
    protected $table         = 'service_announcements';
    protected $primaryKey    = 'id';
    protected $returnType    = 'array';
    protected $useTimestamps = true;
    protected $allowedFields = ['title', 'message', 'severity', 'is_active', 'created_by'];

    /** Daftar pengumuman layanan aktif untuk ditampilkan di beranda & form lapor. */
    public function activeList(): array
    {
        return $this->where('is_active', 1)->orderBy('id', 'DESC')->findAll(5);
    }
}
