-- 016: Indexes for admin list/filter/sort queries (measured against the
-- 500+ row local dataset). IF NOT EXISTS keeps re-runs safe.
-- NOTE: the two UNIQUE indexes will fail if duplicate rows exist in
-- production favorites/villa_infos — dedupe first in that case.
CREATE INDEX IF NOT EXISTS idx_bookings_status_created ON bookings(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_status_dates ON bookings(status, check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_cancel_user_created ON cancel_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cancel_status_created ON cancel_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_villa_created ON reviews(villa_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_blocked_start ON blocked_dates(start_date);
CREATE INDEX IF NOT EXISTS idx_offers_lookup ON offers(villa_name, is_active, offer_date_from, offer_date_to);
CREATE INDEX IF NOT EXISTS idx_locks_lookup ON booking_locks(villa_id, expires_at, check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_newsletter_sub_created ON newsletters(subscribed, subscribed_at DESC);
CREATE INDEX IF NOT EXISTS idx_otps_lookup ON otps(email, purpose, code_hash, expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_entity_created ON audit_logs(entity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action_created ON audit_logs(action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_villas_name ON villas(name);
CREATE UNIQUE INDEX IF NOT EXISTS ux_favorites_user_villa ON favorites(user_id, villa_id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_villa_info_villa_id ON villa_infos(villa_id);
