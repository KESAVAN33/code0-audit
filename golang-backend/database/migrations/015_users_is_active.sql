-- 015: Real "Active Account" flag. Login (password + OTP) rejects inactive
-- accounts with 403. Existing rows default to active.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
