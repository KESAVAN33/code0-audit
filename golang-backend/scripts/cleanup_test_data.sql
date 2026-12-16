-- LOCAL TEST DATA CLEANUP ONLY — never run against production.
-- Deletes seeded rows plus drill/example test accounts. Run only after final
-- local regression checks; the dev dataset is intentional until then.
BEGIN;

-- Dependent rows first (bookings below reference users; refunds/cancel
-- requests reference bookings).
DELETE FROM refunds WHERE booking_id IN (
  SELECT id FROM bookings
  WHERE guest_name LIKE 'Test Guest%' OR guest_name LIKE 'Racer %'
     OR guest_name LIKE 'Reg Racer%' OR guest_name LIKE '%Tester%'
     OR guest_name IN ('Idem Test','Smoke Test Guest','Idem Reg','Probe Past','Probe Zero','Probe Inf')
);
DELETE FROM cancel_requests WHERE reason LIKE 'Seeded cancel reason%'
   OR booking_id IN (
     SELECT id FROM bookings
     WHERE guest_name LIKE 'Test Guest%' OR guest_name LIKE 'Racer %'
        OR guest_name LIKE 'Reg Racer%' OR guest_name LIKE '%Tester%'
        OR guest_name IN ('Idem Test','Smoke Test Guest','Idem Reg','Probe Past','Probe Zero','Probe Inf')
   );
DELETE FROM booking_locks WHERE expires_at < now();

DELETE FROM bookings WHERE guest_name LIKE 'Test Guest%' OR guest_name LIKE 'Racer %' OR guest_name LIKE 'Reg Racer%' OR guest_name LIKE '%Tester%' OR guest_name IN ('Idem Test','Smoke Test Guest','Idem Reg','Probe Past','Probe Zero','Probe Inf');
DELETE FROM reviews WHERE comment LIKE 'Seeded review comment%';
DELETE FROM offers WHERE title LIKE 'Test Offer%';
DELETE FROM blocked_dates WHERE reason LIKE 'Seeded block%';
DELETE FROM contact_messages WHERE email LIKE 'contact%@test.local';
DELETE FROM newsletters WHERE email LIKE 'news%@test.local';

-- Audit trail rows left by test actors (seeded drills + example.com accounts).
DELETE FROM audit_logs
WHERE actor_email LIKE '%@test.local'
   OR actor_email LIKE '%@example.com'
   OR actor_email IN ('testuser@example.com','mb@example.com','raceprobe1@example.com','raceprobe2@example.com','manualguest@example.com','adminmanualui@example.com');

-- Test users last, once their bookings are gone. Real accounts (gmail etc.)
-- are never matched. The protected production admin is a gmail address and
-- is untouched by these patterns.
DELETE FROM users
WHERE email LIKE 'testuser%@test.local'
   OR email LIKE '%@test.local'
   OR email LIKE '%@example.com'
   OR email IN ('mb@example.com','phase1_%','phase4_%')
   OR email LIKE 'phase1_%@%' OR email LIKE 'phase4_%@%';

COMMIT;
