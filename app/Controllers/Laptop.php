<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Libraries\LaptopRequestService as S;
use App\Libraries\LetterPdf;
use App\Libraries\Notifier;
use App\Models\LaptopRequestModel;
use CodeIgniter\Exceptions\PageNotFoundException;
use CodeIgniter\I18n\Time;

/**
 * Permintaan laptop untuk Dosen/Tendik (izin laptop.request).
 * Pemohon hanya dapat melihat permintaannya sendiri; dijaga di query (404 untuk milik orang lain).
 */
class Laptop extends BaseController
{
    private function model(): LaptopRequestModel
    {
        return model(LaptopRequestModel::class);
    }

    private function mine(int $id): array
    {
        $r = $this->model()->where('id', $id)->where('user_id', auth()->id())->first();

        return $r ?? throw PageNotFoundException::forPageNotFound();
    }

    public function index(): string
    {
        $rows  = $this->model()->where('user_id', auth()->id())->orderBy('id', 'DESC')->findAll(100);
        $stats = array_fill_keys(array_keys(S::STATUSES), 0);
        foreach ($rows as $r) {
            $stats[$r['status']] = ($stats[$r['status']] ?? 0) + 1;
        }

        return view('laptop/index', ['rows' => $rows, 'stats' => $stats]);
    }

    public function new(): string
    {
        return view('laptop/form', ['u' => auth()->user()]);
    }

    public function create()
    {
        $rules = [
            'staff_type'     => 'required|in_list[' . implode(',', array_keys(S::STAFF_TYPES)) . ']',
            'department'     => 'required|min_length[2]|max_length[120]',
            'identifier'     => 'permit_empty|max_length[40]',
            'usage_type'     => 'required|in_list[' . implode(',', array_keys(S::USAGE_TYPES)) . ']',
            'reason'         => 'required|min_length[30]|max_length[3000]',
            'current_device' => 'permit_empty|max_length[255]',
            'needed_by'      => 'permit_empty|valid_date[Y-m-d]',
        ];
        $messages = [
            'reason' => ['min_length' => 'Alasan minimal 30 karakter agar Admin dapat menilai kebutuhan Anda.'],
        ];
        if (! $this->validate($rules, $messages)) {
            return redirect()->back()->withInput()->with('errors', $this->validator->getErrors());
        }
        $needed = (string) $this->request->getPost('needed_by');
        if ($needed !== '' && $needed < date('Y-m-d')) {
            return redirect()->back()->withInput()->with('error', 'Tanggal dibutuhkan tidak boleh di masa lalu.');
        }

        $user = auth()->user();
        $data = [
            'request_number'       => (new S())->nextRequestNumber(),
            'user_id'              => $user->id,
            'requester_name'       => display_name($user),
            'requester_email'      => (string) $user->email,
            'requester_identifier' => trim((string) $this->request->getPost('identifier')) ?: ($user->identifier ?: null),
            'department'           => trim((string) $this->request->getPost('department')),
            'staff_type'           => (string) $this->request->getPost('staff_type'),
            'usage_type'           => (string) $this->request->getPost('usage_type'),
            'reason'               => trim((string) $this->request->getPost('reason')),
            'current_device'       => trim((string) $this->request->getPost('current_device')) ?: null,
            'needed_by'            => $needed ?: null,
            'status'               => 'submitted',
        ];
        $id = $this->model()->insert($data);
        (new Notifier())->laptopSubmitted($data + ['id' => $id]);

        return redirect()->to('/laptop/' . $id)->with('success', "Permintaan {$data['request_number']} terkirim. Admin akan memverifikasi spesifikasi yang sesuai.");
    }

    public function show(int $id): string
    {
        $r = $this->mine($id);

        return view('laptop/show', ['r' => $r, 'svc' => new S()]);
    }

    public function cancel(int $id)
    {
        $r = $this->mine($id);
        if (! (new S())->canCancel($r)) {
            return redirect()->to('/laptop/' . $id)->with('error', 'Permintaan yang sudah diputuskan tidak dapat dibatalkan.');
        }
        $this->model()->update($id, ['status' => 'cancelled']);

        return redirect()->to('/laptop/' . $id)->with('success', 'Permintaan dibatalkan.');
    }

    /** Unduh surat rekomendasi: pemohon pemilik atau peninjau (Admin/Superadmin). */
    public function letter(int $id)
    {
        $user = auth()->user();
        $r    = $this->model()->find($id);
        if ($r === null || ! ((int) $r['user_id'] === (int) $user->id || $user->can('laptop.review'))) {
            throw PageNotFoundException::forPageNotFound();
        }
        if (! (new S())->canExportLetter($r)) {
            return redirect()->back()->with('error', 'Surat rekomendasi hanya tersedia untuk permintaan yang sudah disetujui.');
        }

        $pdf  = (new LetterPdf())->render($r);
        $name = 'Surat-Rekomendasi-' . preg_replace('/[^A-Za-z0-9-]/', '-', $r['request_number']) . '.pdf';

        return $this->response
            ->setContentType('application/pdf')
            ->setHeader('Content-Disposition', ($this->request->getGet('dl') === '1' ? 'attachment' : 'inline') . '; filename="' . $name . '"')
            ->setHeader('Cache-Control', 'private, no-store')
            ->setHeader('X-Content-Type-Options', 'nosniff')
            ->setBody($pdf);
    }

    /** Halaman publik verifikasi keaslian surat (data minimal, sesuai UU PDP). */
    public function verify(string $code): string
    {
        $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code));
        $r    = strlen($code) === 20 ? $this->model()->where('verify_code', $code)->where('status', 'approved')->first() : null;

        return view('laptop/verify', ['r' => $r, 'code' => $code, 'now' => Time::now()]);
    }
}
