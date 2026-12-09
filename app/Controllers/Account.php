<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\UserModel;

class Account extends BaseController
{
    public function index(): string
    {
        return view('account/index', ['forced' => auth()->user()->requiresPasswordReset()]);
    }

    public function password()
    {
        $user  = auth()->user();
        $rules = [
            'current'  => 'required',
            'password' => 'required|min_length[10]|max_length[128]|strong_password[]',
            'confirm'  => 'required|matches[password]',
        ];
        if (! $this->validate($rules)) {
            return redirect()->back()->with('errors', $this->validator->getErrors());
        }

        $check = auth()->check(['email' => $user->email, 'password' => (string) $this->request->getPost('current')]);
        if (! $check->isOK()) {
            return redirect()->back()->with('errors', ['current' => 'Password saat ini salah.']);
        }

        $user->fill(['password' => (string) $this->request->getPost('password')]);
        model(UserModel::class)->save($user);
        $user->undoForcePasswordReset();

        return redirect()->to('/dashboard')->with('success', 'Password berhasil diganti.');
    }
}
