<?php

declare(strict_types=1);

namespace App\Database\Seeds;

use App\Models\UserModel;
use CodeIgniter\CLI\CLI;
use CodeIgniter\Database\Seeder;
use CodeIgniter\Shield\Entities\User;

/**
 * Data awal. TIDAK ada akun dengan password bawaan: admin pertama memakai
 * ADMIN_EMAIL / ADMIN_PASSWORD dari .env, atau password acak yang dicetak sekali.
 */
class InitialSeeder extends Seeder
{
    public function run(): void
    {
        $db  = $this->db;
        $now = date('Y-m-d H:i:s');

        if ($db->table('categories')->countAllResults() === 0) {
            foreach ([
                ['Jaringan & Internet', 'Wi-Fi, LAN, VPN, koneksi lambat/putus'],
                ['Wifi Lemot / Tidak Stabil', 'Wi-Fi lambat, putus-putus, sinyal lemah, atau tidak bisa tersambung'],
                ['Akses Website Terkendala', 'Website atau layanan online tertentu tidak bisa dibuka atau terblokir'],
                ['Proyektor & Peralatan Kelas', 'Proyektor, layar, mikrofon, atau perangkat ruang kelas'],
                ['Perangkat Keras', 'Komputer, laptop, printer, proyektor'],
                ['Perangkat Lunak', 'Instalasi, lisensi, error aplikasi'],
                ['Akun & Email', 'Reset password, akses akun, email kampus'],
                ['Sistem Informasi', 'SIAKAD, e-learning, portal kampus'],
                ['Lainnya', 'Permintaan layanan IT lain'],
            ] as [$n, $d]) {
                $db->table('categories')->insert(['name' => $n, 'description' => $d, 'is_active' => 1]);
            }
        }

        if ($db->table('sla_policies')->countAllResults() === 0) {
            // [respons (menit), resolusi (menit)]
            foreach (['critical' => [30, 240], 'high' => [60, 480], 'medium' => [240, 1440], 'low' => [480, 4320]] as $p => [$r, $s]) {
                $db->table('sla_policies')->insert(['priority' => $p, 'response_minutes' => $r, 'resolution_minutes' => $s]);
            }
        }

        if ($db->table('kb_articles')->countAllResults() === 0) {
            foreach ([
                ['Cara menyambungkan Wi-Fi kampus', 'Jaringan & Internet', 'Langkah singkat menyambung ke jaringan Wi-Fi kampus.',
                    "1. Aktifkan Wi-Fi pada perangkat.\n2. Pilih jaringan kampus.\n3. Masuk dengan akun kampus Anda.\n4. Jika gagal, lupakan jaringan lalu sambungkan ulang."],
                ['Lupa password akun kampus', 'Akun & Email', 'Cara memulihkan akses akun kampus.',
                    "Buat tiket kategori Akun & Email dengan menyertakan NIM/NIP. Tim IT akan memverifikasi identitas Anda sebelum mengatur ulang password."],
                ['Printer tidak mau mencetak', 'Perangkat Keras', 'Pemeriksaan dasar sebelum membuat tiket.',
                    "1. Pastikan printer menyala dan kabel/jaringan terhubung.\n2. Hapus antrean cetak.\n3. Restart printer dan komputer.\n4. Jika masih gagal, buat tiket."],
            ] as [$t, $c, $e, $b]) {
                $db->table('kb_articles')->insert(['title' => $t, 'category' => $c, 'excerpt' => $e, 'body' => $b, 'is_published' => 1, 'views' => 0, 'created_at' => $now, 'updated_at' => $now]);
            }
        }

        $users = model(UserModel::class);
        if ($db->table('auth_groups_users')->whereIn('group', ['admin', 'superadmin'])->countAllResults() === 0) {
            $email = env('ADMIN_EMAIL', 'admin@upitra.ac.id');
            $pass  = env('ADMIN_PASSWORD');
            $shown = false;
            if (! $pass) {
                $pass  = bin2hex(random_bytes(9)) . 'A#';
                $shown = true;
            }
            $user = new User(['username' => 'admin', 'email' => $email, 'password' => $pass, 'full_name' => 'Superadmin']);
            $users->save($user);
            $user = $users->findById($users->getInsertID());
            $user->activate();
            $user->addGroup('superadmin');
            if ($shown) {
                $user->forcePasswordReset();
                CLI::write("Admin awal dibuat: {$email}  |  password sementara: {$pass}", 'yellow');
                CLI::write('Password hanya ditampilkan sekali dan wajib diganti saat login pertama.', 'yellow');
            }
        }
    }
}
