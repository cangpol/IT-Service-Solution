<?php

declare(strict_types=1);

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

/**
 * Penyesuaian standar ITIL v4, SLA jam kerja, UU PDP, pengumuman layanan, dan feedback KB.
 */
class EnhanceHelpdeskStandards extends Migration
{
    public function up(): void
    {
        $this->forge->addColumn('tickets', [
            'sla_paused_seconds'  => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'default' => 0, 'after' => 'sla_paused_at'],
            'sla_alerted_at'      => ['type' => 'DATETIME', 'null' => true, 'after' => 'sla_paused_seconds'],
            'ticket_type'         => ['type' => 'VARCHAR', 'constraint' => 20, 'default' => 'incident', 'after' => 'category_id'],
            'urgency'             => ['type' => 'VARCHAR', 'constraint' => 10, 'default' => 'medium', 'after' => 'ticket_type'],
            'privacy_accepted_at' => ['type' => 'DATETIME', 'null' => true, 'after' => 'submit_ip'],
        ]);

        $this->forge->addColumn('kb_articles', [
            'helpful_yes' => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'default' => 0, 'after' => 'views'],
            'helpful_no'  => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'default' => 0, 'after' => 'helpful_yes'],
        ]);

        $this->forge->addField([
            'id'         => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'title'      => ['type' => 'VARCHAR', 'constraint' => 200],
            'message'    => ['type' => 'TEXT'],
            'severity'   => ['type' => 'VARCHAR', 'constraint' => 20, 'default' => 'warning'], // info | warning | critical
            'is_active'  => ['type' => 'TINYINT', 'constraint' => 1, 'default' => 1],
            'created_by' => ['type' => 'VARCHAR', 'constraint' => 120],
            'created_at' => ['type' => 'DATETIME', 'null' => true],
            'updated_at' => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addKey('is_active');
        $this->forge->createTable('service_announcements');
    }

    public function down(): void
    {
        $this->forge->dropTable('service_announcements', true);
        $this->forge->dropColumn('kb_articles', 'helpful_yes,helpful_no');
        $this->forge->dropColumn('tickets', 'sla_paused_seconds,sla_alerted_at,ticket_type,urgency,privacy_accepted_at');
    }
}
