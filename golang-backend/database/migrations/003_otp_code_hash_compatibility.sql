-- 003: keep legacy OTP schemas compatible with the hashed-code model.
--
-- AutoMigrate adds code_hash but does not remove or alter legacy columns.
-- Existing databases therefore need otp_code to be nullable because new OTP
-- rows intentionally do not populate it.

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'otps'
          AND column_name = 'otp_code'
    ) THEN
        ALTER TABLE otps ALTER COLUMN otp_code DROP NOT NULL;
    END IF;
END
$$;
