-- 002: database-level guarantee against double-booking.
--
-- DEFERRED ON PURPOSE. An EXCLUDE constraint cannot be added while existing rows
-- violate it, and it cannot be created NOT VALID, so step 2 must be clean before
-- step 3 runs. The application-side advisory lock in controllers/availability.go
-- is what protects bookings today; this is the belt-and-braces backstop.
--
-- Run step 1 and 2 first and resolve every reported pair by hand.

-- 1. Extension for the daterange GiST support.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 2. Find current overlaps among bookings that hold dates.
--    Any row returned must be cancelled or re-dated before the constraint is added.
SELECT a.id AS booking_a, b.id AS booking_b,
       a.villa_id, a.check_in, a.check_out,
       b.check_in, b.check_out
FROM   bookings a
JOIN   bookings b ON  a.villa_id = b.villa_id
                 AND a.id < b.id
                 AND a.status <> 'cancelled'
                 AND b.status <> 'cancelled'
                 AND daterange(a.check_in, a.check_out, '[)')
                   && daterange(b.check_in, b.check_out, '[)')
ORDER  BY a.villa_id, a.check_in;

-- 3. Only once step 2 returns zero rows:
--    A cancelled booking releases its dates, matching the application predicate
--    (status <> 'cancelled' holds a stay).
ALTER TABLE bookings
    ADD CONSTRAINT no_overlapping_bookings
    EXCLUDE USING gist (
        villa_id WITH =,
        daterange(check_in, check_out, '[)') WITH &&
    )
    WHERE (status <> 'cancelled');

-- 4. Remove expired locks before adding the same guarantee for in-flight slot
--    holds. PostgreSQL does not allow now() in an exclusion constraint
--    predicate because it is not immutable. CreateBookingLock performs the
--    same cleanup before every insert, so expired rows do not accumulate.
DELETE FROM booking_locks
WHERE expires_at <= now();

ALTER TABLE booking_locks
    ADD CONSTRAINT no_overlapping_locks
    EXCLUDE USING gist (
        villa_id WITH =,
        daterange(check_in, check_out, '[)') WITH &&
    );
