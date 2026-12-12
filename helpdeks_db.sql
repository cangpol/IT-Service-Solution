-- =====================================================================
--  IT Helpdesk UPITRA  —  database  helpdeks_db
--  Untuk MariaDB 10.2+ / MySQL 5.7+ (Synology: paket MariaDB 10)
--  Cara impor (phpMyAdmin): pilih tab "Import" -> pilih berkas ini -> Go.
--  Aman diimpor ulang: memakai CREATE TABLE IF NOT EXISTS dan INSERT IGNORE.
--  Dibuat: 2026-11-14 13:50:50
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '+07:00';
SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';

CREATE DATABASE IF NOT EXISTS `helpdeks_db` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `helpdeks_db`;

-- ---------------------------------------------------------------------
--  1. Autentikasi (CodeIgniter Shield)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id`             int(11) unsigned NOT NULL AUTO_INCREMENT,
  `username`       varchar(30)  DEFAULT NULL,
  `status`         varchar(255) DEFAULT NULL,
  `status_message` varchar(255) DEFAULT NULL,
  `active`         tinyint(1)   NOT NULL DEFAULT 0,
  `last_active`    datetime     DEFAULT NULL,
  `created_at`     datetime     DEFAULT NULL,
  `updated_at`     datetime     DEFAULT NULL,
  `deleted_at`     datetime     DEFAULT NULL,
  `full_name`      varchar(120) DEFAULT NULL,
  `identifier`     varchar(40)  DEFAULT NULL,
  `department`     varchar(120) DEFAULT NULL,
  `phone`          varchar(30)  DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `auth_identities` (
  `id`           int(11) unsigned NOT NULL AUTO_INCREMENT,
  `user_id`      int(11) unsigned NOT NULL,
  `type`         varchar(255) NOT NULL,
  `name`         varchar(255) DEFAULT NULL,
  `secret`       varchar(255) NOT NULL,
  `secret2`      varchar(255) DEFAULT NULL,
  `expires`      datetime     DEFAULT NULL,
  `extra`        text         DEFAULT NULL,
  `force_reset`  tinyint(1)   NOT NULL DEFAULT 0,
  `last_used_at` datetime     DEFAULT NULL,
  `created_at`   datetime     DEFAULT NULL,
  `updated_at`   datetime     DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `type_secret` (`type`,`secret`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `auth_identities_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `auth_logins` (
  `id`         int(11) unsigned NOT NULL AUTO_INCREMENT,
  `ip_address` varchar(255) NOT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `id_type`    varchar(255) NOT NULL,
  `identifier` varchar(255) NOT NULL,
  `user_id`    int(11) unsigned DEFAULT NULL,
  `date`       datetime     NOT NULL,
  `success`    tinyint(1)   NOT NULL,
  PRIMARY KEY (`id`),
  KEY `id_type_identifier` (`id_type`,`identifier`),
  KEY `user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `auth_token_logins` (
  `id`         int(11) unsigned NOT NULL AUTO_INCREMENT,
  `ip_address` varchar(255) NOT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `id_type`    varchar(255) NOT NULL,
  `identifier` varchar(255) NOT NULL,
  `user_id`    int(11) unsigned DEFAULT NULL,
  `date`       datetime     NOT NULL,
  `success`    tinyint(1)   NOT NULL,
  PRIMARY KEY (`id`),
  KEY `id_type_identifier` (`id_type`,`identifier`),
  KEY `user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `auth_remember_tokens` (
  `id`              int(11) unsigned NOT NULL AUTO_INCREMENT,
  `selector`        varchar(255) NOT NULL,
  `hashedValidator` varchar(255) NOT NULL,
  `user_id`         int(11) unsigned NOT NULL,
  `expires`         datetime     NOT NULL,
  `created_at`      datetime     NOT NULL,
  `updated_at`      datetime     NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `selector` (`selector`),
  KEY `auth_remember_tokens_user_id_foreign` (`user_id`),
  CONSTRAINT `auth_remember_tokens_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `auth_groups_users` (
  `id`         int(11) unsigned NOT NULL AUTO_INCREMENT,
  `user_id`    int(11) unsigned NOT NULL,
  `group`      varchar(255) NOT NULL,
  `created_at` datetime     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `auth_groups_users_user_id_foreign` (`user_id`),
  CONSTRAINT `auth_groups_users_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `auth_permissions_users` (
  `id`         int(11) unsigned NOT NULL AUTO_INCREMENT,
  `user_id`    int(11) unsigned NOT NULL,
  `permission` varchar(255) NOT NULL,
  `created_at` datetime     NOT NULL,
  PRIMARY KEY (`id`),
  KEY `auth_permissions_users_user_id_foreign` (`user_id`),
  CONSTRAINT `auth_permissions_users_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `id`         int(9) unsigned NOT NULL AUTO_INCREMENT,
  `class`      varchar(255) NOT NULL,
  `key`        varchar(255) NOT NULL,
  `value`      text         DEFAULT NULL,
  `type`       varchar(31)  NOT NULL DEFAULT 'string',
  `context`    varchar(255) DEFAULT NULL,
  `created_at` datetime     NOT NULL,
  `updated_at` datetime     NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
--  2. Data helpdesk
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `categories` (
  `id`          int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name`        varchar(100) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `is_active`   tinyint(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sla_policies` (
  `id`                 int(10) unsigned NOT NULL AUTO_INCREMENT,
  `priority`           varchar(10) NOT NULL,
  `response_minutes`   int(10) unsigned NOT NULL,
  `resolution_minutes` int(10) unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `priority` (`priority`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ticket_counters` (
  `year`        int(4) NOT NULL,
  `last_number` int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tickets` (
  `id`                   int(10) unsigned NOT NULL AUTO_INCREMENT,
  `ticket_number`        varchar(24)  NOT NULL,
  `tracking_token_hash`  char(64)     NOT NULL,
  `title`                varchar(200) NOT NULL,
  `description`          text         NOT NULL,
  `category_id`          int(10) unsigned NOT NULL,
  `priority`             varchar(10)  NOT NULL DEFAULT 'medium',
  `status`               varchar(20)  NOT NULL DEFAULT 'open',
  `requester_user_id`    int(10) unsigned DEFAULT NULL,
  `requester_name`       varchar(120) NOT NULL,
  `requester_email`      varchar(190) NOT NULL,
  `requester_phone`      varchar(30)  DEFAULT NULL,
  `requester_identifier` varchar(40)  DEFAULT NULL,
  `location`             varchar(150) DEFAULT NULL,
  `assigned_to`          int(10) unsigned DEFAULT NULL,
  `response_due_at`      datetime DEFAULT NULL,
  `resolution_due_at`    datetime DEFAULT NULL,
  `sla_paused_at`        datetime DEFAULT NULL,
  `first_response_at`    datetime DEFAULT NULL,
  `resolved_at`          datetime DEFAULT NULL,
  `closed_at`            datetime DEFAULT NULL,
  `is_spam`              tinyint(1)   NOT NULL DEFAULT 0,
  `spam_reason`          varchar(255) DEFAULT NULL,
  `submit_ip`            varchar(45)  DEFAULT NULL,
  `created_at`           datetime DEFAULT NULL,
  `updated_at`           datetime DEFAULT NULL,
  `spam_score`           int(5) unsigned NOT NULL DEFAULT 0,
  `spam_flags`           varchar(255) DEFAULT NULL,
  `spam_reviewed`        tinyint(1)   NOT NULL DEFAULT 0,
  `reporter_type`        varchar(10)  NOT NULL DEFAULT 'umum',
  PRIMARY KEY (`id`),
  UNIQUE KEY `ticket_number` (`ticket_number`),
  KEY `status` (`status`),
  KEY `priority` (`priority`),
  KEY `assigned_to` (`assigned_to`),
  KEY `requester_user_id` (`requester_user_id`),
  KEY `category_id` (`category_id`),
  KEY `tickets_reporter_type_idx` (`reporter_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ticket_messages` (
  `id`          int(10) unsigned NOT NULL AUTO_INCREMENT,
  `ticket_id`   int(10) unsigned NOT NULL,
  `user_id`     int(10) unsigned DEFAULT NULL,
  `sender_name` varchar(120) NOT NULL,
  `sender_type` varchar(10)  NOT NULL,
  `body`        text         NOT NULL,
  `is_internal` tinyint(1)   NOT NULL DEFAULT 0,
  `created_at`  datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ticket_id` (`ticket_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ticket_events` (
  `id`         int(10) unsigned NOT NULL AUTO_INCREMENT,
  `ticket_id`  int(10) unsigned NOT NULL,
  `actor_name` varchar(120) NOT NULL,
  `event`      varchar(40)  NOT NULL,
  `detail`     varchar(500) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ticket_id` (`ticket_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lampiran: file fisik ada di folder aplikasi (writable/uploads); database hanya menyimpan nama file.
CREATE TABLE IF NOT EXISTS `attachments` (
  `id`            int(10) unsigned NOT NULL AUTO_INCREMENT,
  `ticket_id`     int(10) unsigned NOT NULL,
  `message_id`    int(10) unsigned DEFAULT NULL,
  `original_name` varchar(190) NOT NULL,
  `stored_name`   varchar(80)  NOT NULL,
  `mime`          varchar(100) NOT NULL,
  `size`          int(10) unsigned NOT NULL,
  `is_internal`   tinyint(1)   NOT NULL DEFAULT 0,
  `created_at`    datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ticket_id` (`ticket_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `feedback` (
  `id`         int(10) unsigned NOT NULL AUTO_INCREMENT,
  `ticket_id`  int(10) unsigned NOT NULL,
  `rating`     tinyint(1)   NOT NULL,
  `comment`    varchar(500) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ticket_id` (`ticket_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kb_articles` (
  `id`           int(10) unsigned NOT NULL AUTO_INCREMENT,
  `title`        varchar(200) NOT NULL,
  `category`     varchar(100) NOT NULL,
  `excerpt`      varchar(300) NOT NULL,
  `body`         text         NOT NULL,
  `is_published` tinyint(1)   NOT NULL DEFAULT 1,
  `views`        int(10) unsigned NOT NULL DEFAULT 0,
  `created_at`   datetime DEFAULT NULL,
  `updated_at`   datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id`         int(10) unsigned NOT NULL AUTO_INCREMENT,
  `actor_id`   int(10) unsigned DEFAULT NULL,
  `actor_name` varchar(120) NOT NULL,
  `action`     varchar(60)  NOT NULL,
  `target`     varchar(190) DEFAULT NULL,
  `ip_address` varchar(45)  DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `blocklist` (
  `id`         int(10) unsigned NOT NULL AUTO_INCREMENT,
  `type`       varchar(10)  NOT NULL,
  `value`      varchar(190) NOT NULL,
  `reason`     varchar(255) DEFAULT NULL,
  `created_by` varchar(120) NOT NULL,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `type_value` (`type`,`value`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Permintaan laptop Dosen/Tendik + surat rekomendasi (migrasi 2026-12-12-100000).
CREATE TABLE IF NOT EXISTS `laptop_requests` (
  `id`                   int(10) unsigned NOT NULL AUTO_INCREMENT,
  `request_number`       varchar(24)  NOT NULL,
  `user_id`              int(11) unsigned DEFAULT NULL,
  `requester_name`       varchar(120) NOT NULL,
  `requester_email`      varchar(190) NOT NULL,
  `requester_identifier` varchar(40)  DEFAULT NULL,
  `department`           varchar(120) NOT NULL,
  `staff_type`           varchar(10)  NOT NULL,
  `usage_type`           varchar(30)  NOT NULL,
  `reason`               text         NOT NULL,
  `current_device`       varchar(255) DEFAULT NULL,
  `needed_by`            date         DEFAULT NULL,
  `status`               varchar(20)  NOT NULL DEFAULT 'submitted',
  `spec_tier`            varchar(20)  DEFAULT NULL,
  `spec_cpu`             varchar(160) DEFAULT NULL,
  `spec_ram`             varchar(80)  DEFAULT NULL,
  `spec_storage`         varchar(80)  DEFAULT NULL,
  `spec_display`         varchar(120) DEFAULT NULL,
  `spec_gpu`             varchar(120) DEFAULT NULL,
  `spec_os`              varchar(120) DEFAULT NULL,
  `spec_other`           text         DEFAULT NULL,
  `spec_budget`          bigint(20) unsigned DEFAULT NULL,
  `admin_note`           text         DEFAULT NULL,
  `reviewed_by`          int(11) unsigned DEFAULT NULL,
  `reviewed_by_name`     varchar(120) DEFAULT NULL,
  `verified_at`          datetime     DEFAULT NULL,
  `decided_at`           datetime     DEFAULT NULL,
  `letter_number`        varchar(60)  DEFAULT NULL,
  `letter_year`          int(4)       DEFAULT NULL,
  `letter_seq`           int(10) unsigned DEFAULT NULL,
  `verify_code`          varchar(32)  DEFAULT NULL,
  `signer_name`          varchar(120) DEFAULT NULL,
  `signer_nip`           varchar(40)  DEFAULT NULL,
  `signer_title`         varchar(160) DEFAULT NULL,
  `signer_signature`     varchar(120) DEFAULT NULL,
  `created_at`           datetime     DEFAULT NULL,
  `updated_at`           datetime     DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `request_number` (`request_number`),
  UNIQUE KEY `verify_code` (`verify_code`),
  UNIQUE KEY `letter_year_letter_seq` (`letter_year`,`letter_seq`),
  KEY `user_id` (`user_id`),
  KEY `status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
--  3. Riwayat migrasi (agar `php spark migrate` tidak menjalankan ulang)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `migrations` (
  `id`        bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `version`   varchar(255) NOT NULL,
  `class`     varchar(255) NOT NULL,
  `group`     varchar(255) NOT NULL,
  `namespace` varchar(255) NOT NULL,
  `time`      int(11) NOT NULL,
  `batch`     int(11) unsigned NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `migrations` (`id`, `version`, `class`, `group`, `namespace`, `time`, `batch`) VALUES
(1, '2020-12-28-223112', 'CodeIgniter\\Shield\\Database\\Migrations\\CreateAuthTables', 'default', 'CodeIgniter\\Shield', 1794664250, 1),
(2, '2021-07-04-041948', 'CodeIgniter\\Settings\\Database\\Migrations\\CreateSettingsTable', 'default', 'CodeIgniter\\Settings', 1794664250, 1),
(3, '2021-11-14-143905', 'CodeIgniter\\Settings\\Database\\Migrations\\AddContextColumn', 'default', 'CodeIgniter\\Settings', 1794664250, 1),
(4, '2026-07-20-181246', 'CodeIgniter\\Settings\\Database\\Migrations\\ConvertSqlsrvValueColumn', 'default', 'CodeIgniter\\Settings', 1794664250, 1),
(5, '2026-11-14-100000', 'App\\Database\\Migrations\\CreateHelpdeskTables', 'default', 'App', 1794664250, 1),
(6, '2026-11-14-120000', 'App\\Database\\Migrations\\AddSpamAndBlocklist', 'default', 'App', 1794664250, 1),
(7, '2026-11-14-140000', 'App\\Database\\Migrations\\AddReporterType', 'default', 'App', 1794664250, 1),
(8, '2026-11-14-150000', 'App\\Database\\Migrations\\AddCommonCategories', 'default', 'App', 1794664250, 1),
(10, '2026-12-12-100000', 'App\\Database\\Migrations\\AddRbacAndLaptopRequests', 'default', 'App', 1794664250, 1);

-- ---------------------------------------------------------------------
--  4. Data awal (tanpa tiket, tanpa akun contoh)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO `categories` (`id`, `name`, `description`, `is_active`) VALUES
(1, 'Jaringan & Internet', 'Wi-Fi, LAN, VPN, koneksi lambat/putus', 1),
(2, 'Wifi Lemot / Tidak Stabil', 'Wi-Fi lambat, putus-putus, sinyal lemah, atau tidak bisa tersambung', 1),
(3, 'Akses Website Terkendala', 'Website atau layanan online tertentu tidak bisa dibuka atau terblokir', 1),
(4, 'Proyektor & Peralatan Kelas', 'Proyektor, layar, mikrofon, atau perangkat ruang kelas', 1),
(5, 'Perangkat Keras', 'Komputer, laptop, printer, proyektor', 1),
(6, 'Perangkat Lunak', 'Instalasi, lisensi, error aplikasi', 1),
(7, 'Akun & Email', 'Reset password, akses akun, email kampus', 1),
(8, 'Sistem Informasi', 'SIAKAD, e-learning, portal kampus', 1),
(9, 'Lainnya', 'Permintaan layanan IT lain', 1);

-- Kebijakan SLA (menit): respons / penyelesaian. Ubah lewat menu Admin > Katalog & SLA.
INSERT IGNORE INTO `sla_policies` (`id`, `priority`, `response_minutes`, `resolution_minutes`) VALUES
(1, 'critical', 30, 240),
(2, 'high', 60, 480),
(3, 'medium', 240, 1440),
(4, 'low', 480, 4320);

INSERT IGNORE INTO `kb_articles` (`id`, `title`, `category`, `excerpt`, `body`, `is_published`, `views`, `created_at`, `updated_at`) VALUES
(1, 'Cara menyambungkan Wi-Fi kampus', 'Jaringan & Internet', 'Langkah singkat menyambung ke jaringan Wi-Fi kampus.', '1. Aktifkan Wi-Fi pada perangkat.\n2. Pilih jaringan kampus.\n3. Masuk dengan akun kampus Anda.\n4. Jika gagal, lupakan jaringan lalu sambungkan ulang.', 1, 0, '2026-11-14 13:50:50', '2026-11-14 13:50:50'),
(2, 'Lupa password akun kampus', 'Akun & Email', 'Cara memulihkan akses akun kampus.', 'Buat tiket kategori Akun & Email dengan menyertakan NIM/NIP. Tim IT akan memverifikasi identitas Anda sebelum mengatur ulang password.', 1, 0, '2026-11-14 13:50:50', '2026-11-14 13:50:50'),
(3, 'Printer tidak mau mencetak', 'Perangkat Keras', 'Pemeriksaan dasar sebelum membuat tiket.', '1. Pastikan printer menyala dan kabel/jaringan terhubung.\n2. Hapus antrean cetak.\n3. Restart printer dan komputer.\n4. Jika masih gagal, buat tiket.', 1, 0, '2026-11-14 13:50:50', '2026-11-14 13:50:50');

-- Akun Superadmin awal. Password sementara dibagikan terpisah; WAJIB diganti saat login pertama
-- (force_reset = 1). Hanya hash bcrypt yang tersimpan di sini.
INSERT IGNORE INTO `users` (`id`, `username`, `active`, `created_at`, `updated_at`, `full_name`) VALUES
(1, 'admin', 1, '2026-11-14 13:50:50', '2026-11-14 13:50:50', 'Administrator');

INSERT IGNORE INTO `auth_identities` (`id`, `user_id`, `type`, `name`, `secret`, `secret2`, `force_reset`, `created_at`, `updated_at`) VALUES
(1, 1, 'email_password', NULL, 'admin@upitra.ac.id', '$2y$12$v2.oqSJf1hwloR4Rqzp0nuaNxkNPmSoAQJsG0TeWrqBfhO8bgd4H6', 1, '2026-11-14 13:50:50', '2026-11-14 13:50:50');

INSERT IGNORE INTO `auth_groups_users` (`id`, `user_id`, `group`, `created_at`) VALUES
(1, 1, 'superadmin', '2026-11-14 13:50:50');

SET FOREIGN_KEY_CHECKS = 1;