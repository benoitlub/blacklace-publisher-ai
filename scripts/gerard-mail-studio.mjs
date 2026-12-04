import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const owner = "benoitlubert@gmail.com";
const mailbox = "gerardpoulpefiction@gmail.com";
const subject = "Rush Morphic joint — FLÛTE ET RE-FLÛTE ! — montage Publisher";
const parcelId = "flute-et-reflute";
const maxBytes = 20 * 1024 * 1024;

function decode(data, limit) {
  if (typeof data !== "string" || data.length > Math.ceil(limit / 3) * 4 ||
      !/^[A-Za-z0-9_-]+={0,2}$/.test(data)) throw new Error("gmail-invalid-base64");
  const bytes = Buffer.from(data, "base64url");
  if (bytes.length > limit) throw new Error("gmail-body-too-large");
  return bytes;
}

function readParts(part) {
  return part.parts?.length ? part.parts.flatMap(readParts) : [part];
}

const formats = {
  "video/mp4": [".mp4", (b) => b.length >= 12 && b.toString("ascii", 4, 8) === "ftyp"],
  "image/png": [".png", (b) => b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))],
  "image/jpeg": [".jpg", (b) => b.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))],
  "application/pdf": [".pdf", (b) => b.toString("ascii", 0, 5) === "%PDF-"],
};

export async function intake({ gmail, messageId }) {
  if (!/^[a-f0-9]{10,32}$/.test(messageId ?? "")) throw new Error("gmail-recipient-message-id-required");
  if ((await gmail("profile")).emailAddress !== mailbox) throw new Error("gmail-wrong-mailbox");
  const message = await gmail(`messages/${messageId}?format=full`);
  if (message.id !== messageId || !message.labelIds?.includes("INBOX"))
    throw new Error("gmail-message-not-in-inbox");
  const headers = message.payload.headers;
  const header = (name) => {
    const matches = headers.filter((entry) => entry.name.toLowerCase() === name);
    return matches.length === 1 ? matches[0].value.trim() : "";
  };
  const sender = header("from");
  // Use Gmail's top receiving result and require aligned DMARC.
  const received = headers.findIndex((entry) => entry.name.toLowerCase() === "received" &&
    /\bby mx\.google\.com\b/i.test(entry.value));
  const result = received < 0 ? "" : headers.slice(received + 1)
    .find((entry) => entry.name.toLowerCase() === "authentication-results")?.value ?? "";
  if (!(sender === owner || /^[^<>]+ <benoitlubert@gmail\.com>$/.test(sender)) ||
      header("to") !== mailbox || header("subject") !== subject ||
      !/^mx\.google\.com\s*;/i.test(result) ||
      !/;\s*dmarc=pass\b[^;]*\bheader\.from=gmail\.com(?:\s|;|$)/i.test(result) ||
      header("in-reply-to") || header("references"))
    throw new Error("gmail-owner-mail-not-verified");

  const parts = readParts(message.payload);
  const plain = parts.filter((part) => part.mimeType === "text/plain" && !part.filename);
  if (plain.length !== 1) throw new Error("gmail-plain-text-ambiguous");
  const brief = new TextDecoder("utf-8", { fatal: true }).decode(decode(plain[0].body.data, 32_000)).trim();
  if (!brief) throw new Error("gmail-brief-empty");
  const files = parts.filter((part) => part.filename);
  if (!files.length || files.length > 6 ||
      files.some(({ body }) => !Number.isInteger(body.size) || body.size < 1) ||
      files.reduce((total, { body }) => total + body.size, 0) > maxBytes)
    throw new Error("gmail-attachment-limit");
  const assets = new Map();
  for (const { body, mimeType } of files) {
    if (!Object.hasOwn(formats, mimeType)) throw new Error("gmail-attachment-type-unsupported");
    const [extension, matches] = formats[mimeType];
    const payload = body.attachmentId
      ? await gmail(`messages/${messageId}/attachments/${encodeURIComponent(body.attachmentId)}`, { id: body.attachmentId, extension, size: body.size })
      : body;
    const bytes = decode(payload.data, body.size);
    if (bytes.length !== body.size || !matches(bytes)) throw new Error("gmail-attachment-signature-invalid");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const id = "gerard-mail-" + sha256;
    assets.set(id, { bytes, id, parcelId, sha256, file: sha256 + extension, mimeType,
      rights: {
        license: "LicenseRef-Owner-Authorized-Preview",
        scope: "local-preview",
        source: "Gmail message " + messageId,
        attribution: "Benoît Lubert",
      },
    });
  }
  return { brief, assets: [...assets.values()] };
}

