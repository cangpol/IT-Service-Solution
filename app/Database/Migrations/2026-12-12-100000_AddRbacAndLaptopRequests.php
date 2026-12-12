<?php

declare(strict_types=1);

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

/**
 * RBAC lima peran (Superadmin, Admin, Teknisi, Dosen/Tendik, Mahasiswa) dan
 * alur permintaan laptop Dosen/Tendik -> verifikasi spesifikasi & persetujuan Admin
 * -> surat rekomendasi PDF bertanda tangan Kepala Biro IT.
 */
class AddRbacAndLaptopRequests extends Migration
{
    public function up(): void
    {
        $this->forge->addField([
            'id'                   => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'request_number'       => ['type' => 'VARCHAR', 'constraint' => 24],
            'user_id'              => ['type' => 'INT', 'constraint' => 11, 'unsigned' => true, 'null' => true],
            // Identitas pemohon disalin saat pengajuan, agar surat tetap utuh walau akun berubah/dihapus.
            'requester_name'       => ['type' => 'VARCHAR', 'constraint' => 120],
            'requester_email'      => ['type' => 'VARCHAR', 'constraint' => 190],
            'requester_identifier' => ['type' => 'VARCHAR', 'constraint' => 40, 'null' => true],
            'department'           => ['type' => 'VARCHAR', 'constraint' => 120],
            'staff_type'           => ['type' => 'VARCHAR', 'constraint' => 10],  // dosen | tendik
            'usage_type'           => ['type' => 'VARCHAR', 'constraint' => 30],
            'reason'               => ['type' => 'TEXT'],
            'current_device'       => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
            'needed_by'            => ['type' => 'DATE', 'null' => true],
            'status'               => ['type' => 'VARCHAR', 'constraint' => 20, 'default' => 'submitted'],
            // Spesifikasi yang ditetapkan Admin.
            'spec_tier'            => ['type' => 'VARCHAR', 'constraint' => 20, 'null' => true],
            'spec_cpu'             => ['type' => 'VARCHAR', 'constraint' => 160, 'null' => true],
            'spec_ram'             => ['type' => 'VARCHAR', 'constraint' => 80, 'null' => true],
            'spec_storage'         => ['type' => 'VARCHAR', 'constraint' => 80, 'null' => true],
            'spec_display'         => ['type' => 'VARCHAR', 'constraint' => 120, 'null' => true],
            'spec_gpu'             => ['type' => 'VARCHAR', 'constraint' => 120, 'null' => true],
            'spec_os'              => ['type' => 'VARCHAR', 'constraint' => 120, 'null' => true],
            'spec_other'           => ['type' => 'TEXT', 'null' => true],
            'spec_budget'          => ['type' => 'BIGINT', 'constraint' => 20, 'unsigned' => true, 'null' => true],
            'admin_note'           => ['type' => 'TEXT', 'null' => true],
            'reviewed_by'          => ['type' => 'INT', 'constraint' => 11, 'unsigned' => true, 'null' => true],
            'reviewed_by_name'     => ['type' => 'VARCHAR', 'constraint' => 120, 'null' => true],
            'verified_at'          => ['type' => 'DATETIME', 'null' => true],
            'decided_at'           => ['type' => 'DATETIME', 'null' => true],
            // Surat rekomendasi (terisi saat disetujui).
            'letter_number'        => ['type' => 'VARCHAR', 'constraint' => 60, 'null' => true],
            'letter_year'          => ['type' => 'INT', 'constraint' => 4, 'null' => true],
            'letter_seq'           => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'null' => true],
            'verify_code'          => ['type' => 'VARCHAR', 'constraint' => 32, 'null' => true],
            'signer_name'          => ['type' => 'VARCHAR', 'constraint' => 120, 'null' => true],
            'signer_nip'           => ['type' => 'VARCHAR', 'constraint' => 40, 'null' => true],
            'signer_title'         => ['type' => 'VARCHAR', 'constraint' => 160, 'null' => true],
            'signer_signature'     => ['type' => 'VARCHAR', 'constraint' => 120, 'null' => true],
            'created_at'           => ['type' => 'DATETIME', 'null' => true],
            'updated_at'           => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addUniqueKey('request_number');
        $this->forge->addUniqueKey('verify_code');
        $this->forge->addUniqueKey(['letter_year', 'letter_seq']);
        $this->forge->addKey('user_id');
        $this->forge->addKey('status');
        $this->forge->createTable('laptop_requests');

        // Instalasi lama: admin pertama (id terkecil) dijadikan Superadmin bila belum ada Superadmin.
        $db = $this->db;
        if ($db->table('auth_groups_users')->where('group', 'superadmin')->countAllResults() === 0) {
            $first = $db->table('auth_groups_users')->where('group', 'admin')->orderBy('user_id')->get(1)->getRowArray();
            if ($first) {
                $db->table('auth_groups_users')->where('id', $first['id'])->update(['group' => 'superadmin']);
            }
        }
    }

    public function down(): void
    {
        $this->forge->dropTable('laptop_requests', true);
        $this->db->table('auth_groups_users')->where('group', 'superadmin')->update(['group' => 'admin']);
    }
}
