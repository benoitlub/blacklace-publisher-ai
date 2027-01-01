-- Apply only with the existing private Publisher DB operator connection,
-- after the provider quota resets and the owner authorizes opening the list.
-- No data migration from other lists or projects; no changes to existing tables.
BEGIN;
CREATE TABLE IF NOT EXISTS blacklace_newsletter_contacts (
 id uuid PRIMARY KEY,email text NOT NULL UNIQUE,
 source text NOT NULL,consent_version text NOT NULL,
 requested_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL CHECK(status IN ('pending','confirmation-sending','confirmation-sent','confirmation-unknown','confirmed')),
 confirmation_hash text UNIQUE,confirmation_expires_at timestamptz,
 confirmation_receipt text,confirmed_at timestamptz
);
CREATE TABLE IF NOT EXISTS blacklace_newsletter_request_quota (
 day date PRIMARY KEY, attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 10)
);
CREATE TABLE IF NOT EXISTS blacklace_newsletter_send_quota (
 day date PRIMARY KEY, attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 20)
);
CREATE TABLE IF NOT EXISTS blacklace_newsletter_unsubscribe_tokens (
 contact_id uuid NOT NULL REFERENCES blacklace_newsletter_contacts(id) ON DELETE CASCADE,
 token_hash text PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS blacklace_newsletter_deliveries (
 contact_id uuid NOT NULL REFERENCES blacklace_newsletter_contacts(id) ON DELETE CASCADE,
 issue_id text NOT NULL,status text NOT NULL CHECK(status IN ('sending','sent','unknown')),
 receipt text,reserved_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(contact_id,issue_id)
);
-- Contact PII never appears in public state projections, the RSS or Git.
COMMIT;
