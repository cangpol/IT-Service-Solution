<?php

declare(strict_types=1);

namespace App\Libraries;

/**
 * Notifikasi email untuk pelapor dan teknisi/staf IT.
 * Kegagalan kirim tidak boleh menggagalkan proses tiket: cukup dicatat di log.
 */
class Notifier
{
    public function ticketCreated(array $ticket, string $token): void
    {
        $url = site_url('track');
        $this->send(
            $ticket['requester_email'],
            "[{$ticket['ticket_number']}] Tiket Anda telah diterima",
            "Halo {$ticket['requester_name']},\n\nTiket Anda \"{$ticket['title']}\" telah kami terima.\n\n"
            . "Nomor tiket : {$ticket['ticket_number']}\nKode lacak  : {$token}\nStatus      : Sedang diproses\n\n"
            . "Simpan kode lacak ini. Gunakan bersama nomor tiket di {$url} untuk memantau dan membalas tiket.\n\nIT Helpdesk UPITRA",
        );
    }

    public function tokenResent(array $ticket, string $token): void
    {
        $url = site_url('track');
        $this->send(
            $ticket['requester_email'],
            "[{$ticket['ticket_number']}] Kode lacak baru tiket Anda",
            "Halo {$ticket['requester_name']},\n\nAnda meminta pengiriman ulang kode lacak untuk tiket \"{$ticket['title']}\".\n\n"
            . "Nomor tiket     : {$ticket['ticket_number']}\nKode lacak baru : {$token}\n\n"
            . "Kode lacak sebelumnya tidak lagi berlaku. Gunakan kode baru ini di {$url}.\n\nIT Helpdesk UPITRA",
        );
    }

    public function staffReplied(array $ticket): void
    {
        $this->send(
            $ticket['requester_email'],
            "[{$ticket['ticket_number']}] Ada balasan baru dari tim IT",
            "Halo {$ticket['requester_name']},\n\nTim IT membalas tiket Anda. Buka " . site_url('track') . " dengan nomor tiket dan kode lacak Anda untuk melihatnya.\n\nIT Helpdesk UPITRA",
        );
    }

    public function statusChanged(array $ticket, string $statusLabel): void
    {
        $this->send(
            $ticket['requester_email'],
            "[{$ticket['ticket_number']}] Status tiket: {$statusLabel}",
            "Halo {$ticket['requester_name']},\n\nStatus tiket {$ticket['ticket_number']} sekarang: {$statusLabel}.\n\nIT Helpdesk UPITRA",
        );
    }

    public function ticketAutoClosed(array $ticket): void
    {
        $this->send(
            $ticket['requester_email'],
            "[{$ticket['ticket_number']}] Tiket ditutup otomatis",
            "Halo {$ticket['requester_name']},\n\nTiket {$ticket['ticket_number']} (\"{$ticket['title']}\") telah ditutup otomatis karena tidak ada tanggapan lanjutan setelah perbaikan.\n"
            . "Jika masih terdapat kendala, silakan buat tiket baru di " . site_url('submit') . ".\n\nIT Helpdesk UPITRA",
        );
    }

    /** Notifikasi ke teknisi/admin saat ada tiket baru masuk (non-spam). */
    public function staffNewTicket(array $ticket): void
    {
        $url = site_url('tickets/' . $ticket['ticket_number']);
        foreach ($this->staffEmails() as $to) {
            $this->send(
                $to,
                "[Tiket Baru] {$ticket['ticket_number']} - {$ticket['title']}",
                "Tiket baru masuk dari {$ticket['requester_name']} ({$ticket['requester_email']}).\n"
                . "Judul   : {$ticket['title']}\n"
                . "Lokasi  : " . ($ticket['location'] ?: '-') . "\n"
                . "Detail  : {$url}\n\nIT Helpdesk UPITRA",
            );
        }
    }

    /** Notifikasi ke teknisi saat ditugaskan menangani tiket. */
    public function staffAssigned(array $ticket, string $assigneeEmail, string $assigneeName): void
    {
        if ($assigneeEmail === '') {
            return;
        }
        $url = site_url('tickets/' . $ticket['ticket_number']);
        $this->send(
            $assigneeEmail,
            "[Penugasan] {$ticket['ticket_number']} - {$ticket['title']}",
            "Halo {$assigneeName},\n\nAnda ditugaskan menangani tiket {$ticket['ticket_number']}: \"{$ticket['title']}\".\n"
            . "Lihat detail dan tangani di: {$url}\n\nIT Helpdesk UPITRA",
        );
    }

    /** Notifikasi ke teknisi saat pelapor membalas atau membuka kembali tiket. */
    public function staffRequesterReplied(array $ticket, bool $reopened = false): void
    {
        $recipients = $this->assignedOrAllStaffEmails($ticket['assigned_to'] ? (int) $ticket['assigned_to'] : null);
        $url        = site_url('tickets/' . $ticket['ticket_number']);
        $prefix     = $reopened ? '[Dibuka Kembali]' : '[Balasan Pelapor]';
        $action     = $reopened ? 'membuka kembali dan membalas' : 'membalas';

        foreach ($recipients as $to) {
            $this->send(
                $to,
                "{$prefix} {$ticket['ticket_number']} - {$ticket['title']}",
                "Pelapor ({$ticket['requester_name']}) {$action} tiket {$ticket['ticket_number']}.\n"
                . "Buka tiket di: {$url}\n\nIT Helpdesk UPITRA",
            );
        }
    }

