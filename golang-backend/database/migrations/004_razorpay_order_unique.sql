-- 004: audit duplicate Razorpay order ids before enforcing uniqueness.
-- This migration is intentionally non-destructive. Resolve any rows returned by
-- the report, then run 006_integrity_constraints.sql.

SELECT razorpay_order_id, COUNT(*) AS duplicate_count
FROM bookings
WHERE razorpay_order_id IS NOT NULL AND razorpay_order_id <> ''
GROUP BY razorpay_order_id
HAVING COUNT(*) > 1;
