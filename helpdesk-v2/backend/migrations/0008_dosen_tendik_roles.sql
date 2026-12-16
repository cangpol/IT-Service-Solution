-- Akun Dosen dan Tendik: pemohon laptop, bukan pengelola.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('superadmin', 'admin', 'technician', 'dosen', 'tendik', 'lecturer', 'user'));
