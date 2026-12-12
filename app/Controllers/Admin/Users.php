<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Controllers\BaseController;
use App\Models\AuditModel;
use App\Models\UserModel;
use CodeIgniter\Exceptions\PageNotFoundException;
use CodeIgniter\I18n\Time;
use CodeIgniter\Shield\Entities\User;

class Users extends BaseController
{
    /** Peran urut dari terendah. Kunci = grup Shield (lihat Config\AuthGroups). */
    public const ROLES = ['user' => 'Mahasiswa', 'lecturer' => 'Dosen/Tendik', 'technician' => 'Teknisi', 'admin' => 'Admin', 'superadmin' => 'Superadmin'];

    /** Peran yang hanya boleh diberikan/dikelola oleh Superadmin. */
    public const ELEVATED = ['admin', 'superadmin'];

    private function record(string $action, string $target): void
    {
        model(AuditModel::class)->insert([
            'actor_id' => auth()->id(), 'actor_name' => display_name(auth()->user()),
            'action' => $action, 'target' => $target, 'ip_address' => $this->request->getIPAddress(),
            'created_at' => Time::now()->toDateTimeString(),
        ]);
    }

    private function randomPassword(): string
    {
        $a = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $p = '';
        for ($i = 0; $i < 14; $i++) {
            $p .= $a[random_int(0, strlen($a) - 1)];
        }

        return $p . '#7';
    }

    /** Jumlah superadmin aktif (tidak diblokir). */
    private function activeSuperadmins(): int
    {
        return (int) db_connect()->table('auth_groups_users g')
            ->join('users u', 'u.id = g.user_id')
            ->where('g.group', 'superadmin')->where('u.deleted_at', null)->groupStart()->where('u.status', null)->orWhere('u.status !=', 'banned')->groupEnd()
            ->countAllResults();
    }

    private function isSuperadmin(User $u): bool
    {
        return in_array('superadmin', $u->getGroups() ?? [], true);
    }

    private function isElevated(User $u): bool
    {
        return array_intersect(self::ELEVATED, $u->getGroups() ?? []) !== [];
    }

    private function canElevate(): bool
    {
        return auth()->user()->can('roles.elevated');
    }

    /** Peran yang boleh dipilih oleh pengguna yang sedang login. */
    private function assignableRoles(): array
    {
        return $this->canElevate() ? self::ROLES : array_diff_key(self::ROLES, array_flip(self::ELEVATED));
    }

    /** Admin biasa tidak boleh mengubah, mereset, atau menghapus akun Admin/Superadmin. */
    private function guardTarget(User $u): void
    {
        if ($this->isElevated($u) && ! $this->canElevate() && (int) $u->id !== (int) auth()->id()) {
            throw PageNotFoundException::forPageNotFound();
        }
    }

    public function index(): string
    {
        $users = model(UserModel::class)->withIdentities()->withGroups()->orderBy('id')->findAll();

        return view('admin/users/index', ['users' => $users, 'roles' => self::ROLES, 'canElevate' => $this->canElevate()]);
    }

    public function new(): string
    {
        return view('admin/users/form', ['u' => null, 'roles' => $this->assignableRoles()]);
    }

    public function create()
    {
        $rules = [
            'full_name'  => 'required|min_length[3]|max_length[120]',
            'email'      => 'required|valid_email|max_length[190]|is_unique[auth_identities.secret]',
            'role'       => 'required|in_list[' . implode(',', array_keys($this->assignableRoles())) . ']',
            'identifier' => 'permit_empty|max_length[40]',
            'department' => 'permit_empty|max_length[120]',
            'phone'      => 'permit_empty|max_length[30]',
        ];
        if (! $this->validate($rules)) {
            return redirect()->back()->withInput()->with('errors', $this->validator->getErrors());
        }

        $users = model(UserModel::class);
        $email = strtolower(trim((string) $this->request->getPost('email')));
        $base  = preg_replace('/[^a-z0-9._-]/', '', strstr($email, '@', true)) ?: 'user';
        $name  = $base;
        for ($i = 1; $users->withDeleted()->where('username', $name)->first() !== null; $i++) {
            $name = $base . $i;
        }

        $temp = $this->randomPassword();
        $user = new User([
            'username'   => $name, 'email' => $email, 'password' => $temp,
            'full_name'  => trim((string) $this->request->getPost('full_name')),
            'identifier' => trim((string) $this->request->getPost('identifier')) ?: null,
            'department' => trim((string) $this->request->getPost('department')) ?: null,
            'phone'      => trim((string) $this->request->getPost('phone')) ?: null,
        ]);
        $users->save($user);
        $user = $users->findById($users->getInsertID());
        $user->activate();
        $user->syncGroups((string) $this->request->getPost('role'));
        $user->forcePasswordReset(); // wajib ganti password saat login pertama
        $this->record('user.create', $email . ' (' . $this->request->getPost('role') . ')');

        return redirect()->to('/admin/users')->with('success', "Akun dibuat. Password sementara (tampil sekali): {$temp}");
    }

