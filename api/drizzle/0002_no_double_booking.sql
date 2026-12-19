-- The database, not the app, decides who gets a slot (SRS 8.1 and 9).
-- Ranges include their start and exclude their end, so back-to-back slots are allowed.
-- Maintenance blocks share this table, so a booking can never overlap one.
ALTER TABLE "bookings" ADD CONSTRAINT "no_double_booking"
EXCLUDE USING gist (
  court_id WITH =,
  tstzrange(start_time, end_time) WITH &&
) WHERE (status IN ('held', 'pending', 'confirmed'));
