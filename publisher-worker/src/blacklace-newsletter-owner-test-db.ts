import type {NeonQueryFunction} from "@neondatabase/serverless";
import {OWNER_TEST_ID,type OwnerTestStore} from "./blacklace-newsletter-owner-test";
export function ownerTestStore(sql:NeonQueryFunction<false,false>):OwnerTestStore{
 return {
  async claim(confirmHash,unsubscribeHash){
   const rows=await sql`INSERT INTO blacklace_newsletter_owner_test(id,status,confirm_hash,unsubscribe_hash,confirm_expires_at)
    VALUES(${OWNER_TEST_ID},'sending',${confirmHash},${unsubscribeHash},now()+interval '48 hours')
    ON CONFLICT(id) DO NOTHING RETURNING id`;
   return rows.length===1;
  },
  async finish(receipt){
   await sql`UPDATE blacklace_newsletter_owner_test SET status=${receipt?"sent":"unknown"},receipt=${receipt}
    WHERE id=${OWNER_TEST_ID} AND status='sending'`;
  },
  async confirm(tokenHash){
   const rows=await sql`UPDATE blacklace_newsletter_owner_test SET status='confirmed',confirmed_at=now(),confirm_hash=NULL,confirm_expires_at=NULL
    WHERE id=${OWNER_TEST_ID} AND status='sent' AND confirm_hash=${tokenHash} AND confirm_expires_at>now() RETURNING id`;
   return rows.length===1;
  },
  async withdraw(tokenHash){
   // Terminal tombstone keeps the single-send reservation, without address,
   // token hashes, receipt or timestamp capable of restarting the action.
   const rows=await sql`UPDATE blacklace_newsletter_owner_test SET status='withdrawn',confirm_hash=NULL,unsubscribe_hash=NULL,
    confirm_expires_at=NULL,receipt=NULL,confirmed_at=NULL,requested_at=NULL
    WHERE id=${OWNER_TEST_ID} AND unsubscribe_hash=${tokenHash} AND status!='withdrawn' RETURNING id`;
   return rows.length===1;
  },
  async status(){
   const rows=await sql`SELECT status FROM blacklace_newsletter_owner_test WHERE id=${OWNER_TEST_ID}`;
   return typeof rows[0]?.status==="string"?rows[0].status:null;
  }
 };
}
