<?php

declare(strict_types=1);

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

/** Menambah kategori kendala umum (Wifi lemot, akses website, dll) bila belum ada. */
class AddCommonCategories extends Migration
{
    public const ROWS = [
        ['Wifi Lemot / Tidak Stabil', 'Wi-Fi lambat, putus-putus, sinyal lemah, atau tidak bisa tersambung'],
        ['Akses Website Terkendala', 'Website atau layanan online tertentu tidak bisa dibuka atau terblokir'],
        ['Proyektor & Peralatan Kelas', 'Proyektor, layar, mikrofon, atau perangkat ruang kelas'],
    ];

    public function up(): void
    {
        foreach (self::ROWS as [$name, $desc]) {
            if ($this->db->table('categories')->where('name', $name)->countAllResults() === 0) {
                $this->db->table('categories')->insert(['name' => $name, 'description' => $desc, 'is_active' => 1]);
            }
        }
    }

    public function down(): void
    {
        foreach (self::ROWS as [$name]) {
            $this->db->table('categories')->where('name', $name)->delete();
        }
    }
}
