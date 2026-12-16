-- 001: pricing columns, availability indexes, lock UUID default.
--
-- Run with:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/001_pricing_and_availability_integrity.sql
-- Take a snapshot first. Indexes use CONCURRENTLY so they do not lock the table.

BEGIN;

-- BaseAmount/ServiceFee/GstAmount are added by GORM AutoMigrate on boot; this is
-- the matching backfill. Legacy rows charged the bare nightly base with no fee or
-- tax, so their base is their total and fee/gst stay NULL (the receipt renders a
-- single "total" line for them instead of a fabricated split).
UPDATE bookings
SET    base_amount = total_amount
WHERE  base_amount IS NULL
  AND  service_fee IS NULL
  AND  gst_amount  IS NULL;

COMMIT;

-- The availability check filters on villa + status + date range on every booking,
-- payment and lock creation. These tables had only a primary key before this.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_bookings_availability
    ON bookings (villa_id, status, check_in, check_out);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_bookings_user_id
    ON bookings (user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_bookings_email
    ON bookings (email);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_blocked_dates_availability
    ON blocked_dates (villa_id, start_date, end_date);

-- booking_locks defaulted to uuid_generate_v4(), which requires the pgcrypto
-- extension; every other table uses the built-in gen_random_uuid(). AutoMigrate
-- does not change an existing column default, so this must be done here.
ALTER TABLE booking_locks
    ALTER COLUMN id SET DEFAULT gen_random_uuid();
