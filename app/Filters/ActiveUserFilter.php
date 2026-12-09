<?php

declare(strict_types=1);

namespace App\Filters;

use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

/**
 * Akun yang dinonaktifkan/diblokir admin langsung dikeluarkan pada request berikutnya,
 * sehingga sesi yang sudah terlanjur login tidak tetap berlaku.
 */
class ActiveUserFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        if (! auth()->loggedIn()) {
            return null;
        }
        $user = auth()->user();
        if ($user === null || $user->isBanned()) {
            auth()->logout();

            return redirect()->to('/login')->with('error', 'Akun Anda dinonaktifkan. Hubungi administrator.');
        }

        return null;
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null) {}
}
