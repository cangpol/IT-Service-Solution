<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\AttachmentModel;
use App\Models\TicketModel;
use CodeIgniter\Exceptions\PageNotFoundException;

class Files extends BaseController
{
    public function download(int $id)
    {
        $a = model(AttachmentModel::class)->find($id);
        $t = $a ? model(TicketModel::class)->find($a['ticket_id']) : null;
        if ($a === null || $t === null) {
            throw PageNotFoundException::forPageNotFound();
        }

        $staff = is_staff();
        $owner = auth()->loggedIn() && (int) $t['requester_user_id'] === (int) auth()->id();
        $track = (int) session()->get('tracked_ticket_id') === (int) $t['id'];
        if (! $staff && ! (($owner || $track) && ! $a['is_internal'])) {
            throw PageNotFoundException::forPageNotFound();
        }

        $path = WRITEPATH . 'uploads/' . basename($a['stored_name']);
        if (! is_file($path)) {
            throw PageNotFoundException::forPageNotFound();
        }

        $safeHeaders = fn ($r) => $r->setHeader('X-Content-Type-Options', 'nosniff')
            ->setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
            ->setHeader('Cache-Control', 'private, no-store');

        // Pratinjau gambar langsung di halaman (hanya tipe gambar yang sudah divalidasi saat upload).
        if ($this->request->getGet('inline') === '1' && in_array($a['mime'], \App\Libraries\AttachmentService::IMAGE_MIMES, true)) {
            return $safeHeaders($this->response->setContentType($a['mime'])->setBody((string) file_get_contents($path)));
        }

        return $safeHeaders($this->response->download($path, null)->setFileName($a['original_name']));
    }
}