    /** Notifikasi peringatan SLA (hampir lewat / melewati tenggat). */
    public function staffSlaAlert(array $ticket, string $slaState): void
    {
        $label      = $slaState === 'breached' ? 'MELEWATI SLA' : 'HAMPIR LEWAT SLA';
        $recipients = $this->assignedOrAllStaffEmails($ticket['assigned_to'] ? (int) $ticket['assigned_to'] : null);
        $url        = site_url('tickets/' . $ticket['ticket_number']);

        foreach ($recipients as $to) {
            $this->send(
                $to,
                "[{$label}] {$ticket['ticket_number']} - {$ticket['title']}",
                "Peringatan: Tiket {$ticket['ticket_number']} berstatus {$label}.\n"
                . "Target selesai: " . ($ticket['resolution_due_at'] ?: '-') . "\n"
                . "Segera tindak lanjuti di: {$url}\n\nIT Helpdesk UPITRA",
            );
        }
    }

    /** Permintaan laptop baru: kabari Admin/Superadmin yang berhak memverifikasi. */
    public function laptopSubmitted(array $r): void
    {
        $url = site_url('admin/laptop/' . $r['id']);
        foreach ($this->groupEmails(['superadmin', 'admin']) as $to) {
            $this->send(
                $to,
                "[Permintaan Laptop] {$r['request_number']} - {$r['requester_name']}",
                "Permintaan laptop baru dari {$r['requester_name']} ({$r['department']}).\n"
                . "Verifikasi spesifikasi dan putuskan di: {$url}\n\nIT Helpdesk UPITRA",
            );
        }
    }

    /** Keputusan Admin ke pemohon. */
    public function laptopDecided(array $r): void
    {
        $ok   = $r['status'] === 'approved';
        $body = "Halo {$r['requester_name']},\n\nPermintaan laptop {$r['request_number']} " . ($ok ? 'DISETUJUI' : 'DITOLAK') . ".\n";
        if ($ok) {
            $body .= "Surat rekomendasi nomor {$r['letter_number']} dapat diunduh di " . site_url('laptop/' . $r['id']) . " lalu diserahkan ke bagian pengadaan.\n";
        }
        if (trim((string) $r['admin_note']) !== '') {
            $body .= "Catatan Biro TI: {$r['admin_note']}\n";
        }
        $this->send($r['requester_email'], "[{$r['request_number']}] Permintaan laptop " . ($ok ? 'disetujui' : 'ditolak'), $body . "\nIT Helpdesk UPITRA");
    }

    /** @return list<string> */
    private function groupEmails(array $groups): array
    {
        try {
            $rows = db_connect()->table('auth_groups_users g')
                ->select('ai.secret')
                ->join('users u', 'u.id = g.user_id')
                ->join('auth_identities ai', "ai.user_id = u.id AND ai.type = 'email_password'")
                ->whereIn('g.group', $groups)
                ->where('u.active', 1)
                ->where('u.deleted_at', null)
                ->distinct()
                ->get()->getResultArray();

            return array_values(array_filter(array_column($rows, 'secret')));
        } catch (\Throwable $e) {
            log_message('warning', 'Gagal mengambil email grup: ' . $e->getMessage());

            return [];
        }
    }

    /** @return list<string> */
    private function assignedOrAllStaffEmails(?int $assignedTo): array
    {
        if ($assignedTo !== null) {
            $row = db_connect()->table('auth_identities ai')
                ->select('ai.secret')
                ->join('users u', 'u.id = ai.user_id')
                ->where('ai.user_id', $assignedTo)
                ->where('ai.type', 'email_password')
                ->where('u.active', 1)
                ->where('u.deleted_at', null)
                ->get()->getRowArray();
            if ($row && ! empty($row['secret'])) {
                return [$row['secret']];
            }
        }

        return $this->staffEmails();
    }

    /** @return list<string> */
    private function staffEmails(): array
    {
        try {
            $rows = db_connect()->table('auth_groups_users g')
                ->select('ai.secret')
                ->join('users u', 'u.id = g.user_id')
                ->join('auth_identities ai', "ai.user_id = u.id AND ai.type = 'email_password'")
                ->whereIn('g.group', ['superadmin', 'admin', 'technician'])
                ->where('u.active', 1)
                ->where('u.deleted_at', null)
                ->distinct()
                ->get()->getResultArray();

            return array_values(array_filter(array_column($rows, 'secret')));
        } catch (\Throwable $e) {
            log_message('warning', 'Gagal mengambil email staf: ' . $e->getMessage());

            return [];
        }
    }

    private function send(string $to, string $subject, string $body): void
    {
        try {
            $email = service('email');
            $email->clear();
            $email->setTo($to);
            $email->setSubject($subject);
            $email->setMessage($body);
            if (! $email->send(false)) {
                log_message('warning', 'Email gagal dikirim ke {to}', ['to' => $to]);
            }
        } catch (\Throwable $e) {
            log_message('error', 'Email error: ' . $e->getMessage());
        }
    }
}
