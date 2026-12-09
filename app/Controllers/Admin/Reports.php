<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Controllers\BaseController;
use App\Libraries\TicketService;

class Reports extends BaseController
{
    private function range(): array
    {
        $from = (string) $this->request->getGet('from');
        $to   = (string) $this->request->getGet('to');
        $ok   = static fn (string $d) => (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $d);

        return [
            $ok($from) ? $from : date('Y-m-d', strtotime('-30 days')),
            $ok($to) ? $to : date('Y-m-d'),
        ];
    }

    public function index(): string
    {
        [$from, $to] = $this->range();
        $db   = db_connect();
        $args = [$from . ' 00:00:00', $to . ' 23:59:59'];

        $total  = (int) $db->query('SELECT COUNT(*) c FROM tickets WHERE created_at BETWEEN ? AND ?', $args)->getRow()->c;
        $byStat = $db->query('SELECT status, COUNT(*) c FROM tickets WHERE created_at BETWEEN ? AND ? GROUP BY status', $args)->getResultArray();
        $byCat  = $db->query('SELECT c.name, COUNT(*) c FROM tickets t JOIN categories c ON c.id = t.category_id WHERE t.created_at BETWEEN ? AND ? GROUP BY c.name ORDER BY c DESC', $args)->getResultArray();
        $byType = $db->query('SELECT reporter_type, COUNT(*) c FROM tickets WHERE created_at BETWEEN ? AND ? GROUP BY reporter_type', $args)->getResultArray();
        $byPri  = $db->query('SELECT priority, COUNT(*) c FROM tickets WHERE created_at BETWEEN ? AND ? GROUP BY priority', $args)->getResultArray();

        // SLA dihitung dari tiket yang sudah selesai pada rentang ini.
        $done = $db->query('SELECT resolution_due_at, resolved_at, response_due_at, first_response_at, created_at FROM tickets WHERE created_at BETWEEN ? AND ? AND resolved_at IS NOT NULL', $args)->getResultArray();
        $met = $respMet = $respN = 0;
        $hours = 0.0;
        foreach ($done as $r) {
            if ($r['resolution_due_at'] && strtotime($r['resolved_at']) <= strtotime($r['resolution_due_at'])) {
                $met++;
            }
            if ($r['response_due_at'] && $r['first_response_at']) {
                $respN++;
                $respMet += strtotime($r['first_response_at']) <= strtotime($r['response_due_at']) ? 1 : 0;
            }
            $hours += (strtotime($r['resolved_at']) - strtotime($r['created_at'])) / 3600;
        }
        $nDone = count($done);

        $csat = $db->query('SELECT AVG(f.rating) a, COUNT(*) n FROM feedback f JOIN tickets t ON t.id = f.ticket_id WHERE t.created_at BETWEEN ? AND ?', $args)->getRow();

        $workload = $db->query("SELECT COALESCE(u.full_name, u.username) name, COUNT(*) c FROM tickets t JOIN users u ON u.id = t.assigned_to WHERE t.status IN ('open','in_progress','pending') GROUP BY u.id, u.full_name, u.username ORDER BY c DESC")->getResultArray();

        return view('reports/index', [
            'from' => $from, 'to' => $to, 'total' => $total,
            'byStatus' => $byStat, 'byCategory' => $byCat, 'byPriority' => $byPri, 'byType' => $byType, 'workload' => $workload,
            'resolved' => $nDone,
            'slaResolution' => $nDone ? round($met / $nDone * 100, 1) : null,
            'slaResponse'   => $respN ? round($respMet / $respN * 100, 1) : null,
            'avgHours'      => $nDone ? round($hours / $nDone, 1) : null,
            'csatAvg'       => $csat->n ? round((float) $csat->a, 2) : null,
            'csatCount'     => (int) $csat->n,
        ]);
    }

    public function export()
    {
        [$from, $to] = $this->range();
        $rows = db_connect()->query(
            'SELECT t.ticket_number, t.title, c.name category, t.reporter_type, t.priority, t.status, t.requester_name, t.created_at, t.first_response_at, t.resolved_at, t.resolution_due_at FROM tickets t JOIN categories c ON c.id = t.category_id WHERE t.created_at BETWEEN ? AND ? ORDER BY t.id',
            [$from . ' 00:00:00', $to . ' 23:59:59'],
        )->getResultArray();

        $out = fopen('php://temp', 'r+');
        fputcsv($out, ['Nomor', 'Judul', 'Kategori', 'Jenis pelapor', 'Prioritas', 'Status', 'Pelapor', 'Dibuat', 'Respons pertama', 'Selesai', 'Tenggat SLA'], ',', '"', '');
        foreach ($rows as $r) {
            // Cegah CSV/formula injection pada sel yang berasal dari input pengguna.
            foreach (['title', 'requester_name'] as $k) {
                if (preg_match('/^[=+\-@\t\r]/', (string) $r[$k])) {
                    $r[$k] = "'" . $r[$k];
                }
            }
            $r['reporter_type'] = $r['reporter_type'] === 'dosen' ? 'Dosen' : 'Umum';
            $r['priority'] = TicketService::PRIORITIES[$r['priority']] ?? $r['priority'];
            $r['status']   = TicketService::STATUSES[$r['status']] ?? $r['status'];
            fputcsv($out, array_values($r), ',', '"', '');
        }
        rewind($out);

        model(\App\Models\AuditModel::class)->insert([
            'actor_id'   => auth()->id(),
            'actor_name' => display_name(auth()->user()),
            'action'     => 'reports.export',
            'target'     => "{$from}..{$to} (" . count($rows) . ' baris)',
            'ip_address' => $this->request->getIPAddress(),
            'created_at' => \CodeIgniter\I18n\Time::now()->toDateTimeString(),
        ]);

        return $this->response->setHeader('Content-Type', 'text/csv; charset=utf-8')
            ->setHeader('Content-Disposition', "attachment; filename=\"tiket_{$from}_{$to}.csv\"")
            ->setBody("\xEF\xBB\xBF" . stream_get_contents($out));
    }
}
