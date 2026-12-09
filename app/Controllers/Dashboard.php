<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Libraries\SpamGuard;
use App\Libraries\TicketService;
use App\Models\CategoryModel;
use App\Models\TicketModel;
use App\Models\UserModel;

class Dashboard extends BaseController
{
    public function index(): string|\CodeIgniter\HTTP\RedirectResponse
    {
        $staff = is_staff();
        if (! $staff && auth()->user()->inGroup('lecturer')) {
            return redirect()->to('/dosen');
        }
        $model = model(TicketModel::class);
        $db    = db_connect();

        $q        = trim((string) $this->request->getGet('q'));
        $status   = (string) $this->request->getGet('status');
        $priority = (string) $this->request->getGet('priority');
        $mine     = $staff && $this->request->getGet('mine') === '1';
        $type     = $staff && in_array($this->request->getGet('type'), ['dosen', 'umum'], true) ? (string) $this->request->getGet('type') : '';
        $susp     = $staff && $this->request->getGet('susp') === '1';

        // Pelapor hanya melihat tiketnya sendiri; ini ditegakkan di query, bukan di UI.
        if (! $staff) {
            $model->where('requester_user_id', auth()->id());
        } elseif ($mine) {
            $model->where('assigned_to', auth()->id());
        }
        if ($type !== '') {
            $model->where('reporter_type', $type);
        }
        if ($susp) {
            $model->where('spam_score >=', SpamGuard::THRESHOLD)->where('spam_reviewed', 0)->where('status !=', 'spam');
        }
        if (isset(TicketService::STATUSES[$status])) {
            $model->where('status', $status);
        }
        if (isset(TicketService::PRIORITIES[$priority])) {
            $model->where('priority', $priority);
        }
        if ($q !== '') {
            $model->groupStart()->like('ticket_number', $q)->orLike('title', $q)->orLike('requester_name', $q)->groupEnd();
        }

        $tickets = $model->orderBy('id', 'DESC')->paginate(15);

        $counts = [];
        $suspCount = 0;
        if ($staff) {
            foreach ($db->query('SELECT status, COUNT(*) c FROM tickets GROUP BY status')->getResultArray() as $r) {
                $counts[$r['status']] = (int) $r['c'];
            }
        }

        if ($staff) {
            $suspCount = (int) $db->table('tickets')->where('spam_score >=', SpamGuard::THRESHOLD)->where('spam_reviewed', 0)->where('status !=', 'spam')->countAllResults();
        }
        $dosenOpen = $staff ? (int) $db->table('tickets')->where('reporter_type', 'dosen')->whereIn('status', ['open', 'in_progress', 'pending'])->countAllResults() : 0;
        $svc = new TicketService();
        foreach ($tickets as &$t) {
            $t['sla'] = $svc->slaState($t);
        }

        return view('dashboard/index', [
            'tickets' => $tickets, 'pager' => $model->pager, 'counts' => $counts, 'suspCount' => $suspCount, 'dosenOpen' => $dosenOpen, 'staff' => $staff,
            'filters' => compact('q', 'status', 'priority', 'mine', 'susp', 'type'),
            'categories' => array_column(model(CategoryModel::class)->findAll(), 'name', 'id'),
            'staffNames' => $staff ? array_column(model(UserModel::class)->staffList(), 'full_name', 'id') : [],
        ]);
    }
}
