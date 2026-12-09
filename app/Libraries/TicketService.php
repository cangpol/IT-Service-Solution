<?php

declare(strict_types=1);

namespace App\Libraries;

use App\Models\EventModel;
use App\Models\MessageModel;
use App\Models\SlaPolicyModel;
use App\Models\TicketModel;
use CodeIgniter\I18n\Time;

/**
 * Seluruh aturan bisnis tiket (nomor, token lacak, SLA jam kerja, workflow status).
 * Controller tidak boleh mengubah kolom status/SLA langsung.
 */
class TicketService
{
    public const PRIORITIES = ['low' => 'Rendah', 'medium' => 'Sedang', 'high' => 'Tinggi', 'critical' => 'Kritis'];

    public const TYPES = [
        'incident'        => 'Insiden / Gangguan',
        'service_request' => 'Permintaan Layanan',
    ];

    public const URGENCIES = [
        'low'    => 'Rendah (tidak menghambat aktivitas)',
        'medium' => 'Sedang (menghambat sebagian aktivitas)',
        'high'   => 'Tinggi (menghambat perkuliahan/layanan utama)',
    ];

    /** Jam kerja operasional Biro IT kampus (Senin–Jumat, 08:00–16:00). */
    public const BUSINESS_START_HOUR = 8;
    public const BUSINESS_END_HOUR   = 16;

    public const STATUSES = [
        'open'        => 'Sedang diproses',     // otomatis saat laporan masuk
        'in_progress' => 'Sedang ditangani',    // tahap 1: teknisi menangani
        'pending'     => 'Menunggu pelapor/vendor',
        'resolved'    => 'Sudah diperbaiki',    // tahap 2: perbaikan selesai, menunggu konfirmasi pelapor
        'closed'      => 'Tiket selesai',       // tahap 3: ditutup
        'spam'        => 'Ditolak (spam)',
    ];

    /** Penjelasan status untuk pelapor. */
    public const HINTS = [
        'open'        => 'Laporan Anda sudah diterima dan sedang diproses oleh Biro IT. Teknisi akan segera menanganinya.',
        'in_progress' => 'Teknisi sedang menangani kendala Anda.',
        'pending'     => 'Penanganan dijeda karena menunggu informasi dari Anda atau pihak vendor.',
        'resolved'    => 'Kendala sudah diperbaiki. Silakan konfirmasi dan beri penilaian agar tiket diselesaikan. Jika masih bermasalah, balas tiket ini.',
        'closed'      => 'Tiket telah selesai. Terima kasih. Jika muncul kendala baru, buat tiket baru.',
        'spam'        => 'Laporan ini ditolak oleh Biro IT karena dinilai tidak sah.',
    ];

    /** Transisi status yang diizinkan untuk staf. */
    public const TRANSITIONS = [
        'open'        => ['in_progress', 'pending', 'spam'],
        'in_progress' => ['pending', 'resolved', 'spam'],
        'pending'     => ['in_progress', 'spam'],
        'resolved'    => ['closed', 'in_progress'],
        'closed'      => [],
        'spam'        => ['open'],
    ];

    private ?TicketModel $tickets  = null;
    private ?EventModel $events    = null;
    private ?MessageModel $messages = null;

    private function ticketModel(): TicketModel
    {
        return $this->tickets ??= model(TicketModel::class);
    }

    private function eventModel(): EventModel
    {
        return $this->events ??= model(EventModel::class);
    }

    private function messageModel(): MessageModel
    {
        return $this->messages ??= model(MessageModel::class);
    }

    // ------------------------------------------------------------------ pembuatan

