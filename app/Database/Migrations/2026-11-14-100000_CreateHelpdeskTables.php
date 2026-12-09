<?php

declare(strict_types=1);

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class CreateHelpdeskTables extends Migration
{
    public function up(): void
    {
        // ---- Kolom tambahan untuk tabel users milik Shield ----
        $this->forge->addColumn('users', [
            'full_name'  => ['type' => 'VARCHAR', 'constraint' => 120, 'null' => true],
            'identifier' => ['type' => 'VARCHAR', 'constraint' => 40, 'null' => true],
            'department' => ['type' => 'VARCHAR', 'constraint' => 120, 'null' => true],
            'phone'      => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
        ]);

        // ---- Kategori ----
        $this->forge->addField([
            'id'          => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'name'        => ['type' => 'VARCHAR', 'constraint' => 100],
            'description' => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
            'is_active'   => ['type' => 'TINYINT', 'constraint' => 1, 'default' => 1],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->createTable('categories');

        // ---- Kebijakan SLA per prioritas ----
        $this->forge->addField([
            'id'                 => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'priority'           => ['type' => 'VARCHAR', 'constraint' => 10],
            'response_minutes'   => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true],
            'resolution_minutes' => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addUniqueKey('priority');
        $this->forge->createTable('sla_policies');

        // ---- Penghitung nomor tiket per tahun ----
        $this->forge->addField([
            'year'        => ['type' => 'INT', 'constraint' => 4],
            'last_number' => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'default' => 0],
        ]);
        $this->forge->addKey('year', true);
        $this->forge->createTable('ticket_counters');

        // ---- Tiket ----
        $this->forge->addField([
            'id'                   => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'ticket_number'        => ['type' => 'VARCHAR', 'constraint' => 24],
            'tracking_token_hash'  => ['type' => 'CHAR', 'constraint' => 64],
            'title'                => ['type' => 'VARCHAR', 'constraint' => 200],
            'description'          => ['type' => 'TEXT'],
            'category_id'          => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true],
            'priority'             => ['type' => 'VARCHAR', 'constraint' => 10, 'default' => 'medium'],
            'status'               => ['type' => 'VARCHAR', 'constraint' => 20, 'default' => 'open'],
            'requester_user_id'    => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'null' => true],
            'requester_name'       => ['type' => 'VARCHAR', 'constraint' => 120],
            'requester_email'      => ['type' => 'VARCHAR', 'constraint' => 190],
            'requester_phone'      => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
            'requester_identifier' => ['type' => 'VARCHAR', 'constraint' => 40, 'null' => true],
            'location'             => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
            'assigned_to'          => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'null' => true],
            'response_due_at'      => ['type' => 'DATETIME', 'null' => true],
            'resolution_due_at'    => ['type' => 'DATETIME', 'null' => true],
            'sla_paused_at'        => ['type' => 'DATETIME', 'null' => true],
            'first_response_at'    => ['type' => 'DATETIME', 'null' => true],
            'resolved_at'          => ['type' => 'DATETIME', 'null' => true],
            'closed_at'            => ['type' => 'DATETIME', 'null' => true],
            'is_spam'              => ['type' => 'TINYINT', 'constraint' => 1, 'default' => 0],
            'spam_reason'          => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
            'submit_ip'            => ['type' => 'VARCHAR', 'constraint' => 45, 'null' => true],
            'created_at'           => ['type' => 'DATETIME', 'null' => true],
            'updated_at'           => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addUniqueKey('ticket_number');
        $this->forge->addKey('status');
        $this->forge->addKey('priority');
        $this->forge->addKey('assigned_to');
        $this->forge->addKey('requester_user_id');
        $this->forge->addKey('category_id');
        $this->forge->createTable('tickets');

        // ---- Pesan (balasan publik & catatan internal) ----
        $this->forge->addField([
            'id'          => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'ticket_id'   => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true],
            'user_id'     => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'null' => true],
            'sender_name' => ['type' => 'VARCHAR', 'constraint' => 120],
            'sender_type' => ['type' => 'VARCHAR', 'constraint' => 10], // requester | staff
            'body'        => ['type' => 'TEXT'],
            'is_internal' => ['type' => 'TINYINT', 'constraint' => 1, 'default' => 0],
            'created_at'  => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addKey('ticket_id');
        $this->forge->createTable('ticket_messages');

        // ---- Riwayat kejadian tiket ----
        $this->forge->addField([
            'id'         => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'ticket_id'  => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true],
            'actor_name' => ['type' => 'VARCHAR', 'constraint' => 120],
            'event'      => ['type' => 'VARCHAR', 'constraint' => 40],
            'detail'     => ['type' => 'VARCHAR', 'constraint' => 500, 'null' => true],
            'created_at' => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addKey('ticket_id');
        $this->forge->createTable('ticket_events');

        // ---- Lampiran ----
        $this->forge->addField([
            'id'            => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'ticket_id'     => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true],
            'message_id'    => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'null' => true],
            'original_name' => ['type' => 'VARCHAR', 'constraint' => 190],
            'stored_name'   => ['type' => 'VARCHAR', 'constraint' => 80],
            'mime'          => ['type' => 'VARCHAR', 'constraint' => 100],
            'size'          => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true],
            'is_internal'   => ['type' => 'TINYINT', 'constraint' => 1, 'default' => 0],
            'created_at'    => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addKey('ticket_id');
        $this->forge->createTable('attachments');

        // ---- CSAT ----
        $this->forge->addField([
            'id'         => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'ticket_id'  => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true],
            'rating'     => ['type' => 'TINYINT', 'constraint' => 1],
            'comment'    => ['type' => 'VARCHAR', 'constraint' => 500, 'null' => true],
            'created_at' => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addUniqueKey('ticket_id');
        $this->forge->createTable('feedback');

        // ---- Knowledge base ----
        $this->forge->addField([
            'id'           => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'title'        => ['type' => 'VARCHAR', 'constraint' => 200],
            'category'     => ['type' => 'VARCHAR', 'constraint' => 100],
            'excerpt'      => ['type' => 'VARCHAR', 'constraint' => 300],
            'body'         => ['type' => 'TEXT'],
            'is_published' => ['type' => 'TINYINT', 'constraint' => 1, 'default' => 1],
            'views'        => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'default' => 0],
            'created_at'   => ['type' => 'DATETIME', 'null' => true],
            'updated_at'   => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->createTable('kb_articles');

        // ---- Audit log aksi administratif ----
        $this->forge->addField([
            'id'         => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'auto_increment' => true],
            'actor_id'   => ['type' => 'INT', 'constraint' => 10, 'unsigned' => true, 'null' => true],
            'actor_name' => ['type' => 'VARCHAR', 'constraint' => 120],
            'action'     => ['type' => 'VARCHAR', 'constraint' => 60],
            'target'     => ['type' => 'VARCHAR', 'constraint' => 190, 'null' => true],
            'ip_address' => ['type' => 'VARCHAR', 'constraint' => 45, 'null' => true],
            'created_at' => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->createTable('audit_logs');
    }

    public function down(): void
    {
        foreach (['audit_logs', 'kb_articles', 'feedback', 'attachments', 'ticket_events', 'ticket_messages', 'tickets', 'ticket_counters', 'sla_policies', 'categories'] as $t) {
            $this->forge->dropTable($t, true);
        }
        $this->forge->dropColumn('users', 'full_name,identifier,department,phone');
    }
}
