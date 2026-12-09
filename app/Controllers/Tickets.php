<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Libraries\Notifier;
use App\Libraries\TicketService;
use App\Models\UserModel;
use CodeIgniter\Exceptions\PageNotFoundException;

/** Detail tiket untuk pengguna login: staf (semua tiket) atau pelapor (tiket miliknya saja). */
class Tickets extends TicketController
{
    private function authorizeTicket(string $number): array
    {
        $t = $this->ticketByNumber($number);
        if ($t === null) {
            throw PageNotFoundException::forPageNotFound();
        }
        $owner = (int) $t['requester_user_id'] === (int) auth()->id();
        if (! is_staff() && ! $owner) {
            throw PageNotFoundException::forPageNotFound(); // 404, bukan 403: tidak membocorkan keberadaan tiket
        }

        return $t;
    }

    public function show(string $number): string
    {
        $t = $this->authorizeTicket($number);

        return view('tickets/show', $this->bundle($t, is_staff()) + [
            'staffList'   => is_staff() ? model(UserModel::class)->staffList() : [],
            'transitions' => TicketService::TRANSITIONS[$t['status']] ?? [],
        ]);
    }

    public function reply(string $number)
    {
        $t     = $this->authorizeTicket($number);
        $staff = is_staff();
        $name  = display_name(auth()->user());

        $err = $this->saveReply(
            $t,
            $staff ? 'staff' : 'requester',
            $name,
            (int) auth()->id(),
            $staff && (bool) $this->request->getPost('internal'),
        );

        return redirect()->to('/tickets/' . $t['ticket_number'])->with($err ? 'error' : 'success', $err ?? 'Pesan terkirim.');
    }

    public function feedback(string $number)
    {
        $t = $this->authorizeTicket($number);
        if ((int) $t['requester_user_id'] !== (int) auth()->id()) {
            throw PageNotFoundException::forPageNotFound();
        }
        $err = $this->saveFeedback($t);

        return redirect()->to('/tickets/' . $t['ticket_number'])->with($err ? 'error' : 'success', $err ?? 'Terima kasih atas penilaian Anda.');
    }

    /** Tinjau laporan mencurigakan: 'clear' = sah, 'spam' = tandai spam (opsional blokir pelapor). */
    public function spamReview(string $number)
    {
        $t     = $this->ticketByNumber($number) ?? throw PageNotFoundException::forPageNotFound();
        $act   = (string) $this->request->getPost('action');
        $actor = display_name(auth()->user());
        $back  = redirect()->to('/tickets/' . $t['ticket_number']);
        $svc   = new TicketService();

        if ($act === 'clear') {
            model(\App\Models\TicketModel::class)->update($t['id'], ['spam_reviewed' => 1]);
            $svc->log((int) $t['id'], $actor, 'spam_review', 'Ditinjau: laporan sah (bukan spam)');

            return $back->with('success', 'Laporan ditandai sah.');
        }
        if ($act === 'spam') {
            $reason = trim((string) $this->request->getPost('reason')) ?: 'Laporan palsu/spam (hasil tinjauan)';
            try {
                if ($t['status'] !== 'spam') {
                    // Dari status apa pun yang belum selesai: paksa lewat jalur spam yang sah.
                    if (! in_array('spam', TicketService::TRANSITIONS[$t['status']] ?? [], true)) {
                        throw new \DomainException('Tiket yang sudah selesai/ditutup tidak dapat ditandai spam.');
                    }
                    $svc->changeStatus($t, 'spam', $actor, $reason);
                }
            } catch (\DomainException $e) {
                return $back->with('error', $e->getMessage());
            }
            if ($this->request->getPost('block') && auth()->user()->can('users.manage')) {
                $guard = new \App\Libraries\SpamGuard();
                $guard->block('email', $t['requester_email'], $reason . ' (' . $t['ticket_number'] . ')', $actor);
                if ($t['submit_ip']) {
                    $guard->block('ip', $t['submit_ip'], $reason . ' (' . $t['ticket_number'] . ')', $actor);
                }
                $svc->log((int) $t['id'], $actor, 'block', 'Email & IP pelapor diblokir');
            }

            return $back->with('success', 'Laporan ditandai spam.');
        }

        return $back->with('error', 'Aksi tidak dikenal.');
    }

    /** Hanya staf (dijaga filter permission:tickets.manage pada rute). */
    public function update(string $number)
    {
        $t     = $this->ticketByNumber($number) ?? throw PageNotFoundException::forPageNotFound();
        $svc   = new TicketService();
        $actor = display_name(auth()->user());
        $back  = redirect()->to('/tickets/' . $t['ticket_number']);

        try {
            $priority = (string) $this->request->getPost('priority');
            if ($priority !== '' && $priority !== $t['priority']) {
                $svc->changePriority($t, $priority, $actor);
                $t = $this->ticketByNumber($number);
            }

            $assignee = $this->request->getPost('assigned_to');
            if ($assignee !== null) {
                $uid  = $assignee === '' ? null : (int) $assignee;
                $name = '';
                if ($uid !== null) {
                    $u = model(UserModel::class)->findById($uid);
                    if ($u === null || ! $u->can('tickets.manage')) {
                        throw new \DomainException('Penerima tugas harus teknisi atau admin.');
                    }
                    $name = display_name($u);
                }
                $prevAssigned = $t['assigned_to'] !== null ? (int) $t['assigned_to'] : null;
                $svc->assign($t, $uid, $name, $actor);
                if ($uid !== null && $uid !== $prevAssigned && isset($u)) {
                    (new Notifier())->staffAssigned($t, (string) ($u->email ?? ''), $name);
                }
                $t = $this->ticketByNumber($number);
            }

            $status = (string) $this->request->getPost('status');
            if ($status !== '' && $status !== $t['status']) {
                $svc->changeStatus($t, $status, $actor, (string) $this->request->getPost('note'));
                (new Notifier())->statusChanged($t, status_label($status));
            }
        } catch (\DomainException $e) {
            return $back->with('error', $e->getMessage());
        }

        return $back->with('success', 'Tiket diperbarui.');
    }
}
