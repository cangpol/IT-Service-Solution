<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Controllers\BaseController;
use App\Libraries\LaptopRequestService as S;
use App\Libraries\Notifier;
use App\Models\AuditModel;
use App\Models\LaptopRequestModel;
use CodeIgniter\Exceptions\PageNotFoundException;
use CodeIgniter\I18n\Time;

/** Verifikasi spesifikasi dan keputusan permintaan laptop (izin laptop.review). */
class LaptopRequests extends BaseController
{
    private function model(): LaptopRequestModel
    {
        return model(LaptopRequestModel::class);
    }

    private function find(int $id): array
    {
        return $this->model()->find($id) ?? throw PageNotFoundException::forPageNotFound();
    }

    private function record(string $action, string $target): void
    {
        model(AuditModel::class)->insert([
            'actor_id' => auth()->id(), 'actor_name' => display_name(auth()->user()),
            'action' => $action, 'target' => $target, 'ip_address' => $this->request->getIPAddress(),
            'created_at' => Time::now()->toDateTimeString(),
        ]);
    }

    public function index(): string
    {
        $status = (string) $this->request->getGet('status');
        $q      = trim((string) $this->request->getGet('q'));
        $m      = $this->model();
        if ($status === 'open') {
            $m->whereIn('status', ['submitted', 'verified']);
        } elseif (isset(S::STATUSES[$status])) {
            $m->where('status', $status);
        }
        if ($q !== '') {
            $m->groupStart()->like('request_number', $q)->orLike('requester_name', $q)->orLike('department', $q)->orLike('letter_number', $q)->groupEnd();
        }

        $counts = [];
        foreach (db_connect()->table('laptop_requests')->select('status, COUNT(*) c')->groupBy('status')->get()->getResultArray() as $r) {
            $counts[$r['status']] = (int) $r['c'];
        }

        return view('admin/laptop/index', [
            'rows'   => $m->orderBy('id', 'DESC')->paginate(20),
            'pager'  => $m->pager,
            'counts' => $counts,
            'status' => $status,
            'q'      => $q,
        ]);
    }

    public function show(int $id): string
    {
        $svc = new S();

        return view('admin/laptop/show', ['r' => $this->find($id), 'svc' => $svc, 'signerReady' => $svc->signerReady()]);
    }

    private function specFromPost(): array
    {
        $tier = (string) $this->request->getPost('spec_tier');
        $out  = ['spec_tier' => isset(S::SPEC_TIERS[$tier]) ? $tier : 'kustom'];
        foreach (['spec_cpu', 'spec_ram', 'spec_storage', 'spec_display', 'spec_gpu', 'spec_os', 'spec_other'] as $k) {
            $out[$k] = trim((string) $this->request->getPost($k)) ?: null;
        }
        $budget             = preg_replace('/\D/', '', (string) $this->request->getPost('spec_budget'));
        $out['spec_budget'] = $budget !== '' ? (int) $budget : null;
        $out['admin_note']  = trim((string) $this->request->getPost('admin_note')) ?: null;

        return $out;
    }

    /**
     * Satu form: action=save (simpan spesifikasi -> "Spesifikasi diverifikasi"),
     * action=approve, atau action=reject.
     */
    public function review(int $id)
    {
        $r   = $this->find($id);
        $svc = new S();
        if (! $svc->isOpen($r)) {
            return redirect()->to('/admin/laptop/' . $id)->with('error', 'Permintaan ini sudah diputuskan atau dibatalkan.');
        }

        $action = (string) $this->request->getPost('action');
        if (! in_array($action, ['save', 'approve', 'reject'], true)) {
            return redirect()->back();
        }
        if (! $this->validate([
            'spec_cpu'     => 'permit_empty|max_length[160]',
            'spec_ram'     => 'permit_empty|max_length[80]',
            'spec_storage' => 'permit_empty|max_length[80]',
            'spec_display' => 'permit_empty|max_length[120]',
            'spec_gpu'     => 'permit_empty|max_length[120]',
            'spec_os'      => 'permit_empty|max_length[120]',
            'spec_other'   => 'permit_empty|max_length[1000]',
            'spec_budget'  => 'permit_empty|max_length[20]',
            'admin_note'   => 'permit_empty|max_length[1000]',
        ])) {
            return redirect()->back()->withInput()->with('errors', $this->validator->getErrors());
        }

        $now  = Time::now();
        $data = $this->specFromPost() + [
            'reviewed_by'      => auth()->id(),
            'reviewed_by_name' => display_name(auth()->user()),
        ];
        $merged = array_merge($r, $data);

        if ($action === 'reject') {
            if ($data['admin_note'] === null) {
                return redirect()->back()->withInput()->with('error', 'Tuliskan alasan penolakan pada kolom catatan.');
            }
            $data += ['status' => 'rejected', 'decided_at' => $now->toDateTimeString()];
            $this->model()->update($id, $data);
            $this->record('laptop.reject', $r['request_number']);
            (new Notifier())->laptopDecided(array_merge($r, $data));

            return redirect()->to('/admin/laptop/' . $id)->with('success', 'Permintaan ditolak dan pemohon diberi tahu.');
        }

        if (! $svc->hasCompleteSpec($merged)) {
            return redirect()->back()->withInput()->with('error', 'Lengkapi spesifikasi wajib: prosesor, RAM, penyimpanan, layar, dan sistem operasi.');
        }

        if ($action === 'save') {
            $data += ['status' => 'verified', 'verified_at' => $now->toDateTimeString()];
            $this->model()->update($id, $data);
            $this->record('laptop.verify', $r['request_number']);

            return redirect()->to('/admin/laptop/' . $id)->with('success', 'Spesifikasi disimpan. Permintaan siap diputuskan.');
        }

        // approve
        if (! $svc->signerReady()) {
            return redirect()->back()->withInput()->with('error', 'Identitas dan gambar tanda tangan Kepala Biro IT belum diatur oleh Superadmin.');
        }
        $db = db_connect();
        for ($try = 0; $try < 3; $try++) {
            $fields = $data + ['verified_at' => $r['verified_at'] ?: $now->toDateTimeString()] + $svc->approvalFields($now);
            try {
                // Hanya berhasil bila status belum berubah (hindari persetujuan ganda).
                $db->table('laptop_requests')->where('id', $id)->whereIn('status', ['submitted', 'verified'])
                    ->update($fields + ['updated_at' => $now->toDateTimeString()]);
                if ($db->affectedRows() === 0) {
                    return redirect()->to('/admin/laptop/' . $id)->with('error', 'Permintaan sudah diputuskan oleh pengguna lain.');
                }
                break;
            } catch (\Throwable $e) {
                // Nomor surat bentrok (persetujuan bersamaan): ambil nomor berikutnya.
                if ($try === 2) {
                    throw $e;
                }
            }
        }
        $this->record('laptop.approve', $r['request_number'] . ' -> ' . $fields['letter_number']);
        (new Notifier())->laptopDecided(array_merge($r, $fields));

        return redirect()->to('/admin/laptop/' . $id)->with('success', "Disetujui. Surat rekomendasi {$fields['letter_number']} siap diunduh pemohon.");
    }
}
