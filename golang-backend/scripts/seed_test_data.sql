-- LOCAL TEST SEED DATA ONLY — never run against production.
-- Adds 550 users / 600 bookings / 320 newsletters / 60 offers / 120 blocked / 220 reviews / 80 cancels / 150 contacts.
-- Remove later with cleanup_test_data.sql

BEGIN;
-- 550 test users (half with phone numbers)
INSERT INTO users (id,name,email,phone_number,role,is_verified,created_at,updated_at)
SELECT gen_random_uuid(), 'Test User '||g, 'testuser'||g||'@test.local',
  CASE WHEN g%2=0 THEN '+9198'||lpad(g::text,8,'0') ELSE NULL END,
  'user', true, now() - (random()*180||' days')::interval, now()
FROM generate_series(1,550) g;
-- 600 bookings across villas/users/statuses
INSERT INTO bookings (id,user_id,villa_id,villa_name,email,guest_name,phone,check_in,check_out,guests,infants,total_days,total_amount,status,payment_method,is_paid,payment_status,created_at,updated_at)
SELECT gen_random_uuid(),
  (SELECT id FROM users WHERE email LIKE 'testuser%@test.local' ORDER BY random() LIMIT 1),
  v.id, v.name, 'guest'||g||'@test.local', 'Test Guest '||g, '+9198'||lpad(g::text,8,'0'),
  (now() - (random()*90||' days')::interval)::date,
  (now() - (random()*90||' days')::interval)::date + 3,
  2+(g%10), 0, 3, 15000+ (g%8)*10000,
  (ARRAY['confirmed','confirmed','completed','cancelled','pending'])[1+g%5],
  'razorpay', true,
  (ARRAY['paid','paid','paid','failed','pending'])[1+g%5],
  now() - (random()*180||' days')::interval, now()
FROM generate_series(1,600) g, LATERAL (SELECT id,name FROM villas ORDER BY name OFFSET (g%8) LIMIT 1) v;
-- 320 newsletters
INSERT INTO newsletters (id,email,subscribed,subscribed_at,created_at,updated_at)
SELECT gen_random_uuid(), 'news'||g||'@test.local', (g%7<>0), now()-(random()*200||' days')::interval, now(), now() FROM generate_series(1,320) g
ON CONFLICT (email) DO NOTHING;
-- 60 offers
INSERT INTO offers (id,villa_name,offer_amount,offer_date_from,offer_date_to,is_active,title,description,created_at,updated_at)
SELECT gen_random_uuid(), (SELECT name FROM villas ORDER BY random() LIMIT 1), 5000+(g%10)*2500,
  (now()-(random()*30||' days')::interval)::date, (now()+(random()*60||' days')::interval)::date,
  (g%4<>0), 'Test Offer '||g, 'Seeded test offer '||g, now(), now() FROM generate_series(1,60) g;
-- 120 blocked dates
INSERT INTO blocked_dates (id,villa_id,villa_name,start_date,end_date,reason,created_by,created_at)
SELECT gen_random_uuid(), v.id, v.name,
  (now()-(random()*60||' days')::interval)::date, (now()-(random()*60||' days')::interval)::date+2,
  'Seeded block '||g, (SELECT id FROM users WHERE role='admin' LIMIT 1), now()
FROM generate_series(1,120) g, LATERAL (SELECT id,name FROM villas ORDER BY name OFFSET (g%8) LIMIT 1) v;
-- 220 reviews
INSERT INTO reviews (id,user_id,villa_id,villa_name,author,rating,comment,location,created_at)
SELECT gen_random_uuid(), (SELECT id FROM users WHERE email LIKE 'testuser%@test.local' ORDER BY random() LIMIT 1),
  v.id, v.name, 'Test Reviewer '||g, 3+(g%3), 'Seeded review comment number '||g||' for testing.', v.location, now()-(random()*150||' days')::interval
FROM generate_series(1,220) g, LATERAL (SELECT id,name,location FROM villas ORDER BY name OFFSET (g%8) LIMIT 1) v;
-- 80 cancel requests (linked to seed bookings)
INSERT INTO cancel_requests (id,booking_id,user_id,user_email,reason,villa_name,check_in,check_out,status,created_at,updated_at)
SELECT gen_random_uuid(), b.id, b.user_id, b.email, 'Seeded cancel reason '||g, b.villa_name, b.check_in, b.check_out,
  (ARRAY['pending','approved','rejected'])[1+g%3], now()-(random()*90||' days')::interval, now()
FROM generate_series(1,80) g, LATERAL (SELECT id,user_id,email,villa_name,check_in,check_out FROM bookings WHERE guest_name LIKE 'Test Guest%' ORDER BY id OFFSET g LIMIT 1) b;
-- 150 contact messages
INSERT INTO contact_messages (name,email,phone,subject,message,created_at)
SELECT 'Test Contact '||g, 'contact'||g||'@test.local', '+9198'||lpad(g::text,8,'0'), 'Test subject '||g, 'Seeded contact message '||g, now()-(random()*120||' days')::interval FROM generate_series(1,150) g;
-- villa_infos for every villa (currently empty)
INSERT INTO villa_infos (id,villa_id,villa_name,description,check_in,check_out,contact_phone,created_at,updated_at)
SELECT gen_random_uuid(), id, name, 'Seeded villa info for '||name, '14:00', '11:00', '+914400000000', now(), now() FROM villas
ON CONFLICT DO NOTHING;
COMMIT;
