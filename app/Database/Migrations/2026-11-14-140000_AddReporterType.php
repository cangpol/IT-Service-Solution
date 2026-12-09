<?php

declare(strict_types=1);

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddReporterType extends Migration
{
    public function up(): void
    {
        // 'dosen' = dilaporkan oleh akun berperan Dosen (diisi server); 'umum' = pelaporan umum.
        $this->forge->addColumn('tickets', [
            'reporter_type' => ['type' => 'VARCHAR', 'constraint' => 10, 'default' => 'umum'],
        ]);
        $this->db->query('CREATE INDEX tickets_reporter_type_idx ON tickets (reporter_type)');
    }

    public function down(): void
    {
        $this->db->query('DROP INDEX tickets_reporter_type_idx ON tickets');
        $this->forge->dropColumn('tickets', 'reporter_type');
    }
}
