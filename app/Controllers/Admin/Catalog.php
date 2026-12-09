<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Controllers\BaseController;
use App\Libraries\TicketService;
use App\Models\AuditModel;
use App\Models\CategoryModel;
use App\Models\KbModel;
use App\Models\SlaPolicyModel;
use CodeIgniter\I18n\Time;

/** Kategori, kebijakan SLA, dan artikel KB. */
class Catalog extends BaseController
{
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
        return view('admin/catalog', [
            'categories'    => model(CategoryModel::class)->orderBy('name')->findAll(),
            'sla'           => array_column(model(SlaPolicyModel::class)->findAll(), null, 'priority'),
            'announcements' => model(\App\Models\AnnouncementModel::class)->orderBy('id', 'DESC')->findAll(),
        ]);
    }

    public function saveCategory()
    {
        if (! $this->validate(['name' => 'required|max_length[100]', 'description' => 'permit_empty|max_length[255]', 'id' => 'permit_empty|is_natural_no_zero'])) {
            return redirect()->back()->with('error', 'Data kategori tidak valid.');
        }
        $data = [
            'name' => trim((string) $this->request->getPost('name')),
            'description' => trim((string) $this->request->getPost('description')) ?: null,
            'is_active' => $this->request->getPost('is_active') ? 1 : 0,
        ];
        $id    = (int) $this->request->getPost('id');
        $model = model(CategoryModel::class);
        $id ? $model->update($id, $data) : $model->insert($data);
        $this->record($id ? 'category.update' : 'category.create', $data['name']);

        return redirect()->to('/admin/catalog')->with('success', 'Kategori disimpan.');
    }

    public function deleteCategory(int $id)
    {
        $model = model(CategoryModel::class);
        $cat   = $model->find($id);
        if ($cat === null) {
            return redirect()->to('/admin/catalog')->with('error', 'Kategori tidak ditemukan.');
        }
        if (db_connect()->table('tickets')->where('category_id', $id)->countAllResults() > 0) {
            return redirect()->to('/admin/catalog')->with('error', 'Kategori sudah dipakai tiket, tidak dapat dihapus. Nonaktifkan saja (hapus centang Aktif).');
        }
        $model->delete($id);
        $this->record('category.delete', $cat['name']);

        return redirect()->to('/admin/catalog')->with('success', 'Kategori dihapus.');
    }

    public function saveSla()
    {
        $model = model(SlaPolicyModel::class);
        foreach (array_keys(TicketService::PRIORITIES) as $p) {
            $resp = (int) $this->request->getPost("response_$p");
            $reso = (int) $this->request->getPost("resolution_$p");
            if ($resp < 1 || $reso < $resp || $reso > 525600) {
                return redirect()->back()->with('error', 'Nilai SLA tidak valid (resolusi harus ≥ respons, dalam menit).');
            }
            $row = $model->where('priority', $p)->first();
            $row ? $model->update($row['id'], ['response_minutes' => $resp, 'resolution_minutes' => $reso])
                 : $model->insert(['priority' => $p, 'response_minutes' => $resp, 'resolution_minutes' => $reso]);
        }
        $this->record('sla.update', 'kebijakan SLA');

        return redirect()->to('/admin/catalog')->with('success', 'Kebijakan SLA disimpan (berlaku untuk tiket baru).');
    }

    public function kb(): string
    {
        return view('admin/kb_list', ['articles' => model(KbModel::class)->orderBy('id', 'DESC')->findAll()]);
    }

    public function kbForm(?int $id = null): string
    {
        return view('admin/kb_form', ['a' => $id ? model(KbModel::class)->find($id) : null]);
    }

    public function kbSave()
    {
        if (! $this->validate([
            'title' => 'required|max_length[200]', 'category' => 'required|max_length[100]',
            'excerpt' => 'required|max_length[300]', 'body' => 'required|max_length[20000]',
        ])) {
            return redirect()->back()->withInput()->with('errors', $this->validator->getErrors());
        }
        $data = [
            'title' => trim((string) $this->request->getPost('title')), 'category' => trim((string) $this->request->getPost('category')),
            'excerpt' => trim((string) $this->request->getPost('excerpt')), 'body' => trim((string) $this->request->getPost('body')),
            'is_published' => $this->request->getPost('is_published') ? 1 : 0,
        ];
        $id    = (int) $this->request->getPost('id');
        $model = model(KbModel::class);
        $id ? $model->update($id, $data) : $model->insert($data);
        $this->record($id ? 'kb.update' : 'kb.create', $data['title']);

        return redirect()->to('/admin/kb')->with('success', 'Artikel disimpan.');
    }

    public function kbDelete(int $id)
    {
        model(KbModel::class)->delete($id);
        $this->record('kb.delete', "id={$id}");

        return redirect()->to('/admin/kb')->with('success', 'Artikel dihapus.');
    }

    public function saveAnnouncement()
    {
        if (! $this->validate([
            'title'    => 'required|max_length[200]',
            'message'  => 'required|max_length[2000]',
            'severity' => 'required|in_list[info,warning,critical]',
        ])) {
            return redirect()->to('/admin/catalog')->with('error', 'Data pengumuman tidak valid.');
        }
        $data = [
            'title'      => trim((string) $this->request->getPost('title')),
            'message'    => trim((string) $this->request->getPost('message')),
            'severity'   => (string) $this->request->getPost('severity'),
            'is_active'  => $this->request->getPost('is_active') ? 1 : 0,
            'created_by' => display_name(auth()->user()),
        ];
        model(\App\Models\AnnouncementModel::class)->insert($data);
        $this->record('announcement.create', $data['title']);

        return redirect()->to('/admin/catalog')->with('success', 'Pengumuman layanan ditambahkan.');
    }

    public function deleteAnnouncement(int $id)
    {
        model(\App\Models\AnnouncementModel::class)->delete($id);
        $this->record('announcement.delete', "id={$id}");

        return redirect()->to('/admin/catalog')->with('success', 'Pengumuman layanan dihapus.');
    }
}
