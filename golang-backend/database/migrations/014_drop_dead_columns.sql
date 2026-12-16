-- 014: Drop dead legacy columns (zero code references outside model structs).
-- Prepared during the admin audit; apply to production manually after
-- deploying the matching backend build (models no longer declare them).
-- Safe to run repeatedly (IF EXISTS). Backup first (scripts/dump_db_json.py).
ALTER TABLE users DROP COLUMN IF EXISTS google_id;
ALTER TABLE users DROP COLUMN IF EXISTS firebase_uid;
ALTER TABLE users DROP COLUMN IF EXISTS is_phone_verified;
ALTER TABLE users DROP COLUMN IF EXISTS is_google_user;
ALTER TABLE bookings DROP COLUMN IF EXISTS payment_details;
ALTER TABLE otps DROP COLUMN IF EXISTS user_data;
ALTER TABLE otps DROP COLUMN IF EXISTS otp_code;
ALTER TABLE offers DROP COLUMN IF EXISTS created_by;
ALTER TABLE favorites DROP COLUMN IF EXISTS villa_name;
ALTER TABLE favorites DROP COLUMN IF EXISTS villa_location;
ALTER TABLE favorites DROP COLUMN IF EXISTS villa_price;
ALTER TABLE favorites DROP COLUMN IF EXISTS villa_image;