    /**
     * @param array{title:string,description:string,category_id:int,requester_name:string,requester_email:string,requester_phone?:?string,requester_identifier?:?string,location?:?string,requester_user_id?:?int,submit_ip?:?string,ticket_type?:string,urgency?:string,privacy_accepted_at?:?string} $data
     *
     * @return array{ticket:array,token:string}
     */
    public function create(array $data): array
    {
        $db    = db_connect();
        $token = $this->newToken();

        $db->transStart();
        $number  = $this->nextNumber();
        $now     = Time::now()->toDateTimeString();
        $urgency = isset(self::URGENCIES[$data['urgency'] ?? '']) ? $data['urgency'] : 'medium';
        $type    = isset(self::TYPES[$data['ticket_type'] ?? '']) ? $data['ticket_type'] : 'incident';
        // Prioritas awal mengikuti urgensi pelapor (staf tetap dapat menyesuaikan).
        $priority = isset(self::PRIORITIES[$urgency]) ? $urgency : 'medium';

        $row = $data + [
            'ticket_number'       => $number,
            'tracking_token_hash' => hash('sha256', $token),
            'ticket_type'         => $type,
            'urgency'             => $urgency,
            'priority'            => $priority,
            'status'              => 'open',
            'sla_paused_seconds'  => 0,
        ];
        $row = array_merge($row, $this->slaDates($row['priority'], $now));

        $id = $this->ticketModel()->insert($row, true);
        $this->log((int) $id, $data['requester_name'], 'created', 'Laporan diterima, status: ' . self::STATUSES['open']);
        $db->transComplete();

        if (! $db->transStatus()) {
            throw new \RuntimeException('Gagal menyimpan tiket.');
        }

        return ['ticket' => $this->ticketModel()->find($id), 'token' => $token];
    }

    /** Token lacak 16 karakter (base32 tanpa karakter ambigu), ~80 bit entropi. */
    private function newToken(): string
    {
        $alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
        $out      = '';
        for ($i = 0; $i < 16; $i++) {
            $out .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }

        return $out;
    }

    /** Nomor berurutan per tahun: UPITRA-2026-00001 (aman terhadap race lewat transaksi). */
    private function nextNumber(): string
    {
        $db   = db_connect();
        $year = (int) date('Y');

        $row = $db->table('ticket_counters')->where('year', $year)->get()->getRowArray();
        if ($row === null) {
            $db->table('ticket_counters')->insert(['year' => $year, 'last_number' => 1]);
            $n = 1;
        } else {
            $n = ((int) $row['last_number']) + 1;
            $db->table('ticket_counters')->where('year', $year)->update(['last_number' => $n]);
        }

        return sprintf('UPITRA-%d-%05d', $year, $n);
    }

    public function verifyToken(array $ticket, string $token): bool
    {
        return hash_equals($ticket['tracking_token_hash'], hash('sha256', strtoupper(trim($token))));
    }

    /** Menerbitkan ulang kode lacak baru untuk pelapor yang kehilangan kode sebelumnya. */
    public function regenerateToken(array $ticket, string $actor): string
    {
        $token = $this->newToken();
        $this->ticketModel()->update($ticket['id'], ['tracking_token_hash' => hash('sha256', $token)]);
        $this->log((int) $ticket['id'], $actor, 'token_reset', 'Kode lacak baru dikirim ulang ke email pelapor');

        return $token;
    }

    // ------------------------------------------------------------------ SLA

    /**
     * Menghitung waktu target dengan memperhitungkan jam kerja kampus (Senin–Jumat, 08:00–16:00).
     */
    public function addBusinessMinutes(Time $start, int $minutes): Time
    {
        $current   = Time::createFromTimestamp($start->getTimestamp(), $start->getTimezone());
        $remaining = max(0, $minutes);

        while ($remaining > 0) {
            $dow = (int) $current->format('N'); // 1 (Senin) .. 7 (Minggu)
            if ($dow >= 6) {
                $current = $current->addDays(8 - $dow)->setTime(self::BUSINESS_START_HOUR, 0, 0);
                continue;
            }

            $winStart = $current->setTime(self::BUSINESS_START_HOUR, 0, 0);
            $winEnd   = $current->setTime(self::BUSINESS_END_HOUR, 0, 0);

            if ($current->getTimestamp() < $winStart->getTimestamp()) {
                $current = $winStart;
            }
            if ($current->getTimestamp() >= $winEnd->getTimestamp()) {
                $current = $current->addDays(1)->setTime(self::BUSINESS_START_HOUR, 0, 0);
                continue;
            }

            $available = (int) floor(($winEnd->getTimestamp() - $current->getTimestamp()) / 60);
            if ($available <= 0) {
                $current = $current->addDays(1)->setTime(self::BUSINESS_START_HOUR, 0, 0);
                continue;
            }

            if ($remaining <= $available) {
                return $current->addMinutes($remaining);
            }

            $remaining -= $available;
            $current    = $current->addDays(1)->setTime(self::BUSINESS_START_HOUR, 0, 0);
        }

        return $current;
    }

