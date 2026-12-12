<?php

declare(strict_types=1);

namespace Config;

use CodeIgniter\Shield\Config\AuthGroups as ShieldAuthGroups;

class AuthGroups extends ShieldAuthGroups
{
    /** Akun baru (pendaftaran mandiri) selalu menjadi 'user' (pelapor). */
    public string $defaultGroup = 'user';

    public array $groups = [
        'superadmin' => [
            'title'       => 'Superadmin',
            'description' => 'Kendali penuh: semua hak Admin, mengelola akun Admin/Superadmin, dan identitas serta tanda tangan Kepala Biro IT.',
        ],
        'admin' => [
            'title'       => 'Admin',
            'description' => 'Mengelola pengguna, kategori, SLA, KB, laporan, dan memverifikasi permintaan laptop.',
        ],
        'technician' => [
            'title'       => 'Teknisi',
            'description' => 'Menangani tiket, membalas, dan menambah catatan internal.',
        ],
        // Kunci grup "lecturer" dipertahankan agar akun dosen yang sudah ada tetap berlaku.
        'lecturer' => [
            'title'       => 'Dosen/Tendik',
            'description' => 'Dosen dan tenaga kependidikan: lapor kendala IT dan ajukan permintaan laptop.',
        ],
        // Kunci grup "user" dipertahankan (grup bawaan Shield).
        'user' => [
            'title'       => 'Mahasiswa',
            'description' => 'Mahasiswa yang membuat dan memantau tiket miliknya.',
        ],
    ];

    public array $permissions = [
        'tickets.manage'   => 'Mengelola semua tiket (status, penugasan, catatan internal)',
        'reports.view'     => 'Melihat laporan dan analitik',
        'users.manage'     => 'Mengelola pengguna',
        'catalog.manage'   => 'Mengelola kategori, SLA, dan artikel KB',
        'laptop.request'   => 'Mengajukan permintaan laptop',
        'laptop.review'    => 'Memverifikasi spesifikasi dan menyetujui/menolak permintaan laptop',
        'roles.elevated'   => 'Mengelola akun Admin dan Superadmin',
        'signature.manage' => 'Mengatur identitas dan tanda tangan Kepala Biro IT',
    ];

    public array $matrix = [
        'superadmin' => [
            'tickets.manage',
            'reports.view',
            'users.manage',
            'catalog.manage',
            'laptop.review',
            'roles.elevated',
            'signature.manage',
        ],
        'admin' => [
            'tickets.manage',
            'reports.view',
            'users.manage',
            'catalog.manage',
            'laptop.review',
        ],
        'technician' => [
            'tickets.manage',
            'reports.view',
        ],
        'lecturer' => [
            'laptop.request',
        ],
        'user' => [],
    ];
}
