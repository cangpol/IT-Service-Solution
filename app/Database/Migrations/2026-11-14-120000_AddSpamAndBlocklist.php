<?php

declare(strict_types=1);

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddSpamAndBlocklist extends Migration
{
    public function up(): void
    {
        $this->forge->addColumn('tickets', [
            'spam_score'  => ['type' => 'INT', 'constraint' => 5, 'unsigned' => true, 'default' => 0],
            'spam_flags'  => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
            // 0 = belum ditinjau, 1 = admin menyatakan sah (bukan spam)
            'spam_reviewed' => ['type' => 'TINYINT', 'constraint' => 1, 'default' => 0],
        ]);

        $this->forge->addField([
            'id'         => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'type'       => ['type' => 'VARCHAR', 'constraint' => 10], // email | ip
            'value'      => ['type' => 'VARCHAR', 'constraint' => 190],
            'reason'     => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
            'created_by' => ['type' => 'VARCHAR', 'constraint' => 120],
            'created_at' => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addUniqueKey(['type', 'value']);
        $this->forge->createTable('blocklist');
    }

    public function down(): void
    {
        $this->forge->dropTable('blocklist', true);
        $this->forge->dropColumn('tickets', 'spam_score,spam_flags,spam_reviewed');
    }
}
