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
      ? await gmail(`messages/${messageId}/attachments/${encodeURIComponent(body.attachmentId)}`)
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

async function main() {
  const [messageId, output, requestFile] = process.argv.slice(2);
  const token = process.env.GERARD_GMAIL_ACCESS_TOKEN;
  if (!token || !output) throw new Error("recipient OAuth access token and private output directory required");
  const gmail = async (endpoint) => {
    const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/" + endpoint, {
      headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error("gmail-read-failed-" + response.status);
    return response.json();
  };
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