    /** @return array{response_due_at:?string,resolution_due_at:?string} */
    public function slaDates(string $priority, string $from, int $pausedSeconds = 0): array
    {
        $policy = model(SlaPolicyModel::class)->where('priority', $priority)->first();
        if ($policy === null) {
            return ['response_due_at' => null, 'resolution_due_at' => null];
        }
        $start = Time::parse($from);
        $resp  = $this->addBusinessMinutes($start, (int) $policy['response_minutes']);
        $reso  = $this->addBusinessMinutes($start, (int) $policy['resolution_minutes']);
        if ($pausedSeconds > 0) {
            $resp = $resp->addSeconds($pausedSeconds);
            $reso = $reso->addSeconds($pausedSeconds);
        }

        return [
            'response_due_at'   => $resp->toDateTimeString(),
            'resolution_due_at' => $reso->toDateTimeString(),
        ];
    }

    /** 'ok' | 'at_risk' | 'breached' | 'met' | 'paused' | 'none' */
    public function slaState(array $t): string
    {
        if ($t['resolution_due_at'] === null) {
            return 'none';
        }
        $due = Time::parse($t['resolution_due_at']);
        if ($t['resolved_at'] !== null) {
            return Time::parse($t['resolved_at'])->isAfter($due) ? 'breached' : 'met';
        }
        if ($t['sla_paused_at'] !== null) {
            return 'paused';
        }
        $now = Time::now();
        if ($now->isAfter($due)) {
            return 'breached';
        }

        return $due->getTimestamp() - $now->getTimestamp() < 3600 ? 'at_risk' : 'ok';
    }

    // ------------------------------------------------------------------ workflow (staf)

    public function changeStatus(array $t, string $to, string $actor, ?string $note): void
    {
        $from = $t['status'];
        if (! isset(self::STATUSES[$to]) || ! in_array($to, self::TRANSITIONS[$from] ?? [], true)) {
            throw new \DomainException('Perubahan status tidak diizinkan.');
        }
        if (in_array($to, ['resolved', 'spam'], true) && ($note === null || trim($note) === '')) {
            throw new \DomainException('Catatan/alasan wajib diisi untuk status ini.');
        }

        $upd = ['status' => $to];
        $now = Time::now();

        // Jeda SLA saat menunggu pelapor/vendor; lanjutkan dengan menggeser tenggat & simpan akumulasi jeda.
        if ($to === 'pending' && $t['sla_paused_at'] === null) {
            $upd['sla_paused_at'] = $now->toDateTimeString();
        }
        if ($from === 'pending' && $to !== 'pending' && $t['sla_paused_at'] !== null) {
            $secs = max(0, $now->getTimestamp() - Time::parse($t['sla_paused_at'])->getTimestamp());
            foreach (['response_due_at', 'resolution_due_at'] as $col) {
                if ($t[$col] !== null) {
                    $upd[$col] = Time::parse($t[$col])->addSeconds($secs)->toDateTimeString();
                }
            }
            $upd['sla_paused_at']      = null;
            $upd['sla_paused_seconds'] = (int) ($t['sla_paused_seconds'] ?? 0) + $secs;
        }

        if ($to === 'resolved') {
            $upd['resolved_at'] = $now->toDateTimeString();
        }
        if ($to === 'closed') {
            $upd['closed_at'] = $now->toDateTimeString();
        }
        if ($from === 'resolved' && $to === 'in_progress') { // dibuka kembali
            $upd['resolved_at'] = null;
            $upd['closed_at']   = null;
        }
        if ($to === 'spam') {
            $upd['is_spam']     = 1;
            $upd['spam_reason'] = mb_substr((string) $note, 0, 255);
        }
        if ($from === 'spam') {
            $upd['is_spam']     = 0;
            $upd['spam_reason'] = null;
        }

        $this->ticketModel()->update($t['id'], $upd);
        $this->log((int) $t['id'], $actor, 'status', self::STATUSES[$from] . ' → ' . self::STATUSES[$to] . ($note ? ': ' . mb_substr($note, 0, 300) : ''));
    }