    private function find(int $id): User
    {
        $u = model(UserModel::class)->withIdentities()->withGroups()->findById($id);

        return $u ?? throw PageNotFoundException::forPageNotFound();
    }

    public function edit(int $id): string
    {
        $u = $this->find($id);
        $this->guardTarget($u);

        return view('admin/users/form', ['u' => $u, 'roles' => $this->assignableRoles() + array_intersect_key(self::ROLES, array_flip($u->getGroups() ?? []))]);
    }

    public function update(int $id)
    {
        $u = $this->find($id);
        $this->guardTarget($u);
        $self = (int) $u->id === (int) auth()->id();
        // Peran akun sendiri tidak dapat diubah, jadi validasi memakai peran saat ini.
        $allowed = $self ? array_intersect_key(self::ROLES, array_flip($u->getGroups() ?? [])) : $this->assignableRoles();
        if (! $this->validate([
            'full_name'  => 'required|min_length[3]|max_length[120]',
            'role'       => 'required|in_list[' . implode(',', array_keys($allowed)) . ']',
            'identifier' => 'permit_empty|max_length[40]',
            'department' => 'permit_empty|max_length[120]',
            'phone'      => 'permit_empty|max_length[30]',
        ])) {
            return redirect()->back()->withInput()->with('errors', $this->validator->getErrors());
        }

        $role   = (string) $this->request->getPost('role');
        $active = (bool) $this->request->getPost('active');
        if ($self && (! in_array($role, $u->getGroups() ?? [], true) || ! $active)) {
            return redirect()->back()->withInput()->with('error', 'Anda tidak dapat mengubah peran atau menonaktifkan akun Anda sendiri.');
        }
        if ($this->isSuperadmin($u) && ($role !== 'superadmin' || ! $active) && $this->activeSuperadmins() <= 1) {
            return redirect()->back()->withInput()->with('error', 'Harus tersisa minimal satu Superadmin aktif.');
        }

        $u->fill([
            'full_name'  => trim((string) $this->request->getPost('full_name')),
            'identifier' => trim((string) $this->request->getPost('identifier')) ?: null,
            'department' => trim((string) $this->request->getPost('department')) ?: null,
            'phone'      => trim((string) $this->request->getPost('phone')) ?: null,
        ]);
        model(UserModel::class)->save($u);
        $u->syncGroups($role);
        $active ? ($u->isBanned() ? $u->unBan() : null) : $u->ban('Dinonaktifkan oleh administrator');
        $this->record('user.update', $u->email . " role={$role} aktif=" . (int) $active);

        return redirect()->to('/admin/users')->with('success', 'Akun diperbarui.');
    }

    public function reset(int $id)
    {
        $u = $this->find($id);
        $this->guardTarget($u);
        $temp = $this->randomPassword();
        $u->fill(['password' => $temp]);
        model(UserModel::class)->save($u);
        $u->forcePasswordReset();
        $this->record('user.reset_password', $u->email);

        return redirect()->to('/admin/users')->with('success', "Password sementara untuk {$u->email} (tampil sekali): {$temp}");
    }

    public function delete(int $id)
    {
        $u = $this->find($id);
        $this->guardTarget($u);
        if ((int) $u->id === (int) auth()->id()) {
            return redirect()->to('/admin/users')->with('error', 'Anda tidak dapat menghapus akun Anda sendiri.');
        }
        if ($this->isSuperadmin($u) && ! $u->isBanned() && $this->activeSuperadmins() <= 1) {
            return redirect()->to('/admin/users')->with('error', 'Harus tersisa minimal satu Superadmin aktif.');
        }

        $db = db_connect();
        $db->transStart();
        // Tiket tetap tersimpan (nama/email pelapor sudah disalin di tiket); hanya tautan akun dilepas.
        $db->table('tickets')->where('requester_user_id', $id)->update(['requester_user_id' => null]);
        $db->table('tickets')->where('assigned_to', $id)->update(['assigned_to' => null]);
        // Permintaan laptop tetap tersimpan (identitas pemohon disalin), tautan akun dilepas.
        $db->table('laptop_requests')->where('user_id', $id)->update(['user_id' => null]);
        $db->table('laptop_requests')->where('reviewed_by', $id)->update(['reviewed_by' => null]);
        $db->table('auth_groups_users')->where('user_id', $id)->delete();
        $db->table('auth_identities')->where('user_id', $id)->delete();
        $db->table('auth_logins')->where('user_id', $id)->delete();
        $db->table('auth_remember_tokens')->where('user_id', $id)->delete();
        $db->table('users')->where('id', $id)->delete();
        $db->transComplete();
        if (! $db->transStatus()) {
            return redirect()->to('/admin/users')->with('error', 'Akun gagal dihapus.');
        }
        $this->record('user.delete', $u->email);

        return redirect()->to('/admin/users')->with('success', 'Akun dihapus.');
    }

    public function audit(): string
    {
        return view('admin/audit', ['logs' => model(AuditModel::class)->orderBy('id', 'DESC')->findAll(200)]);
    }
}
