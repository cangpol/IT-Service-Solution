<?php

declare(strict_types=1);

namespace App\Commands;

use App\Libraries\Notifier;
use App\Libraries\TicketService;
use App\Models\TicketModel;
use CodeIgniter\CLI\BaseCommand;
use CodeIgniter\CLI\CLI;
use CodeIgniter\I18n\Time;

/**
 * Tugas pemeliharaan terjadwal (cron):
 *  - Auto-close tiket berstatus 'resolved' yang tidak dibalas pelapor selama 5 hari.
 *  - Mengirim peringatan SLA (at_risk / breached) ke teknisi/admin.
 */
class HelpdeskMaintenance extends BaseCommand
{
    protected $group       = 'Helpdesk';
    protected $name        = 'helpdesk:maintenance';
    protected $description = 'Menjalankan auto-close tiket resolved dan peringatan SLA.';

    public function run(array $params): void
    {
        $tickets  = model(TicketModel::class);
        $svc      = new TicketService();
        $notifier = new Notifier();
        $now      = Time::now();

        // 1. Auto-close tiket resolved > 5 hari
        $cutoff   = $now->subDays(5)->toDateTimeString();
        $resolved = $tickets->where('status', 'resolved')
            ->where('resolved_at <=', $cutoff)
            ->where('updated_at <=', $cutoff)
            ->findAll(100);

        $closedCount = 0;
        foreach ($resolved as $t) {
            try {
                $svc->changeStatus($t, 'closed', 'Sistem', 'Ditutup otomatis setelah 5 hari tanpa tanggapan lanjutan');
                $notifier->ticketAutoClosed($t);
                $closedCount++;
            } catch (\Throwable $e) {
                log_message('error', 'Auto-close gagal untuk {no}: {err}', ['no' => $t['ticket_number'], 'err' => $e->getMessage()]);
            }
        }

        // 2. Peringatan SLA untuk tiket aktif
        $active = $tickets->whereIn('status', ['open', 'in_progress'])
            ->where('resolution_due_at !=', null)
            ->findAll(200);

        $alertCount = 0;
        foreach ($active as $t) {
            $state = $svc->slaState($t);
            if (! in_array($state, ['at_risk', 'breached'], true)) {
                continue;
            }
            if ($t['sla_alerted_at'] !== null && Time::parse($t['sla_alerted_at'])->isAfter($now->subHours(4))) {
                continue;
            }
            $notifier->staffSlaAlert($t, $state);
            $tickets->update($t['id'], ['sla_alerted_at' => $now->toDateTimeString()]);
            $alertCount++;
        }

        CLI::write("Selesai: {$closedCount} tiket ditutup otomatis, {$alertCount} peringatan SLA dikirim.", 'green');
    }
}
