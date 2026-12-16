-- 009: prevent duplicate booking creation when a client retries the same request.
-- Empty keys remain allowed for older clients that do not send Idempotency-Key.
CREATE UNIQUE INDEX IF NOT EXISTS ux_bookings_user_idempotency_key
    ON bookings (user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL AND idempotency_key <> '';
