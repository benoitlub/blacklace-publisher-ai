-- Apply only after separate owner authorization and private DB availability.
-- The production subscriber schema is neither required nor touched.
BEGIN;
CREATE TABLE IF NOT EXISTS blacklace_newsletter_owner_test (
 id text PRIMARY KEY CHECK(id='blacklace-gazette-owner-test-v1'),
 status text NOT NULL CHECK(status IN ('sending','sent','unknown','confirmed','withdrawn')),
 confirm_hash text,unsubscribe_hash text,confirm_expires_at timestamptz,
 receipt text,requested_at timestamptz DEFAULT now(),confirmed_at timestamptz
);
COMMIT;
