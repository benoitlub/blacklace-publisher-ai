import { test } from "node:test";
import assert from "node:assert/strict";
import { composioMailbox, intake } from "./gerard-mail-studio.mjs";

const messageId = "1a238c6f69293e70";
const clip = Buffer.from("0000ftypisom").toString("base64url");
const testMail = () => ({
  id: messageId,
  labelIds: ["INBOX"],
  payload: {
    headers: [
      { name: "Received", value: "from mail.google.com by mx.google.com with SMTPS" },
      { name: "Authentication-Results", value: "mx.google.com; dmarc=pass (p=NONE) header.from=gmail.com" },
      { name: "From", value: "Benoît <benoitlubert@gmail.com>" },
      { name: "To", value: "gerardpoulpefiction@gmail.com" },
      { name: "Subject", value: "Rush Morphic joint — FLÛTE ET RE-FLÛTE ! — montage Publisher" },
    ],
    parts: [
      { mimeType: "text/plain", body: { data: Buffer.from("Monter ce rush.").toString("base64url") } },
      { mimeType: "video/mp4", filename: "rush.mp4", body: { size: 12, attachmentId: "clip-1" } },
      { mimeType: "video/mp4", filename: "copy.mp4", body: { size: 12, data: clip } },
    ],
  },
});
const gmail = (mail, emailAddress = "gerardpoulpefiction@gmail.com") => async (endpoint) => {
  if (endpoint === "profile") return { emailAddress };
  if (endpoint === `messages/${messageId}?format=full`) return mail;
  assert.equal(endpoint, `messages/${messageId}/attachments/clip-1`);
  return { data: clip };
};

test("reads the brief and downloads, verifies and deduplicates the MP4", async () => {
  const result = await intake({ gmail: gmail(testMail()), messageId });
  assert.equal(result.brief, "Monter ce rush.");
  assert.equal(result.assets.length, 1);
  assert.match(result.assets[0].sha256, /^[a-f0-9]{64}$/);
  assert.equal(result.assets[0].rights.scope, "local-preview");
});

test("rejects the sender mailbox, failed authentication and mismatched media", async () => {
  const mail = testMail();
  await assert.rejects(intake({ gmail: gmail(mail, "benoitlubert@gmail.com"), messageId }), /wrong-mailbox/);
  mail.payload.headers[1].value = "mx.google.com; dmarc=fail header.from=gmail.com";
  await assert.rejects(intake({ gmail: gmail(mail), messageId }), /not-verified/);
  const mismatch = testMail();
  mismatch.payload.parts[1].mimeType = "image/png";
  await assert.rejects(intake({ gmail: gmail(mismatch), messageId }), /signature-invalid/);
});

test("uses Gérard's Composio account and downloads without forwarding the API key", async () => {
  const calls = [];
  const mail = testMail();
  const request = async (url, options) => {
    if (url instanceof URL) {
      assert.equal(options.headers, undefined);
      assert.equal(options.redirect, "error");
      return new Response(Buffer.from(clip, "base64url"));
    }
    const input = JSON.parse(options.body);
    assert.equal(input.connected_account_id, "gerard-account");
    assert.equal(input.entity_id, "gerard-entity");
    const slug = url.split("/").at(-1);
    calls.push(slug);
    const data = {
      GMAIL_GET_PROFILE: { emailAddress: "gerardpoulpefiction@gmail.com" },
      GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID: { ...mail, messageId },
      GMAIL_GET_ATTACHMENT: { file: { s3url: "https://temp.abcd.r2.cloudflarestorage.com/rush.mp4" } },
    }[slug];
    return Response.json({ successful: true, data });
  };
  const connection = composioMailbox({ apiKey: "test-key", accountId: "gerard-account", entityId: "gerard-entity", request });
  const result = await intake({ gmail: connection, messageId });
  assert.equal(result.assets.length, 1);
  assert.deepEqual(calls, ["GMAIL_GET_PROFILE", "GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID", "GMAIL_GET_ATTACHMENT"]);
});