    public function changePriority(array $t, string $to, string $actor): void
    {
        if (! isset(self::PRIORITIES[$to]) || $to === $t['priority']) {
            return;
        }
        $pausedSeconds = (int) ($t['sla_paused_seconds'] ?? 0);
        $upd           = ['priority' => $to] + $this->slaDates($to, $t['created_at'], $pausedSeconds);
        $this->ticketModel()->update($t['id'], $upd);
        $this->log((int) $t['id'], $actor, 'priority', self::PRIORITIES[$t['priority']] . ' → ' . self::PRIORITIES[$to]);
    }

    public function assign(array $t, ?int $userId, string $assigneeName, string $actor): void
    {
        if ($userId === ($t['assigned_to'] !== null ? (int) $t['assigned_to'] : null)) {
            return;
        }
        $upd = ['assigned_to' => $userId];
        // Begitu teknisi ditugaskan, tiket otomatis berstatus 'Sedang ditangani'.
        $auto = $userId !== null && $t['status'] === 'open';
        if ($auto) {
            $upd['status'] = 'in_progress';
        }
        $this->ticketModel()->update($t['id'], $upd);
        $this->log((int) $t['id'], $actor, 'assign', $userId ? "Ditugaskan ke {$assigneeName}" : 'Penugasan dilepas');
        if ($auto) {
            $this->log((int) $t['id'], $actor, 'status', self::STATUSES['open'] . ' → ' . self::STATUSES['in_progress'] . ' (otomatis)');
        }
    }

    // ------------------------------------------------------------------ pesan

    public function addMessage(array $t, array $m): int
    {
        $m['ticket_id']  = $t['id'];
        $m['created_at'] = Time::now()->toDateTimeString();
        $id              = (int) $this->messageModel()->insert($m, true);

        if ($m['sender_type'] === 'staff' && ! $m['is_internal'] && $t['first_response_at'] === null) {
            $this->ticketModel()->update($t['id'], ['first_response_at' => $m['created_at']]);
        }
        $this->ticketModel()->update($t['id'], ['updated_at' => $m['created_at']]);
        $this->log((int) $t['id'], $m['sender_name'], $m['is_internal'] ? 'note' : 'reply', $m['is_internal'] ? 'Catatan internal' : 'Balasan');

        return $id;
    }

    /** Pelapor membuka kembali tiket yang sudah selesai (bukan yang ditutup). */
    public function reopenByRequester(array $t, string $actor): bool
    {
        if ($t['status'] !== 'resolved') {
            return false;
        }
        $this->ticketModel()->update($t['id'], ['status' => 'in_progress', 'resolved_at' => null]);
        $this->log((int) $t['id'], $actor, 'status', 'Pelapor membuka kembali tiket');

        return true;
    }

    public function log(int $ticketId, string $actor, string $event, ?string $detail = null): void
    {
        $this->eventModel()->insert([
            'ticket_id'  => $ticketId,
            'actor_name' => mb_substr($actor, 0, 120),
            'event'      => $event,
            'detail'     => $detail,
            'created_at' => Time::now()->toDateTimeString(),
        ]);
    }
}
