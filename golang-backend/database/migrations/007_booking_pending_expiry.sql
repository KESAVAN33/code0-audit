-- Expire unpaid booking holds.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS ix_bookings_pending_expiry ON bookings (status, payment_status, expires_at) WHERE status = 'pending' AND payment_status = 'pending';
