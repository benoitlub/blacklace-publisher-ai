import type {NeonQueryFunction} from "@neondatabase/serverless";
import {CONSENT_VERSION,type NewsletterStore,type RequestInput} from "./blacklace-newsletter";
type Sql=NeonQueryFunction<false,false>;
const claim=(row:Record<string,unknown>|undefined)=>
 typeof row?.id==="string"&&typeof row.email==="string"?{id:row.id,email:row.email}:null;
/** Read-only readiness for all five dedicated relations. No contact rows read. */
export async function newsletterSchemaReady(sql:Sql):Promise<boolean>{
 const rows=await sql`SELECT
  to_regclass('public.blacklace_newsletter_contacts') IS NOT NULL AND
  to_regclass('public.blacklace_newsletter_request_quota') IS NOT NULL AND
  to_regclass('public.blacklace_newsletter_send_quota') IS NOT NULL AND
  to_regclass('public.blacklace_newsletter_unsubscribe_tokens') IS NOT NULL AND
  to_regclass('public.blacklace_newsletter_deliveries') IS NOT NULL AS ready`;
 return rows[0]?.ready===true;
}
/** Maintenance only inside the authorized confirmation routine, never on a
 * public request. A single atomic statement purges expired non-confirmed
 * contacts (their tokens cascade), and old non-personal quota counters.
 * Confirmed contacts, the singleton owner test, and other projects are untouched.
 */
export async function pruneNewsletter(sql:Sql):Promise<void>{
 await sql`WITH abandoned AS (
  DELETE FROM blacklace_newsletter_contacts
   WHERE status<>'confirmed' AND requested_at<now()-interval '7 days' RETURNING 1
 ), old_requests AS (
  DELETE FROM blacklace_newsletter_request_quota
   WHERE day<timezone('UTC',now())::date-30 RETURNING 1
 ), old_sends AS (
  DELETE FROM blacklace_newsletter_send_quota
   WHERE day<timezone('UTC',now())::date-30 RETURNING 1
 ) SELECT 1`;
}
/** Avoid any Gmail provider lookup if there is no eligible confirmation or the
 * daily cap is already exhausted. The real claim remains the atomic quota gate.
 */
