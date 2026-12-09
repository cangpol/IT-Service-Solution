<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Libraries\AttachmentService;
use App\Libraries\Notifier;
use App\Libraries\SpamGuard;
use App\Libraries\TicketService;
use App\Models\CategoryModel;
use App\Models\KbModel;

class Submit extends BaseController
{
    public function form()
    {
        session()->set('form_at', time()); // dipakai untuk mendeteksi bot (submit instan)
        $u = auth()->loggedIn() ? auth()->user() : null;
        if ($u !== null && $u->inGroup('lecturer')) {
            return redirect()->to('/dosen/lapor');
        }
        return view('submit/form', [
            'isDosen'       => $u !== null && $u->inGroup('lecturer'),
            'categories'    => model(CategoryModel::class)->where('is_active', 1)->orderBy('name')->findAll(),
            'kb'            => model(KbModel::class)->where('is_published', 1)->orderBy('views', 'DESC')->findAll(4),
            'announcements' => model(\App\Models\AnnouncementModel::class)->activeList(),
        ]);
    }

    public function create()
    {
        $rules = [
            'title'                => 'required|min_length[5]|max_length[200]',
            'description'          => 'required|min_length[10]|max_length[5000]',
            'category_id'          => 'required|is_natural_no_zero',
            'requester_name'       => 'permit_empty|min_length[3]|max_length[120]',
            'requester_email'      => 'permit_empty|valid_email|max_length[190]',
            'requester_phone'      => 'permit_empty|regex_match[/^[0-9+\-\s()]{6,30}$/]',
            'requester_identifier' => 'permit_empty|max_length[40]',
            'location'             => 'permit_empty|max_length[150]',
            'ticket_type'          => 'permit_empty|in_list[incident,service_request]',
            'urgency'              => 'permit_empty|in_list[low,medium,high]',
            'privacy_consent'      => 'required',
        ];
        $user = auth()->loggedIn() ? auth()->user() : null;
        if ($user === null) {
            $rules['requester_name']  = 'required|min_length[3]|max_length[120]';
            $rules['requester_email'] = 'required|valid_email|max_length[190]';
        }
        if (! $this->validate($rules)) {
            return redirect()->back()->withInput()->with('errors', $this->validator->getErrors());
        }
        // Honeypot sisi-server: bot mengisi kolom tersembunyi ini.
        if ((string) $this->request->getPost('website') !== '') {
            return redirect()->to('/submit/done');
        }

        $cat = model(CategoryModel::class)->where('is_active', 1)->find((int) $this->request->getPost('category_id'));
        if ($cat === null) {
            return redirect()->back()->withInput()->with('errors', ['category_id' => 'Kategori tidak valid.']);
        }

        $p = fn (string $k) => trim((string) $this->request->getPost($k)) ?: null;

        $title = trim((string) $this->request->getPost('title'));
        $desc  = trim((string) $this->request->getPost('description'));
        $name  = $user ? display_name($user) : $p('requester_name');
        $email = strtolower($user ? $user->email : (string) $p('requester_email'));
        $ip    = $this->request->getIPAddress();

        $guard    = new SpamGuard();
        $formAt   = session()->get('form_at');
        $filled   = $formAt ? time() - (int) $formAt : null;
        $isDosen  = $user !== null && $user->inGroup('lecturer');
        $rejected = $guard->reject($email, $ip, $title, $filled, $user !== null);
        if ($rejected !== null) {
            return redirect()->back()->withInput()->with('error', $rejected);
        }
        $spam = $guard->score($title, $desc, $email, $p('requester_phone'));

        $result = (new TicketService())->create([
            'title'                => $title,
            'description'          => $desc,
            'category_id'          => (int) $cat['id'],
            'ticket_type'          => $p('ticket_type') ?? 'incident',
            'urgency'              => $p('urgency') ?? 'medium',
            'requester_user_id'    => $user?->id,
            // Pengguna login: identitas diambil dari akun, bukan dari form.
            'requester_name'       => $name,
            'requester_email'      => $email,
            'requester_phone'      => $p('requester_phone') ?? ($user?->phone ?: null),
            'requester_identifier' => $p('requester_identifier') ?? ($user?->identifier ?: null),
            'reporter_type'        => $isDosen ? 'dosen' : 'umum', // tidak pernah dari input form
            'location'             => $p('location'),
            'submit_ip'            => $ip,
            'privacy_accepted_at'  => \CodeIgniter\I18n\Time::now()->toDateTimeString(),
            'spam_score'           => $spam['score'],
            'spam_flags'           => $spam['flags'] ? mb_substr(implode('; ', $spam['flags']), 0, 255) : null,
        ]);
        session()->remove('form_at');

        $err = (new AttachmentService())->store($this->uploadedFiles(), (int) $result['ticket']['id'], null);
        // Tiket mencurigakan tidak dikirimi email (mencegah sistem dipakai untuk mengirim spam).
        if ($spam['score'] < SpamGuard::THRESHOLD) {
            $notifier = new Notifier();
            $notifier->ticketCreated($result['ticket'], $result['token']);
            $notifier->staffNewTicket($result['ticket']);
        }

        // Token hanya ditampilkan sekali lewat flash.
        return redirect()->to('/submit/done')->with('created', [
            'number' => $result['ticket']['ticket_number'], 'token' => $result['token'], 'upload_error' => $err,
        ]);
    }

    public function done()
    {
        $created = session()->getFlashdata('created');
        if ($created === null) {
            return redirect()->to('/submit');
        }

        return view('submit/done', ['created' => $created]);
    }
}