export function composioMailbox({ apiKey, accountId, entityId, request = fetch }) {
  if (!apiKey || !accountId || !entityId) throw new Error("gerard-composio-connection-not-configured");
  async function execute(slug, args = {}) {
    const response = await request("https://backend.composio.dev/api/v3.1/tools/execute/" + slug, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({ arguments: { user_id: "me", ...args }, connected_account_id: accountId, entity_id: entityId }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error("composio-gmail-http-" + response.status);
    const result = await response.json();
    if (result.successful !== true || !result.data) throw new Error("composio-gmail-tool-failed-" + slug);
    return result.data;
  }

  return async (endpoint, attachment) => {
    if (endpoint === "profile") return execute("GMAIL_GET_PROFILE");
    const [, messageId] = endpoint.split("/");
    if (!attachment) {
      const result = await execute("GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID", {
        message_id: messageId.split("?")[0], format: "full",
      });
      return { id: result.messageId, labelIds: result.labelIds, payload: result.payload };
    }
    const result = await execute("GMAIL_GET_ATTACHMENT", {
      message_id: messageId, attachment_id: attachment.id, file_name: "studio-input" + attachment.extension,
    });
    const url = new URL(result.file?.s3url ?? "");
    if (url.protocol !== "https:" || !/^temp\.[a-f0-9]+\.r2\.cloudflarestorage\.com$/.test(url.hostname) ||
        url.username || url.password || url.port) throw new Error("composio-attachment-host-unexpected");
    const response = await request(url, { redirect: "error", signal: AbortSignal.timeout(30_000) });
    if (!response.ok || !response.body) throw new Error("composio-attachment-download-failed");
    let size = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > attachment.size) throw new Error("gmail-attachment-limit");
      chunks.push(chunk);
    }
    return { data: Buffer.concat(chunks).toString("base64url") };
  };
}

async function main() {
  const [messageId, output, requestFile] = process.argv.slice(2);
  if (!output) throw new Error("private output directory required");
  const gmail = composioMailbox({
    apiKey: process.env.COMPOSIO_API_KEY || process.env.Composio2,
    accountId: process.env.GERARD_COMPOSIO_GMAIL_ACCOUNT_ID,
    entityId: process.env.COMPOSIO_USER_ID,
  });
  const { brief, assets } = await intake({ gmail, messageId });
  await mkdir(resolve(output), { recursive: true, mode: 0o700 });
  const dir = await mkdtemp(join(resolve(output), messageId + "-"));
  for (const asset of assets) await writeFile(join(dir, asset.file), asset.bytes, { mode: 0o600 });
  const catalog = join(dir, "assets.json");
  await writeFile(catalog, JSON.stringify({
    version: "studio-assets-v1",
    assets: assets.map(({ bytes, ...asset }) => asset),
  }, null, 2), { mode: 0o600 });
  await writeFile(join(dir, "brief.txt"), brief, { mode: 0o600 });
  console.log(JSON.stringify({ status: "received", messageId, catalog, assets: assets.map(({ id, mimeType }) => ({ id, mimeType })) }));
  if (!requestFile) return;

  // A local, reviewed request supplies the edit decisions. Mail stays source data.
  const request = JSON.parse(await readFile(requestFile, "utf8"));
  const videos = assets.filter(({ mimeType }) => mimeType === "video/mp4");
  if (videos.length !== 1 || request.parcelId !== parcelId || request.seedId !== parcelId)
    throw new Error("studio-ambiguous-video-or-project");
  process.env.PUBLISHER_STUDIO_CATALOG = catalog;
  process.env.PUBLISHER_STUDIO_DIR = join(dir, "renders");
  const { runStudio } = await import("../artifacts/api-server/src/publisher/studio/engine.ts");
  const report = await runStudio({
    ...request, videoAssetId: videos[0].id,
    authorizedResources: ["video.studio"], automaticPublication: false,
  }, "video.studio");
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "ready-for-review") process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  await main();
