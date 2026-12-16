-- 005: Add phone column to bookings table to capture guest contact information.
-- The frontend sends phone but the backend model/table was missing this field.

ALTER TABLE bookings
    ADD COLUMN phone VARCHAR(20);
