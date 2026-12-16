-- 018: East Coast Villa weekday price was left at the ₹1 Razorpay test value
-- (price/weekday_price = 1), so weekday quotes charged ~₹1/night while the
-- weekend tier stayed ₹25,000. Restore the intended ₹15,000 weekday price
-- (matches the storefront "Weekdays from ₹15,000" claim). User-confirmed
-- 2026-12-14. Local-only application during dev; apply to production
-- Supabase together with migrations 014-017 when release is approved.
UPDATE villas
SET price = 15000, weekday_price = 15000, updated_at = NOW()
WHERE name = 'East Coast Villa';
