-- 017: At most one PENDING cancellation request per booking.
-- Backstop for the duplicate-pending check in SubmitCancelRequest: two
-- concurrent submits can both pass the check before either inserts, so the
-- database must arbitrate. The handler maps the unique violation to 409.
-- Dedupe first if duplicates exist:
--   DELETE FROM cancel_requests a USING cancel_requests b
--   WHERE a.booking_id = b.booking_id AND a.status = 'pending'
--     AND b.status = 'pending' AND a.created_at < b.created_at;
CREATE UNIQUE INDEX IF NOT EXISTS ux_cancel_pending_per_booking
  ON cancel_requests (booking_id) WHERE status = 'pending';
