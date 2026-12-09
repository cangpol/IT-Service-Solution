<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Libraries\TicketService;
use App\Models\CategoryModel;
use App\Models\KbModel;
use App\Models\TicketModel;

/** Portal dosen: login khusus, daftar tiket milik dosen, dan form lapor kendala. */
class Dosen extends BaseController
{
    public function login()
    {
        if (auth()->loggedIn()) {
            return redirect()->to(auth()->user()->inGroup('lecturer') ? '/dosen' : '/dashboard');
        }

        return view('dosen/login');
    }

    /** Mengembalikan redirect bila pengguna belum login / bukan dosen, null bila boleh lanjut. */
    private function gate()
    {
        if (! auth()->loggedIn()) {
            return redirect()->to('/dosen/login')->with('error', 'Silakan masuk terlebih dahulu.');
        }
        if (! auth()->user()->inGroup('lecturer')) {
            return redirect()->to('/dashboard');
        }

        return null;
    }

    public function index()
    {
        if ($r = $this->gate()) {
            return $r;
        }
        $model = model(TicketModel::class);
        $mine  = fn () => $model->where('requester_user_id', auth()->id());

        $all   = $mine()->orderBy('id', 'DESC')->findAll(200);
        $stats = ['total' => count($all), 'proses' => 0, 'tangani' => 0, 'diperbaiki' => 0, 'selesai' => 0];
        foreach ($all as $t) {
            match ($t['status']) {
                'open' => $stats['proses']++,
                'in_progress', 'pending' => $stats['tangani']++,
                'resolved' => $stats['diperbaiki']++,
                'closed' => $stats['selesai']++,
                default => null,
            };
        }

        return view('dosen/index', [
            'tickets'    => array_slice($all, 0, 30),
            'stats'      => $stats,
            'categories' => array_column(model(CategoryModel::class)->findAll(), 'name', 'id'),
        ]);
    }

    public function lapor()
    {
        if ($r = $this->gate()) {
            return $r;
        }
        session()->set('form_at', time());

        return view('dosen/lapor', [
            'categories'    => model(CategoryModel::class)->where('is_active', 1)->orderBy('name')->findAll(),
            'kb'            => model(KbModel::class)->where('is_published', 1)->orderBy('views', 'DESC')->findAll(4),
            'announcements' => model(\App\Models\AnnouncementModel::class)->activeList(),
        ]);
    }
}
