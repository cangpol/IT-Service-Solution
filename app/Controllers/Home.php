<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\AnnouncementModel;
use App\Models\KbModel;

class Home extends BaseController
{
    public function index(): string
    {
        return view('home', [
            'articles'      => model(KbModel::class)->where('is_published', 1)->orderBy('views', 'DESC')->findAll(3),
            'announcements' => model(AnnouncementModel::class)->activeList(),
        ]);
    }
}
