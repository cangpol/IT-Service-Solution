<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Libraries\TicketService;
use App\Models\TicketModel;

class Track extends TicketController
{
    public function form(): string
    {
        return view('track/form');
    }

    public function lookup()
    {
        $number = strtoupper(trim((string) $this->request->getPost('ticket_number')));
        $token  = (string) $this->request->getPost('token');
        $t      = $this->ticketByNumber($number);

        // Pesan sama untuk nomor salah maupun kode salah: tidak membocorkan keberadaan tiket.
        if ($t === null || ! (new TicketService())->verifyToken($t, $token)) {
            return redirect()->back()->withInput()->with('error', 'Nomor tiket atau kode lacak tidak cocok.');
        }
        session()->regenerate();
        session()->set('tracked_ticket_id', (int) $t['id']);

        return redirect()->to('/track/view');
    }

    private function current(): ?array
    {
        $id = session()->get('tracked_ticket_id');

        return $id ? model(TicketModel::class)->find($id) : null;
    }

    public function view()
    {
        $t = $this->current();
        if ($t === null) {
            return redirect()->to('/track');
        }

        return view('track/view', $this->bundle($t, false) + ['action' => 'track']);
    }

    public function reply()
    {
        $t = $this->current();
        if ($t === null) {
            return redirect()->to('/track');
        }
        $err = $this->saveReply($t, 'requester', $t['requester_name'], null);

        return redirect()->to('/track/view')->with($err ? 'error' : 'success', $err ?? 'Balasan terkirim.');
    }

    public function feedback()
    {
        $t = $this->current();
        if ($t === null) {
            return redirect()->to('/track');
        }
        $err = $this->saveFeedback($t);

        return redirect()->to('/track/view')->with($err ? 'error' : 'success', $err ?? 'Terima kasih atas penilaian Anda.');
    }

    public function leave()
    {
        session()->remove('tracked_ticket_id');

        return redirect()->to('/track');
    }

    /** Kirim ulang kode lacak baru jika nomor tiket dan email pelapor cocok. */
    public function resend()
    {
        if (! $this->validate(['ticket_number' => 'required|max_length[24]', 'requester_email' => 'required|valid_email|max_length[190]'])) {
            return redirect()->to('/track')->with('error', 'Nomor tiket dan email wajib diisi dengan benar.');
        }
        $number = strtoupper(trim((string) $this->request->getPost('ticket_number')));
        $email  = strtolower(trim((string) $this->request->getPost('requester_email')));
        $t      = $this->ticketByNumber($number);

        if ($t !== null && $t['status'] !== 'spam' && strtolower((string) $t['requester_email']) === $email) {
            $newToken = (new TicketService())->regenerateToken($t, $t['requester_name']);
            (new \App\Libraries\Notifier())->tokenResent($t, $newToken);
        }

        // Pesan selalu sama untuk mencegah kebocoran informasi keberadaan tiket.
        return redirect()->to('/track')->with('success', 'Jika nomor tiket dan email cocok, kode lacak baru telah dikirim ke email Anda.');
    }
}
