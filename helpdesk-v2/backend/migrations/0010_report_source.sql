-- Sumber laporan (perangkat pelapor) dan blokir per perangkat.
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS device_id VARCHAR(64);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS device_name VARCHAR(120);
ALTER TABLE blocklist DROP CONSTRAINT IF EXISTS blocklist_type_check;
ALTER TABLE blocklist ADD CONSTRAINT blocklist_type_check CHECK (type IN ('email', 'ip', 'device'));
