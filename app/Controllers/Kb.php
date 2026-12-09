<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\KbModel;

class Kb extends BaseController
{
    public function index(): string
    {
        $q     = trim((string) $this->request->getGet('q'));
        $model = model(KbModel::class)->where('is_published', 1);
        if ($q !== '') {
            $model->groupStart()->like('title', $q)->orLike('excerpt', $q)->orLike('body', $q)->groupEnd();
        }

        return view('kb/index', ['articles' => $model->orderBy('title')->findAll(100), 'q' => $q]);
    }

    public function show(int $id): string
    {
        $model   = model(KbModel::class);
        $article = $model->where('is_published', 1)->find($id);
        if ($article === null) {
            throw \CodeIgniter\Exceptions\PageNotFoundException::forPageNotFound();
        }
        $model->update($id, ['views' => $article['views'] + 1]);

        return view('kb/show', ['a' => $article]);
    }

    /** Saran artikel KB otomatis untuk defleksi tiket saat pelapor mengetik judul. */
    public function suggest()
    {
        $q = trim((string) $this->request->getGet('q'));
        if (mb_strlen($q) < 3) {
            return $this->response->setJSON([]);
        }
        $rows = model(KbModel::class)
            ->select('id, title, excerpt')
            ->where('is_published', 1)
            ->groupStart()->like('title', $q)->orLike('excerpt', $q)->groupEnd()
            ->orderBy('views', 'DESC')
            ->findAll(4);

        return $this->response->setJSON($rows);
    }

    /** Umpan balik pembaca: apakah artikel membantu? */
    public function vote(int $id)
    {
        $model   = model(KbModel::class);
        $article = $model->where('is_published', 1)->find($id);
        if ($article === null) {
            throw \CodeIgniter\Exceptions\PageNotFoundException::forPageNotFound();
        }
        $votedKey = 'kb_voted_' . $id;
        if (session()->get($votedKey)) {
            return redirect()->to('/kb/' . $id)->with('info', 'Terima kasih, penilaian Anda untuk panduan ini sudah tercatat.');
        }
        $helpful = $this->request->getPost('helpful');
        if ($helpful === 'yes') {
            $model->update($id, ['helpful_yes' => ((int) $article['helpful_yes']) + 1]);
        } elseif ($helpful === 'no') {
            $model->update($id, ['helpful_no' => ((int) $article['helpful_no']) + 1]);
        }
        session()->set($votedKey, true);

        return redirect()->to('/kb/' . $id)->with('success', 'Terima kasih atas masukan Anda.');
    }
}
