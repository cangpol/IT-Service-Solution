<?php

declare(strict_types=1);

namespace App\Controllers\Auth;

use CodeIgniter\HTTP\RedirectResponse;
use CodeIgniter\I18n\Time;
use CodeIgniter\Shield\Controllers\LoginController as ShieldLogin;

/**
 * Login dengan perlindungan brute-force:
 *  - kunci sementara per email (5 gagal / 15 menit) dan per IP (20 gagal / 15 menit)
 *  - pesan kegagalan selalu sama (tidak membocorkan apakah email terdaftar)
 *  - jeda kecil pada setiap kegagalan untuk memperlambat tebak-tebakan
 */
class LoginController extends ShieldLogin
{
    private const WINDOW_MINUTES = 15;
    private const MAX_PER_EMAIL  = 5;
    private const MAX_PER_IP     = 20;
    private const GENERIC        = 'Email atau password salah.';

    public function loginAction(): RedirectResponse
    {
        $email = strtolower(trim((string) $this->request->getPost('email')));
        $ip    = $this->request->getIPAddress();

        if ($this->isLocked($email, $ip)) {
            usleep(300000);
            log_message('warning', 'Login terkunci untuk {email} dari {ip}', ['email' => $email, 'ip' => $ip]);

            return $this->back('Terlalu banyak percobaan gagal. Coba lagi dalam ' . self::WINDOW_MINUTES . ' menit.');
        }

        $response = parent::loginAction();

        if (auth()->loggedIn()) {
            $user = auth()->user();
            if ($user->isBanned()) {
                auth()->logout();

                return $this->back(self::GENERIC);
            }
        } else {
            usleep(random_int(250000, 600000));
            // Semua alasan gagal (email tak terdaftar / password salah / akun nonaktif) disamarkan.
            if (session()->getFlashdata('error') !== null || $response->getHeaderLine('Location') !== '') {
                session()->setFlashdata('error', self::GENERIC);
                session()->setFlashdata('errors', null);
            }
            if ($this->request->getPost('from') === 'dosen') {
                return redirect()->to('/dosen/login')->withInput()->with('error', self::GENERIC);
            }
        }

        return $response;
    }

    private function back(string $msg): RedirectResponse
    {
        $to = $this->request->getPost('from') === 'dosen' ? '/dosen/login' : '/login';

        return redirect()->to($to)->withInput()->with('error', $msg);
    }

    private function isLocked(string $email, string $ip): bool
    {
        $since = Time::now()->subMinutes(self::WINDOW_MINUTES)->toDateTimeString();
        $db    = db_connect();

        $byEmail = $email === '' ? 0 : $db->table('auth_logins')->where('identifier', $email)->where('success', 0)->where('date >=', $since)->countAllResults();
        $byIp    = $db->table('auth_logins')->where('ip_address', $ip)->where('success', 0)->where('date >=', $since)->countAllResults();

        return $byEmail >= self::MAX_PER_EMAIL || $byIp >= self::MAX_PER_IP;
    }
}