export async function hasEligibleNewsletterConfirmation(sql:Sql):Promise<boolean>{
 const rows=await sql`SELECT EXISTS(
  SELECT 1 FROM blacklace_newsletter_contacts WHERE status='pending'
   AND consent_version=${CONSENT_VERSION} AND requested_at>=now()-interval '48 hours'
 ) AND NOT EXISTS (
  SELECT 1 FROM blacklace_newsletter_send_quota
   WHERE day=timezone('UTC',now())::date AND attempts>=20
 ) AS eligible`;
 return rows[0]?.eligible===true;
}
/** Only an aggregate boolean. Existing atomic claim remains authoritative. */
export async function hasEligibleNewsletterIssue(sql:Sql,issueId:string):Promise<boolean>{
 const rows=await sql`SELECT EXISTS(
  SELECT 1 FROM blacklace_newsletter_contacts c WHERE c.status='confirmed'
   AND c.consent_version=${CONSENT_VERSION} AND c.confirmed_at IS NOT NULL
   AND NOT EXISTS(SELECT 1 FROM blacklace_newsletter_deliveries d WHERE d.contact_id=c.id AND d.issue_id=${issueId})
 ) AND NOT EXISTS (
  SELECT 1 FROM blacklace_newsletter_send_quota
   WHERE day=timezone('UTC',now())::date AND attempts>=20
 ) AS eligible`;
 return rows[0]?.eligible===true;
}
/** The migration is deliberately operator-only. No schema creation on public requests. */
export function newsletterStore(sql:Sql):NewsletterStore{
 return {
  // One atomic statement, global cap 10 accepted request attempts per UTC day,
  // even duplicates. No IP, tracking identifier, or public contact list.
  async request(input:RequestInput){
   const rows=await sql`WITH quota AS (
    INSERT INTO blacklace_newsletter_request_quota(day,attempts) VALUES(timezone('UTC',now())::date,1)
    ON CONFLICT(day) DO UPDATE SET attempts=blacklace_newsletter_request_quota.attempts+1
     WHERE blacklace_newsletter_request_quota.attempts<10 RETURNING day
   ), accepted AS (
    INSERT INTO blacklace_newsletter_contacts(id,email,source,consent_version,status)
    SELECT ${input.id}::uuid,${input.email},${input.source},${input.consentVersion},'pending' FROM quota
    ON CONFLICT(email) DO UPDATE SET source=EXCLUDED.source,consent_version=EXCLUDED.consent_version,
     requested_at=now(),status='pending',confirmation_hash=NULL,confirmation_expires_at=NULL,confirmation_receipt=NULL
     WHERE blacklace_newsletter_contacts.status!='confirmed' AND blacklace_newsletter_contacts.requested_at<now()-interval '48 hours'
    RETURNING id
   ) SELECT day FROM quota`;
   return rows.length===1;
  },
  async claimConfirmation(confirmHash,unsubscribeHash){
   const rows=await sql`WITH candidate AS (
    SELECT id FROM blacklace_newsletter_contacts WHERE status='pending' AND consent_version=${CONSENT_VERSION}
    AND requested_at>=now()-interval '48 hours' ORDER BY requested_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
   ), quota AS (
    INSERT INTO blacklace_newsletter_send_quota(day,attempts)
     SELECT timezone('UTC',now())::date,1 FROM candidate
    ON CONFLICT(day) DO UPDATE SET attempts=blacklace_newsletter_send_quota.attempts+1
     WHERE blacklace_newsletter_send_quota.attempts<20 RETURNING day
   ), claimed AS (
    UPDATE blacklace_newsletter_contacts c SET status='confirmation-sending',confirmation_hash=${confirmHash},
      confirmation_expires_at=now()+interval '48 hours' FROM candidate,quota WHERE c.id=candidate.id RETURNING c.id,c.email
   ), token AS (
    INSERT INTO blacklace_newsletter_unsubscribe_tokens(contact_id,token_hash)
     SELECT id,${unsubscribeHash} FROM claimed RETURNING contact_id
   ) SELECT claimed.id::text AS id,claimed.email FROM claimed JOIN token ON token.contact_id=claimed.id`;
   return claim(rows[0]);
  },
  async finishConfirmation(id,receipt){
   await sql`UPDATE blacklace_newsletter_contacts SET status=${receipt?"confirmation-sent":"confirmation-unknown"},
   confirmation_receipt=${receipt} WHERE id=${id}::uuid AND status='confirmation-sending'`;
  },
  async confirm(tokenHash){
   const rows=await sql`UPDATE blacklace_newsletter_contacts SET status='confirmed',confirmed_at=now(),confirmation_hash=NULL,
    confirmation_expires_at=NULL WHERE confirmation_hash=${tokenHash} AND status='confirmation-sent'
    AND confirmation_expires_at>now() AND consent_version=${CONSENT_VERSION} RETURNING id`;
   return rows.length===1;
  },
  async unsubscribe(tokenHash){
   // Subscriber identity, token hashes and delivery receipts are deleted together.
   const rows=await sql`DELETE FROM blacklace_newsletter_contacts WHERE id IN (SELECT contact_id FROM blacklace_newsletter_unsubscribe_tokens WHERE token_hash=${tokenHash}) RETURNING id`;
   return rows.length===1;
  },
  async claimIssue(issueId,unsubscribeHash){
   const rows=await sql`WITH candidate AS (
    SELECT c.id,c.email FROM blacklace_newsletter_contacts c WHERE c.status='confirmed'
    AND c.consent_version=${CONSENT_VERSION} AND c.confirmed_at IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM blacklace_newsletter_deliveries d WHERE d.contact_id=c.id AND d.issue_id=${issueId})
    ORDER BY c.confirmed_at,c.id LIMIT 1 FOR UPDATE SKIP LOCKED
   ), quota AS (
    INSERT INTO blacklace_newsletter_send_quota(day,attempts)
     SELECT timezone('UTC',now())::date,1 FROM candidate
    ON CONFLICT(day) DO UPDATE SET attempts=blacklace_newsletter_send_quota.attempts+1
     WHERE blacklace_newsletter_send_quota.attempts<20 RETURNING day
   ), reserved AS (
    INSERT INTO blacklace_newsletter_deliveries(contact_id,issue_id,status)
    SELECT id,${issueId},'sending' FROM candidate,quota ON CONFLICT(contact_id,issue_id) DO NOTHING RETURNING contact_id
   ), token AS (
    INSERT INTO blacklace_newsletter_unsubscribe_tokens(contact_id,token_hash)
    SELECT contact_id,${unsubscribeHash} FROM reserved RETURNING contact_id
   ) SELECT candidate.id::text AS id,candidate.email FROM candidate JOIN token ON token.contact_id=candidate.id`;
   return claim(rows[0]);
  },
  async isConfirmed(id){
   const rows=await sql`SELECT id FROM blacklace_newsletter_contacts WHERE id=${id}::uuid AND status='confirmed'
    AND confirmed_at IS NOT NULL AND consent_version=${CONSENT_VERSION}`;
   return rows.length===1;
  },
  async finishIssue(id,issueId,receipt){
   await sql`UPDATE blacklace_newsletter_deliveries SET status=${receipt?"sent":"unknown"},receipt=${receipt}
    WHERE contact_id=${id}::uuid AND issue_id=${issueId} AND status='sending'`;
  }
 };
}
