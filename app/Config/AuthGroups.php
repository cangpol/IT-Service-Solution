<?php

declare(strict_types=1);

namespace Config;

use CodeIgniter\Shield\Config\AuthGroups as ShieldAuthGroups;

class AuthGroups extends ShieldAuthGroups
{
    /** Akun baru (pendaftaran mandiri) selalu menjadi 'user' (pelapor). */
    public string $defaultGroup = 'user';

    public array $groups = [
        'admin' => [
            'title'       => 'Administrator',
            'description' => 'Mengelola pengguna, kategori, SLA, KB, dan laporan.',
        ],
        'technician' => [
            'title'       => 'Teknisi',
            'description' => 'Menangani tiket, membalas, dan menambah catatan internal.',
        ],
        'lecturer' => [
            'title'       => 'Dosen',
            'description' => 'Dosen yang melaporkan kendala IT lewat portal dosen.',
        ],
        'user' => [
            'title'       => 'Pelapor',
            'description' => 'Mahasiswa, dosen, atau staf yang membuat tiket.',
        ],
    ];

    public array $permissions = [
        'tickets.manage'   => 'Mengelola semua tiket (status, penugasan, catatan internal)',
        'reports.view'     => 'Melihat laporan dan analitik',
        'users.manage'     => 'Mengelola pengguna',
        'catalog.manage'   => 'Mengelola kategori, SLA, dan artikel KB',
    ];

    public array $matrix = [
        'admin' => [
            'tickets.manage',
            'reports.view',
            'users.manage',
            'catalog.manage',
        ],
        'technician' => [
            'tickets.manage',
            'reports.view',
        ],
        'lecturer' => [],
        'user' => [],
    ];
}
