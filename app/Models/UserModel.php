<?php

declare(strict_types=1);

namespace App\Models;

use CodeIgniter\Shield\Models\UserModel as ShieldUserModel;

class UserModel extends ShieldUserModel
{
    protected function initialize(): void
    {
        parent::initialize();

        $this->allowedFields = [
            ...$this->allowedFields,
            'full_name',
            'identifier',
            'department',
            'phone',
        ];
    }

    /** Teknisi & admin yang aktif, untuk dropdown penugasan. */
    public function staffList(): array
    {
        $ids = db_connect()->table('auth_groups_users')
            ->select('user_id')->whereIn('group', ['superadmin', 'admin', 'technician'])
            ->get()->getResultArray();
        $ids = array_column($ids, 'user_id');
        if ($ids === []) {
            return [];
        }

        return $this->builder()->select('users.id, users.full_name, users.username')
            ->whereIn('users.id', $ids)->where('users.active', 1)->where('users.deleted_at', null)
            ->orderBy('users.full_name')->get()->getResultArray();
    }
}
