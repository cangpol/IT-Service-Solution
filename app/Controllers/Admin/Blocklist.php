<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Controllers\BaseController;
use App\Libraries\SpamGuard;
use App\Models\AuditModel;
use CodeIgniter\I18n\Time;

class Blocklist extends BaseController
{
    public function index(): string
    {
        return view('admin/blocklist', ['rows' => db_connect()->table('blocklist')->orderBy('id', 'DESC')->get()->getResultArray()]);
    }

    public function add()
    {
        $type  = (string) $this->request->getPost('type');
        $value = trim((string) $this->request->getPost('value'));
        $ok    = $type === 'email'
            ? filter_var($value, FILTER_VALIDATE_EMAIL) !== false
            : ($type === 'ip' && filter_var($value, FILTER_VALIDATE_IP) !== false);
        if (! $ok) {
            return redirect()->back()->with('error', 'Nilai tidak valid untuk tipe yang dipilih.');
        }
        $reason = mb_substr(trim((string) $this->request->getPost('reason')), 0, 255) ?: 'Ditambahkan admin';
        (new SpamGuard())->block($type, $value, $reason, display_name(auth()->user()));
        $this->audit('blocklist.add', "{$type}:{$value}");

        return redirect()->to('/admin/blocklist')->with('success', 'Ditambahkan ke daftar blokir.');
    }

    public function remove(int $id)
    {
        $db  = db_connect();
        $row = $db->table('blocklist')->where('id', $id)->get()->getRowArray();
        if ($row === null) {
            return redirect()->to('/admin/blocklist')->with('error', 'Data tidak ditemukan.');
        }
        $db->table('blocklist')->where('id', $id)->delete();
        $this->audit('blocklist.remove', $row['type'] . ':' . $row['value']);

        return redirect()->to('/admin/blocklist')->with('success', 'Dihapus dari daftar blokir.');
    }

    private function audit(string $action, string $target): void
    {
        model(AuditModel::class)->insert([
            'actor_id' => auth()->id(), 'actor_name' => display_name(auth()->user()), 'action' => $action,
            'target' => $target, 'ip_address' => $this->request->getIPAddress(), 'created_at' => Time::now()->toDateTimeString(),
        ]);
    }
}
