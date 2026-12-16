-- 006: database-level integrity guarantees for payment, favorites, reviews,
-- villa info, cancellation requests, and refunds.
-- Run after resolving any rows returned by the duplicate checks.

-- Review duplicate groups before applying constraints.
SELECT user_id, villa_id, COUNT(*) AS duplicate_count
FROM favorites
GROUP BY user_id, villa_id
HAVING COUNT(*) > 1;

SELECT user_id, villa_id, COUNT(*) AS duplicate_count
FROM reviews
WHERE user_id IS NOT NULL AND villa_id IS NOT NULL
GROUP BY user_id, villa_id
HAVING COUNT(*) > 1;

SELECT villa_id, COUNT(*) AS duplicate_count
FROM villa_info
GROUP BY villa_id
HAVING COUNT(*) > 1;

-- A partial unique index is valid PostgreSQL syntax and permits empty legacy
-- payment-order values while preventing reuse of a real Razorpay order.
CREATE UNIQUE INDEX IF NOT EXISTS ux_bookings_razorpay_order_id
    ON bookings (razorpay_order_id)
    WHERE razorpay_order_id IS NOT NULL AND razorpay_order_id <> '';

CREATE UNIQUE INDEX IF NOT EXISTS ux_favorites_user_villa
    ON favorites (user_id, villa_id);

CREATE UNIQUE INDEX IF NOT EXISTS ux_reviews_user_villa
    ON reviews (user_id, villa_id)
    WHERE user_id IS NOT NULL AND villa_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_villa_info_villa_id
    ON villa_info (villa_id);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_cancel_requests_booking'
    ) THEN
        ALTER TABLE cancel_requests
            ADD CONSTRAINT fk_cancel_requests_booking
            FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_refunds_booking'
    ) THEN
        ALTER TABLE refunds
            ADD CONSTRAINT fk_refunds_booking
            FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT;
    END IF;
END
$$;
