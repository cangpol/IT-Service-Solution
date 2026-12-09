<?php

declare(strict_types=1);

namespace App\Filters;

use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

/** Pembatasan laju per IP + rute. Pakai: 'throttle:5,60' = 5 request / 60 detik. */
class ThrottleFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        // Hanya untuk pengujian fungsional lokal; diabaikan total di production.
        if (ENVIRONMENT !== 'production' && getenv('THROTTLE_DISABLED') === '1') {
            return null;
        }

        $capacity = (int) ($arguments[0] ?? 10);
        $seconds  = (int) ($arguments[1] ?? 60);
        $key      = 'thr_' . md5($request->getIPAddress() . '|' . $request->getMethod() . '|' . $request->getUri()->getPath());

        if (! service('throttler')->check($key, $capacity, $seconds)) {
            return service('response')->setStatusCode(429)->setBody('Terlalu banyak permintaan. Coba lagi sebentar lagi.');
        }
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null) {}
}
