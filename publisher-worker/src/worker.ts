import { discoverSocialAnalytics } from "./social-analytics-discovery";
import { publisherCronPlan } from "./scheduled-cadence";
import { editorialReviewVersion, reviewEditorialCaption } from "./editorial-caption-review";
import { publicationVeto } from "./publication-veto";
import { discoverBlacklaceMissions, emaStudioSource, missionStudioSource } from "./gerard-studio-mail";
import { catalogBook, bookIssues, readPublisherBook, approvedBookMedia } from "./book-catalog";
import { readEditorialCatalogue, editorialProposal, expandedBookCatalogue, editorialResolution } from "./editorial-catalog";
import { generateGeminiText } from "./gemini-text";
import { searchPublicWeb, fetchPublicPage } from "./public-web-discovery";
import { generateCloudflareText, type TextAiBinding, type TextRequest } from "./cloudflare-text";
import { metaverse } from "./metaverse/routes";
import { metricoolReviewMail } from "./metricool-review-mail";
import { generateMistralImage, downloadMistralImage, MistralImageError } from "../../artifacts/api-server/src/services/mistral-image";
import { candidatureAddress, candidatureId, candidatureRevision, GERARD_GMAIL, gmailCandidatureReceipt, parseCandidatureMail } from "./candidature-mail";
import { verifyPoulpeOwner } from "./poulpe-google-owner";
import { verifyGerardGithubOidc } from "./gerard-github-oidc";
import {newsletterStatus,newsletterPublicAction,newsletterProcessOneConfirmation,newsletterDeliverOne,newsletterDeliveryReady,approvedNaturalGazetteIssue,newsletterPublicIssueGate,newsletterGmailArguments,NEWSLETTER_ORIGIN,MAX_REQUEST_BYTES,type NewsletterSender} from "./blacklace-newsletter";
import {newsletterStore,newsletterSchemaReady,pruneNewsletter,hasEligibleNewsletterConfirmation,hasEligibleNewsletterIssue} from "./blacklace-newsletter-db";
import {ownerTestReady,ownerTestApproval,runOwnerTest,ownerTestTokenAction,ownerTestPageHtml,OWNER_TEST_EMAIL,OWNER_TEST_ORIGIN} from "./blacklace-newsletter-owner-test";
import {ownerTestStore} from "./blacklace-newsletter-owner-test-db";
import { readGarden } from "./garden-readonly";
import { writeAcquisitionReview } from "./notion-client-acquisition";
import { discoverBusinessTools, executeBusinessSearch, executeLinkedInJobSearch } from "./composio-discovery";
import { searchPublicJobPages, verifyJobPostings } from "./job-postings";
import { composioOperationStore } from "./composio-operation-state";
import { createMetricoolProvider } from "./metricool-composio";
import { metricoolCredentialsForBrand } from "./metricool-routing";
import { executeMetricoolPublication, MetricoolBlocked, type Publication } from "./metricool-publication";
import { metricoolStateStore } from "./metricool-state";
import { discoverComposioAccounts, isActiveAccount, isMetricoolToolkit } from "./composio-accounts";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { officialMediaBySeed, officialDestinationBySeed } from "./official-media";
import bookDestinationsCatalog from "./book-destinations-catalog.json";
import { chooseSocialTransport, previewBufferPost } from "./social-transport";
import { executeBufferBookPost, BufferTransportError, buildGerardExistingDraftQueueMutation, inspectGerardExistingDraft, GERARD_BUFFER_HARVEST_ID, GERARD_BUFFER_POST_ID, GERARD_BOOK_CHANNEL_ID, GERARD_BOOK_INSTAGRAM_CAPTION } from "./buffer-book-post";
import { classifyEditorialTopic, chooseEditorialDestination } from "./editorial-routing";
import {
  OBSERVATORY_DECISIONS,
  attachObservatoryOctopus,
  ensureObservatorySchema,
  ensureSchema,
  getSql,
  isDatabaseConfigured,
  databaseBindingDiagnostics,
  latestIteration,
  listGardenHarvests,
  getGardenHarvestById,
  listDueTentacles,
  listObservatorySources,
  markObservatorySourcesProcessed,
  rememberInnovationCandidates,
  listInnovationMemory,
  readTentacleLearning,
  recordIteration,
  setObservatoryDecision,
  upsertObservatorySource,
  upsertGardenHarvests,
  upsertTentacles,
  type ObservatoryDecision,
  type ObservatorySourceInput,
  type ObservatorySourceRow,
  type TentacleMode,
  type TentacleRow,
  type TentacleSeedInput,
} from "./db";
import { resolveKnowledgePackage } from "./knowledge/knowledge-package-resolver";
import type { NotionDiagnostics } from "./knowledge/notion";
import { knowledgeSourceDiagnostics, notionIntegrationIdentity } from "./knowledge/notion-preview";
import {
  ADAPTER_EXECUTION_CONTRACT,
  DEFAULT_OCTOPUS_URL,
  PUBLISHER_ADAPTER_CAPABILITIES,
  PUBLISHER_ADAPTER_ID,
  executeAdapterMission,
  registerWithOctopus,
  type OctopusAdapterEnvelope,
} from "./octopus-adapter";
import { observeWithOctopus, type PublisherObservationInput } from "./octopus-observation";

// Cloudflare has two different ways to give a Worker a secret value:
// - classic per-Worker "Variables and Secrets" -> env.KEY is a plain string.
// - the newer account-wide Secrets Store, bound via [[secrets_store_secrets]]
//   in wrangler.toml -> env.KEY is a binding object exposing an async
//   `.get()` that resolves to the string. Support both so this doesn't break
//   again depending on which one a secret was configured through.
export type SecretsStoreSecret = { get(): Promise<string> };
type ServiceBinding = { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> };
type Env = {
  AI?: TextAiBinding;
  TEXT_PROVIDER?: string;
  GEMINI_API_KEY?: string | SecretsStoreSecret;
  MISTRAL_API_KEY?: string | SecretsStoreSecret;
  CERENITE_ACCESS_CODE?: string | SecretsStoreSecret;
  AI_API_KEY?: string | SecretsStoreSecret;
  MISTRAL_MODEL?: string;
  COMPOSIO_API_KEY?: string | SecretsStoreSecret;
  /** Independent Composio project for Blacklace's Metricool/TikTok brand. */
  Composio2?: string | SecretsStoreSecret;
  COMPOSIO2_USER_ID?: string | SecretsStoreSecret;
  COMPOSIO2_METRICOOL_CONNECTED_ACCOUNT_ID?: string;
  BUFFER_API_KEY?: string | SecretsStoreSecret;
  BUFFER_DRAFT_WRITE_TOKEN?: string | SecretsStoreSecret;
  BUFFER_BOOK_CHANNEL_ID?: string | SecretsStoreSecret;
  BUFFER_PUBLISHING_ENABLED?: string;
  COMPOSIO_USER_ID?: string | SecretsStoreSecret;
  METRICOOL_CONNECTED_ACCOUNT_ID?: string;
  /** Separate connected account inside the existing Composio project. */
  METRICOOL_BLACKLACE_CONNECTED_ACCOUNT_ID?: string;
  METRICOOL_EXECUTION_TOKEN?: string | SecretsStoreSecret;
  METRICOOL_PUBLISHING_ENABLED?: string;
  DATABASE_URL?: string | SecretsStoreSecret;
  BLACKLACE_NEWSLETTER_MANAGE?: string;
  BLACKLACE_NEWSLETTER_ACCEPTING?: string;
  BLACKLACE_NEWSLETTER_DELIVERY?: string;
  BLACKLACE_NEWSLETTER_APPROVED_ISSUE?: string;
  BLACKLACE_NEWSLETTER_OWNER_TEST?: string;
  GITHUB_TOKEN?: string | SecretsStoreSecret;
  NOTION_API_KEY?: string | SecretsStoreSecret;
  NOTION_DATABASE_ID?: string;
  NOTION_EDITORIAL_CATALOG_DATABASE_ID?: string;
  NOTION_PAGE_ID?: string;
  NOTION_BENOIT_PROSPECTS_DATABASE_ID?: string;
  NOTION_YAEBALI_PROSPECTS_DATABASE_ID?: string;
  PUBLISHER_NOTION_WRITE_TOKEN?: string | SecretsStoreSecret;
  /** Public origin of this Worker, announced to Octopus as the adapter base. */
  PUBLISHER_PUBLIC_URL?: string;
  OCTOPUS_ENGINE_URL?: string;
  OCTOPUS_ENGINE?: ServiceBinding;
};

async function resolveSecret(value: string | SecretsStoreSecret | undefined): Promise<string> {
  if (typeof value === "string") return value.trim();
  if (value && typeof (value as SecretsStoreSecret).get === "function") {
    try {
      const resolved = await (value as SecretsStoreSecret).get();
      return typeof resolved === "string" ? resolved.trim() : "";
    } catch (_) {
      return "";
    }
  }
  return "";
}

async function mistralApiKey(env: Env): Promise<string> {
  return (await resolveSecret(env.MISTRAL_API_KEY)) || (await resolveSecret(env.AI_API_KEY));
}

const app = new Hono<{ Bindings: Env }>();
app.use("*", cors());
// Every legacy social mutation route shares the explicit human veto boundary.
app.use('/api/social/*', async (c, next) => {
  if (c.req.method === 'POST') {
    const body = await c.req.raw.clone().json().catch(() => ({}));
    if (body && typeof body === 'object' && !Array.isArray(body) && publicationVeto(body as Record<string,unknown>))
      return c.json({status:'blocked',reason:'HUMAN_PUBLICATION_VETO',scheduled:false,published:false},409);
  }
  await next();
});
app.route("/api/metaverse", metaverse);

// Explicitly authenticated, opt-in Notion writing. It only creates research-only
// review records in a fixed client-specific database; it never sends outreach.
app.post('/api/client-acquisition/notion/review', async (c) => {
  const expected = await resolveSecret(c.env.PUBLISHER_NOTION_WRITE_TOKEN);
  const provided = c.req.header('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!expected || !provided || expected !== provided) return c.json({ status: 'unauthorized' }, 401);
  const token = await resolveSecret(c.env.NOTION_API_KEY);
  let payload: unknown;
  try { payload = await c.req.json(); } catch { return c.json({ status: 'invalid-json' }, 400); }
  try {
    const result = await writeAcquisitionReview(payload, {
      NOTION_API_KEY: token,
      NOTION_BENOIT_PROSPECTS_DATABASE_ID: c.env.NOTION_BENOIT_PROSPECTS_DATABASE_ID,
      NOTION_YAEBALI_PROSPECTS_DATABASE_ID: c.env.NOTION_YAEBALI_PROSPECTS_DATABASE_ID,
    });
    return c.json(result, result.status === 'created-for-review' || result.status === 'already-exists' ? 200 : 503);
  } catch (error) {
    return c.json({ status: 'invalid-request', reason: String(error instanceof Error ? error.message : error).slice(0, 100) }, 400);
  }
});

// Observational metadata only: no schema creation, registration, AI or publishing.
app.all("/api/garden/v1/snapshot", (c) => readGarden(c.req.raw, c.env));

// Owner-only read of Gérard's private runtime. The browser's local access mode
// does not grant access to this endpoint.
app.get("/api/garden/v1/private-harvests", async (c) => {
  c.header("Cache-Control", "private, no-store");
  c.header("Vary", "Authorization");
  const provided = /^Bearer (\S+)$/.exec(c.req.header("Authorization") ?? "")?.[1];
  const expiresAt = provided ? await verifyPoulpeOwner(provided) : null;
  if (!expiresAt) return c.json({ status: "unauthorized" }, 401);

  try {
    const sql = await getSql(c.env);
    const harvests = await sql`
      WITH recent AS (
        SELECT
          h->>'harvestId' AS "harvestId",
          h->>'parcelId' AS "parcelId",
          COALESCE(NULLIF(h->>'title', ''), h->>'seedId', 'Récolte') AS title,
          h->>'content' AS content,
          h->>'harvestedAt' AS "harvestedAt",
          h->>'state' AS state,
          h->>'capability' AS capability,
          row_number() OVER (
            PARTITION BY COALESCE(h->>'capability' = 'candidature.draft', false)
            ORDER BY h->>'harvestedAt' DESC NULLS LAST, h->>'harvestId'
          ) AS position
        FROM gerard_private_runtime
        CROSS JOIN LATERAL jsonb_array_elements(payload #> '{files,harvests.json,harvests}') AS item(h)
        WHERE snapshot_key = 'poulpe-fiction'
          AND jsonb_typeof(h->'content') = 'string'
          AND btrim(h->>'content') <> ''
          AND h->>'state' IN ('harvested', 'ready-to-offer', 'ready-to-use', 'ready-to-review')
          AND h->>'content' !~* 'mode mock actif|configurez AI_PROVIDER'
          AND NOT (h->>'parcelId' = 'project-yael-prospection' AND h->>'content' ~* '420 dice|pro[.]hbtd|blacklace dice')
      )
      SELECT recent."harvestId", recent."parcelId", title, content, "harvestedAt", state, capability,
        CASE WHEN delivery.value->>'status' = 'sending' AND delivery.updated_at < NOW() - INTERVAL '2 minutes'
          THEN 'unknown' ELSE delivery.value->>'status' END AS "mailStatus",
        delivery.value->>'sentAt' AS "mailSentAt",
        delivery.value->>'recipient' AS "mailRecipient"
      FROM recent
      LEFT JOIN publisher_global_state AS delivery
        ON recent.capability = 'candidature.draft'
        AND delivery.namespace = 'gerard-candidature-mail'
        AND delivery.key = recent."harvestId"
      WHERE position <= 20
      ORDER BY "harvestedAt" DESC NULLS LAST, "harvestId"
    `;
    return c.json({ harvests, expiresAt });
  } catch {
    return c.json({ status: "unavailable" }, 503);
  }
});

app.get("/api/health", async (c) => {
  // Keep the adapter registration alive independently from the expensive
  // tentacle cron. Octopus stores adapters in memory, while Publisher's
  // autonomous production cron is intentionally disabled during quota control.
  // A normal health/readiness probe is therefore enough to heal a recycled
  // Octopus isolate without reactivating any Mistral/Canva production loop.
  const adapterRegistration = await registerWithOctopus({
    octopusUrl: octopusEngineUrl(c.env),
    publicBaseUrl: publisherPublicUrl(c.env),
    fetcher: c.env.OCTOPUS_ENGINE ? c.env.OCTOPUS_ENGINE.fetch.bind(c.env.OCTOPUS_ENGINE) as typeof fetch : undefined,
  });
  return c.json({
    status: "ok",
    service: "blacklace-publisher-worker",
    adapterRegistration,
  });
});

// Private Cérénité voice-chat endpoint. Reuses Publisher's existing Mistral text service.
// No public access, publishing side effects, database writes, or stored conversations.
app.post("/api/cerenite/chat", async (c) => {
  const origin = c.req.header("Origin") ?? "";
  const allowedOrigin = "https://benoitlub.github.io";
  c.header("Access-Control-Allow-Origin", allowedOrigin);
  c.header("Cache-Control", "no-store");
  c.header("Vary", "Origin, X-Cerenite-Access");
  if (origin !== allowedOrigin) return c.json({ error: "origin_forbidden" }, 403);
  const expected = await resolveSecret(c.env.CERENITE_ACCESS_CODE);
  const supplied = c.req.header("X-Cerenite-Access") ?? "";
  if (!expected || !supplied || supplied !== expected) return c.json({ error: "unauthorized" }, 401);
  const raw = await c.req.text();
  if (raw.length > 12000) return c.json({ error: "too_large" }, 413);
  let body: any;
  try { body = JSON.parse(raw); } catch { return c.json({ error: "invalid_json" }, 400); }
  const message = typeof body?.message === "string" ? body.message.slice(0, 500).trim() : "";
  if (!message) return c.json({ error: "message_required" }, 400);
  const history = Array.isArray(body?.history)
    ? body.history.slice(-10).filter((item: any) => item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string")
      .map((item: any) => ({ role: item.role, content: item.content.slice(0, 1100) }))
    : [];
  const persona = "Tu es Cérénité Blablabla, présentatrice officielle de BNN24 et interlocutrice du Feuch Lab. Parle français avec naturel, humour et créativité, sans formules mécaniques ni questions systématiques. Rebondis sur les paroles exactes de ton interlocuteur. Réponds en 1 à 3 phrases brèves, idéalement 20 à 45 mots au total, comme dans une vraie conversation orale. Ne développe davantage que si la personne te demande une histoire, une explication ou plus de détails. Préserve ton humour spontané sans multiplier les didascalies. N'invente pas de capacités médicales, d'EMDR ou de reprogrammation cérébrale. Respecte les refus et demandes d'arrêt.";
  const transcript = history.map((item: any) => (item.role === "user" ? "Utilisateur : " : "Cérénité : ") + item.content).join("\n");
  try {
    const artifact = await executeMistralText(c.env, {
      title: "Cérénité — conversation",
      systemPrompt: persona,
      prompt: [transcript, "Utilisateur : " + message, "Cérénité :"].filter(Boolean).join("\n"),
      maxTokens: 180,
      temperature: 0.8,
    });
    return c.json({ reply: artifact.content, model: artifact.metadata?.model });
  } catch (error) {
    console.warn("Cérénité Mistral failure", error instanceof Error ? error.message.slice(0, 160) : "unknown");
    return c.json({ error: "mistral_unavailable" }, 502);
  }
});

app.options("/api/cerenite/chat", (c) => {
  const origin = c.req.header("Origin") ?? "";
  if (origin !== "https://benoitlub.github.io") return c.body(null, 403);
  c.header("Access-Control-Allow-Origin", origin);
  c.header("Access-Control-Allow-Headers", "Content-Type, X-Cerenite-Access");
  c.header("Access-Control-Allow-Methods", "POST, OPTIONS");
  return c.body(null, 204);
});

// One-click, opt-in TTS sample. Reuses Publisher's existing Mistral secret.
app.post("/api/cerenite/voice-test", async (c) => {
  const allowedOrigin = "https://benoitlub.github.io";
  const origin = c.req.header("Origin") ?? "";
  c.header("Access-Control-Allow-Origin", allowedOrigin);
  c.header("Cache-Control", "no-store");
  c.header("Vary", "Origin, X-Cerenite-Access");
  if (origin !== allowedOrigin) return c.json({ error: "origin_forbidden" }, 403);
  const expected = await resolveSecret(c.env.CERENITE_ACCESS_CODE);
  const provided = c.req.header("X-Cerenite-Access") ?? "";
  if (!expected || !provided || provided !== expected) return c.json({ error: "unauthorized" }, 401);
  // Voxtral paused at the owner's request; no Mistral call.
  return c.json({ error: "voxtral_paused", message: "Essais Voxtral suspendus." }, 410);
});

app.options("/api/cerenite/voice-test", (c) => {
  const origin = c.req.header("Origin") ?? "";
  if (origin !== "https://benoitlub.github.io") return c.body(null, 403);
  c.header("Access-Control-Allow-Origin", origin);
  c.header("Access-Control-Allow-Headers", "Content-Type, X-Cerenite-Access");
  c.header("Access-Control-Allow-Methods", "POST, OPTIONS");
  return c.body(null, 204);
});

function safeContent(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value.map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part) return (part as any).text;
      return "";
    }).filter(Boolean).join("\n").trim();
  }
  return "";
}

async function executeMistralText(env: Env, request: { title: string; prompt: string; systemPrompt?: string; maxTokens?: number; temperature?: number }) {
  const key = await mistralApiKey(env);
  if (!key) throw new Error("Mistral n'est pas configuré dans Publisher.");
  if (!request.prompt.trim()) throw new Error("Le prompt Mistral est vide.");
  const primaryModel = (env.MISTRAL_MODEL || "mistral-small-latest").trim();
  // Fallback is limited to existing Mistral credentials, with no new provider or billing.
  // Try a different model only on 429; never hide authentication or other failures.
  const models = [...new Set([primaryModel, "ministral-8b-2512", "ministral-3b-2512"])];
  let payload: Record<string, any> = {};
  let model = primaryModel;
  for (let index = 0; index < models.length; index++) {
    model = models[index];
    const response = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        model,
        temperature: Number.isFinite(request.temperature) ? request.temperature : 0.25,
        max_tokens: Number.isFinite(request.maxTokens) ? request.maxTokens : 5000,
        messages: [
          { role: "system", content: request.systemPrompt?.trim() || "Tu es le producteur textuel de Blacklace Publisher. Produis le livrable demandé, complet, factuel et directement exploitable. N'invente aucune donnée réelle manquante." },
          { role: "user", content: request.prompt },
        ],
      }),
    });
    payload = await response.json().catch(() => ({})) as Record<string, any>;
    if (response.ok) break;
    const message = payload?.message ?? payload?.error?.message ?? `Mistral ${response.status}`;
    const retryAfter = response.headers.get("retry-after");
    const limitHeaders = ["x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset"].map((name) => {
      const value = response.headers.get(name);
      return value ? `${name}=${value.slice(0, 100)}` : null;
    }).filter(Boolean);
    const diagnostic = [`model=${model}`, `status=${response.status}`, retryAfter ? `retry-after=${retryAfter.slice(0, 100)}` : null, ...limitHeaders].filter(Boolean).join(" ");
    const error = `Mistral API error ${response.status} (${diagnostic}): ${String(message).slice(0, 300)}`;
    // A long Retry-After signals a broader quota window: avoid wasteful attempts.
    const retrySeconds = retryAfter && /^\\d+$/.test(retryAfter) ? Number(retryAfter) : 0;
    if (response.status !== 429 || retrySeconds > 60 || index === models.length - 1) throw new Error(error);
    console.warn("Mistral model rate-limited; trying configured fallback", { model, nextModel: models[index + 1], status: response.status });
  }
  const choice = Array.isArray(payload.choices) ? payload.choices[0] : null;
  const content = safeContent(choice?.message?.content);
  if (!content) throw new Error("Mistral n'a retourné aucun texte exploitable.");

  return {
    id: `mistral-text-${Date.now()}`,
    type: "text/markdown",
    title: request.title,
    content,
    mimeType: "text/markdown; charset=utf-8",
    createdAt: new Date().toISOString(),
    metadata: { provider: "mistral", model, finishReason: choice?.finish_reason ?? null, usage: payload.usage ?? null },
  };
}

async function executePublisherText(env: Env, request: TextRequest) {
  if (env.TEXT_PROVIDER === "gemini") return generateGeminiText(await resolveSecret(env.GEMINI_API_KEY), request);
  if (env.TEXT_PROVIDER !== "cloudflare") return executeMistralText(env, request);
  return generateCloudflareText(env.AI, request, async () => {
    const sql = await getSql(env);
    await sql`CREATE TABLE IF NOT EXISTS publisher_text_daily_budget (day date PRIMARY KEY, requests integer NOT NULL)`;
    const rows = await sql`INSERT INTO publisher_text_daily_budget(day,requests) VALUES ((now() AT TIME ZONE 'UTC')::date,1)
      ON CONFLICT(day) DO UPDATE SET requests=publisher_text_daily_budget.requests+1
      WHERE publisher_text_daily_budget.requests<20 RETURNING requests`;
    return rows.length === 1;
  });
}

type MistralImageToolPack = {
  contract: "publisher-tool-pack-v1";
  id: "mistral:image-generation";
  capability: "visual.generate";
  provider: "mistral";
  executable: true;
  recipe: { agentCreationRequired: false; conversationEndpoint: string; downloadEndpoint: string; tool: "image_generation"; model: string };
};

function mistralImageToolPack(): MistralImageToolPack {
  return {
    contract: "publisher-tool-pack-v1",
    id: "mistral:image-generation",
    capability: "visual.generate",
    provider: "mistral",
    executable: true,
    recipe: {
      agentCreationRequired: false,
      conversationEndpoint: "https://api.mistral.ai/v1/conversations",
      downloadEndpoint: "https://api.mistral.ai/v1/files/{file_id}/content",
      tool: "image_generation",
      model: "mistral-medium-latest",
    },
  };
}

app.get("/api/production/mistral-image-pack", async (c) => {
  const configured = Boolean(await mistralApiKey(c.env));
  return c.json({
    status: configured ? "ready" : "unavailable",
    pack: { ...mistralImageToolPack(), executable: configured },
    configured,
    evidence: "https://docs.mistral.ai/agents/tools/built-in/image_generation",
    executionFlow: ["start inline image-generation conversation with prompt", "extract image_generation tool_file.file_id", "download and validate generated image"],
  }, configured ? 200 : 503);
});

async function executeMistralImage(env: Env, prompt: string) {
  const result = await generateMistralImage(await mistralApiKey(env), prompt);
  return { ...result, contentUrl: `${publisherPublicUrl(env)}/api/production/mistral-image/content?fileId=${encodeURIComponent(result.fileId)}` };
}
function mistralImageFailure(c: any, error: unknown) {
  const failure = error instanceof MistralImageError
    ? error : new MistralImageError("MISTRAL_IMAGE_UPSTREAM_FAILED", 502, "conversation", undefined, undefined, true);
  if (failure.retryAfter) c.header("Retry-After", failure.retryAfter);
  return c.json({ status: "failed", contract: "publisher-visual-generate-v1", ...failure.toJSON() }, failure.httpStatus);
}
app.get("/api/production/mistral-image/test", async (c) => {
  try {
    const prompt = String(c.req.query("prompt") || "").trim();
    if (!prompt) return c.json({ status: "rejected", error: "Explicit parcel image prompt required" }, 400);
    const result = await executeMistralImage(c.env, prompt);
    return c.json({ status: "generated", contract: "publisher-visual-generate-v1", prompt, result });
  } catch (error) { return mistralImageFailure(c, error); }
});
app.get("/api/production/mistral-image/content", async (c) => {
  const fileId = String(c.req.query("fileId") || "").trim();
  if (!fileId) return c.json({ status: "rejected", error: "fileId is required" }, 400);
  try {
    const response = await downloadMistralImage(await mistralApiKey(c.env), fileId);
    return new Response(response.body, { status: 200, headers: {
      "Content-Type": response.headers.get("content-type")!,
      "Cache-Control": "private, no-store",
    } });
  } catch (error) { return mistralImageFailure(c, error); }
});

app.get("/api/production/mistral-image/:fileId/image.png", async (c) => {
  const fileId = String(c.req.param("fileId") || "").trim();
  if (!fileId) return c.json({ status: "rejected", error: "fileId is required" }, 400);
  const url = new URL(c.req.url);
  url.pathname = "/api/production/mistral-image/content";
  url.search = new URLSearchParams({ fileId }).toString();
  return app.fetch(new Request(url.toString(), c.req.raw), c.env);
});



// ============================================================================
// Composio (Canva) — real generative execution, ported from
// artifacts/api-server/src/services/composio.ts + routes/production.ts so
// the *permanently deployed* worker can actually produce visuals, not just
// Gérard's local text/HTML fallbacks. Only plain REST calls are used here
// (no @composio/core SDK, which needs a Node runtime) — this covers tool
// execution for an *already-connected* account. Connecting a new account
// (OAuth) still needs the full api-server run once; see docs/DEPLOYMENT.md.
// ============================================================================

const COMPOSIO_BASE_URL = "https://backend.composio.dev/api/v3.1";

interface ComposioConnectedAccount { id: string; toolkitSlug: string; status: string; }
interface ComposioTool { slug: string; name: string; description: string; toolkitSlug: string; inputSchema: Record<string, unknown> | null; }

async function isComposioConfigured(env: Env): Promise<boolean> {
  return Boolean(await resolveSecret(env.COMPOSIO_API_KEY));
}

async function composioUserId(env: Env): Promise<string> {
  return (await resolveSecret(env.COMPOSIO_USER_ID)) || "benoit-lubert";
}

/**
 * Une erreur HTTP de Composio, avec son statut conservé.
 *
 * Le message seul ne suffisait pas : les appelants ne pouvaient pas distinguer
 * « ce chemin n'est pas la bonne forme d'API » de « tu appelles trop vite ».
 */
export class ComposioHttpError extends Error {
  readonly status: number;

  readonly retryAfterSeconds?: number;

  constructor(status: number, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "ComposioHttpError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Composio demande de ralentir — l'indisponibilité est temporaire. */
export function isComposioRateLimit(error: unknown): boolean {
  return error instanceof ComposioHttpError && error.status === 429;
}

async function composioRequest(env: Env, path: string, init: RequestInit = {}, keyOverride?: string): Promise<unknown> {
  const apiKey = keyOverride || await resolveSecret(env.COMPOSIO_API_KEY);
  if (!apiKey) throw new Error("COMPOSIO_API_KEY is not configured");
  const response = await fetch(`${COMPOSIO_BASE_URL}${path}`, {
    ...init,
    headers: { Accept: "application/json", "Content-Type": "application/json", "x-api-key": apiKey, ...(init.headers || {}) },
  });
  const text = await response.text();
  let payload: unknown = null;
  try { payload = text ? JSON.parse(text) : null; } catch (_) { payload = { message: text }; }
  if (!response.ok) {
    const record = asRecord(payload);
    // Composio v3 imbrique parfois le détail sous `error` — c'est la forme du
    // 429 observé le 20/08, dont le message se perdait sinon.
    const nested = asRecord(record.error);
    const message = typeof record.message === "string"
      ? record.message
      : typeof nested.message === "string"
        ? nested.message
        : text || `Composio ${response.status}`;
    const validationDetails = Array.isArray(nested.errors)
      ? nested.errors.map((item: unknown) => typeof item === "string" ? item : JSON.stringify(item)).join("; ").slice(0, 240)
      : "";
    throw new ComposioHttpError(response.status, `Composio ${response.status}: ${message}${validationDetails ? ` — ${validationDetails}` : ""}`, Number(response.headers.get("Retry-After")) || undefined);
  }
  return payload;
}

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
}

function stringValue(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return text || null;
}

function normalize(value: string): string {
  return String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function toolkitFrom(record: Record<string, unknown>): string {
  const toolkit = asRecord(record.toolkit);
  const authConfig = asRecord(record.auth_config ?? record.authConfig);
  const authToolkit = asRecord(authConfig.toolkit);
  return stringValue(
    record.toolkit_slug ?? record.toolkitSlug ?? record.app_name ?? record.appName ??
    toolkit.slug ?? toolkit.name ?? authConfig.toolkit_slug ?? authToolkit.slug ?? authToolkit.name,
  ) || "";
}

function extractItems(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = asRecord(payload);
  for (const key of ["items", "data", "results", "tools", "connected_accounts"]) {
    const value = record[key];
    if (Array.isArray(value)) return value;
    const nested = asRecord(value);
    if (Array.isArray(nested.items)) return nested.items;
    if (Array.isArray(nested.data)) return nested.data;
    if (Array.isArray(nested.tools)) return nested.tools;
  }
  return [];
}

async function listComposioConnectedAccounts(env: Env, signal?: AbortSignal): Promise<ComposioConnectedAccount[]> {
  return discoverComposioAccounts(await composioUserId(env), (path) => composioRequest(env, path, { signal }));
}

function isActiveComposioStatus(status: string): boolean {
  return isActiveAccount(status);
}

function accountFor(accounts: ComposioConnectedAccount[], toolkitSlug: string): ComposioConnectedAccount | null {
  return accounts.find((account) => (toolkitSlug === "metricool" ? isMetricoolToolkit(account.toolkitSlug) : account.toolkitSlug === toolkitSlug) && isActiveComposioStatus(account.status)) ?? null;
}

async function listComposioTools(env: Env, toolkitSlug: string, timeoutMs?: number, maxPages = 30, signal?: AbortSignal): Promise<ComposioTool[]> {
  const normalizedToolkit = normalize(toolkitSlug);
  for (const parameter of ["toolkit_slugs", "toolkit_slug"]) {
    const found = new Map<string, ComposioTool>();
    const cursors = new Set<string>();
    let cursor = "";
    try {
      for (let page = 0; page < maxPages; page++) {
        const payload = await composioRequest(env, `/tools?${parameter}=${encodeURIComponent(toolkitSlug)}&limit=250${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, signal ? { signal } : timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {});
        for (const item of extractItems(payload)) {
          const record = asRecord(item);
          const slug = stringValue(record.slug ?? record.name ?? record.tool_slug ?? record.toolSlug);
          if (!slug) continue;
          const toolkit = normalize(toolkitFrom(record) || normalizedToolkit);
          if (toolkit !== normalizedToolkit && !(isMetricoolToolkit(toolkit) && isMetricoolToolkit(normalizedToolkit))) continue;
          const schema = asRecord(record.input_parameters ?? record.input_schema ?? record.inputSchema ?? record.parameters ?? record.schema);
          found.set(slug, { slug, name: stringValue(record.name ?? record.display_name) || slug, description: stringValue(record.description) || "", toolkitSlug: toolkit, inputSchema: Object.keys(schema).length ? schema : null });
        }
        const record = asRecord(payload), data = asRecord(record.data);
        const next = stringValue(record.next_cursor ?? record.nextCursor ?? data.next_cursor);
        if (!next) {
          if (record.has_more === true || data.has_more === true) throw new Error("COMPOSIO_TOOLS_INCOMPLETE");
          return [...found.values()];
        }
        if (cursors.has(next)) throw new Error("COMPOSIO_TOOLS_PAGINATION_LOOP");
        cursors.add(next); cursor = next;
      }
      throw new Error("COMPOSIO_TOOLS_PAGE_LIMIT");
    } catch (error) {
      if (parameter === "toolkit_slugs" && !cursor && error instanceof ComposioHttpError && [400, 404, 422].includes(error.status)) continue;
      throw error;
    }
  }
  throw new Error("COMPOSIO_TOOLS_UNAVAILABLE");
}

async function executeComposioTool(env: Env, input: { toolSlug: string; connectedAccountId: string; arguments: Record<string, unknown>; timeoutMs?: number; toolVersion?: string; userId?: string; apiKeyOverride?: string }): Promise<unknown> {
  // Composio 400s ("ActionExecute_ConnectedAccountEntityIdRequired") without
  // entity_id alongside connected_account_id — confirmed live.
  return composioRequest(env, `/tools/execute/${encodeURIComponent(input.toolSlug)}`, {
    method: "POST",
    body: JSON.stringify({ arguments: input.arguments, connected_account_id: input.connectedAccountId, entity_id: input.userId ?? await composioUserId(env), ...(input.toolVersion ? { version: input.toolVersion } : {}) }),
    ...(input.timeoutMs ? { signal: AbortSignal.timeout(input.timeoutMs) } : {}),
  }, input.apiKeyOverride);
}

function toolText(tool: ComposioTool): string {
  return `${tool.slug} ${tool.name} ${tool.description}`.toLowerCase();
}

function selectMetricoolPublishTools(tools: ComposioTool[]): ComposioTool[] {
  const positive = /\b(create|publish|schedule|send|post)\b/;
  const negative = /\b(get|list|fetch|retrieve|delete|analytics|metric|report|status)\b/;
  return tools.filter((tool) => {
    const value = toolText(tool);
    return positive.test(value) && !negative.test(value);
  });
}

function selectMetricoolAnalyticsTools(tools: ComposioTool[]): ComposioTool[] {
  return tools.filter((tool) => /analytics|metric|brand.?summary|report|post/.test(toolText(tool)) && /get|list|fetch|retrieve|analytics|metric|summary|report/.test(toolText(tool)));
}

const INNOVATION_RADAR_QUERIES = [
  { domain: "research", query: "web search research crawl scrape extract monitor trends news" },
  { domain: "creative", query: "generate image video audio voice animation design 3d" },
  { domain: "publishing", query: "social publish schedule newsletter cms website content" },
  { domain: "automation", query: "workflow trigger webhook automation database spreadsheet" },
];

async function searchComposioInnovationTools(env: Env, query: string): Promise<ComposioTool[]> {
  const payload = await composioRequest(env, `/tools?query=${encodeURIComponent(query)}&toolkit_versions=latest&include_deprecated=false&limit=40`);
  return extractItems(payload).map((item) => {
    const record = asRecord(item);
    const slug = stringValue(record.slug ?? record.tool_slug ?? record.name) || "";
    const toolkitSlug = normalize(toolkitFrom(record));
    const schema = asRecord(record.input_parameters ?? record.input_schema ?? record.inputSchema ?? record.parameters ?? record.schema);
    return {
      slug,
      name: stringValue(record.name ?? record.display_name) || slug,
      description: stringValue(record.description) || "",
      toolkitSlug,
      inputSchema: Object.keys(schema).length ? schema : null,
    };
  }).filter((tool) => Boolean(tool.slug));
}

export function innovationScore(tool: ComposioTool): number {
  const value = toolText(tool);
  let score = 0;
  if (/search|research|crawl|scrape|monitor|trend/.test(value)) score += 4;
  if (/generate|image|video|audio|voice|animation|3d|design/.test(value)) score += 4;
  if (/publish|schedule|social|newsletter|cms|content/.test(value)) score += 3;
  if (/trigger|webhook|workflow|automation/.test(value)) score += 3;
  if (/deprecated|delete|remove|payment|purchase/.test(value)) score -= 6;
  return score;
}


type InnovationVerdict = "reject" | "sandbox-candidate" | "promote-candidate";

export function evaluateInnovationCandidate(tool: ComposioTool, connected: boolean): {
  verdict: InnovationVerdict;
  score: number;
  reasons: string[];
  execution: "disabled";
} {
  const score = innovationScore(tool);
  const value = toolText(tool);
  const reasons: string[] = [];
  const risky = /delete|remove|payment|purchase|send money|transfer|credential|password/.test(value);
  const deprecated = /deprecated|legacy|obsolete/.test(value);

  if (risky) reasons.push("external-or-destructive-side-effect");
  if (deprecated) reasons.push("deprecated-capability");
  if (score < 3) reasons.push("insufficient-innovation-score");
  if (connected) reasons.push("toolkit-already-connected");
  else reasons.push("toolkit-not-connected");

  if (risky || deprecated || score < 3) {
    return { verdict: "reject", score, reasons, execution: "disabled" };
  }
  if (connected && score >= 7) {
    reasons.push("high-value-connected-capability");
    return { verdict: "promote-candidate", score, reasons, execution: "disabled" };
  }
  reasons.push("requires-sandbox-evaluation");
  return { verdict: "sandbox-candidate", score, reasons, execution: "disabled" };
}


type SocialNetwork = "instagram" | "facebook" | "youtube" | "tiktok";
const SOCIAL_NETWORKS = new Set<SocialNetwork>(["instagram", "facebook", "youtube", "tiktok"]);
const METRICOOL_MONTHLY_PUBLICATION_LIMIT = 20;

// Route every prepared publication to the existing brand until a second
// Metricool brand is explicitly connected and configured. Never guess an ID.
const DEFAULT_METRICOOL_BRAND_ID = "3350145";
const DEFAULT_METRICOOL_TIMEZONE = "Europe/Madrid";
export function resolveMetricoolDestination(input: Record<string, unknown>, brands: Record<string, string> = {}) {
  const category = String(input.category ?? input.editorialCategory ?? "").trim().toLowerCase();
  const tiktokBlacklace = Array.isArray(input.networks) && input.networks.length === 1 && String(input.networks[0]).toLowerCase().trim() === "tiktok";
  const configured = category && Object.prototype.hasOwnProperty.call(brands, category)
    ? String(brands[category] ?? "").trim()
    : "";
  // Gérard may explicitly select either of the owner's known Metricool brands.
  // The provider still verifies actual access before any write.
  const requestedBrand = String(input.brandId ?? "").trim();
  const explicitBrand = ["3350145", "7653100"].includes(requestedBrand) ? requestedBrand : "";
  return {
    category: category || "unspecified",
    brandId: explicitBrand || (tiktokBlacklace ? "7653100" : configured || DEFAULT_METRICOOL_BRAND_ID),
    timezone: DEFAULT_METRICOOL_TIMEZONE,
    routing: explicitBrand ? "gerard-explicit-brand" : tiktokBlacklace ? "explicit-tiktok-blacklace" : configured ? "configured-category" : "default-brand",
  };
}


function metricoolPublicationGuardrails(extra: Record<string, unknown> = {}) {
  return {
    monthlyPublicationLimit: METRICOOL_MONTHLY_PUBLICATION_LIMIT,
    quotaPeriod: "calendar-month",
    quotaScope: "metricool-brand",
    quotaPolicy: "block-before-scheduling-when-monthly-limit-is-reached",
    minimumSpacingHours: 4,
    ...extra,
  };
}

function metricoolNetworkUnitCost(networks: readonly string[]): number {
  return new Set(networks.map((network) => String(network).toLowerCase().trim()).filter((network) => SOCIAL_NETWORKS.has(network as SocialNetwork))).size;
}

export function evaluateMetricoolMonthlyBudget(input: { used: number; networks: readonly string[]; limit?: number }) {
  const limit = Number.isFinite(input.limit) ? Math.max(0, Math.trunc(input.limit as number)) : METRICOOL_MONTHLY_PUBLICATION_LIMIT;
  const used = Number.isFinite(input.used) ? Math.max(0, Math.trunc(input.used)) : 0;
  const requestedUnits = metricoolNetworkUnitCost(input.networks);
  const validUsage = Number.isSafeInteger(input.used) && input.used >= 0;
  const remaining = Math.max(0, limit - used);
  return {
    limit,
    used,
    remaining,
    requestedUnits,
    projectedUsed: used + requestedUnits,
    projectedRemaining: Math.max(0, remaining - requestedUnits),
    allowed: validUsage && requestedUnits > 0 && used + requestedUnits <= limit,
    accountingUnit: "published-network-item",
  };
}

/**
 * Safety-first contract between Gérard/Publisher and the eventual Metricool
 * executor. This function NEVER calls Composio/Metricool: it only validates
 * and normalizes a publication request. Keeping preparation separate from
 * execution lets us test the whole editorial hand-off without accidentally
 * publishing on Benoît's accounts.
 */
export function prepareSocialPublication(input: Record<string, unknown>) {
  const text = String(input.text ?? input.caption ?? "").trim();
  const requested = Array.isArray(input.networks) ? input.networks.map((item) => String(item).toLowerCase().trim()) : [];
  const networks = [...new Set(requested.filter((item): item is SocialNetwork => SOCIAL_NETWORKS.has(item as SocialNetwork)))];
  const media = Array.isArray(input.media) ? input.media.map(String).map((item) => item.trim()).filter(Boolean) : [];
  const publicationDate = String(input.publicationDate ?? "").trim() || null;
  const errors: string[] = [];

  if (!networks.length) errors.push("Au moins un réseau supporté est requis : instagram, facebook, youtube ou tiktok.");
  if (!text && !networks.every((network) => network === "instagram" || network === "facebook")) errors.push("Un texte est requis pour cette combinaison de réseaux.");
  if (networks.includes("instagram") && media.length === 0) errors.push("Instagram exige au moins un média.");
  if (networks.includes("tiktok") && (networks.length !== 1 || media.length !== 1 || !/\\.mp4(?:[?#]|$)/i.test(media[0]))) errors.push("TikTok Blacklace exige une seule vidéo MP4 et aucun autre réseau.");
  if (networks.includes("youtube") && media.length === 0) errors.push("YouTube exige une vidéo.");
  if (networks.includes("youtube") && !String(input.youtubeTitle ?? "").trim()) errors.push("YouTube exige un titre.");
  if (networks.includes("youtube") && typeof input.madeForKids !== "boolean") errors.push("YouTube exige madeForKids=true ou false.");

  const destination = resolveMetricoolDestination(input);
  return {
    contract: "publisher-social-publication-v1",
    status: errors.length ? "invalid" : "prepared",
    executable: false,
    autoPublish: false,
    // Brand is supplied by the caller only after Metricool confirms the account.
    // This prepares a draft; it does not grant access or trigger publication.
    brandId: destination.brandId,
    timezone: destination.timezone,
    destination,
    networks,
    text,
    media,
    publicationDate,
    youtube: networks.includes("youtube") ? {
      title: String(input.youtubeTitle ?? "").trim() || null,
      madeForKids: typeof input.madeForKids === "boolean" ? input.madeForKids : null,
      type: String(input.youtubeType ?? "video").toLowerCase() === "short" ? "short" : "video",
    } : null,
    provenance: {
      source: String(input.source ?? "gerard").trim() || "gerard",
      decision: String(input.decision ?? "").trim() || null,
      seedId: String(input.seedId ?? "").trim() || null,
    },
    errors,
  };
}

function scoreCanvaCreateTool(tool: ComposioTool): number {
  const text = toolText(tool);
  if (!text.includes("design")) return -100;
  if (/export|metadata|access|format|list|get|fetch|delete|update|comment|folder|retrieve|status|job/.test(text)) return -50;
  return (/create/.test(text) ? 80 : 0) + (/post/.test(text) ? 45 : 0) + (/designs?/.test(text) ? 30 : 0) + (/instagram|social/.test(text) ? 20 : 0) + (/canva/.test(text) ? 10 : 0);
}

function selectCanvaCreateTools(tools: ComposioTool[]): ComposioTool[] {
  return tools.map((tool) => ({ tool, score: scoreCanvaCreateTool(tool) })).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score).map((entry) => entry.tool);
}

function selectCanvaGenerativeTools(tools: ComposioTool[]): ComposioTool[] {
  return tools.filter((tool) => {
    const text = toolText(tool);
    return /\b(generate|autofill|image|text.?to.?image|magic|template|fill)\b/.test(text)
      && !/\b(get|list|fetch|retrieve|delete|status|metadata|comment)\b/.test(text);
  });
}

function scoreCanvaImageGenerator(tool: ComposioTool): number {
  const text = toolText(tool);
  if (/\b(get|list|fetch|retrieve|delete|status|metadata|comment|design)\b/.test(text)) return -100;
  return (/generate/.test(text) ? 100 : 0)
    + (/image|text.?to.?image/.test(text) ? 90 : 0)
    + (/asset|media/.test(text) ? 25 : 0)
    + (/magic/.test(text) ? 10 : 0);
}

function selectCanvaImageGenerators(tools: ComposioTool[]): ComposioTool[] {
  return tools
    .map((tool) => ({ tool, score: scoreCanvaImageGenerator(tool) }))
    .filter((entry) => entry.score > 100)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.tool);
}

function canvaImageArguments(tool: ComposioTool, prompt: string): Record<string, unknown> {
  const properties = schemaProperties(tool);
  const required = new Set(schemaRequired(tool));
  const args: Record<string, unknown> = {};
  for (const [key, definition] of Object.entries(properties)) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (/prompt|description|text/.test(normalized)) args[key] = prompt;
    else if (/aspectratio/.test(normalized)) {
      const values = Array.isArray(definition.enum) ? definition.enum : [];
      args[key] = values.find((value) => /square|1.?1/i.test(String(value))) ?? values[0] ?? "SQUARE_1_1";
    } else if (required.has(key)) args[key] = schemaValue(key, definition, prompt);
  }
  if (!Object.keys(args).some((key) => /prompt|description|text/i.test(key))) args.prompt = prompt;
  return args;
}

function extractCanvaMedia(payload: unknown) {
  const envelope = asRecord(payload);
  if (envelope.successful === false) return null;
  let mediaId: string | null = null;
  let mediaUrl: string | null = null;
  walkPayload(payload, (key, item) => {
    if (typeof item !== "string" || !item.trim()) return;
    if (!mediaId && /^(media_?id|asset_?id|id)$/i.test(key) && !/^https?:\/\//i.test(item)) mediaId = item.trim();
    if (!mediaUrl && /^(url|download_?url|image_?url|thumbnail)$/i.test(key) && /^https?:\/\//i.test(item)) mediaUrl = item.trim();
  });
  return mediaId || mediaUrl ? { mediaId, url: mediaUrl } : null;
}

async function executeCanvaImage(env: Env, prompt: string, options: { onAttemptFailure?: (failure: { toolSlug: string; error: string }) => void } = {}) {
  if (!(await isComposioConfigured(env))) return null;
  const accounts = await listComposioConnectedAccounts(env);
  const account = accountFor(accounts, "canva");
  if (!account) return null;
  const generators = selectCanvaImageGenerators(await listComposioTools(env, "canva"));
  for (const candidate of generators.slice(0, 2)) {
    try {
      const result = await executeComposioTool(env, {
        toolSlug: candidate.slug,
        connectedAccountId: account.id,
        arguments: canvaImageArguments(candidate, prompt),
      });
      const media = extractCanvaMedia(result);
      if (media) return { toolSlug: candidate.slug, media, raw: result };
      const envelope = asRecord(result);
      options.onAttemptFailure?.({
        toolSlug: candidate.slug,
        error: stringValue(envelope.error) || "Canva a répondu sans asset/media exploitable.",
      });
    } catch (error) {
      options.onAttemptFailure?.({ toolSlug: candidate.slug, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return null;
}

/** Discover connected image producers by their executable tool contracts.
 * Keep a strict cap: discovery is cheap, generation may be billed.
 */
async function executeDiscoveredImage(env: Env, prompt: string, onFailure: (failure: { toolSlug: string; error: string }) => void) {
  if (!(await isComposioConfigured(env))) return null;
  const accounts = await listComposioConnectedAccounts(env);
  const connected = accounts.filter((account) => /active|connected|success/i.test(account.status));
  for (const account of connected.slice(0, 12)) {
    if (account.toolkitSlug === "canva") continue; // Existing dedicated fallback.
    let tools: ComposioTool[] = [];
    try { tools = await listComposioTools(env, account.toolkitSlug); }
    catch (error) { onFailure({ toolSlug: account.toolkitSlug, error: String(error) }); continue; }
    const generators = tools.filter((tool) => capabilitiesFromToolText(toolText(tool)).includes("visual.generate")
      && /generat|text.to.image|creat.*image/i.test(toolText(tool))
      && !/list|search|fetch|read|get details/i.test(tool.slug));
    for (const tool of generators.slice(0, 1)) {
      try {
        const result = await executeComposioTool(env, {
          toolSlug: tool.slug, connectedAccountId: account.id,
          arguments: canvaImageArguments(tool, prompt),
        });
        const media = extractCanvaMedia(result);
        if (media?.url && /^https:\/\//i.test(media.url)) {
          return { toolSlug: tool.slug, toolkit: account.toolkitSlug, media };
        }
        onFailure({ toolSlug: tool.slug, error: "No public image URL returned." });
      } catch (error) { onFailure({ toolSlug: tool.slug, error: String(error) }); }
    }
  }
  return null;
}

function schemaProperties(tool: ComposioTool): Record<string, Record<string, any>> {
  const schema = asRecord(tool.inputSchema);
  const properties = asRecord(schema.properties ?? asRecord(schema.schema).properties);
  return Object.fromEntries(Object.entries(properties).map(([key, value]) => [key, asRecord(value)]));
}

function schemaRequired(tool: ComposioTool): string[] {
  const schema = asRecord(tool.inputSchema);
  const required = schema.required ?? asRecord(schema.schema).required;
  return Array.isArray(required) ? required.filter((item): item is string => typeof item === "string") : [];
}

function preferredEnum(values: unknown[], key: string): unknown {
  const normalized = values.map((value) => ({ value, text: String(value).toLowerCase() }));
  const preferences = key.includes("type") ? ["instagram", "social", "post", "custom", "square"] : ["png", "public", "edit", "view"];
  for (const preference of preferences) {
    const found = normalized.find((entry) => entry.text.includes(preference));
    if (found) return found.value;
  }
  return values[0];
}

function schemaValue(key: string, definition: Record<string, any>, title: string): unknown {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  const enumValues = Array.isArray(definition.enum) ? definition.enum : [];
  if (enumValues.length) return preferredEnum(enumValues, normalized);
  const type = String(definition.type ?? "").toLowerCase();
  if (/title|name|label/.test(normalized)) return `Visuel principal ${title}`;
  if (/width|height/.test(normalized)) return 1080;
  if (/design.?type|format|preset|category/.test(normalized)) return type === "object" ? { type: "custom", width: 1080, height: 1080 } : "instagram_post";
  if (/description|prompt|content|text/.test(normalized)) return `Créer un visuel Instagram carré pour ${title}.`;
  if (type === "number" || type === "integer") return 1080;
  if (type === "boolean") return false;
  if (type === "array") return [];
  if (type === "object") return {};
  return title;
}

function canvaArguments(tool: ComposioTool, title: string): Record<string, unknown> {
  const properties = schemaProperties(tool);
  const required = new Set(schemaRequired(tool));
  const args: Record<string, unknown> = {};
  for (const [key, definition] of Object.entries(properties)) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (required.has(key) || /title|name|label|width|height|design.?type|format|preset|category|description|prompt|content|text/.test(normalized)) args[key] = schemaValue(key, definition, title);
  }
  // Fallback for when Composio doesn't expose an inputSchema for this tool
  // (confirmed live: null for CANVA_CREATE_CANVA_DESIGN_WITH_OPTIONAL_ASSET) —
  // Canva's own REST API rejected a bare string here ("One of 'design_type'
  // or 'asset_id' must be defined", confirmed live via the raw response),
  // because design_type is an object ({type, name}), not a string.
  if (!("design_type" in args) && !("asset_id" in args) && /create.*canva.*design/i.test(tool.slug)) {
    args.design_type = { type: "preset", name: "instagram_post" };
  }
  // Composio's Canva create tool currently exposes no usable schema, but the
  // upstream Canva endpoint still requires design_type. Match this exact
  // discovered slug as well instead of relying only on the loose slug regex.
  if (!("design_type" in args) && !("asset_id" in args) && tool.slug === "CANVA_CREATE_CANVA_DESIGN_WITH_OPTIONAL_ASSET") {
    args.design_type = { type: "preset", name: "instagram_post" };
  }
  if (!("title" in args) && /create.*canva.*design/i.test(tool.slug)) args.title = `Visuel principal ${title}`;
  return Object.keys(args).length ? args : { title: `Visuel principal ${title}`, design_type: { type: "preset", name: "instagram_post" } };
}

function walkPayload(value: unknown, visit: (key: string, item: unknown) => void, depth = 0): void {
  if (depth > 8 || value === null || value === undefined) return;
  if (Array.isArray(value)) { value.forEach((item) => walkPayload(item, visit, depth + 1)); return; }
  if (typeof value !== "object") return;
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    visit(key, item);
    walkPayload(item, visit, depth + 1);
  }
}

export function extractCanvaArtifact(payload: unknown, title: string) {
  // Composio wraps every tool call the same way regardless of the tool's
  // own outcome: { data, successful, error, log_id }. successful:false
  // still carries a log_id (its own execution-trace id, unrelated to
  // Canva) — confirmed live: a failed call ("One of 'design_type' or
  // 'asset_id' must be defined") was previously mistaken for success
  // because nothing checked this flag, and its log_id got turned into a
  // fake link like canva.com/design/log_XXXX/edit that 400s on Canva's
  // side. Bail out before even looking for a url/id.
  const envelope = asRecord(payload);
  if (envelope.successful === false) return null;

  const urls: string[] = [];
  const ids: string[] = [];
  walkPayload(payload, (key, item) => {
    if (typeof item !== "string" || !item.trim()) return;
    if (/url|link|href|thumbnail|download/i.test(key) && /^https?:\/\//i.test(item)) urls.push(item.trim());
    // Requires "design" in the key (not optional) — a bare "..._id" (like
    // Composio's own "log_id") used to match here too, confirmed live to
    // be the exact cause of broken Canva links.
    if (/(^|_)design_?id$|designid/i.test(key) && !/^https?:\/\//i.test(item)) ids.push(item.trim());
  });
  const id = ids.find(Boolean) ?? null;
  const rankedUrls = [...new Set(urls)].sort((a, b) => ((/canva\.com\/design/i.test(b) ? 100 : 0) - (/canva\.com\/design/i.test(a) ? 100 : 0)));
  const downloadUrl = rankedUrls.find((item) => /download|export|\.png(?:\?|$)|\.jpe?g(?:\?|$)|\.webp(?:\?|$)/i.test(item)) ?? null;
  // A Canva editor/design URL only proves that a design container exists. It
  // does NOT prove that the requested visual was rendered. We previously
  // labelled such empty designs as `social-visual`, which is a false positive.
  // Until Composio returns an exported/rendered image reference, keep the
  // attempt as a failure so Gérard never presents an empty Canva document as
  // a harvested visual.
  if (!downloadUrl) return null;
  const url = rankedUrls.find((item) => /canva\.com\/design/i.test(item)) ?? downloadUrl;
  return { id: id ?? `canva_${Date.now()}`, type: "social-visual", kind: "social-visual", title: `Visuel principal · ${title}`, url, downloadUrl, mimeType: "image/png", rawReference: { designId: id } };
}

// Shared by the on-demand /api/production/execute route AND the Neon-backed
// tentacle cycle (runImproveCycle/runPlayCycle) — one execution path for
// Canva, whether triggered by a browser tab or by the Cron schedule.
//
// Cloudflare caps subrequests per Worker invocation, and Composio reports
// 32 discovered Canva tools — trying every scored candidate on failure (or,
// worse, running a whole second discovery pass just to pick an "untried"
// slug, as an earlier version of this function's caller did) can blow that
// cap on its own. `excludeSlugs`/`requireNovel` let "play" mode ask for an
// untried tool from the SAME single discovery call instead of a separate
// one, and the attempt loop is capped regardless of mode.
const CANVA_MAX_ATTEMPTS = 4;

async function executeCanvaDesign(env: Env, title: string, options: { excludeSlugs?: string[]; requireNovel?: boolean; onAttemptFailure?: (failure: { toolSlug: string; error: string }) => void } = {}): Promise<{ toolSlug: string; artifact: NonNullable<ReturnType<typeof extractCanvaArtifact>> } | null> {
  if (!(await isComposioConfigured(env))) return null;
  const accounts = await listComposioConnectedAccounts(env);
  const account = accountFor(accounts, "canva");
  if (!account) return null;
  const scored = selectCanvaCreateTools(await listComposioTools(env, "canva", undefined, 3));
  const excluded = new Set(options.excludeSlugs || []);
  const pool = options.requireNovel ? scored.filter((candidate) => !excluded.has(candidate.slug)) : scored;
  if (options.requireNovel && !pool.length) return null;
  for (const candidate of pool.slice(0, CANVA_MAX_ATTEMPTS)) {
    const args = canvaArguments(candidate, title);
    try {
      const result = await executeComposioTool(env, { toolSlug: candidate.slug, connectedAccountId: account.id, arguments: args });
      const artifact = extractCanvaArtifact(result, title);
      if (artifact?.url) return { toolSlug: candidate.slug, artifact };
      const envelope = asRecord(result);
      const detail = stringValue(envelope.error) || (envelope.successful === false ? "Composio a renvoyé successful:false sans artefact Canva." : "Réponse reçue, mais aucun artefact Canva exploitable.");
      options.onAttemptFailure?.({ toolSlug: candidate.slug, error: detail });
    } catch (error) {
      options.onAttemptFailure?.({ toolSlug: candidate.slug, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return null;
}

// ============================================================================
// Octopus health — artifacts/blacklace-publisher's octopus-witness.tsx polls
// GET /api/octopus-adapter/health, expecting a persistent Octopus service
// to ping. There isn't one: octopus-engine's only real mechanism is
// poulpe-runtime.yml, a GitHub Actions workflow triggered per-Issue, not a
// server that answers a health check. Rather than fake a permanent
// "connected" state, this reports the *truth* about that ephemeral
// mechanism: the most recent real run's outcome, straight from GitHub's
// public API. "Octopus connecté" now means "the last run actually
// succeeded", not "a socket is open".
// ============================================================================

const OCTOPUS_REPO = "benoitlub/octopus-engine";
const OCTOPUS_WORKFLOW = "poulpe-runtime.yml";
// GitHub's unauthenticated REST API allows 60 req/hour/IP, and this widget
// polls every 15s (240/hour) — cache the lookup so repeated polls within
// this window reuse one real GitHub call instead of exhausting that budget.
const OCTOPUS_HEALTH_CACHE_MS = 120_000;
let octopusHealthCache: { body: Record<string, unknown>; fetchedAt: number } | null = null;

async function githubJson(env: Env, path: string): Promise<any> {
  // Unauthenticated GitHub REST calls are capped at 60/hour *per source IP*
  // — and Cloudflare Workers egress from a shared pool of IPs used by many
  // customers at once, so that budget is gone almost immediately in
  // practice (confirmed live: GitHub 403 on the very first real check). A
  // token raises this to 5000/hour, scoped to the token itself rather than
  // whichever IP happened to serve the request. No scopes are needed for
  // read-only access to a public repo's Actions data.
  const token = await resolveSecret(env.GITHUB_TOKEN);
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "blacklace-publisher-worker" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`https://api.github.com${path}`, { headers });
  if (!response.ok) throw new Error(`GitHub ${response.status}`);
  return response.json();
}

function mapOctopusRunStatus(run: Record<string, any>): "received" | "running" | "ready" | "failed" | "idle" {
  if (run.status === "completed") return run.conclusion === "success" ? "ready" : "failed";
  if (run.status === "in_progress") return "running";
  if (run.status === "queued" || run.status === "waiting" || run.status === "requested" || run.status === "pending") return "received";
  return "idle";
}

async function buildOctopusHealth(env: Env): Promise<Record<string, unknown>> {
  const startedAt = Date.now();
  try {
    const payload = await githubJson(env, `/repos/${OCTOPUS_REPO}/actions/workflows/${OCTOPUS_WORKFLOW}/runs?per_page=1`);
    const run = Array.isArray(payload?.workflow_runs) ? payload.workflow_runs[0] : null;
    const latencyMs = Date.now() - startedAt;
    if (!run) return { status: "ok", engine: { connected: false, latencyMs }, trace: null };

    const status = mapOctopusRunStatus(run);
    let artifactCount = 0;
    if (run.status === "completed") {
      try {
        const artifacts = await githubJson(env, `/repos/${OCTOPUS_REPO}/actions/runs/${run.id}/artifacts`);
        artifactCount = Array.isArray(artifacts?.artifacts) ? artifacts.artifacts.length : 0;
      } catch (_) { /* not critical to the health signal */ }
    }
    const receivedAt: string | null = run.created_at || null;
    const completedAt: string | null = run.status === "completed" ? (run.updated_at || null) : null;
    const runLatencyMs = receivedAt && completedAt ? Math.max(0, Date.parse(completedAt) - Date.parse(receivedAt)) : null;

    return {
      status: "ok",
      engine: { connected: status === "ready", latencyMs },
      trace: {
        missionId: String(run.id),
        operationId: String(run.run_number ?? run.id),
        capability: run.event || "workflow_dispatch",
        contextId: run.head_branch || null,
        status,
        producer: "octopus-engine",
        artifactCount,
        receivedAt,
        completedAt,
        latencyMs: runLatencyMs,
        error: status === "failed" ? "Le dernier passage a échoué — voir les logs GitHub Actions du run." : null,
      },
    };
  } catch (error) {
    return { status: "ok", engine: { connected: false, latencyMs: Date.now() - startedAt }, trace: null, debugNote: error instanceof Error ? error.message : String(error) };
  }
}

// Owner-only Composio connection bootstrap for Gérard's LinkedIn job radar.
app.post("/api/gerard/job-search/connect-link", async (c) => {
  const provided = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!(await verifyGerardGithubOidc(provided, "job-search-connect"))) return c.json({ status: "unauthorized" }, 401);
  const userId = await composioUserId(c.env);
  if (userId !== "benoit-lubert") return c.json({ status: "blocked", reason: "unexpected-composio-user" }, 409);
  try {
    const payload = asRecord(await composioRequest(c.env, "/auth_configs?toolkit_slug=job_search&limit=100"));
    const data = asRecord(payload.data);
    const configs = [payload.items, payload.auth_configs, data.items, data.auth_configs].find(Array.isArray) ?? [];
    const matching = configs.filter((value: unknown) => {
      const item = asRecord(value), toolkit = asRecord(item.toolkit);
      const slug = String(item.toolkit_slug ?? toolkit.slug ?? toolkit.key ?? "").toLowerCase().replace(/_/g, "-");
      return slug === "job-search" && item.is_disabled !== true && item.disabled !== true && Boolean(item.id ?? item.auth_config_id);
    });
    if (matching.length > 1) return c.json({ status: "blocked", reason: "job-search-auth-config-ambiguous", matchingConfigs: matching.length }, 409);
    let authConfigId = matching.length === 1
      ? String(asRecord(matching[0]).id ?? asRecord(matching[0]).auth_config_id)
      : "";
    if (!authConfigId) {
      const created = asRecord(await composioRequest(c.env, "/auth_configs", {
        method: "POST",
        body: JSON.stringify({ toolkit: { slug: "job_search" }, auth_config: { type: "use_custom_auth", authScheme: "API_KEY", name: "Gérard Job Search", credentials: {} } }),
        signal: AbortSignal.timeout(15000),
      }));
      const createdConfig = asRecord(created.auth_config ?? asRecord(created.data).auth_config);
      authConfigId = String(createdConfig.id ?? createdConfig.nanoid ?? "");
      if (!authConfigId) return c.json({ status: "blocked", reason: "job-search-auth-config-create-failed" }, 502);
    }
    const response = asRecord(await composioRequest(c.env, "/connected_accounts/link", {
      method: "POST",
      body: JSON.stringify({ auth_config_id: authConfigId, user_id: userId, alias: "Gerard LinkedIn job search" }),
      signal: AbortSignal.timeout(15000),
    }));
    const redirectUrl = stringValue(response.redirect_url ?? asRecord(response.data).redirect_url);
    if (!redirectUrl || !redirectUrl.startsWith("https://connect.composio.dev/")) return c.json({ status: "blocked", reason: "invalid-composio-redirect" }, 502);
    return c.json({ status: "link-ready", redirectUrl, expiresAt: response.expires_at ?? null, userId, toolkit: "job_search" });
  } catch (error) {
    const status = error instanceof ComposioHttpError ? error.status : 502;
    return c.json({ status: "blocked", reason: error instanceof Error ? error.message.slice(0, 200) : "composio-link-failed" }, 502);
  }
});

// Owner-only OAuth bootstrap for the existing blacklace project user. The
// GitHub OIDC caller must be benoitlub/poulpe-fiction; no public endpoint,
// static token, or project key is exposed. Links expire after 10 minutes.
app.post("/api/gerard/gmail/connect-link", async (c) => {
  const provided = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!(await verifyGerardGithubOidc(provided, "gmail-connect"))) return c.json({ status: "unauthorized" }, 401);
  const userId = await composioUserId(c.env);
  if (userId !== "benoit-lubert") return c.json({ status: "blocked", reason: "unexpected-composio-user" }, 409);
  try {
    const response = asRecord(await composioRequest(c.env, "/connected_accounts/link", {
      method: "POST",
      body: JSON.stringify({
        auth_config_id: "ac_8AbPvmQEu8iS",
        user_id: "benoit-lubert",
      }),
      signal: AbortSignal.timeout(15000),
    }));
    const redirectUrl = stringValue(response.redirect_url ?? asRecord(response.data).redirect_url);
    if (!redirectUrl || !redirectUrl.startsWith("https://connect.composio.dev/")) {
      return c.json({ status: "blocked", reason: "invalid-composio-redirect" }, 502);
    }
    return c.json({ status: "link-ready", redirectUrl, expiresAt: response.expires_at ?? null, userId });
  } catch (error) {
    const status = error instanceof ComposioHttpError ? error.status : 502;
    return c.json({ status: "blocked", reason: error instanceof Error ? error.message.slice(0, 200) : "composio-link-failed" }, 502);
  }
});

async function findGerardGmail(env: Env) {
  const sender = GERARD_GMAIL;
  const configuredUserId = await composioUserId(env);
  const scopedUserIds = [...new Set([configuredUserId, sender, "benoitlubert@gmail.com"])];
  const verified = new Map<string, { account: ComposioConnectedAccount; userId: string; projectKey?: string }>();
  async function checkIdentity(account: ComposioConnectedAccount, userId: string, projectKey?: string) {
    try {
      const profile = asRecord(await executeComposioTool(env, {
        toolSlug: "GMAIL_GET_PROFILE", connectedAccountId: account.id, userId,
        apiKeyOverride: projectKey, arguments: { user_id: "me" }, timeoutMs: 7000,
      }));
      const identity = String(stringValue(asRecord(profile.data).emailAddress ??
        asRecord(asRecord(profile.data).data).emailAddress ?? profile.emailAddress) ?? "").toLowerCase();
      if (identity === sender) verified.set(account.id, { account, userId, projectKey });
    } catch {
      // A profile that cannot be verified is never an eligible sender.
    }
  }

  await Promise.allSettled(scopedUserIds.map(async userId => {
    const candidates = (await discoverComposioAccounts(userId, path =>
      composioRequest(env, path, { signal: AbortSignal.timeout(7000) })))
      .filter(account => account.toolkitSlug === "gmail" && isActiveComposioStatus(account.status));
    await Promise.all(candidates.map(account => checkIdentity(account, userId)));
  }));
  if (!verified.size) {
    // The owner test can discover Gérard under either existing project even
    // when the link is owned by a different Composio entity ID.
    const alternateKey = await resolveSecret(env.Composio2);
    const projects = alternateKey ? [undefined, alternateKey] : [undefined];
    const lookupDeadline = AbortSignal.timeout(12000);
    await Promise.allSettled(projects.map(async projectKey => {
      const candidates: { account: ComposioConnectedAccount; userId: string }[] = [];
      let cursor = "";
      const seen = new Set<string>();
      for (let page = 0; page < 3; page++) {
        const suffix = cursor ? "&cursor=" + encodeURIComponent(cursor) : "";
        const payload = asRecord(await composioRequest(env,
          "/connected_accounts?toolkit_slugs=gmail&account_type=ALL&limit=100" + suffix,
          { signal: lookupDeadline }, projectKey));
        const data = asRecord(payload.data);
        const items = [payload.items, payload.connected_accounts, data.items, data.connected_accounts].find(Array.isArray);
        if (!items) return;
        for (const value of items) {
          const item = asRecord(value);
          const id = String(item.id ?? "");
          const userId = String(item.user_id ?? item.userId ?? "");
          const toolkitSlug = String(asRecord(item.toolkit).slug ?? item.toolkit_slug ?? "").toLowerCase();
          const status = String(item.status ?? "");
          if (!id || !userId || toolkitSlug !== "gmail" || !isActiveComposioStatus(status) || seen.has(id)) continue;
          seen.add(id);
          candidates.push({ account: { id, toolkitSlug, status }, userId });
        }
        cursor = String(payload.next_cursor ?? data.next_cursor ?? "");
        if (!cursor) {
          // Do not select a sender from an incomplete or unexpectedly large account list.
          if (candidates.length <= 16) await Promise.all(candidates.map(({ account, userId }) =>
            checkIdentity(account, userId, projectKey)));
          return;
        }
      }
    }));
  }
  return { matches: verified.size, connection: verified.size === 1 ? [...verified.values()][0] : null };
}


// Newsletter is a deliberately distinct, private consent list. Existing Gérard
// OAuth/OIDC sender only; the general outreach route CCs Benoît and is not used.
function blacklaceNewsletterFlags(env:Env){
  return {manage:env.BLACKLACE_NEWSLETTER_MANAGE,accepting:env.BLACKLACE_NEWSLETTER_ACCEPTING,
    delivery:env.BLACKLACE_NEWSLETTER_DELIVERY,approvedIssue:env.BLACKLACE_NEWSLETTER_APPROVED_ISSUE,ownerTest:env.BLACKLACE_NEWSLETTER_OWNER_TEST};
}

// A strictly separate, one-shot owner test. The existing Google-verified
// owner identity (email hash + signature + audience) authorizes this path,
// never caller-provided addresses or the normal runtime campaign authority.
app.post("/api/gerard/newsletter/owner-test",async c=>{
 c.header("Cache-Control","no-store");c.header("Vary","Origin, Authorization");
 const flags=blacklaceNewsletterFlags(c.env);
 if(!ownerTestReady(flags))return c.json({status:"owner-test-closed"},503);
 if(c.req.header("Origin")!==NEWSLETTER_ORIGIN)return c.json({status:"owner-test-forbidden"},403);
 c.header("Access-Control-Allow-Origin",NEWSLETTER_ORIGIN);
 const raw=await c.req.text();if(raw.length>MAX_REQUEST_BYTES)return c.json({status:"owner-test-invalid-request"},400);
 let input:unknown;try{input=JSON.parse(raw);}catch{return c.json({status:"owner-test-invalid-request"},400);}
 if(!ownerTestApproval(input))return c.json({status:"owner-test-approval-required"},400);
 const provided=/^Bearer (\S+)$/.exec(c.req.header("Authorization")??"")?.[1];
 if(!provided||!(await verifyPoulpeOwner(provided)))return c.json({status:"owner-test-forbidden"},403);
 try{
  const store=ownerTestStore(await getSql(c.env));
  // Once reserved, even a failed/unknown outcome cannot invoke Gmail again.
  if(await store.status())return c.json({status:"owner-test-already-reserved"},409);
  const {connection}=await findGerardGmail(c.env);
  if(!connection)return c.json({status:"owner-test-gmail-sender-unverified"},503);
  const send:NewsletterSender=async mail=>{
   if(mail.recipientEmail!==OWNER_TEST_EMAIL)throw Error("owner-test-recipient-mismatch");
   const result=await executeComposioTool(c.env,{
    toolSlug:"GMAIL_SEND_EMAIL",connectedAccountId:connection.account.id,userId:connection.userId,
    apiKeyOverride:connection.projectKey,timeoutMs:20000,
    arguments:{user_id:"me",recipient_email:OWNER_TEST_EMAIL,subject:mail.subject,body:mail.body,is_html:false}
   });
   return gmailCandidatureReceipt(result);
  };
  const r=await runOwnerTest(flags,true,input,store,send);
  return c.json({status:r.status},r.http);
 }catch{return c.json({status:"owner-test-unavailable"},503);}
});
app.get("/api/gerard/newsletter/owner-test/status",async c=>{
 c.header("Cache-Control","no-store");c.header("Vary","Origin, Authorization");
 if(!ownerTestReady(blacklaceNewsletterFlags(c.env)))return c.json({status:"owner-test-closed"},503);
 if(c.req.header("Origin")!==NEWSLETTER_ORIGIN)return c.json({status:"owner-test-forbidden"},403);
 c.header("Access-Control-Allow-Origin",NEWSLETTER_ORIGIN);
 const provided=/^Bearer (\S+)$/.exec(c.req.header("Authorization")??"")?.[1];
 if(!provided||!(await verifyPoulpeOwner(provided)))return c.json({status:"owner-test-forbidden"},403);
 try{return c.json({status:await ownerTestStore(await getSql(c.env)).status()??"owner-test-not-requested",testOnly:true});}
 catch{return c.json({status:"owner-test-unavailable"},503);}
});
// The test link presents an explicit same-origin action, never a GET mutation.
app.get("/api/blacklace-newsletter/owner-test",c=>{
 c.header("Cache-Control","no-store");c.header("Referrer-Policy","no-referrer");
 c.header("X-Content-Type-Options","nosniff");
 c.header("Content-Security-Policy","default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
 if(!ownerTestReady(blacklaceNewsletterFlags(c.env)))return c.json({status:"owner-test-closed"},503);
 return c.html(ownerTestPageHtml);
});
app.post("/api/blacklace-newsletter/owner-test/:action",async c=>{
 c.header("Cache-Control","no-store");c.header("Vary","Origin");c.header("Referrer-Policy","no-referrer");
 const flags=blacklaceNewsletterFlags(c.env);
 if(!ownerTestReady(flags))return c.json({status:"owner-test-closed"},503);
 if(c.req.header("Origin")!==OWNER_TEST_ORIGIN)return c.json({status:"owner-test-forbidden"},403);
 c.header("Access-Control-Allow-Origin",OWNER_TEST_ORIGIN);
 const action=c.req.param("action");if(!["confirm","unsubscribe"].includes(action))return c.json({status:"owner-test-invalid-action"},404);
 const raw=await c.req.text();if(raw.length>MAX_REQUEST_BYTES)return c.json({status:"owner-test-invalid-request"},400);
 let input:unknown;try{input=JSON.parse(raw);}catch{return c.json({status:"owner-test-invalid-request"},400);}
 try{
  const r=await ownerTestTokenAction(flags,action,input,ownerTestStore(await getSql(c.env)));
  return c.json({status:r.status,testOnly:true},r.http);
 }catch{return c.json({status:"owner-test-unavailable"},503);}
});

app.get("/api/blacklace-newsletter/status",async c=>{
  c.header("Cache-Control","no-store");c.header("Vary","Origin");
  if(c.req.header("Origin")!==NEWSLETTER_ORIGIN)return c.json({status:"forbidden"},403);
  c.header("Access-Control-Allow-Origin",NEWSLETTER_ORIGIN);
  const state=newsletterStatus(blacklaceNewsletterFlags(c.env));
  if(state.status!=="accepting")return c.json({status:"closed"},503);
  // Only after explicit activation; establish that the isolated schema exists.
  try{
    const sql=await getSql(c.env);
    if(!await newsletterSchemaReady(sql))return c.json({status:"unavailable"},503);
    return c.json({status:state.status,consentVersion:state.consentVersion,...newsletterPublicIssueGate(blacklaceNewsletterFlags(c.env))});
  }catch{return c.json({status:"unavailable"},503);}
});
app.post("/api/blacklace-newsletter/:action",async c=>{
  c.header("Cache-Control","no-store");c.header("Vary","Origin");
  if(c.req.header("Origin")!==NEWSLETTER_ORIGIN)return c.json({status:"forbidden"},403);
  c.header("Access-Control-Allow-Origin",NEWSLETTER_ORIGIN);
  const action=c.req.param("action"),flags=blacklaceNewsletterFlags(c.env);
  if(!["request","confirm","unsubscribe"].includes(action))return c.json({status:"unknown-action"},404);
  if(flags.manage!=="enabled"||(action==="request"&&newsletterStatus(flags).status!=="accepting"))return c.json({status:"closed"},503);
  const raw=await c.req.text();if(raw.length>MAX_REQUEST_BYTES)return c.json({status:"invalid-request"},400);
  let input:unknown;try{input=JSON.parse(raw);}catch{return c.json({status:"invalid-request"},400);}
  try{
    const store=newsletterStore(await getSql(c.env));
    const r=await newsletterPublicAction(action,input,flags,store);
    return c.json({status:r.status},r.http);
  }catch{return c.json({status:"unavailable"},503);}
});
app.post("/api/gerard/newsletter/dispatch",async c=>{
  c.header("Cache-Control","no-store");c.header("Vary","Authorization");
  const flags=blacklaceNewsletterFlags(c.env);
  // Closed by default and before 1 January. Existing trusted runtime identity,
  // not a new token, not an arbitrary recipient or campaign supplied by caller.
  if(!newsletterDeliveryReady(flags))return c.json({status:"closed"},503);
  const provided=c.req.header("Authorization")?.replace(/^Bearer\s+/i,"")??"";
  const raw=await c.req.text();if(raw.length>MAX_REQUEST_BYTES)return c.json({status:"invalid-request"},400);
  let input:Record<string,unknown>;try{input=asRecord(JSON.parse(raw));}catch{return c.json({status:"invalid-request"},400);}
  const mode=input.mode;
  if(mode!=="confirmation"&&mode!=="issue")return c.json({status:"invalid-request"},400);
  if(mode==="confirmation"?Object.keys(input).length!==1:Object.keys(input).length!==2||Object.keys(input).some(k=>!["mode","issueId"].includes(k)))return c.json({status:"invalid-request"},400);
  if(!(await verifyGerardGithubOidc(provided,mode==="issue"?"gazette-issue-send":"runtime-send")))return c.json({status:"unauthorized"},401);
  const approvedIssue=mode==="issue"?approvedNaturalGazetteIssue(flags,input.issueId):null;
  if(mode==="issue"&&!approvedIssue)return c.json({status:"edition-not-approved-or-expired"},409);
  try{
    const sql=await getSql(c.env);
    if(!await newsletterSchemaReady(sql))return c.json({status:"unavailable"},503);
    if(mode==="confirmation"){
      // Fail closed on maintenance failure; no provider call for an empty queue.
      await pruneNewsletter(sql);
      if(!await hasEligibleNewsletterConfirmation(sql))return c.json({status:"no-eligible-or-cap"});
    }else if(!approvedIssue||!await hasEligibleNewsletterIssue(sql,approvedIssue.id))return c.json({status:"no-eligible-or-cap"});
    const store=newsletterStore(sql);
    // Preserve the established confirmation path. For v2, lookup only inside
    // prepareIssueSender(), after the atomic claim and fresh consent check.
    let connection=mode==="confirmation"?(await findGerardGmail(c.env)).connection:null;
    if(mode==="confirmation"&&!connection)return c.json({status:"gmail-sender-unverified"},503);
    const prepareIssueSender=async()=>{
      connection=(await findGerardGmail(c.env)).connection;
      if(!connection)throw Error("gmail-sender-unverified");
    };
    const send:NewsletterSender=async mail=>{
      // Send exactly one email to the database-selected address. No CC/BCC,
      // no prospecting, no generic Gmail route, no automatic uncertain retries.
      const ready=connection;
      if(!ready)throw Error("gmail-sender-unverified");
      const result=await executeComposioTool(c.env,{
        toolSlug:"GMAIL_SEND_EMAIL",connectedAccountId:ready.account.id,userId:ready.userId,
        apiKeyOverride:ready.projectKey,timeoutMs:20000,
        arguments:newsletterGmailArguments(mail)
      });
      return gmailCandidatureReceipt(result);
    };
    const r=mode==="confirmation"?await newsletterProcessOneConfirmation(flags,store,send):
      await newsletterDeliverOne(flags,input.issueId,store,send,Date.now(),prepareIssueSender);
    return c.json({status:r.status},r.http);
  }catch{return c.json({status:"unavailable"},503);}
});

// Gérard's autonomous outreach transport. GitHub OIDC binds this route to the
// scheduled Gérard runtime on main. Every message includes Benoît in CC;
// the database reservation is permanent even if the provider times out.
app.post("/api/gerard/gmail/studio-source", async (c) => {
  c.header("Cache-Control", "no-store");
  const provided = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!(await verifyGerardGithubOidc(provided, "runtime-send"))) return c.json({status:"unauthorized"},401);
  try {
    const {connection,matches} = await findGerardGmail(c.env);
    if (!connection) return c.json({status:"blocked",reason:matches>1?"gmail-identity-not-unique":"gmail-sender-identity-not-found"},409);
    const source = await emaStudioSource((toolSlug,args) => executeComposioTool(c.env, {
      toolSlug,arguments:args,connectedAccountId:connection.account.id,userId:connection.userId,
      apiKeyOverride:connection.projectKey,timeoutMs:30000,
    }));
    return c.json(source);
  } catch (error) {
    // Expose only our fixed diagnostic codes, never a provider's private payload.
    const codes = new Set(["gmail-read-tool-failed","gmail-source-invalid","gmail-owner-mail-not-verified",
      "gmail-single-mp4-required","gmail-studio-source-not-unique","gmail-attachment-host-unexpected","gmail-source-id-mismatch"]);
    const code = error instanceof Error && codes.has(error.message) ? error.message : "gmail-studio-source-unavailable";
    return c.json({status:"blocked",reason:code,publicationEnabled:false},502);
  }
});

app.post("/api/gerard/gmail/mission-source", async (c) => {
  c.header("Cache-Control", "no-store");
  const provided = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!(await verifyGerardGithubOidc(provided, "runtime-send"))) return c.json({status:"unauthorized"},401);
  const input = asRecord(await c.req.json().catch(() => null));
  if (input.mode === "discover") {
    try {
      const {connection,matches} = await findGerardGmail(c.env);
      if (!connection) return c.json({status:"blocked",reason:matches>1?"gmail-identity-not-unique":"gmail-sender-identity-not-found"},409);
      const result = await discoverBlacklaceMissions((toolSlug,args) => executeComposioTool(c.env, {
        toolSlug,arguments:args,connectedAccountId:connection.account.id,userId:connection.userId,
        apiKeyOverride:connection.projectKey,timeoutMs:10000,
      }));
      return c.json(result);
    } catch (error) {
      const reason = error instanceof Error && error.message === "gmail-mission-list-incomplete" ? error.message : "gmail-mission-list-unavailable";
      return c.json({status:"blocked",reason,publicationEnabled:false},502);
    }
  }
  const messageId = stringValue(input.messageId) ?? "";
  const subject = stringValue(input.subject) ?? "";
  if (!/^[a-f0-9]{10,32}$/.test(messageId) || (!/^Mission #[1-9][0-9]* — .{1,180}$/.test(subject) && subject !== "Mission — Nouveaux décors Blacklace Island — transfert Publisher / Metaverse Creator")) return c.json({status:"invalid-mission"},400);
  try {
    const {connection,matches} = await findGerardGmail(c.env);
    if (!connection) return c.json({status:"blocked",reason:matches>1?"gmail-identity-not-unique":"gmail-sender-identity-not-found"},409);
    const source = await missionStudioSource((toolSlug,args) => executeComposioTool(c.env, {
      toolSlug,arguments:args,connectedAccountId:connection.account.id,userId:connection.userId,
      apiKeyOverride:connection.projectKey,timeoutMs:30000,
    }), messageId, subject);
    return c.json(source);
  } catch (error) {
    // Expose only our fixed diagnostic codes, never a provider's private payload.
    const codes = new Set(["gmail-read-tool-failed","gmail-source-invalid","gmail-owner-mail-not-verified",
      "gmail-mission-attachments-invalid","gmail-studio-source-not-unique","gmail-attachment-host-unexpected","gmail-source-id-mismatch"]);
    const code = error instanceof Error && codes.has(error.message) ? error.message : "gmail-studio-source-unavailable";
    return c.json({status:"blocked",reason:code,publicationEnabled:false},502);
  }
});

app.post("/api/gerard/gmail/send", async (c) => {
  const provided = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!(await verifyGerardGithubOidc(provided, "runtime-send"))) return c.json({ status: "unauthorized" }, 401);
  const input = asRecord(await c.req.json().catch(() => ({})));
  const operationId = stringValue(input.operationId) ?? "";
  const recipient = (stringValue(input.recipientEmail) ?? "").toLowerCase();
  const subject = stringValue(input.subject) ?? "";
  const body = stringValue(input.body) ?? "";
  const sender = GERARD_GMAIL;
  const ownerCc = "benoitlubert@gmail.com";
  if (!/^gerard-mail-[a-zA-Z0-9_-]{8,100}$/.test(operationId) ||
      !/^[^@\s<>]+@[^@\s<>]+\.[a-zA-Z]{2,}$/.test(recipient) ||
      subject.length < 3 || subject.length > 250 ||
      body.length < 10 || body.length > 30000) {
    return c.json({ status: "invalid-mail", reason: "operation-id-recipient-subject-or-body" }, 400);
  }
  // The relay must not auto-publish 420 Dice while its creative is under review.
  if (subject.startsWith("[Gerard Metricool v1]")) {
    const relay = asRecord(await new Response(body).json().catch(() => null));
    const seedId = stringValue(relay.seedId) ?? "";
    if (/420[^a-z0-9]*dice/i.test(seedId)) {
      return c.json({ status: "blocked", reason: "420-dice-review-required" }, 409);
    }
  }
  let view: ReturnType<typeof metricoolReviewMail>;
  try { view = metricoolReviewMail({subject,body,recipientEmail:recipient,presentation:input.presentation,operationId}); }
  catch (error) {
    const reason = error instanceof Error && error.message === "420-dice-review-required" ? error.message : "metricool-review-invalid";
    return c.json({status:"blocked",reason},reason === "420-dice-review-required" ? 409 : 400);
  }
  const { connection, matches } = await findGerardGmail(c.env);
  if (!connection) return c.json({
    status: "blocked", reason: matches > 1 ? "gmail-identity-not-unique" : "gmail-sender-identity-not-found",
    verifiedMatches: matches,
  }, 409);
  const { account, userId: gmailUserId, projectKey } = connection;
  let sql: Awaited<ReturnType<typeof getSql>>;
  try {
    sql = await getSql(c.env);
    const reserved = await sql`INSERT INTO publisher_global_state (namespace,key,value,version,updated_at)
      VALUES ('gerard-autonomous-mail',${operationId},${JSON.stringify({ status: "sending", recipient, cc: ownerCc, ...(view.relay ? {relay:view.relay} : {}) })}::jsonb,1,NOW())
      ON CONFLICT (namespace,key) DO NOTHING RETURNING version`;
    if (!reserved.length) return c.json({ status: "blocked", reason: "operation-already-reserved", operationId }, 409);
  } catch {
    return c.json({ status: "blocked", reason: "reservation-unavailable" }, 503);
  }
  try {
    const result = asRecord(await executeComposioTool(c.env, {
      toolSlug: "GMAIL_SEND_EMAIL", connectedAccountId: account.id,
      userId: gmailUserId, apiKeyOverride: projectKey, arguments: { user_id: "me", recipient_email: recipient, cc: [ownerCc], subject:view.subject, body:view.body, is_html: false },
      timeoutMs: 20000,
    }));
    if (result.successful === false || asRecord(result.data).successful === false) throw new Error("PROVIDER_REJECTED");
    await sql`UPDATE publisher_global_state SET
      value=${JSON.stringify({ status: "sent", recipient, cc: ownerCc, sender, subject:view.subject, ...(view.relay ? {relay:view.relay} : {}) })}::jsonb,
      version=version+1,updated_at=NOW()
      WHERE namespace='gerard-autonomous-mail' AND key=${operationId}`;
    return c.json({ status: "sent", recipient, cc: ownerCc, sender, operationId });
  } catch {
    return c.json({ status: "unknown", reason: "provider-result-unconfirmed",
      operationId, retryAllowed: false }, 502);
  }
});

// Each approval is bound to one owner-visible draft revision and one recipient.
app.post("/api/garden/v1/candidatures/:id/send", async (c) => {
  c.header("Cache-Control", "private, no-store");
  c.header("Vary", "Authorization");
  const token = /^Bearer (\S+)$/.exec(c.req.header("Authorization") ?? "")?.[1];
  if (!token || !(await verifyPoulpeOwner(token))) return c.json({ status: "unauthorized" }, 401);
  const id = c.req.param("id");
  const input = asRecord(await c.req.json().catch(() => null));
  const revision = typeof input.revision === "string" ? input.revision : "";
  const approvedRecipient = candidatureAddress(input.recipient);
  if (!candidatureId.test(id) || !/^[a-f0-9]{64}$/.test(revision) || !approvedRecipient) {
    return c.json({ status: "invalid-approval" }, 400);
  }

  try {
    const sql = await getSql(c.env);
    const existing = await sql`SELECT value FROM publisher_global_state
      WHERE namespace='gerard-candidature-mail' AND key=${id}`;
    if (existing.length) {
      const delivery = asRecord(existing[0].value);
      return c.json({ status: delivery.status === "sent" ? "sent" : "unknown", sentAt: delivery.sentAt ?? null, recipient: delivery.recipient ?? null });
    }
    const rows = await sql`SELECT h->>'content' AS content FROM gerard_private_runtime
      CROSS JOIN LATERAL jsonb_array_elements(payload #> '{files,harvests.json,harvests}') AS item(h)
      WHERE snapshot_key='poulpe-fiction' AND h->>'harvestId'=${id}
        AND h->>'parcelId'='benoit-career' AND h->>'capability'='candidature.draft'
        AND h->>'state'='ready-to-review' LIMIT 1`;
    const content = rows[0]?.content;
    if (typeof content !== "string" || await candidatureRevision(content) !== revision) {
      return c.json({ status: "draft-changed" }, 409);
    }
    const draft = parseCandidatureMail(content);
    if (!draft || (draft.recipient && draft.recipient !== approvedRecipient)) {
      return c.json({ status: "invalid-approval" }, 409);
    }

    const { connection } = await findGerardGmail(c.env);
    if (!connection) return c.json({ status: "gmail-unavailable" }, 503);
    const reserved = await sql`INSERT INTO publisher_global_state (namespace,key,value,version,updated_at)
      SELECT 'gerard-candidature-mail', ${id}, ${JSON.stringify({
        status: "sending", recipient: approvedRecipient, revision,
      })}::jsonb, 1, NOW()
      WHERE EXISTS (
        SELECT 1 FROM gerard_private_runtime
        CROSS JOIN LATERAL jsonb_array_elements(payload #> '{files,harvests.json,harvests}') AS item(h)
        WHERE snapshot_key='poulpe-fiction' AND h->>'harvestId'=${id}
          AND h->>'parcelId'='benoit-career' AND h->>'capability'='candidature.draft'
          AND h->>'state'='ready-to-review' AND h->>'content'=${content}
      )
      ON CONFLICT (namespace,key) DO NOTHING RETURNING version`;
    if (!reserved.length) return c.json({ status: "check-delivery" }, 409);

    try {
      const result = await executeComposioTool(c.env, {
        toolSlug: "GMAIL_SEND_EMAIL", connectedAccountId: connection.account.id,
        userId: connection.userId, apiKeyOverride: connection.projectKey, timeoutMs: 20000,
        arguments: { user_id: "me", recipient_email: approvedRecipient, subject: draft.subject, body: draft.body, is_html: false },
      });
      const messageId = gmailCandidatureReceipt(result);
      if (!messageId) throw new Error("GMAIL_RECEIPT_UNCONFIRMED");
      const sentAt = new Date().toISOString();
      await sql`UPDATE publisher_global_state SET value=${JSON.stringify({
        status: "sent", recipient: approvedRecipient, revision, messageId, sentAt,
      })}::jsonb, version=version+1, updated_at=NOW()
        WHERE namespace='gerard-candidature-mail' AND key=${id}`;
      return c.json({ status: "sent", sentAt, recipient: approvedRecipient });
    } catch {
      await sql`UPDATE publisher_global_state SET value=jsonb_set(value, '{status}', '"unknown"'::jsonb),
        version=version+1, updated_at=NOW()
        WHERE namespace='gerard-candidature-mail' AND key=${id} AND value->>'status'='sending'`
        .catch(() => {});
      return c.json({ status: "unknown" }, 502);
    }
  } catch {
    return c.json({ status: "unavailable" }, 503);
  }
});

// Owner-only Composio mail transport: requires the existing Publisher write token.
// Never sends to leads; a durable reservation prevents duplicate sends after
// timeouts and uncertain provider responses.
app.post("/api/gerard/gmail/owner-test", async (c) => {
  const provided = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!(await verifyGerardGithubOidc(provided))) return c.json({ status: "unauthorized" }, 401);
  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({}));
  const operationId = String(body.operationId ?? "");
  if (!/^gerard-owner-[a-zA-Z0-9_-]{8,80}$/.test(operationId)) return c.json({ status: "invalid-operation-id" }, 400);
  const sender = GERARD_GMAIL;
  const recipient = "benoitlubert@gmail.com";
  let account: ComposioConnectedAccount | null = null;
  let gmailUserId = "";
  let gmailApiKeyOverride = "";
  try {
    // Existing account-scoped lookup first; only probe two explicitly known
    // user identities if Publisher's general ID has no Gérard Gmail.
    const scopedIds = [...new Set([await composioUserId(c.env), sender, recipient])];
    let totalVisible = 0;
    for (const userId of scopedIds) {
      const candidates = (await discoverComposioAccounts(userId,
        path => composioRequest(c.env, path)))
        .filter(a => a.toolkitSlug === "gmail" && isActiveComposioStatus(a.status));
      totalVisible += candidates.length;
      for (const candidate of candidates) {
        const profile = asRecord(await executeComposioTool(c.env, {
          toolSlug: "GMAIL_GET_PROFILE", connectedAccountId: candidate.id,
          userId, arguments: { user_id: "me" }, timeoutMs: 15000,
        }));
        const identity = String(stringValue(asRecord(profile.data).emailAddress ??
          asRecord(asRecord(profile.data).data).emailAddress ?? profile.emailAddress) ?? "").toLowerCase();
        if (identity === sender) {
          if (account && account.id !== candidate.id) return c.json({
            status: "blocked", reason: "multiple-gerard-gmail-connections",
          }, 409);
          account = candidate;
          gmailUserId = userId;
        }
      }
    }
    // One-time owner-authorized project audit, opt-in only. Composio documents
    // this project-level Gmail filter; we inspect metadata and validate the
    // exact Gmail profile before any message can leave the Worker.
    let projectGmailCount = 0;
    let alternateProjectGmailCount = 0;
    if (!account && body.allowProjectGmailLookup === true) {
      // This test is owner-authorized and restricted to verified Gérard Gmail.
      // Probe the already-bound second project without modifying Blacklace or
      // exposing either project's API key.
      const alternateKey = await resolveSecret(c.env.Composio2);
      const projects = [undefined, alternateKey || undefined];
      for (let projectIndex = 0; projectIndex < projects.length; projectIndex++) {
        const projectKey = projects[projectIndex];
        if (projectIndex > 0 && !projectKey) continue;
        const seen = new Set<string>();
        const cursors = new Set<string>();
        let cursor = "";
        for (let page = 0; page < 20; page++) {
          const payload = asRecord(await composioRequest(c.env,
            `/connected_accounts?toolkit_slugs=gmail&account_type=ALL&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
            {}, projectKey));
          const data = asRecord(payload.data);
          const items = [payload.items, payload.connected_accounts, data.items, data.connected_accounts]
            .find(Array.isArray) as Array<unknown> | undefined;
          if (!items) throw new Error("COMPOSIO_GMAIL_PROJECT_LIST_INVALID");
          for (const value of items) {
            const item = asRecord(value);
            const id = String(item.id ?? "");
            const owner = String(item.user_id ?? item.userId ?? "");
            const slug = String(asRecord(item.toolkit).slug ?? item.toolkit_slug ?? "").toLowerCase();
            const status = String(item.status ?? "");
            if (!id || !owner || slug !== "gmail" || !isActiveComposioStatus(status) || seen.has(id)) continue;
            seen.add(id);
            projectGmailCount++;
            if (projectIndex > 0) alternateProjectGmailCount++;
            try {
              const profile = asRecord(await executeComposioTool(c.env, {
                toolSlug: "GMAIL_GET_PROFILE", connectedAccountId: id, userId: owner,
                apiKeyOverride: projectKey, arguments: { user_id: "me" }, timeoutMs: 15000,
              }));
              const identity = String(stringValue(asRecord(profile.data).emailAddress ??
                asRecord(asRecord(profile.data).data).emailAddress ?? profile.emailAddress) ?? "").toLowerCase();
              if (identity !== sender) continue;
              if (account) return c.json({
                status: "blocked", reason: "multiple-gerard-gmail-connections",
              }, 409);
              account = { id, toolkitSlug: "gmail", status };
              gmailUserId = owner;
              gmailApiKeyOverride = projectKey ?? "";
            } catch {
              // Unrelated or inaccessible accounts are never selected.
            }
          }
          const next = String(payload.next_cursor ?? data.next_cursor ?? "");
          if (!next) break;
          if (cursors.has(next)) throw new Error("COMPOSIO_GMAIL_CURSOR_LOOP");
          cursors.add(next);
          cursor = next;
          if (page === 19) throw new Error("COMPOSIO_GMAIL_PAGE_LIMIT");
        }
      }
    }
    if (!account) return c.json({
      status: "blocked", reason: "gerard-gmail-not-visible",
      count: totalVisible, checkedUserCount: scopedIds.length,
      ...(body.allowProjectGmailLookup === true ? { projectGmailCount, alternateProjectGmailCount } : {}),
    }, 409);
  } catch {
    return c.json({ status: "blocked", reason: "composio-profile-unavailable" }, 503);
  }
  if (!account) return c.json({ status: "blocked", reason: "gerard-gmail-not-visible" }, 409);
  const sql = await getSql(c.env);
  const reserved = await sql`INSERT INTO publisher_global_state (namespace,key,value,version,updated_at)
    VALUES ('gerard-gmail-owner-send',${operationId},'{"status":"sending"}'::jsonb,1,NOW())
    ON CONFLICT (namespace,key) DO NOTHING RETURNING version`;
  if (!reserved.length) return c.json({ status: "blocked", reason: "operation-already-reserved" }, 409);
  const subject = "[TEST GÉRARD] Envoi Composio depuis Publisher";
  const message = "Bonjour Benoît,\n\nCeci est le test unique de la liaison Publisher → Composio → Gmail de Gérard. Aucun prospect n'a été contacté.\n\nOpération : " + operationId + "\n\nGérard";
  try {
    const sent = asRecord(await executeComposioTool(c.env, {
      toolSlug: "GMAIL_SEND_EMAIL", connectedAccountId: account.id,
      userId: gmailUserId, apiKeyOverride: gmailApiKeyOverride || undefined,
      arguments: { user_id: "me", recipient_email: recipient, subject, body: message, is_html: false },
      timeoutMs: 20000,
    }));
    const data = asRecord(sent.data);
    if (sent.successful === false || data.successful === false) throw new Error("PROVIDER_REJECTED");
    // Reservation stays permanently blocked even on uncertain outcomes.
    await sql`UPDATE publisher_global_state
      SET value=${JSON.stringify({ status: "sent", recipient, sender })}::jsonb,version=version+1,updated_at=NOW()
      WHERE namespace='gerard-gmail-owner-send' AND key=${operationId}`;
    return c.json({ status: "sent", recipient, sender, operationId });
  } catch {
    return c.json({ status: "unknown", reason: "provider-result-unconfirmed", operationId, retryAllowed: false }, 502);
  }
});

app.get("/api/octopus-adapter/health", async (c) => {
  if (octopusHealthCache && Date.now() - octopusHealthCache.fetchedAt < OCTOPUS_HEALTH_CACHE_MS) {
    return c.json(octopusHealthCache.body);
  }
  const body = await buildOctopusHealth(c.env);
  octopusHealthCache = { body, fetchedAt: Date.now() };
  return c.json(body);
});

app.get("/api/production/diagnostics", async (c) => {
  const env = c.env;
  try {
    const mistralConfigured = Boolean(await mistralApiKey(env));
    if (!(await isComposioConfigured(env))) {
      return c.json({ composio: { configured: false, canvaConnected: false, elevenLabsConnected: false, metricoolConnected: false, connectedAccounts: [] }, canva: { status: "unavailable", connected: false }, metricool: { status: "unavailable", connected: false, executable: false, discoveredToolCount: 0, publishCandidates: [] }, mistral: { status: mistralConfigured ? "executable" : "unavailable", configured: mistralConfigured, available: mistralConfigured } });
    }
    const accounts = await listComposioConnectedAccounts(env);
    const canva = accountFor(accounts, "canva");
    const elevenLabs = accountFor(accounts, "elevenlabs");
    const metricool = accountFor(accounts, "metricool");
    const linkedin = accountFor(accounts, "linkedin");
    const instagram = accountFor(accounts, "instagram");
    const whatsapp = accountFor(accounts, "whatsapp");
    const metricoolTools = metricool ? await listComposioTools(env, metricool.toolkitSlug).catch(() => []) : [];
    const metricoolPublishTools = selectMetricoolPublishTools(metricoolTools);
    const socialToolkits = [
      { slug: "linkedin", account: linkedin },
      { slug: "instagram", account: instagram },
      { slug: "whatsapp", account: whatsapp },
    ];
    const socialChannels = await Promise.all(socialToolkits.map(async ({ slug, account }) => {
      const tools = account ? await listComposioTools(env, slug).catch(() => []) : [];
      const publish = tools.filter((tool) => /\b(create|publish|post|share|send)\b/.test(toolText(tool)) && !/\b(get|list|fetch|retrieve|delete|analytics|metric|report|status)\b/.test(toolText(tool)));
      const conversation = tools.filter((tool) => /\b(message|conversation|comment|reply|dm|inbox)\b/.test(toolText(tool)) && !/\b(delete|analytics|metric|report)\b/.test(toolText(tool)));
      const compact = (items: ComposioTool[]) => items.slice(0, 12).map((tool) => ({ slug: tool.slug, required: schemaRequired(tool), propertyNames: Object.keys(schemaProperties(tool)) }));
      return { slug, connected: Boolean(account), discoveredToolCount: tools.length, publishCandidates: compact(publish), conversationCandidates: compact(conversation), executable: false };
    }));
    const canvaTools = canva ? await listComposioTools(env, "canva").catch(() => []) : [];
    const canvaCreationTools = selectCanvaCreateTools(canvaTools);
    const canvaGenerativeTools = selectCanvaGenerativeTools(canvaTools);
    return c.json({
      gerardGmail: { status: accounts.filter((a) => a.toolkitSlug === "gmail" && isActiveComposioStatus(a.status)).length === 1 ? "connection-visible-for-configured-user" : "connection-not-uniquely-visible", runtimeDeliveryVerified: false, senderIdentityVerified: false, sendEnabled: false },
      composio: { configured: true, canvaConnected: Boolean(canva), elevenLabsConnected: Boolean(elevenLabs), metricoolConnected: Boolean(metricool), connectedAccounts: accounts.filter((a) => isActiveComposioStatus(a.status)).map((a) => ({ id: a.id, toolkitSlug: a.toolkitSlug, status: a.status })) },
      canva: { status: canvaGenerativeTools.length ? "generative-candidates-found" : canvaCreationTools.length ? "design-container-tools-only" : canva ? "connected" : "not-connected", connected: Boolean(canva), provider: "composio", executable: false, discoveredToolCount: canvaTools.length, generativeCandidates: canvaGenerativeTools.slice(0, 12).map((tool) => ({ slug: tool.slug, required: schemaRequired(tool), propertyNames: Object.keys(schemaProperties(tool)) })) },
      elevenLabs: { status: elevenLabs ? "connected" : "not-connected", connected: Boolean(elevenLabs), provider: "composio", executable: false },
      metricool: { status: metricoolPublishTools.length ? "candidate-tools-found" : metricool ? "connected-no-publish-tool" : "not-connected", connected: Boolean(metricool), provider: "composio", executable: false, discoveredToolCount: metricoolTools.length, publishCandidates: metricoolPublishTools.slice(0, 12).map((tool) => ({ slug: tool.slug, required: schemaRequired(tool), propertyNames: Object.keys(schemaProperties(tool)) })), analyticsCandidates: selectMetricoolAnalyticsTools(metricoolTools).slice(0, 12).map((tool) => ({ slug: tool.slug, required: schemaRequired(tool), propertyNames: Object.keys(schemaProperties(tool)) })) },
      socialChannels,
      // configured/available are aliases of the same boolean, for the
      // artifacts/blacklace-publisher dashboard (local-technique.tsx),
      // which reads those field names instead of `status`.
      mistral: { status: mistralConfigured ? "executable" : "unavailable", configured: mistralConfigured, available: mistralConfigured },
    });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

function isCopyExecution(tool: string, action: string, body: Record<string, unknown>): boolean {
  const capability = String(body.capability ?? body.type ?? "").toLowerCase();
  return tool === "mistral" || action === "generate_text" || action === "copy.generate" || capability === "copy.generate" || capability === "copy" || capability === "text-document";
}

app.get("/api/production/metricool-tools", async (c) => {
  try {
    if (!(await isComposioConfigured(c.env))) return c.json({ status: "unavailable", error: "Composio not configured." }, 503);
    const accounts = await listComposioConnectedAccounts(c.env);
    const matching = accounts.filter(account => isMetricoolToolkit(account.toolkitSlug) && isActiveComposioStatus(account.status) && (!c.env.METRICOOL_CONNECTED_ACCOUNT_ID || account.id === c.env.METRICOOL_CONNECTED_ACCOUNT_ID));
    if (matching.length !== 1) return c.json({ status: "unavailable",
      code: matching.length > 1 ? "METRICOOL_ACCOUNT_AMBIGUOUS" : accounts.some(account => isMetricoolToolkit(account.toolkitSlug)) ? "METRICOOL_ACCOUNT_INACTIVE_OR_WRONG_ID" : "METRICOOL_ACCOUNT_NOT_FOUND_FOR_USER",
      activeMatches: matching.length, userIdSource: await resolveSecret(c.env.COMPOSIO_USER_ID) ? "configured" : "legacy-default",
      executionEnabled: false,
    }, 503);
    const account = matching[0];
    const tools = await listComposioTools(c.env, account.toolkitSlug);
    const analytics = selectMetricoolAnalyticsTools(tools);
    const publish = selectMetricoolPublishTools(tools);
    const serialize = (tool: ComposioTool) => ({
      slug: tool.slug,
      name: tool.name,
      description: tool.description,
      required: schemaRequired(tool),
      inputSchema: tool.inputSchema ?? null,
    });
    return c.json({
      status: "ok",
      execution: "read-only-diagnostics",
      account: { id: account.id, toolkitSlug: account.toolkitSlug, status: account.status },
      analytics: analytics.map(serialize),
      publish: publish.map(serialize),
    });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/production/canva-tools", async (c) => {
  try {
    if (!(await isComposioConfigured(c.env))) return c.json({ status: "unavailable", error: "Composio not configured." }, 503);
    const tools = await listComposioTools(c.env, "canva");
    return c.json({
      status: "ok",
      count: tools.length,
      tools: tools.map((tool) => ({
        slug: tool.slug,
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema ?? null,
      })),
    });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/production/canva-tool-schema", async (c) => {
  try {
    if (!(await isComposioConfigured(c.env))) return c.json({ status: "unavailable", error: "Composio not configured." }, 503);
    const tools = await listComposioTools(c.env, "canva");
    const target = tools.find((tool) => tool.slug === "CANVA_CREATE_CANVA_DESIGN_WITH_OPTIONAL_ASSET");
    if (!target) return c.json({ status: "not-found", discovered: tools.map((tool) => tool.slug) }, 404);
    return c.json({
      status: "found",
      slug: target.slug,
      raw: target,
      normalized: {
        required: schemaRequired(target),
        properties: schemaProperties(target),
      },
    });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

async function metricoolProvider(env: Env, brandId: string) {
  // Resolve the Composio project and user for the requested Metricool brand.
  // Blacklace can live in the independent Composio2 project; never discover
  // its accounts using the primary project's key and user.
  let routed: Env;
  const secondaryKey = brandId === "7653100" ? await resolveSecret(env.Composio2) : "";
  if (secondaryKey) {
    routed = {
      ...env,
      COMPOSIO_API_KEY: secondaryKey,
      COMPOSIO_USER_ID: env.COMPOSIO2_USER_ID,
      METRICOOL_CONNECTED_ACCOUNT_ID: env.COMPOSIO2_METRICOOL_CONNECTED_ACCOUNT_ID,
    };
  } else {
    try {
      routed = metricoolCredentialsForBrand(env, brandId);
    } catch (error) {
      throw new MetricoolBlocked(error instanceof Error ? error.message : "METRICOOL_ROUTING_FAILED", "connection");
    }
  }
  if (!(await isComposioConfigured(routed))) throw new MetricoolBlocked("COMPOSIO_NOT_CONFIGURED", "connection");
  return createMetricoolProvider({
    accounts: async () => discoverComposioAccounts(await composioUserId(routed), path => composioRequest(routed, path, { signal: AbortSignal.timeout(15000) })),
    tools: (toolkit) => listComposioTools(routed, toolkit, 15000),
    execute: (input) => executeComposioTool(routed, { ...input, timeoutMs: 20000, toolVersion: "latest" }),
    connectedAccountId: routed.METRICOOL_CONNECTED_ACCOUNT_ID,
    brandId,
  });
}

// Read-only connection probe. Never publishes, consumes a quota or reveals credentials.
app.get("/api/production/metricool-blacklace/status", async (c) => {
  try {
    const provider = await metricoolProvider(c.env, "7653100");
    const brand = await provider.inspectBrand();
    if (brand.id !== "7653100" || brand.label.toLowerCase() !== "blacklace" || !brand.networks.includes("tiktok")) {
      return c.json({ status: "blocked", reason: "BLACKLACE_TIKTOK_NOT_CONNECTED", publicationEnabled: false }, 503);
    }
    return c.json({ status: "connected", brand: "Blacklace", tiktok: true, publicationEnabled: false });
  } catch (error) {
    const known = error instanceof MetricoolBlocked ? error : null;
    return c.json({ status: "blocked", reason: known?.code ?? "BLACKLACE_CONNECTION_UNVERIFIED", publicationEnabled: false }, 503);
  }
});

async function finalizeMetricoolPublication(env: Env, input: Record<string, unknown>, authenticated: boolean) {
  const handoff = prepareMetricoolHandoff(input);
  const dryRun = input.dryRun !== false;
  const base = { scheduled: false, published: false, retryAllowed: false, harvestId: handoff.harvestId };
  if (handoff.status !== "ready-for-metricool-planning" || handoff.prepared.publicationDate) {
    return { ...base, status: "rejected", stage: "editorial-validation", reason: "INVALID_HANDOFF_OR_CALLER_DATE", errors: handoff.errors };
  }
  // Explicit activation and bearer authentication are server requirements,
  // separate from the decision and resource authorization carried by Octopus.
  if (!dryRun && (!authenticated || env.METRICOOL_PUBLISHING_ENABLED !== "true")) {
    return { ...base, status: "blocked", stage: "authorization", reason: "METRICOOL_EXECUTION_DISABLED_OR_UNAUTHORIZED" };
  }
  const operationId = String(input.operationId ?? "").trim();
  if (!operationId || input.source !== "gerard" || input.decision !== "schedule") {
    return { ...base, status: "rejected", stage: "authorization", reason: "EXPLICIT_GERARD_DECISION_REQUIRED" };
  }
  let stage = "persistence";
  try {
    const sql = await getSql(env);
    const store = metricoolStateStore(sql, handoff.prepared.brandId);
    const prior = (await store.read()).reservations.some(r => r.operationId === operationId);
    if (!prior) {
      stage = "provenance";
      const harvest = await getGardenHarvestById(sql, handoff.harvestId);
      // Editorial readiness and preferred transport are advisory for Gérard.
      // Private-prospect material and nonexistent sources remain excluded.
      if (!harvest || harvest.seed_id === "yael-prospection" || harvest.parcel_id === "project-yael-prospection") {
        return { ...base, status: "rejected", stage: "provenance", reason: "SOURCE_HARVEST_UNAVAILABLE_OR_PRIVATE" };
      }
      const sourceMedia = harvest.download_url || harvest.url;
      if (handoff.prepared.media.some(url => url !== sourceMedia)) return { ...base, status: "rejected", stage: "provenance", reason: "MEDIA_NOT_FROM_SOURCE_HARVEST" };
    }
    const publication: Publication = { operationId, harvestId: handoff.harvestId, text: handoff.prepared.text,
      media: handoff.prepared.media, networks: handoff.prepared.networks, brandId: handoff.prepared.brandId,
      timezone: handoff.prepared.timezone, youtube: handoff.prepared.youtube };
    stage = "connection";
    return await executeMetricoolPublication(publication, {
      provider: await metricoolProvider(env, publication.brandId),
      store, dryRun,
      enabled: env.METRICOOL_PUBLISHING_ENABLED === "true", authorized: authenticated,
      verifyMedia: async (url) => {
        const response = await fetch(url, { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new MetricoolBlocked("MEDIA_UNAVAILABLE", "media");
        return response.headers.get("Content-Type") ?? "";
      },
    });
  } catch (error) {
    const known = error instanceof MetricoolBlocked ? error : null;
    return { ...base, status: "blocked", stage: known?.stage ?? stage, reason: known?.code ?? "DEPENDENCY_UNAVAILABLE", ...(known?.retryAfterSeconds ? { retryAfterSeconds: known.retryAfterSeconds } : {}) };
  }
}

async function metricoolAuthenticated(env: Env, authorization: string | undefined): Promise<boolean> {
  const token = await resolveSecret(env.METRICOOL_EXECUTION_TOKEN);
  if (token && authorization === "Bearer " + token) return true;
  const jwt = /^Bearer (\S+)$/.exec(authorization ?? "")?.[1] ?? "";
  return verifyGerardGithubOidc(jwt, "production-publish");
}

async function finalizeSocialPublication(env: Env, input: Record<string, unknown>, authorization?: string) {
  if (publicationVeto(input)) return {status:"blocked",stage:"authorization",reason:"HUMAN_PUBLICATION_VETO",scheduled:false,published:false};
  const transport = input.transport ?? "metricool"; // Existing Metricool missions remain compatible.
  if (transport === "metricool") return finalizeMetricoolPublication(env, input, await metricoolAuthenticated(env, authorization));
  const base = { provider: "buffer", scheduled: false, published: false, retryAllowed: false };
  if (transport !== "buffer") return { ...base, status: "rejected", stage: "destination", reason: "UNKNOWN_TRANSPORT" };
  const token = await resolveSecret(env.BUFFER_DRAFT_WRITE_TOKEN);
  if (!token || authorization !== "Bearer " + token) return { ...base, status: "blocked", stage: "authorization", reason: "BUFFER_UNAUTHORIZED" };
  if (input.source !== "gerard" || input.decision !== "schedule" || !input.operationId || input.publicationDate ||
      !Array.isArray(input.media) || input.media.length !== 1 || !Array.isArray(input.networks) ||
      input.networks.length !== 1 || input.networks[0] !== "instagram" || input.channelId !== GERARD_BOOK_CHANNEL_ID ||
      (input.mediaHarvestId !== undefined && input.mediaHarvestId !== input.harvestId))
    return { ...base, status: "rejected", stage: "editorial-validation", reason: "INVALID_BUFFER_HANDOFF" };
  try {
    const harvest = await getGardenHarvestById(await getSql(env), String(input.harvestId ?? ""));
    // Gérard owns editorial readiness and topic selection; Publisher only
    // enforces source existence and private-prospect confidentiality.
    if (!harvest || harvest.seed_id === "yael-prospection" || harvest.parcel_id === "project-yael-prospection")
      return { ...base, status: "rejected", stage: "provenance", reason: "SOURCE_HARVEST_UNAVAILABLE_OR_PRIVATE" };
    // Reuse the existing authenticated Buffer route, reservation table and
    // channel binding. No second scheduler or fallback transport is created.
    const response = await app.fetch(new Request("https://publisher.internal/api/social/transports/buffer/book-draft", {
      method: "POST", headers: { Authorization: authorization!, "Content-Type": "application/json" },
      body: JSON.stringify({ harvestId: input.harvestId, seedId: harvest.seed_id, title: harvest.title, text: input.text,
        mediaUrl: input.media[0], channelId: input.channelId, publish: true, dryRun: input.dryRun !== false }),
    }), env);
    return await response.json() as Record<string, unknown>;
  } catch { return { ...base, status: "blocked", stage: "provenance", reason: "BUFFER_DEPENDENCY_UNAVAILABLE" }; }
}

app.post("/api/social/publication/prepare", async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const prepared = prepareSocialPublication(body);
  if (prepared.status !== "prepared") return c.json(prepared, 422);
  // Preparation is advisory. The authenticated finalizer reads actual provider
  // usage and durable reservations immediately before scheduling.
  return c.json({ ...prepared, budget: { verified: false, status: "requires-finalization" }, requiresVerifiedBudget: true });
});

// Resource availability policy: quota exhaustion never triggers an immediate
// expensive retry. Preserve finished work and let the next cycle resume.
export function planGerardResourceUsage(input: {
  mistralStatus?: string; metricoolRemaining?: number | null; hasReusableMedia?: boolean;
  hasReadyContent?: boolean; retryAfterSeconds?: number | null;
}) {
  const mistralStatus = String(input.mistralStatus ?? "unknown").toLowerCase();
  const mistralBlocked = ["429", "rate-limited", "quota-exceeded", "unavailable"].includes(mistralStatus);
  const remaining = typeof input.metricoolRemaining === "number" && Number.isFinite(input.metricoolRemaining)
    ? Math.max(0, Math.trunc(input.metricoolRemaining)) : null;
  const metricoolBlocked = remaining === null || remaining === 0;
  const retryAfterSeconds = typeof input.retryAfterSeconds === "number" && Number.isFinite(input.retryAfterSeconds)
    ? Math.max(0, Math.ceil(input.retryAfterSeconds)) : null;
  return {
    contract: "gerard-resource-policy-v1",
    mistral: {
      status: mistralStatus,
      generateNewMedia: !mistralBlocked && mistralStatus === "available",
      reuseExistingMedia: true,
      retry: mistralBlocked ? "defer-until-next-cycle" : "normal",
      retryAfterSeconds,
    },
    metricool: {
      remainingUnits: remaining,
      maySchedule: !metricoolBlocked,
      status: remaining === null ? "unverified" : remaining === 0 ? "quota-exhausted" : "budget-available",
    },
    nextAction: input.hasReadyContent && !metricoolBlocked ? "prepare-metricool-handoff"
      : input.hasReadyContent ? "queue-ready-content"
      : input.hasReusableMedia ? "reuse-media-with-same-harvest"
      : mistralBlocked ? "organize-harvests-without-ai" : "evaluate-production",
    neverDiscardReadyContent: true,
  };
}

app.post("/api/social/resources/plan", async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  // This endpoint advises only; an unverified caller quota cannot authorize scheduling.
  const plan = planGerardResourceUsage({
    mistralStatus: String(body.mistralStatus ?? "unknown"),
    metricoolRemaining: null,
    hasReusableMedia: body.hasReusableMedia === true,
    hasReadyContent: body.hasReadyContent === true,
    retryAfterSeconds: typeof body.retryAfterSeconds === "number" ? body.retryAfterSeconds : null,
  });
  return c.json(plan);
});

// Content handoff is separate from scheduling: Metricool owns the calendar.
// Never fabricate a date or mark a draft as scheduled at this stage.
export function prepareMetricoolHandoff(input: Record<string, unknown>) {
  const prepared = prepareSocialPublication(input);
  const harvestId = String(input.harvestId ?? "").trim();
  const mediaHarvestId = String(input.mediaHarvestId ?? harvestId).trim();
  const errors = [...prepared.errors];
  if (input.brandId !== undefined && String(input.brandId) !== prepared.brandId) errors.push("Requested Metricool brand is not the verified configured destination.");
  if (input.timezone !== undefined && input.timezone !== prepared.timezone) errors.push("Requested timezone differs from the configured Metricool destination.");
  if (Array.isArray(input.networks) && input.networks.some(n => !SOCIAL_NETWORKS.has(String(n).trim().toLowerCase() as SocialNetwork))) errors.push("Unsupported network in the editorial decision.");
  if (!prepared.text && !prepared.media.length) errors.push("Text or media is required.");
  if (!harvestId) errors.push("A source harvestId is required for editorial provenance.");
  if (mediaHarvestId !== harvestId) errors.push("Media belongs to a different harvest.");
  if (prepared.media.some((url) => !/^https:\/\//i.test(url))) errors.push("Media must use publicly accessible HTTPS URLs.");
  return {
    contract: "gerard-metricool-handoff-v1",
    status: errors.length ? "invalid" : "ready-for-metricool-planning",
    executable: false,
    scheduled: false,
    schedulingOwner: "metricool",
    harvestId,
    mediaHarvestId,
    prepared,
    metricoolDraft: errors.length ? null : metricoolPayloadFromPrepared(prepared),
    guardrails: metricoolPublicationGuardrails({ requiresVerifiedBudget: true, requiresBestTimeLookup: true }),
    errors,
  };
}

app.post("/api/social/publication/handoff", async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const handoff = prepareMetricoolHandoff(body);
  return c.json(handoff, handoff.status === "invalid" ? 422 : 200);
});

// The finalizer defaults to a read-only preview. Only the authenticated,
// explicitly activated Octopus execution path may make a provider write.
app.post("/api/social/publication/finalize", async (c) => {
  const input = asRecord(await c.req.json().catch(() => null));
  const outcome = await finalizeSocialPublication(c.env, input, c.req.header("Authorization"));
  return c.json(outcome);
});

function metricoolPayloadFromPrepared(prepared: ReturnType<typeof prepareSocialPublication>) {
  const providers = prepared.networks.map((network) => ({ network }));
  const publicationDate = prepared.publicationDate;
  const info: Record<string, unknown> = {
    autoPublish: false,
    draft: true,
    descendants: [],
    firstCommentText: "",
    hasNotReadNotes: false,
    media: prepared.media,
    mediaAltText: [],
    providers,
    publicationDate: publicationDate ? { dateTime: publicationDate, timezone: prepared.timezone } : null,
    shortener: false,
    smartLinkData: { ids: [] },
    text: prepared.text,
  };
  if (prepared.networks.includes("facebook")) info.facebookData = { type: "POST" };
  if (prepared.networks.includes("instagram")) info.instagramData = { type: "POST", isAiGenerated: true };
  if (prepared.networks.includes("youtube") && prepared.youtube) {
    info.youtubeData = {
      title: prepared.youtube.title,
      type: prepared.youtube.type,
      privacy: "private",
      madeForKids: prepared.youtube.madeForKids,
      isAiGeneratedContent: true,
    };
  }
  return { blogId: prepared.brandId, date: publicationDate, info };
}

// Manual browser-friendly test trigger. Intentionally delegates to the exact same
// media production handler as POST /api/social/media/request; it does not publish
// or touch Metricool. Useful from a phone where issuing a POST is awkward.
app.get("/api/social/media/test", async (c) => {
  const harvestId = String(c.req.query("harvestId") || "").trim();
  if (!harvestId) return c.json({ status: "rejected", error: "harvestId is required" }, 400);
  const url = new URL(c.req.url);
  url.pathname = "/api/social/media/request";
  url.search = "";
  const request = new Request(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ harvestId }),
  });
  return app.fetch(request, c.env);
});

app.post("/api/social/media/request", async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const harvestId = String(body.harvestId ?? "").trim();
  if (!harvestId) return c.json({ status: "invalid", error: "harvestId est requis." }, 422);
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, status: "invalid", error: "Database unavailable." }, 503);

  try {
    const sql = await getSql(c.env);
    const harvest = await getGardenHarvestById(sql, harvestId);
    if (!harvest) return c.json({ status: "invalid", error: "Récolte introuvable." }, 404);

    const editorial = classifyHarvestForSocial(harvest);
    const copy = extractSocialCopy(harvest.content);
    if (!editorial.eligible || !copy.text) return c.json({ status: "rejected", harvestId, editorial }, 422);

    if (editorial.media.direct && editorial.media.url) {
      return c.json({
        status: "publishable", contract: "gerard-social-media-v1", harvestId, seedId: harvest.seed_id,
        media: { url: editorial.media.url, direct: true },
        verification: { generated: false, publishable: true, reason: "existing-direct-media" },
      });
    }

    const failures: Array<{ toolSlug: string; error: string }> = [];
    const imagePrompt = `Create a polished square social-media promotional image for: ${harvest.title}. Context: ${copy.text}. Creative campaign illustration only, NOT an official book cover. Do not imitate book packaging or invent titles or logos. Strong central composition, premium adult visual style.`;
    // Capability-first production: ask Publisher's verified visual.generate
    // producer before any Canva compatibility path. Today the executable pack
    // is Mistral; callers depend only on the capability contract.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
      const visual = await executeMistralImage(c.env, imagePrompt);
      if (visual.fileId && visual.contentUrl) {
        return c.json({
          status: "publishable",
          contract: "gerard-social-media-v1",
          harvestId,
          seedId: harvest.seed_id,
          title: harvest.title,
          copy,
          production: {
            capability: "visual.generate",
            toolPack: "mistral:image-generation",
            provider: visual.provider,
            generated: true,
            mediaId: visual.fileId,
            outputUrl: visual.contentUrl,
          },
          media: { url: visual.contentUrl, id: visual.fileId, direct: true },
          verification: { generated: true, publishable: true, reason: "verified-capability-generated-media" },
          downstream: { canva: "optional-composition", metricool: "draft-only" },
        });
      }
      failures.push({ toolSlug: "visual.generate:mistral:image-generation", error: `Attempt ${attempt}: missing public media URL or file ID` });
      } catch (error) {
      if (error instanceof MistralImageError && (error.httpStatus === 429 || error.providerOutcomeMayBeUnknown))
        return mistralImageFailure(c, error);
      failures.push({ toolSlug: "visual.generate:mistral:image-generation", error: error instanceof Error ? `Attempt ${attempt}: ${error.message}` : `Attempt ${attempt}: ${String(error)}` });
      }
    }

    const discoveredImage = await executeDiscoveredImage(c.env, imagePrompt, (failure) => failures.push(failure)).catch((error) => {
      failures.push({ toolSlug: "discovered-image", error: String(error) });
      return null;
    });
    if (discoveredImage) {
      return c.json({
        status: "publishable", contract: "gerard-social-media-v1", harvestId,
        seedId: harvest.seed_id, title: harvest.title, copy,
        production: { capability: "visual.generate", provider: discoveredImage.toolkit, toolSlug: discoveredImage.toolSlug, generated: true },
        media: { url: discoveredImage.media.url, id: discoveredImage.media.mediaId, direct: true },
        verification: { generated: true, publishable: true, reason: "discovered-connected-image-producer" },
      });
    }

    const generatedImage = await executeCanvaImage(c.env, imagePrompt, {
      onAttemptFailure: (failure) => failures.push(failure),
    }).catch((error) => {
      failures.push({ toolSlug: "canva-image", error: error instanceof Error ? error.message : String(error) });
      return null;
    });

    if (generatedImage?.media?.url) {
      return c.json({
        status: "publishable",
        contract: "gerard-social-media-v1",
        harvestId,
        seedId: harvest.seed_id,
        title: harvest.title,
        copy,
        production: {
          provider: "canva-via-composio",
          mode: "generate-image",
          toolSlug: generatedImage.toolSlug,
          generated: true,
          mediaId: generatedImage.media.mediaId,
          outputUrl: generatedImage.media.url,
        },
        media: { url: generatedImage.media.url, id: generatedImage.media.mediaId, direct: true },
        verification: { generated: true, publishable: true, reason: "real-generated-canva-image" },
      });
    }

    if (generatedImage?.media?.mediaId) {
      return c.json({
        status: "generated-needs-public-url",
        contract: "gerard-social-media-v1",
        harvestId,
        seedId: harvest.seed_id,
        title: harvest.title,
        copy,
        production: {
          provider: "canva-via-composio",
          mode: "generate-image",
          toolSlug: generatedImage.toolSlug,
          generated: true,
          mediaId: generatedImage.media.mediaId,
          outputUrl: null,
        },
        verification: { generated: true, publishable: false, reason: "real-canva-media-id-awaiting-public-url" },
        nextAction: "resolve-canva-media-to-public-url",
      }, 202);
    }

    // Compatibility fallback: older Canva integrations may expose only design
    // creation/export tools. Keep that path, but never mistake an editor link
    // for generated media.
    const generated = await executeCanvaDesign(c.env, `${harvest.title} · ${copy.text}`, {
      onAttemptFailure: (failure) => failures.push(failure),
    }).catch((error) => {
      failures.push({ toolSlug: "canva-design-fallback", error: error instanceof Error ? error.message : String(error) });
      return null;
    });

    if (generated?.artifact?.downloadUrl) {
      return c.json({
        status: "publishable",
        contract: "gerard-social-media-v1",
        harvestId,
        seedId: harvest.seed_id,
        title: harvest.title,
        copy,
        production: {
          provider: "canva-via-composio",
          toolSlug: generated.toolSlug,
          generated: true,
          outputUrl: generated.artifact.downloadUrl,
          editUrl: generated.artifact.url,
        },
        media: { url: generated.artifact.downloadUrl, direct: true },
        verification: {
          generated: true,
          publishable: true,
          reason: "real-retrievable-canva-output",
        },
      });
    }

    return c.json({
      status: "failed",
      contract: "gerard-social-media-v1",
      harvestId,
      seedId: harvest.seed_id,
      title: harvest.title,
      copy,
      production: { provider: "canva-via-composio", generated: false, outputUrl: null, failures },
      verification: {
        generated: false,
        publishable: false,
        required: ["real-image-output", "retrievable-url", "supported-image-format", "no-editor-link-as-media"],
      },
      nextAction: "repair-or-enable-image-producer",
    }, 502);
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

// Autonomous bridge helper: collapse candidate selection + verified media production
// into one Publisher-side request. It never schedules or publishes anything.
// Public, read-only diagnostics: which verified book links already have artwork?
// Does not contact Mistral, Metricool, or publish anything.
// Safe transport diagnostics: no external API calls, tokens, or publishing.
// Editorial routing preview; never sends or schedules posts.
app.post("/api/social/editorial/route", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object") return c.json({ status: "invalid" }, 400);
  const value = body as Record<string, unknown>;
  const asText = (v: unknown) => typeof v === "string" ? v.slice(0, 5000) : "";
  const topic = classifyEditorialTopic({
    seedId: asText(value.seedId), title: asText(value.title), text: asText(value.text),
  });
  return c.json({
    contract: "publisher-editorial-routing-v1", status: "dry-run",
    topic, destination: chooseEditorialDestination(topic),
    editorialReview: reviewEditorialCaption(asText(value.text)),
    publishingEnabled: false,
  });
});

// Read-only Buffer GraphQL probe. Never expose the bearer token or send a mutation.
app.get("/api/social/transports/buffer/channels", async (c) => {
  const key = await resolveSecret(c.env.BUFFER_API_KEY);
  if (!key) return c.json({
    contract: "publisher-buffer-channels-v1", status: "not-configured",
    channels: [], publishingEnabled: false,
  });
  try {
    const request = async (query: string) => {
      const response = await fetch("https://api.buffer.com", {
        method: "POST",
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
        signal: AbortSignal.timeout(8000),
      });
      const payload: unknown = await response.json().catch(() => null);
      return { response, data: payload && typeof payload === "object" ? payload as Record<string, unknown> : {} };
    };
    const accountResult = await request("query { account { organizations { id name } } }");
    const orgsRaw = accountResult.data.data && typeof accountResult.data.data === "object"
      ? (accountResult.data.data as Record<string, unknown>).account : null;
    const organizations = orgsRaw && typeof orgsRaw === "object"
      ? (orgsRaw as Record<string, unknown>).organizations : null;
    if (!accountResult.response.ok || accountResult.data.errors || !Array.isArray(organizations)) {
      return c.json({
        contract: "publisher-buffer-channels-v1", status: "api-error",
        stage: "organizations", httpStatus: accountResult.response.status,
        errorTypes: Array.isArray(accountResult.data.errors) ? accountResult.data.errors.map((e) => {
          const v = e && typeof e === "object" ? e as Record<string, unknown> : {};
          const ext = v.extensions && typeof v.extensions === "object" ? v.extensions as Record<string, unknown> : {};
          return String(ext.code ?? "graphql-error");
        }) : [], channels: [], publishingEnabled: false,
      });
    }
    const channels: { id: string; name: string; service: string; organizationId: string; isDisconnected: boolean | null; isLocked: boolean | null; isQueuePaused: boolean | null; canQueue: boolean }[] = [];
    let error = organizations.length > 10;
    for (const org of organizations.slice(0, 10)) {
      const v = org && typeof org === "object" ? org as Record<string, unknown> : {};
      const organizationId = typeof v.id === "string" ? v.id : "";
      if (!organizationId) continue;
      const result = await request("query { channels(input: { organizationId: " + JSON.stringify(organizationId) + " }) { id name service isDisconnected isLocked isQueuePaused } }");
      const raw = result.data.data && typeof result.data.data === "object"
        ? (result.data.data as Record<string, unknown>).channels : null;
      if (!result.response.ok || result.data.errors || !Array.isArray(raw)) {
        error = true;
        continue;
      }
      for (const item of raw) {
        const channel = item && typeof item === "object" ? item as Record<string, unknown> : {};
        channels.push({
          id: String(channel.id ?? ""), name: String(channel.name ?? ""),
          service: String(channel.service ?? ""), organizationId,
          isDisconnected: typeof channel.isDisconnected === "boolean" ? channel.isDisconnected : null,
          isLocked: typeof channel.isLocked === "boolean" ? channel.isLocked : null,
          isQueuePaused: typeof channel.isQueuePaused === "boolean" ? channel.isQueuePaused : null,
          canQueue: channel.isDisconnected === false && channel.isLocked === false && channel.isQueuePaused === false,
        });
      }
    }
    return c.json({
      contract: "publisher-buffer-channels-v1",
      status: error ? "partial" : "connected",
      httpStatus: 200, channels,
      organizationCount: organizations.length,
      publishingEnabled: false,
    });
  } catch (_) {
    return c.json({
      contract: "publisher-buffer-channels-v1", status: "unreachable",
      channels: [], publishingEnabled: false,
    });
  }
});

// Explicit channel binding is required when Buffer returns duplicate handles.
// Safe final preflight: checks the selected book destination and editorial classification.
// No Buffer mutation is performed here.
app.post("/api/social/transports/buffer/book-preflight", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object") return c.json({ status: "invalid", reason: "json-object-required" }, 400);
  const v = body as Record<string, unknown>;
  const title = typeof v.title === "string" ? v.title.slice(0, 300) : "";
  const seedId = typeof v.seedId === "string" ? v.seedId.slice(0, 200) : "";
  const text = typeof v.text === "string" ? v.text.slice(0, 5000) : "";
  const topic = classifyEditorialTopic({ title, seedId, text });
  const destination = chooseEditorialDestination(topic);
  const channelId = "6ac8c8226a5c39ccb65fdbf6";
  const configured = await resolveSecret(c.env.BUFFER_BOOK_CHANNEL_ID);
  const targetValid = !configured || configured === channelId;
  const keyConfigured = Boolean(await resolveSecret(c.env.BUFFER_API_KEY));
  const catalogueIssues = bookIssues(catalogBook(seedId), "instagram", text);
  const ready = topic === "book" && targetValid && keyConfigured && Boolean(text.trim()) && catalogueIssues.length === 0;
  return c.json({
    contract: "publisher-buffer-book-preflight-v1",
    status: ready ? "ready-for-controlled-test" : "blocked",
    topic, destination, channelId: targetValid ? channelId : null,
    keyConfigured, textPresent: Boolean(text.trim()), catalogueIssues, connectionVerified:false,
    reason: !targetValid ? "channel-configuration-mismatch" : !keyConfigured ? "missing-buffer-key" : topic !== "book" ? "not-book-content" : !text.trim() ? "empty-copy" : null,
    publishingEnabled: false,
  });
});

// Only a caller possessing the independent write token may create Buffer drafts.
// A DB reservation is committed before the external API call: uncertain outcomes
// remain blocked instead of being retried and potentially duplicated.
// Read-only inspection of pending draft reservations; never triggers Buffer.
app.get("/api/social/transports/buffer/book-draft/reservations", async (c) => {
  const secret = await resolveSecret(c.env.BUFFER_DRAFT_WRITE_TOKEN);
  if (!secret || c.req.header("Authorization") !== "Bearer " + secret) return c.json({status:"unauthorized"},401);
  if (!(await isDatabaseConfigured(c.env))) return c.json({status:"unavailable"},503);
  const harvestId = c.req.query("harvestId")?.slice(0,250);
  if (!harvestId) return c.json({status:"invalid",reason:"harvestId-required"},400);
  const sql = await getSql(c.env);
  const rows = await sql`SELECT status, post_id, created_at FROM buffer_draft_reservations WHERE harvest_id = ${harvestId} ORDER BY created_at DESC LIMIT 5`;
  return c.json({status:"ok",harvestId,reservations:rows,publishingEnabled:false});
});

// Read-only reconciliation preflight: reports an uncertain reservation without
// clearing it or attempting another Buffer mutation.
app.get("/api/social/transports/buffer/book-draft/reconcile", async (c) => {
  const secret = await resolveSecret(c.env.BUFFER_DRAFT_WRITE_TOKEN);
  if (!secret || c.req.header("Authorization") !== "Bearer " + secret) return c.json({status:"unauthorized"},401);
  if (!(await isDatabaseConfigured(c.env))) return c.json({status:"unavailable",retryAllowed:false},503);
  const harvestId = c.req.query("harvestId")?.slice(0,250);
  if (!harvestId) return c.json({status:"invalid",reason:"harvestId-required",retryAllowed:false},400);
  const sql = await getSql(c.env);
  const rows = await sql`SELECT status,post_id,created_at FROM buffer_draft_reservations WHERE harvest_id=${harvestId} ORDER BY created_at DESC LIMIT 5`;
  const pending = rows.some((row:any)=>row.status==="pending");
  const created = rows.some((row:any)=>row.status==="draft-created");
  return c.json({status:created?"draft-recorded":pending?"requires-buffer-confirmation":"no-reservation",harvestId,reservations:rows,retryAllowed:!pending&&!created,requiresManualConfirmation:pending,publishingEnabled:false});
});

// Recover ONLY the documented 2026-10-14 InvalidInputError for Gerard & Gerard.
// Historical proof: GitHub runtime 38619406815 returned InvalidInputError,
// "Instagram posts require a type"; Buffer reported no post ID.
// Requires a complete fresh read-only provider check before updating the old
// reservation. This endpoint never creates or publishes a Buffer post.
app.post("/api/social/transports/buffer/book-draft/recover-gerard-invalid-input", async (c) => {
  const secret = await resolveSecret(c.env.BUFFER_DRAFT_WRITE_TOKEN);
  if (!secret || c.req.header("Authorization") !== "Bearer " + secret)
    return c.json({status:"unauthorized",changed:0},401);
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const knownId = "neon_iter_iter_gerard-et-gerard_1786288530352";
  if (body.harvestId !== knownId || body.intent !== "recover-known-buffer-InvalidInputError")
    return c.json({status:"rejected",reason:"not-the-documented-incident",changed:0},422);
  if (!(await isDatabaseConfigured(c.env)))
    return c.json({status:"unavailable",changed:0},503);
  try {
    const sql = await getSql(c.env);
    const rows = await sql`SELECT fingerprint,status,post_id,created_at FROM buffer_draft_reservations
      WHERE harvest_id=${knownId} AND created_at >= '2026-10-14T18:57:00Z'::timestamptz
      AND created_at < '2026-10-14T18:58:00Z'::timestamptz`;
    if (rows.length !== 1 || rows[0].status !== "pending" || rows[0].post_id !== null)
      return c.json({status:"not-recoverable",reason:"not-one-original-pending-reservation",changed:0},409);
    // Use Publisher's authenticated lookup; require all posts on this channel
    // to have been inspected and no exact match for the original book copy.
    const url = new URL(c.req.url);
    url.pathname = "/api/social/transports/buffer/book-draft/buffer-lookup";
    url.search = "";
    url.searchParams.set("harvestId",knownId);
    const check = await app.fetch(new Request(url.toString(), {
      method:"GET", headers:{Authorization:"Bearer " + secret},
    }), c.env);
    if (!check.ok) return c.json({status:"verification-unavailable",changed:0},503);
    const data = await check.json() as Record<string,any>;
    const target = data.target;
    if (data.status !== "ok" || data.postsHttpStatus !== 200 ||
        data.hasNextPage !== false || data.channel?.id !== "6ac8c8226a5c39ccb65fdbf6" ||
        data.channel?.isDisconnected === true || data.channel?.isLocked === true ||
        target?.harvestId !== knownId || target?.copyVerified !== true ||
        target?.complete !== true || target?.status !== "no-matching-post-in-complete-result" ||
        !Array.isArray(target?.exactMatches) || target.exactMatches.length !== 0)
      return c.json({status:"verification-inconclusive",changed:0},409);
    const fingerprint = String(rows[0].fingerprint);
    const released = await sql`UPDATE buffer_draft_reservations
      SET status='validation-rejected'
      WHERE fingerprint=${fingerprint} AND harvest_id=${knownId}
        AND status='pending' AND post_id IS NULL
      RETURNING fingerprint`;
    return c.json({
      status:released.length===1?"reconciled-known-invalid-input":"no-change",
      harvestId:knownId, changed:released.length, postCreated:false,
      retryScope:"draft-only", freshProviderCheck:true,
    },released.length===1?200:409);
  } catch (_) { return c.json({status:"recovery-unavailable",changed:0},503); }
});

// Read-only Buffer reconciliation: inspect channel and recent posts, never mutate Buffer.
app.get("/api/social/transports/buffer/book-draft/buffer-lookup", async (c) => {
  const secret = await resolveSecret(c.env.BUFFER_DRAFT_WRITE_TOKEN);
  if (!secret || c.req.header("Authorization") !== "Bearer " + secret) return c.json({status:"unauthorized"},401);
  const key = await resolveSecret(c.env.BUFFER_API_KEY);
  if (!key) return c.json({status:"unavailable",reason:"buffer-key-missing"},503);
  const channelId = "6ac8c8226a5c39ccb65fdbf6";
  const request = async (query:string) => {
    const response = await fetch("https://api.buffer.com", {method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({query}),signal:AbortSignal.timeout(12000)});
    return {httpStatus:response.status,payload:await response.json() as Record<string,any>};
  };
  try {
    const channel = await request("query { channel(input:{id:"+JSON.stringify(channelId)+"}) { id name service organizationId isDisconnected isLocked isQueuePaused } }");
    const info = channel.payload?.data?.channel;
    if (channel.httpStatus !== 200 || channel.payload.errors || !info?.organizationId) return c.json({status:"channel-query-failed",httpStatus:channel.httpStatus,errorMessages:(channel.payload.errors||[]).map((e:any)=>String(e.message||"error").slice(0,180)),publishingEnabled:false},200);
    // Never infer a missing draft from the first page or a failed query.
    let cursor: string | null = null;
    const seen = new Set<string>();
    const allEdges: any[] = [];
    let posts: Awaited<ReturnType<typeof request>> = {httpStatus:503,payload:{}};
    for (let page = 0; page < 30; page++) {
      posts = await request("query { posts(first:100" + (cursor ? ",after:"+JSON.stringify(cursor) : "") + ",input:{organizationId:"+JSON.stringify(info.organizationId)+",filter:{channelIds:["+JSON.stringify(channelId)+"]}}) { edges { node { id text status channelId createdAt } } pageInfo { hasNextPage endCursor } } }");
      const data = posts.payload?.data?.posts;
      if (posts.httpStatus !== 200 || posts.payload.errors || !Array.isArray(data?.edges)) break;
      allEdges.push(...data.edges);
      if (data.pageInfo?.hasNextPage === false) break;
      const next = data.pageInfo?.endCursor;
      if (typeof next !== "string" || !next || seen.has(next)) break;
      seen.add(next); cursor = next;
    }
    const edges = allEdges;
    const providerComplete = posts.httpStatus === 200 && !posts.payload.errors &&
      Array.isArray(posts.payload?.data?.posts?.edges) && posts.payload?.data?.posts?.pageInfo?.hasNextPage === false;
    // Optional exact-harvest check: never guess from a loose keyword match.
    // This endpoint is read-only and does not clear retry reservations.
    let target: Record<string, unknown> | null = null;
    const targetHarvestId = String(c.req.query("harvestId") ?? "").trim().slice(0,250);
    if (targetHarvestId) {
      if (!(await isDatabaseConfigured(c.env))) {
        target = {harvestId:targetHarvestId,status:"database-unavailable",complete:false};
      } else {
        const sql = await getSql(c.env);
        const harvest = await getGardenHarvestById(sql,targetHarvestId);
        const seedId = String(harvest?.seed_id ?? "");
        const catalog = bookDestinationsCatalog.references.find((entry) =>
          entry.verifiedMapping && entry.seedId === seedId);
        const destination = catalog?.url || officialDestinationBySeed[seedId] || null;
        const copy = harvest ? extractSocialCopy(harvest.content).text.trim() : "";
        const expectedText = copy && destination
          ? copy.includes(destination) ? copy : copy + "\n\nDécouvrir le livre : " + destination
          : null;
        const normalize = (value:unknown) => String(value ?? "").trim().replace(/\s+/g," ");
        const matches = expectedText && Array.isArray(edges) ? edges
          .map((item:any) => item?.node)
          .filter((post:any) => normalize(post?.text) === normalize(expectedText))
          .map((post:any) => ({id:String(post?.id ?? ""),status:String(post?.status ?? ""),createdAt:post?.createdAt ?? null}))
          : [];
        const complete = providerComplete;
        target = {
          harvestId:targetHarvestId, seedId:seedId || null,
          status:!harvest ? "not-in-publisher-garden" : !expectedText ? "copy-unverifiable" :
            complete ? (matches.length ? "matching-post-found" : "no-matching-post-in-complete-result") : "provider-result-incomplete",
          copyVerified:Boolean(expectedText), exactMatches:matches, inspectedPostCount:Array.isArray(edges)?edges.length:0,
          complete, safeToAssumeNoPost:false,
          note:"No exact match in an API listing is evidence, not proof that no draft exists. Reservation stays locked until provider rejection and ownership are independently established.",
        };
      }
    }
    const matches = Array.isArray(edges) ? edges.map((e:any)=>e.node).filter((p:any)=>/terra/i.test(String(p?.text||""))).map((p:any)=>({id:p.id,status:p.status,createdAt:p.createdAt,textExcerpt:String(p.text||"").slice(0,180)})) : [];
    return c.json({status:providerComplete?"ok":"posts-query-incomplete",channel:{id:info.id,name:info.name,service:info.service,isDisconnected:info.isDisconnected,isLocked:info.isLocked,isQueuePaused:info.isQueuePaused},postsHttpStatus:posts.httpStatus,postsInspected:Array.isArray(edges)?edges.length:0,hasNextPage:posts.payload?.data?.posts?.pageInfo?.hasNextPage??null,terraMatches:matches,target,errorMessages:(posts.payload.errors||[]).map((e:any)=>String(e.message||"error").slice(0,180)),publishingEnabled:false},200);
  } catch (_) { return c.json({status:"unavailable",reason:"buffer-lookup-network-error",publishingEnabled:false},502); }
});

// Authenticated read-only Buffer API schema probe. No reservation or post is created.
app.get("/api/social/transports/buffer/book-draft/schema-check", async (c) => {
  const secret = await resolveSecret(c.env.BUFFER_DRAFT_WRITE_TOKEN);
  if (!secret || c.req.header("Authorization") !== "Bearer " + secret) return c.json({status:"unauthorized"},401);
  const bufferKey = await resolveSecret(c.env.BUFFER_API_KEY);
  if (!bufferKey) return c.json({status:"unavailable",reason:"buffer-key-missing"},503);
  const query = `query BufferDraftSchemaCheck {
    __schema { queryType { fields { name args { name type { kind name ofType { kind name ofType { kind name } } } } type { kind name ofType { kind name } } } } mutationType { fields { name type { kind name ofType { kind name ofType { kind name } } } } } }
    createPostInput: __type(name:"CreatePostInput") {
      name inputFields { name type { kind name enumValues { name } ofType { kind name enumValues { name } ofType { kind name ofType { kind name ofType { kind name } } } } } }
    }
    imageAssetInput: __type(name:"ImageAssetInput") {
      name inputFields { name type { kind name ofType { kind name ofType { kind name } } } }
    }
    invalidInputError: __type(name:"InvalidInputError") { fields { name type { kind name ofType { kind name } } } }
    channelInput: __type(name:"ChannelInput") { inputFields { name type { kind name ofType { kind name } } } }
    channelType: __type(name:"Channel") { fields { name type { kind name ofType { kind name } } } }
    postActionPayload: __type(name:"PostActionPayload") {
      name kind possibleTypes { name } fields { name type { kind name ofType { kind name } } }
    }
    postsFilters: __type(name:"PostsFiltersInput") { inputFields { name type { kind name ofType { kind name ofType { kind name } } } } }
    postsEdge: __type(name:"PostsEdge") { fields { name type { kind name ofType { kind name } } } }
    organizationsQuery: __type(name:"Query") { fields { name args { name type { kind name ofType { kind name } } } } }
    postsInput: __type(name:"PostsInput") { inputFields { name type { kind name ofType { kind name ofType { kind name } } } } }
    postsResults: __type(name:"PostsResults") { fields { name type { kind name ofType { kind name ofType { kind name } } } } }
    postType: __type(name:"Post") { fields { name type { kind name ofType { kind name } } } }
    postAssetInput: __type(name:"PostAssetInput") {
      name inputFields { name type { kind name ofType { kind name ofType { kind name } } } }
    }
  }`;
  try {
    const response = await fetch("https://api.buffer.com",{method:"POST",headers:{"Authorization":"Bearer "+bufferKey,"Content-Type":"application/json"},body:JSON.stringify({query}),signal:AbortSignal.timeout(12000)});
    const payload = await response.json() as Record<string,any>;
    const readOnlyLookupTypes = ["postsInput","postsFilters","postsEdge","postsResults","postType"].map((key)=>({name:key,fields:(payload?.data?.[key]?.inputFields||payload?.data?.[key]?.fields||[]).map((f:any)=>({name:f.name,type:f.type?.name||f.type?.ofType?.name||f.type?.ofType?.ofType?.name||null,kind:f.type?.kind}))}));
    const queryFields = (payload?.data?.__schema?.queryType?.fields || []).filter((f:any)=>/post|draft|channel/i.test(f.name)).map((f:any)=>({name:f.name,args:(f.args||[]).map((a:any)=>({name:a.name,type:a.type?.name||a.type?.ofType?.name||a.type?.ofType?.ofType?.name||null})),returnType:f.type?.name||f.type?.ofType?.name||null}));
    const mutationNames = payload?.data?.__schema?.mutationType?.fields?.map((f: any)=>f.name) || [];
    const createPostReturn = payload?.data?.__schema?.mutationType?.fields?.find((f:any)=>f.name==="createPost")?.type;
    const createPostReturnType = createPostReturn?.name || createPostReturn?.ofType?.name || createPostReturn?.ofType?.ofType?.name || null;
    const fields = payload?.data?.createPostInput?.inputFields?.map((f: any)=>f.name) || [];
    const fieldTypes = payload?.data?.createPostInput?.inputFields?.filter((f:any)=>["mode","schedulingType","assets","saveToDraft"].includes(f.name)).map((f:any)=>({field:f.name,type:f.type?.name||f.type?.ofType?.name||null,kind:f.type?.kind,values:f.type?.enumValues?.map((v:any)=>v.name)||f.type?.ofType?.enumValues?.map((v:any)=>v.name)||[]})) || [];
    const assetType = payload?.data?.createPostInput?.inputFields?.find((f:any)=>f.name==="assets")?.type;
    const assetTypeName = assetType?.name || assetType?.ofType?.name || assetType?.ofType?.ofType?.name || assetType?.ofType?.ofType?.ofType?.name || assetType?.ofType?.ofType?.ofType?.ofType?.name || null;
    let assetInput = payload?.data?.postAssetInput;
    if (!assetInput && assetTypeName) {
      const q = "query { __type(name:" + JSON.stringify(assetTypeName) + ") { name inputFields { name type { kind name ofType { kind name ofType { kind name } } } } } }";
      const res = await fetch("https://api.buffer.com",{method:"POST",headers:{"Authorization":"Bearer "+bufferKey,"Content-Type":"application/json"},body:JSON.stringify({query:q}),signal:AbortSignal.timeout(12000)});
      if (res.ok) {
        const data = await res.json() as Record<string,any>;
        if (!data.errors) assetInput = data?.data?.__type;
      }
    }
    const assetFields = assetInput?.inputFields?.map((f:any)=>({name:f.name,type:f.type?.name||f.type?.ofType?.name||f.type?.ofType?.ofType?.name||null,kind:f.type?.kind})) || [];
    const imageInputFields = payload?.data?.imageAssetInput?.inputFields?.map((f:any)=>({name:f.name,type:f.type?.name||f.type?.ofType?.name||f.type?.ofType?.ofType?.name||null,kind:f.type?.kind})) || [];
    const postActionVariants = payload?.data?.postActionPayload?.possibleTypes?.map((t:any)=>t.name) || [];
    const postActionFields = payload?.data?.postActionPayload?.fields?.map((f:any)=>f.name) || [];
    const assetsTypePath = [assetType?.kind,assetType?.ofType?.kind,assetType?.ofType?.ofType?.kind,assetType?.ofType?.ofType?.ofType?.kind].filter(Boolean);
    return c.json({status:response.ok&&!payload.errors?"ok":"schema-query-failed",bufferHttpStatus:response.status,createPostAvailable:mutationNames.includes("createPost"),readOnlyPostQueries:queryFields,readOnlyLookupTypes,createPostReturnType,inputTypeFound:!!payload?.data?.createPostInput,createPostInputFields:fields,createPostFieldTypes:fieldTypes,assetInputFound:!!assetInput,assetTypeName,assetsTypePath,assetInputFields:assetFields,imageInputFields,postActionVariants,postActionFields,invalidInputErrorFields:(payload?.data?.invalidInputError?.fields||[]).map((f:any)=>f.name),channelInputFields:(payload?.data?.channelInput?.inputFields||[]).map((f:any)=>f.name),channelFields:(payload?.data?.channelType?.fields||[]).map((f:any)=>f.name),graphqlErrorCodes:Array.isArray(payload.errors)?payload.errors.slice(0,3).map((e:any)=>String(e?.extensions?.code||"graphql-error").slice(0,60)):[],publishingEnabled:false},response.ok?200:502);
  } catch (_) {
    return c.json({status:"unavailable",reason:"schema-probe-network-error",publishingEnabled:false},502);
  }
});

// Explicitly authorized TERRA video campaign. Provider uncertainty never retries.
app.post("/api/social/transports/buffer/terra-video", async (c) => {
  const token = await resolveSecret(c.env.BUFFER_DRAFT_WRITE_TOKEN);
  if (!token || c.req.header("Authorization") !== "Bearer " + token) return c.json({ status: "unauthorized" }, 401);
  const body = await c.req.json<{ channelId?: string; dryRun?: boolean; intent?: string }>().catch((): { channelId?: string; dryRun?: boolean; intent?: string } => ({}));
  const channels: Record<string, string> = {
    "6ac8cda06a5c39ccb6602479": "facebook",
    "6ac8c8226a5c39ccb65fdbf6": "instagram",
    "6ac8d0056a5c39ccb6603992": "youtube",
  };
  const channelId = body.channelId ?? "";
  if (!channels[channelId]) return c.json({ status: "invalid-channel" }, 422);
  const key = await resolveSecret(c.env.BUFFER_API_KEY);
  if (!key || !(await isDatabaseConfigured(c.env))) return c.json({ status: "credentials-or-db-unavailable" }, 503);
  const mediaUrl = "https://blacklace-publisher-worker.benoitlubert.workers.dev/media/books/terra/teaser.mp4";
  const copy = "Et si la Terre n'était pas exactement ce que nous croyons ? 🌍\n\n" +
    "TERRA, un voyage de science-fiction pour regarder notre monde autrement. " +
    "Découvrez le roman de Benoît Lubert.\n\n📖 " + officialDestinationBySeed.terra +
    "\n\n#TERRA #ScienceFiction #Livre #Lecture";
  const request = async (query: string) => {
    const response = await fetch("https://api.buffer.com", { method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(12000) });
    const payload = await response.json() as Record<string, any>;
    if (!response.ok || payload.errors) throw new Error("buffer-request-unconfirmed");
    return payload.data as Record<string, any>;
  };
  try {
    const channel = (await request("query { channel(input:{id:" + JSON.stringify(channelId) + "}) { id service organizationId isDisconnected isLocked isQueuePaused } }")).channel;
    if (channel?.id !== channelId || channel.service !== channels[channelId] || !channel.organizationId ||
        channel.isDisconnected !== false || channel.isLocked !== false || channel.isQueuePaused !== false)
      return c.json({ status: "channel-unavailable", channelId }, 409);
    let cursor: string | null = null;
    let complete = false;
    const seen = new Set<string>();
    const matches: { id: string; status: string; sameCopy: boolean }[] = [];
    for (let page = 0; page < 30; page++) {
      const pageData: any = (await request("query { posts(first:100" + (cursor ? ",after:" + JSON.stringify(cursor) : "") +
        ",input:{organizationId:" + JSON.stringify(channel.organizationId) + ",filter:{channelIds:[" + JSON.stringify(channelId) + "]}}) { edges { node { id text status } } pageInfo { hasNextPage endCursor } } }")).posts;
      if (!Array.isArray(pageData?.edges)) break;
      for (const edge of pageData.edges) if (/\bTERRA\b|B0H4CN5MSH/i.test(String(edge?.node?.text ?? "")))
        matches.push({ id: String(edge.node.id), status: String(edge.node.status), sameCopy: String(edge.node.text).trim() === copy.trim() });
      if (pageData.pageInfo?.hasNextPage === false) { complete = true; break; }
      const next: unknown = pageData.pageInfo?.endCursor;
      if (typeof next !== "string" || !next || seen.has(next)) break;
      seen.add(next); cursor = next;
    }
    if (!complete) return c.json({ status: "provider-list-incomplete", channelId }, 409);
    const comparativeInstagramReel = channelId === "6ac8c8226a5c39ccb65fdbf6" &&
      body.intent === "compare-terra-morphic-video-with-existing-post";
    // The author explicitly authorized a second, different creative on this
    // one Instagram account for comparison. Exact-copy duplicates remain blocked.
    if (matches.length && (!comparativeInstagramReel || matches.some((post) => post.sameCopy)))
      return c.json({ status: "existing-terra-post-review-required", channelId, matches }, 409);
    if (body.dryRun !== false) return c.json({ status: "ready", channelId, service: channels[channelId], mediaUrl, text: copy, publishAttempted: false });
    // Do not fetch this Worker's own public URL from inside the same Worker:
    // Cloudflare can reject recursive self-fetches. Check the immutable source
    // size instead; our public fixed-path endpoint sets video/mp4 explicitly.
    const media = await fetch("https://raw.githubusercontent.com/benoitlub/blacklace-publisher-ai/main/public/media/books/terra/Terra%20book%20teaser.mp4", { method: "HEAD", signal: AbortSignal.timeout(12000) });
    if (!media.ok || Number(media.headers.get("Content-Length")) !== 4447386)
      return c.json({ status: "video-unavailable", channelId }, 409);
    const sql = await getSql(c.env);
    await sql`CREATE TABLE IF NOT EXISTS terra_video_campaign_reservations (reservation_key TEXT PRIMARY KEY, channel_id TEXT NOT NULL, status TEXT NOT NULL, post_id TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
    const reservationKey = "terra-morphic-teaser-v1:" + channelId;
    // A provider-confirmed InvalidInputError created no post, so a corrected
    // package can retry once; ambiguous and accepted outcomes stay locked.
    const claimed = await sql`INSERT INTO terra_video_campaign_reservations (reservation_key,channel_id,status) VALUES (${reservationKey},${channelId},'pending') ON CONFLICT (reservation_key) DO UPDATE SET status='pending' WHERE terra_video_campaign_reservations.status='validation-rejected' RETURNING reservation_key`;
    if (claimed.length !== 1) return c.json({ status: "already-reserved", channelId, publishAttempted: false }, 409);
    const metadata = channels[channelId] === "instagram"
      ? ", metadata: { instagram: { type: reel, shouldShareToFeed: true } }"
      : channels[channelId] === "facebook"
        ? ", metadata: { facebook: { type: reel } }"
        : ", metadata: { youtube: { title: \"TERRA — Bande-annonce du roman de Benoît Lubert\", categoryId: \"24\", madeForKids: false, isAiGenerated: true } }";
    const mutation = "mutation { createPost(input: { text:" + JSON.stringify(copy) + ", channelId:" + JSON.stringify(channelId) +
      ", schedulingType: automatic, mode: addToQueue, saveToDraft: false" + metadata +
      ", assets: [{ video: { url:" + JSON.stringify(mediaUrl) + " } }] }) { __typename ... on PostActionSuccess { post { id } } ... on InvalidInputError { message } } }";
    try {
      const action = (await request(mutation)).createPost;
      if (action?.__typename === "InvalidInputError") {
        await sql`UPDATE terra_video_campaign_reservations SET status='validation-rejected' WHERE reservation_key=${reservationKey} AND status='pending'`;
        return c.json({ status: "provider-validation-rejected", channelId, reason: String(action.message ?? "invalid-input").slice(0,250) }, 422);
      }
      const postId = action?.__typename === "PostActionSuccess" ? action.post?.id : null;
      if (typeof postId !== "string" || !postId) throw new Error("post-id-not-confirmed");
      await sql`UPDATE terra_video_campaign_reservations SET status='provider-accepted',post_id=${postId} WHERE reservation_key=${reservationKey} AND status='pending'`;
      return c.json({ status: "provider-accepted", channelId, postId, queued: true, published: false });
    } catch (_) { return c.json({ status: "provider-result-uncertain", channelId, retryAllowed: false }, 409); }
  } catch (_) { return c.json({ status: "preflight-unavailable", channelId }, 503); }
});

// Read-only reconciliation for the three exact TERRA Morphic video posts.
// A successful createPost is not proof of publication; Buffer is authoritative.
app.get("/api/social/transports/buffer/terra-video/status", async (c) => {
  const secret = await resolveSecret(c.env.BUFFER_DRAFT_WRITE_TOKEN);
  if (!secret || c.req.header("Authorization") !== "Bearer " + secret) return c.json({ status: "unauthorized" }, 401);
  const key = await resolveSecret(c.env.BUFFER_API_KEY);
  if (!key || !(await isDatabaseConfigured(c.env))) return c.json({ status: "unavailable", reason: "missing-provider-or-db" }, 503);
  const targets = [
    { channelId: "6ac8cda06a5c39ccb6602479", network: "facebook" },
    { channelId: "6ac8d0056a5c39ccb6603992", network: "youtube" },
    { channelId: "6ac8c8226a5c39ccb65fdbf6", network: "instagram" },
  ];
  try {
    const sql = await getSql(c.env);
    const result = [];
    for (const target of targets) {
      const reservationKey = "terra-morphic-teaser-v1:" + target.channelId;
      const rows = await sql`SELECT status,post_id,created_at FROM terra_video_campaign_reservations WHERE reservation_key=${reservationKey} LIMIT 1`;
      const reservation = rows[0];
      const postId = typeof reservation?.post_id === "string" ? reservation.post_id : null;
      const item: Record<string, unknown> = {
        network: target.network, channelId: target.channelId,
        postId, reservationStatus: reservation?.status ?? "missing",
        acceptedAt: reservation?.created_at ?? null,
        providerStatus: null, delivery: "unverified", dueAt: null,
        videoVerified: false, publicUrl: null,
      };
      if (postId) {
        try {
          const query = "query { post(input:{id:" + JSON.stringify(postId) +
            "}) { id channelId status text dueAt assets { mimeType } } }";
          const response = await fetch("https://api.buffer.com", {
            method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
            body: JSON.stringify({ query }), signal: AbortSignal.timeout(12000),
          });
          const payload = await response.json() as Record<string, any>;
          const post = payload?.data?.post;
          if (!response.ok || payload.errors || post?.id !== postId || post?.channelId !== target.channelId) {
            item.delivery = "provider-unverified";
          } else {
            const status = String(post.status ?? "").toLowerCase();
            item.providerStatus = status;
            item.dueAt = typeof post.dueAt === "string" ? post.dueAt : null;
            item.videoVerified = Array.isArray(post.assets) && post.assets.some((asset: any) => /^video\//i.test(String(asset?.mimeType ?? "")));
            item.delivery = status === "sent" ? "published" : status === "error" ? "failed" :
              ["scheduled", "buffer"].includes(status) ? "scheduled" : status === "draft" ? "draft" : "unknown";
          }
        } catch (_) { item.delivery = "provider-unreachable"; }
      }
      result.push(item);
    }
    return c.json({ contract: "terra-video-delivery-status-v1", status: "read-only", checkedAt: new Date().toISOString(),
      posts: result, publishingEnabled: false, writesPerformed: false });
  } catch (_) { return c.json({ status: "unavailable", reason: "database-read-failed" }, 503); }
});

// Explicit one-time release for the known uncertain TERRA reservation.
// A separate audit row is preserved before allowing exactly one retry.
app.post("/api/social/transports/buffer/book-draft/release-terra", async (c) => {
  const secret = await resolveSecret(c.env.BUFFER_DRAFT_WRITE_TOKEN);
  if (!secret || c.req.header("Authorization") !== "Bearer " + secret) return c.json({status:"unauthorized"},401);
  if (!(await isDatabaseConfigured(c.env))) return c.json({status:"unavailable"},503);
  const sql = await getSql(c.env);
  const harvestId = "harvest_local_harvest_terra_1786215725146";
  // Keep the historical reservation and permit only the one known failed
  // attempt. Do not rely on an exact timestamp (DB precision can vary).
  const released = await sql`UPDATE buffer_draft_reservations SET status='retry-authorized' WHERE harvest_id=${harvestId} AND status='pending' AND post_id IS NULL AND created_at >= '2026-10-09T13:05:00Z'::timestamptz AND created_at < '2026-10-09T13:07:00Z'::timestamptz RETURNING fingerprint`;
  const state = await sql`SELECT status, post_id, created_at FROM buffer_draft_reservations WHERE harvest_id=${harvestId} ORDER BY created_at DESC LIMIT 5`;
  return c.json({status:released.length===1?"retry-authorized":released.length>1?"unexpected-multiple":"no-change",harvestId,changed:released.length,reservations:state,publishingEnabled:false});
});

app.post("/api/social/transports/buffer/book-draft", async (c) => {
  const secret = await resolveSecret(c.env.BUFFER_DRAFT_WRITE_TOKEN);
  const bearer = c.req.header("Authorization") || "";
  if (!secret || bearer !== "Bearer " + secret) return c.json({status:"unauthorized",draftCreated:false},401);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body) return c.json({status:"invalid",draftCreated:false},400);
  if (publicationVeto(body)) return c.json({status:"blocked",reason:"HUMAN_PUBLICATION_VETO",scheduled:false,published:false},409);
  const seedId = typeof body.seedId === "string" ? body.seedId.slice(0,150) : "";
  const title = typeof body.title === "string" ? body.title.slice(0,300) : "";
  const text = typeof body.text === "string" ? body.text.slice(0,5000) : "";
  const mediaUrl = typeof body.mediaUrl === "string" ? body.mediaUrl : "";
  const harvestId = typeof body.harvestId === "string" ? body.harvestId.slice(0,250) : "";
  const publish = body.publish === true;
  if (typeof body.text !== "string" || body.text.length > 5000) return c.json({status:"rejected",scheduled:false,reason:"copy-too-long-or-missing"},422);
  if (!harvestId || !text.trim() || !/^https:\/\//.test(mediaUrl) || classifyEditorialTopic({seedId,title,text}) !== "book") {
    return c.json({status:"rejected",draftCreated:false,reason:"invalid-book-package"},422);
  }
  const issues = bookIssues(catalogBook(seedId), "instagram", text, mediaUrl);
  if (issues.length) return c.json({status:"rejected",scheduled:false,published:false,reason:"BOOK_CATALOG_VALIDATION_FAILED",issues},422);
  const reviewedBook = catalogBook(seedId);
  if (!reviewedBook || !approvedBookMedia(reviewedBook).includes(mediaUrl)) return c.json({status:"rejected",draftCreated:false,reason:"unverified-official-media"},422);
  const configuredChannel = await resolveSecret(c.env.BUFFER_BOOK_CHANNEL_ID);
  const channelId = "6ac8c8226a5c39ccb65fdbf6";
  if (configuredChannel && configuredChannel !== channelId) return c.json({status:"blocked",draftCreated:false,reason:"channel-mismatch"},409);
  const bufferKey = await resolveSecret(c.env.BUFFER_API_KEY);
  if (!bufferKey || !(await isDatabaseConfigured(c.env))) return c.json({status:"blocked",draftCreated:false,reason:"missing-buffer-or-database"},503);
  const dryRun = body.dryRun === true;
  // Gérard publication is authorized by the authenticated Publisher route, exact channel check, and idempotent reservation below; no separate mistrust toggle.
  if (body.channelId !== undefined && body.channelId !== channelId) return c.json({status:"rejected",reason:"BUFFER_CHANNEL_MISMATCH",scheduled:false},422);
  // The same copy/artwork/channel is one operation, including draft -> queue
  // and identical content selected from another harvest. Preserve old rows.
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify({channelId,text,mediaUrl})));
  const fingerprint = Array.from(new Uint8Array(digest)).map((b)=>b.toString(16).padStart(2,"0")).join("");
  const sql = await getSql(c.env);
  if (!dryRun) {
    await sql`CREATE TABLE IF NOT EXISTS buffer_draft_reservations (fingerprint TEXT PRIMARY KEY, harvest_id TEXT NOT NULL, status TEXT NOT NULL, post_id TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
    // One uncertain network response should not require Benoît to unlock Gérard.
    // Preserve the reservation and its retry counter; never release a known post ID.
    await sql`ALTER TABLE buffer_draft_reservations ADD COLUMN IF NOT EXISTS autonomous_retry_count INTEGER NOT NULL DEFAULT 0`;
    await sql`ALTER TABLE buffer_draft_reservations ADD COLUMN IF NOT EXISTS last_autonomous_retry_at TIMESTAMPTZ`;
    if (publish) {
      const released = await sql`UPDATE buffer_draft_reservations
        SET status='retry-authorized', autonomous_retry_count=autonomous_retry_count+1,
            last_autonomous_retry_at=NOW()
        WHERE fingerprint=${fingerprint} AND status='pending' AND post_id IS NULL
          AND COALESCE(last_autonomous_retry_at,created_at) < NOW() - INTERVAL '10 minutes'
          AND autonomous_retry_count < 2
        RETURNING fingerprint,autonomous_retry_count`;
      if (released.length) console.log(JSON.stringify({event:"buffer.autonomous-retry-authorized",harvestId,
        attempt:Number(released[0].autonomous_retry_count)+1}));
    }
  }
  const outcome = await executeBufferBookPost({harvestId,text,mediaUrl,channelId,publish,dryRun}, {
    request: async query => {
      const response = await fetch("https://api.buffer.com",{method:"POST",headers:{Authorization:"Bearer "+bufferKey,"Content-Type":"application/json"},body:JSON.stringify({query}),signal:AbortSignal.timeout(12000)});
      const payload = await response.json() as Record<string,any>;
      if (!response.ok) throw new BufferTransportError(response.status === 429 ? "BUFFER_RATE_LIMITED" : [401,403].includes(response.status) ? "BUFFER_AUTHENTICATION_FAILED" : "BUFFER_HTTP_ERROR",response.status);
      if ((Array.isArray(payload.errors) ? payload.errors.length > 0 : Boolean(payload.errors)) || !payload.data) throw new BufferTransportError("BUFFER_GRAPHQL_ERROR");
      return payload;
    },
    // Idempotency is per exact copy + official artwork + channel, not per book.
    // Gérard may test another angle for a book already queued previously.
    load: async () => (await sql`SELECT fingerprint,status,post_id FROM buffer_draft_reservations WHERE fingerprint=${fingerprint}`).map(row => ({fingerprint:String(row.fingerprint),status:String(row.status),post_id:typeof row.post_id === "string" ? row.post_id : null})),
    claim: async () => {
      const rows = await sql`INSERT INTO buffer_draft_reservations (fingerprint,harvest_id,status) VALUES (${fingerprint},${harvestId},'pending') ON CONFLICT (fingerprint) DO UPDATE SET status='pending' WHERE buffer_draft_reservations.status='retry-authorized' RETURNING fingerprint`;
      return rows.length === 1 ? {fingerprint,status:"pending",post_id:null} : null;
    },
    transition: async (row,status,postId) => {
      const changed = await sql`UPDATE buffer_draft_reservations SET status=${status},post_id=${postId} WHERE fingerprint=${row.fingerprint} AND status=${row.status} AND post_id IS NOT DISTINCT FROM ${row.post_id} RETURNING fingerprint`;
      return changed.length === 1;
    },
    verifyMedia: async () => {
      const media = new URL(mediaUrl);
      // GitHub's raw asset delivery may redirect or reject HEAD; fetch and
      // identify actual image bytes for the official Blacklace book covers.
      const verifiedFluteCover = media.href === "https://raw.githubusercontent.com/benoitlub/poulpe-fiction/main/assets-import/books/flute-et-re-flute.jpg"
        || media.href === "https://raw.githubusercontent.com/benoitlub/blacklace-publisher-ai/main/public/media/books/flute-et-reflute/instagram-cover-4x5.jpg";
      const githubCover = verifiedFluteCover || media.protocol === "https:" && media.hostname === "raw.githubusercontent.com" &&
        media.pathname.startsWith("/benoitlub/blacklace-publisher-ai/");
      let checked: Response;
      try {
        checked = await fetch(mediaUrl,{method:githubCover ? "GET" : "HEAD",
          redirect:verifiedFluteCover ? "manual" : githubCover ? "follow" : "error",signal:AbortSignal.timeout(10000)});
      } catch {
        throw new BufferTransportError("BUFFER_MEDIA_FETCH_FAILED");
      }
      if (!checked.ok) throw new BufferTransportError("BUFFER_MEDIA_HTTP_ERROR",checked.status);
      if (githubCover) {
        const destination = new URL(checked.url || mediaUrl);
        if (destination.protocol !== "https:" || !(
          destination.hostname === "raw.githubusercontent.com" ||
          destination.hostname.endsWith(".githubusercontent.com")
        )) throw new BufferTransportError("BUFFER_MEDIA_UNTRUSTED_REDIRECT");
        const reader = checked.body?.getReader();
        if (!reader) throw new BufferTransportError("BUFFER_MEDIA_EMPTY");
        const first = await reader.read();
        await reader.cancel();
        const bytes = first.value ?? new Uint8Array();
        const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
        const png = bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
        const webp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" &&
          String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
        if (!jpeg && !png && !webp) throw new BufferTransportError("BUFFER_MEDIA_NOT_IMAGE");
      } else if (!/^image\/(jpeg|png|webp)(;|$)/i.test(checked.headers.get("Content-Type") ?? "")) {
        throw new BufferTransportError("BUFFER_MEDIA_CONTENT_TYPE_INVALID");
      }
    },
  });
  return c.json({contract:"publisher-buffer-book-draft-v1",...outcome},outcome.status === "confirmation-required" ? 409 : 200);
});


/**
 * Promote the ONE already created Gérard & Gérard Buffer draft to the channel's
 * existing queue. No createPost call; no media replacement; no guessed time.
 * The dry-run performs a fresh provider read and never changes state.
 */
app.post("/api/social/transports/buffer/book-draft/queue-existing-gerard", async (c) => {
  const secret = await resolveSecret(c.env.BUFFER_DRAFT_WRITE_TOKEN);
  if (!secret || c.req.header("Authorization") !== "Bearer " + secret)
    return c.json({status:"unauthorized",scheduled:false},401);
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const dryRun = body.dryRun === true;
  const missingImageRecovery = body.intent === "retry-once-with-confirmed-official-cover" &&
    body.priorRunId === 38646496703;
  if (body.harvestId !== GERARD_BUFFER_HARVEST_ID || body.postId !== GERARD_BUFFER_POST_ID ||
      (!dryRun && body.intent !== "schedule-existing-verified-gerard-draft" && !missingImageRecovery))
    return c.json({status:"invalid-target-or-intent",scheduled:false},422);
  const bufferKey = await resolveSecret(c.env.BUFFER_API_KEY);
  if (!bufferKey || !(await isDatabaseConfigured(c.env)))
    return c.json({status:"credentials-or-database-unavailable",scheduled:false},503);
  const sql = await getSql(c.env);
  const reservations = await sql`SELECT fingerprint,status,post_id FROM buffer_draft_reservations
      WHERE harvest_id=${GERARD_BUFFER_HARVEST_ID} AND post_id=${GERARD_BUFFER_POST_ID}
      ORDER BY created_at DESC LIMIT 2`;
  if (reservations.length !== 1 || reservations[0].post_id !== GERARD_BUFFER_POST_ID)
    return c.json({status:"reservation-not-matched",scheduled:false},409);
  const currentState = String(reservations[0].status ?? "");
  if (!["draft-created","promotion-rejected","promotion-pending","promotion-unknown","queued"].includes(currentState))
    return c.json({status:"not-draft-reservation",reservationStatus:currentState,scheduled:false},409);

  const readQuery = "query { post(input:{id:" + JSON.stringify(GERARD_BUFFER_POST_ID) +
    "}) { id channelId status text dueAt assets { id mimeType } } channel(input:{id:" +
    JSON.stringify(GERARD_BOOK_CHANNEL_ID) +
    "}) { id name service isDisconnected isLocked isQueuePaused } }";
  const bufferRequest = async (query:string) => {
    const response = await fetch("https://api.buffer.com",{
      method:"POST",headers:{Authorization:"Bearer "+bufferKey,"Content-Type":"application/json"},
      body:JSON.stringify({query}),signal:AbortSignal.timeout(12000),
    });
    return {response,payload:await response.json() as Record<string,any>};
  };
  let current:Record<string,any>;
  try {
    const checked = await bufferRequest(readQuery);
    if (!checked.response.ok || checked.payload.errors || !checked.payload?.data?.post)
      return c.json({status:"provider-read-unavailable",scheduled:false,reason:"read-failed"},503);
    current = checked.payload.data;
  } catch (_) { return c.json({status:"provider-read-unavailable",scheduled:false},503); }
  const post = current.post;
  const channel = current.channel;
  if (channel?.id !== GERARD_BOOK_CHANNEL_ID || channel?.service !== "instagram" ||
      channel.isDisconnected !== false || channel.isLocked !== false || channel.isQueuePaused !== false)
    return c.json({status:"channel-unavailable-or-paused",scheduled:false},409);
  if (post.id !== GERARD_BUFFER_POST_ID || post.channelId !== GERARD_BOOK_CHANNEL_ID)
    return c.json({status:"post-channel-mismatch",scheduled:false},409);

  // The provider is the authority when the network response was uncertain.
  if (["scheduled","sent"].includes(String(post.status).toLowerCase())) {
    const sent = post.status === "sent";
    const future = typeof post.dueAt === "string" && Number.isFinite(Date.parse(post.dueAt)) && Date.parse(post.dueAt) > Date.now();
    const image = Array.isArray(post.assets) && post.assets.some((a:any) => typeof a?.mimeType === "string" && a.mimeType.startsWith("image/"));
    if ((!sent && !future) || post.text !== GERARD_BOOK_INSTAGRAM_CAPTION || !image)
      return c.json({status:"provider-confirmation-uncertain",scheduled:false},409);
    const dueAt = typeof post.dueAt === "string" ? post.dueAt : null;
    if (!dryRun && currentState !== "queued") {
      await sql`UPDATE buffer_draft_reservations SET status='queued'
        WHERE fingerprint=${String(reservations[0].fingerprint)}
          AND status IN ('promotion-pending','promotion-unknown','draft-created')`;
    }
    return c.json({status:"already-queued-or-sent",postId:GERARD_BUFFER_POST_ID,
      providerStatus:post.status,dueAt,changed:false,published:sent,scheduled:!sent},200);
  }
  // A single recovery is allowed only for the fully logged typed Buffer error:
  // 38646496703: "Instagram posts require at least one image or video".
  // If this recovery fails definitively it becomes "promotion-final-rejected".
  if (currentState !== "draft-created" && currentState !== "promotion-rejected")
    return c.json({status:"promotion-state-needs-review",reservationStatus:currentState,scheduled:false},409);
  if (currentState === "promotion-rejected" && !dryRun && !missingImageRecovery)
    return c.json({status:"recovery-intent-required",scheduled:false},409);
  const inspection = inspectGerardExistingDraft(post);
  if (!inspection.eligible)
    return c.json({status:"draft-not-eligible",reason:inspection.status,scheduled:false},409);
  if (dryRun)
    return c.json({status:"ready-to-queue-existing-draft",scheduled:false,postId:GERARD_BUFFER_POST_ID,
      imageCount:inspection.imageCount,channelId:GERARD_BOOK_CHANNEL_ID,recoveryEligible:currentState==="promotion-rejected"},200);

  // One atomic claim. A repeat caller can neither create a new post nor queue
  // the same draft a second time. Uncertain mutations remain locked for review.
  const fingerprint = String(reservations[0].fingerprint);
  const lock = await sql`UPDATE buffer_draft_reservations SET status='promotion-pending'
    WHERE fingerprint=${fingerprint} AND status=${currentState} AND post_id=${GERARD_BUFFER_POST_ID}
    RETURNING fingerprint`;
  if (lock.length !== 1) return c.json({status:"promotion-already-claimed",scheduled:false},409);
  try {
    const mutation = buildGerardExistingDraftQueueMutation(GERARD_BUFFER_POST_ID);
    const result = await bufferRequest(mutation);
    const payload = result.payload?.data?.editPost;
    const reread = payload?.__typename === "PostActionSuccess" && payload.post?.id === GERARD_BUFFER_POST_ID
      ? await bufferRequest(readQuery) : null;
    const bufferPost = reread?.response.ok && !reread.payload.errors ? reread.payload?.data?.post : null;
    const success = result.response.ok && !result.payload.errors &&
      bufferPost?.id === GERARD_BUFFER_POST_ID &&
      bufferPost?.channelId === GERARD_BOOK_CHANNEL_ID &&
      bufferPost?.status === "scheduled" && bufferPost.text === GERARD_BOOK_INSTAGRAM_CAPTION &&
      Array.isArray(bufferPost.assets) && bufferPost.assets.some((a:any) => typeof a?.mimeType === "string" && a.mimeType.startsWith("image/")) &&
      typeof bufferPost?.dueAt === "string" &&
      Number.isFinite(Date.parse(bufferPost.dueAt)) && Date.parse(bufferPost.dueAt) > Date.now();
    if (success) {
      await sql`UPDATE buffer_draft_reservations SET status='queued'
        WHERE fingerprint=${fingerprint} AND status='promotion-pending'`;
      return c.json({status:"confirmed-queued",scheduled:true,postId:GERARD_BUFFER_POST_ID,
        channelId:GERARD_BOOK_CHANNEL_ID,dueAt:bufferPost.dueAt,
        providerStatus:bufferPost.status,text:bufferPost.text},200);
    }
    const validationRejected = result.response.ok && !result.payload.errors &&
      payload?.__typename === "InvalidInputError";
    await sql`UPDATE buffer_draft_reservations SET status=${validationRejected?(missingImageRecovery?"promotion-final-rejected":"promotion-rejected"):"promotion-unknown"}
      WHERE fingerprint=${fingerprint} AND status='promotion-pending'`;
    return c.json({status:validationRejected?"provider-validation-rejected":"provider-confirmation-uncertain",
      scheduled:false,providerError:validationRejected?String(payload.message??"Invalid input").slice(0,260):null,
      providerResultType:payload?.__typename ?? null},validationRejected?422:502);
  } catch (_) {
    await sql`UPDATE buffer_draft_reservations SET status='promotion-unknown'
      WHERE fingerprint=${fingerprint} AND status='promotion-pending'`;
    return c.json({status:"provider-confirmation-uncertain",scheduled:false},502);
  }
});

app.get("/api/social/transports/buffer/book-target", async (c) => {
  // Explicitly verified against the user's live Buffer channel list.
  // Never publish automatically from this diagnostic endpoint.
  const channelId = "6ac8c8226a5c39ccb65fdbf6";
  const configured = (await resolveSecret(c.env.BUFFER_BOOK_CHANNEL_ID)) || null;
  const selectedChannelId = configured === null || configured === channelId ? channelId : null;
  return c.json({
    contract: "publisher-buffer-book-target-v1",
    status: selectedChannelId ? "target-selected" : "invalid-selection",
    handle: "benoitlubert",
    service: "instagram",
    candidates: [channelId],
    selectedChannelId,
    publishingEnabled: false,
    reason: selectedChannelId ? "awaiting-explicit-publication-test" : "configured-channel-mismatch",
  });
});

app.get("/api/social/transports", async (c) => {
  // Credential-presence diagnostic only: never expose the key or imply
  // that a Buffer API request has been authenticated.
  const bufferKeyConfigured = Boolean(await resolveSecret(c.env.BUFFER_API_KEY));
  const provider = c.req.query("provider");
  const requested = provider === "buffer" || provider === "metricool" ? provider : undefined;
  const decision = chooseSocialTransport({
    requested,
    metricoolAvailable: false,
    bufferConnected: false,
  });
  return c.json({
    contract: "publisher-social-transports-v1",
    status: "read-only",
    metricool: { mode: "unverified", connected: false, quotaVerified: false },
    buffer: {
      mode: "dry-run",
      keyConfigured: bufferKeyConfigured,
      authenticated: false,
      connected: false,
      publishingEnabled: false,
      nextStep: bufferKeyConfigured ? "verify-buffer-api-read-only" : "configure-buffer-api-key",
    },
    decision,
  });
});
app.post("/api/social/transports/buffer/preview", async (c) => {
  // Preview is always inert and accepts no credentials.
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object" || typeof body.text !== "string" ||
      body.text.length > 10000) {
    return c.json({ status: "invalid", reason: "text-required-max-10000" }, 400);
  }
  return c.json({
    contract: "publisher-buffer-preview-v1",
    status: "dry-run",
    preview: previewBufferPost({
      text: body.text,
      mediaUrl: typeof body.mediaUrl === "string" ? body.mediaUrl : null,
      destination: typeof body.destination === "string" ? body.destination : null,
    }),
  });
});

app.get("/api/social/catalog", async (c) => {
  const result=await readEditorialCatalogue(await resolveSecret(c.env.NOTION_API_KEY),c.env.NOTION_EDITORIAL_CATALOG_DATABASE_ID);
  return c.json({contract:"publisher-editorial-catalog-v1",count:result.references.length,source:result.source,references:result.references.map(editorialProposal),publishingEnabled:false});
});
app.get("/api/social/books/catalog", async (c) => {
  const result=await readEditorialCatalogue(await resolveSecret(c.env.NOTION_API_KEY),c.env.NOTION_EDITORIAL_CATALOG_DATABASE_ID);
  const expanded=expandedBookCatalogue(result.references);
  const references = expanded.references.map(book => ({title:book.title,asin:book.asin,destination:book.url,
    seedId:book.seedId,destinationVerified:book.verifiedMapping,mediaUrl:officialMediaBySeed[book.seedId] ?? null,
    mediaReady:Boolean(officialMediaBySeed[book.seedId]),readiness:bookIssues(book).length ? "blocked" : "ready-for-editorial-review",issues:bookIssues(book)}));
  return c.json({contract:"publisher-books-catalog-v1",status:"read-only",count:references.length,
    readyWithOfficialMedia:references.filter(book=>book.readiness === "ready-for-editorial-review").length,
    references,catalogue:expanded,source:result.source,publishingEnabled:false});
});
app.get("/api/social/books/catalog/:seedId", async c => {
  const id=c.req.param("seedId");
  const reviewed=catalogBook(id);
  const book=reviewed ?? expandedBookCatalogue((await readEditorialCatalogue(await resolveSecret(c.env.NOTION_API_KEY),c.env.NOTION_EDITORIAL_CATALOG_DATABASE_ID)).references).references.find(b=>b.seedId===id);
  if (!book) return c.json({status:"not-found",publishingEnabled:false},404);
  return c.json({...await readPublisherBook(book,await resolveSecret(c.env.NOTION_API_KEY)),publishingEnabled:false});
});

/** Pure, testable editorial filter; IDs and seeds are independent exclusions. */
export function isHarvestAllowedForSocialSelection(
  row: { id: string; seed_id?: string | null },
  excludedHarvestIds: ReadonlySet<string>,
  excludedSeedIds: ReadonlySet<string>,
): boolean {
  return !excludedHarvestIds.has(row.id) && !excludedSeedIds.has(String(row.seed_id ?? ""));
}

app.get("/api/social/bridge/next", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, status: "invalid", error: "Database unavailable." }, 503);
  try {
    const sql = await getSql(c.env);
    const rows = await listGardenHarvests(sql, { all: true, reusableOnly: true });
    const editorialCatalogue=await readEditorialCatalogue(await resolveSecret(c.env.NOTION_API_KEY),c.env.NOTION_EDITORIAL_CATALOG_DATABASE_ID);
    const catalogueBySeed=new Map(editorialCatalogue.references.map(ref=>[ref.id,ref]));
    const catalogueProposals=editorialCatalogue.references.map(editorialProposal);
    const creativeWork = rows.filter(row=>catalogueBySeed.has(String(row.seed_id??"")) && !classifyHarvestForSocial(row).eligible && ["creative-promotable","research"].includes(classifyHarvestForSocial(row).editorialClass)).map(row=>({harvestId:row.id,seedId:row.seed_id,resolution:editorialResolution(["EDITORIAL_TRANSFORMATION_REQUIRED"]),publishingEnabled:false}));
    const excludedCopy = new Set(
      String(c.req.query("excludeCopy") ?? "")
        .split("|||")
        .map((value) => value.trim())
        .filter(Boolean),
    );
    const privateSeedIds = new Set(["yael-prospection"]);
    const privateParcelIds = new Set(["project-yael-prospection"]);
    const existingMediaOnly = c.req.query("existingMediaOnly") === "true";
    const excludedHarvestIds = new Set(String(c.req.query("excludeHarvestIds") ?? "").split(",").map((id) => id.trim()).filter(Boolean));
    const excludedSeedIds = new Set(String(c.req.query("excludeSeedIds") ?? "").split(",").map((id) => id.trim()).filter(Boolean));
    const blockedBooks: Array<{harvestId:string;seedId:string;issues:string[];resolution:ReturnType<typeof editorialResolution>}> = [];
    const candidates = rows
      .filter((row) => isHarvestAllowedForSocialSelection(row, excludedHarvestIds, excludedSeedIds))
      .map((row) => ({ row, editorial: classifyHarvestForSocial(row), copy: extractSocialCopy(row.content) }))
      .filter(({ row, editorial, copy }) =>
        !privateSeedIds.has(String(row.seed_id ?? "")) &&
        !privateParcelIds.has(String(row.parcel_id ?? "")) &&
        editorial.eligible &&
        copy.text.length > 0 &&
        !excludedCopy.has(copy.text)
      )
      .filter(({row,copy}) => {
        if(classifyEditorialTopic({seedId:row.seed_id,title:row.title,text:copy.text}) !== "book") return true;
        const book=catalogBook(String(row.seed_id??'')) ?? catalogBook(row.title);
        const issues=bookIssues(book);
        if(issues.length)blockedBooks.push({harvestId:row.id,seedId:String(row.seed_id??''),issues,resolution:editorialResolution(issues)});
        return issues.length===0;
      })
      .sort((a, b) => b.editorial.score - a.editorial.score ||
        Number(catalogueBySeed.get(String(b.row.seed_id??''))?.featured??false) -
        Number(catalogueBySeed.get(String(a.row.seed_id??''))?.featured??false) ||
        String(b.row.created_at ?? "").localeCompare(String(a.row.created_at ?? "")));

    // An editorial decision may pin an eligible harvest by ID.
    // Otherwise choose the highest-ranked eligible candidate without title-specific rules.
    const requestedHarvestId = String(c.req.query("harvestId") ?? "").trim();
    const selected = requestedHarvestId
      ? candidates.find(({ row }) => row.id === requestedHarvestId)
      : candidates[0];
    if (!selected) {
      return c.json({
        status: "empty", catalogueProposals, creativeWork, blockedBooks, catalogueSource:editorialCatalogue.source,
        contract: "gerard-metricool-bridge-next-v1",
        reason: excludedCopy.size ? "no-new-eligible-copy" : "no-eligible-harvest",
        guardrails: { draft: true, autoPublish: false, ...metricoolPublicationGuardrails() },
      }, 404);
    }

    let media: Record<string, unknown> | null = null;
    let production: Record<string, unknown> | null = null;
    // Official book artwork can be keyed by project title or parcel when the
    // harvest seed ID is a campaign-specific alias. Never reuse across parcels.
    const mediaKeys = [selected.row.seed_id, selected.row.parcel_id, selected.row.title]
      .map((value) => String(value ?? "").trim().toLowerCase());
    // Match exact book titles only: a vague campaign seed must never attach
    // another book's Amazon link. Prefer an explicit seed mapping when present.
    const normalizeBookKey = (value: string) => value.normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, " ").trim();
    const bookTitleKey = normalizeBookKey(String(selected.row.title ?? ""));
    const catalogMatch = bookDestinationsCatalog.references.find((entry) =>
      entry.verifiedMapping && (
        (entry.seedId && mediaKeys.includes(entry.seedId.toLowerCase())) ||
        (bookTitleKey && normalizeBookKey(entry.title ?? "").length > 0 && (" " + bookTitleKey + " ").includes(" " + normalizeBookKey(entry.title ?? "") + " "))
      )
    );
    // Reject ambiguous titles instead of arbitrarily picking the first book.
    const catalogMatches = bookDestinationsCatalog.references.filter((entry) =>
      entry.verifiedMapping && (
        (entry.seedId && mediaKeys.includes(entry.seedId.toLowerCase())) ||
        (bookTitleKey && normalizeBookKey(entry.title ?? "").length > 0 &&
          (" " + bookTitleKey + " ").includes(" " + normalizeBookKey(entry.title ?? "") + " "))
      )
    );
    if (catalogMatches.length > 1) {
      return c.json({
        status: "blocked", contract: "gerard-metricool-bridge-next-v1",
        reason: "ambiguous-book-identity",
        harvestId: selected.row.id,
        matchedAsins: catalogMatches.map((entry) => entry.asin),
        guardrails: { draft: true, autoPublish: false, action: "do-not-schedule" },
      });
    }
    // A promotional harvest explicitly naming several books needs its own
    // editorial decision. Never promote a single destination by accident.
    if (catalogMatches.length === 0 && /neverland/i.test(String(selected.row.title ?? "")) &&
        !/vol(?:ume)?\\s*[12]|tome\\s*[12]/i.test(String(selected.row.title ?? ""))) {
      return c.json({
        status: "blocked", contract: "gerard-metricool-bridge-next-v1",
        reason: "neverland-volume-unspecified",
        harvestId: selected.row.id,
        guardrails: { draft: true, autoPublish: false, action: "do-not-schedule" },
      });
    }
    const identifiedBook = catalogMatch ?? catalogBook(String(selected.row.seed_id??'')) ?? catalogBook(selected.row.title);
    if(classifyEditorialTopic({seedId:selected.row.seed_id,title:selected.row.title,text:selected.copy.text}) === "book" && !identifiedBook)
      return c.json({status:"blocked",reason:"BOOK_NOT_IN_CATALOG",harvestId:selected.row.id,publishingEnabled:false});
    const catalogDestination = identifiedBook?.verifiedMapping ? identifiedBook.url : undefined;
    const officialDestination = catalogDestination ?? mediaKeys.map((key) => officialDestinationBySeed[key]).find(Boolean);
    const isBookPromotion = Boolean(identifiedBook) || mediaKeys.some((key) => key === "terra" || key.includes("book") || key.includes("livre"));
    if (isBookPromotion && !officialDestination) {
      return c.json({
        status: "blocked", contract: "gerard-metricool-bridge-next-v1",
        reason: "book-promotion-requires-verified-destination",
        harvestId: selected.row.id, seedId: selected.row.seed_id,
        guardrails: { draft: true, autoPublish: false, action: "do-not-schedule" },
      });
    }
    const selectedCopy = officialDestination
      ? { ...selected.copy, text: selected.copy.text.includes(officialDestination)
          ? selected.copy.text : selected.copy.text.trim() + "\n\nDécouvrir le livre : " + officialDestination }
      : selected.copy;
    // Once a book is identified, use artwork registered for that exact book only.
    // Never fall back to another project's cover through a broad parcel/seed.
    const officialUrl = identifiedBook
      ? approvedBookMedia(identifiedBook)[0]
      : mediaKeys.map((key) => officialMediaBySeed[key]).find(Boolean);
    // Official covers are preferred, not mandatory for creative experiments.
    if (officialUrl) {
      media = { url: officialUrl, direct: true, official: true };
      production = { capability: "official-media", generated: false };
    } else if (selected.editorial.media.direct && selected.editorial.media.url) {
      media = { url: selected.editorial.media.url, direct: true };
      production = { capability: "existing-media", generated: false };
    } else {
      // Reuse a direct media file from this seed only, before spending AI quota.
      // Never borrow media from an unrelated project or an edit-only Canva link.
      const related = rows
        .filter((row) => row.id !== selected.row.id &&
          Boolean(selected.row.seed_id) && row.seed_id === selected.row.seed_id)
        .map((row) => ({ row, editorial: classifyHarvestForSocial(row) }))
        .find(({ editorial }) => editorial.media.direct &&
          Boolean(editorial.media.url) && /^https:\/\//i.test(editorial.media.url ?? ""));
      if (related) {
        media = { url: related.editorial.media.url, direct: true, sourceHarvestId: related.row.id };
        production = { capability: "existing-related-media", generated: false, sourceHarvestId: related.row.id };
      }
      const failures: string[] = [];
      if (!media && !existingMediaOnly) {
        const imagePrompt = `Create a polished square social-media promotional image for: ${selected.row.title}. Context: ${selected.copy.text}. Strong central composition, premium adult visual style, no readable text or logos unless explicitly required by the source content.`;
        try {
          const visual = await executeMistralImage(c.env, imagePrompt);
          if (visual.fileId && visual.contentUrl) {
            media = { url: visual.contentUrl, id: visual.fileId, direct: true };
            production = { capability: "visual.generate", toolPack: "mistral:image-generation", provider: visual.provider, generated: true };
          }
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error));
        }
        if (!media) {
          const discovered = await executeDiscoveredImage(c.env, imagePrompt, (failure) => failures.push(failure.toolSlug + ": " + failure.error))
            .catch((error) => { failures.push(String(error)); return null; });
          if (discovered) {
            media = { url: discovered.media.url, id: discovered.media.mediaId, direct: true };
            production = { capability: "visual.generate", toolPack: discovered.toolSlug, provider: discovered.toolkit, generated: true };
          }
        }
        if (!media) {
          const canva = await executeCanvaImage(c.env, imagePrompt, { onAttemptFailure: (failure) => failures.push(failure.toolSlug + ": " + failure.error) })
            .catch((error) => { failures.push(String(error)); return null; });
          if (canva?.media.url && /^https:\/\//i.test(canva.media.url)) {
            media = { url: canva.media.url, id: canva.media.mediaId, direct: true };
            production = { capability: "visual.generate", toolPack: canva.toolSlug, provider: "canva", generated: true };
          }
        }
      }
      // Promotional book posts must not go live as unillustrated copy.
      // Return a non-ready package instead of a Facebook-only fallback.
      if (!media && selected.copy.text.trim()) {
        // Facebook accepts text-only posts. Do not spend another image quota
        // or borrow unrelated media merely to make an editorial draft ready.
        return c.json({
          status: "ready", contract: "gerard-metricool-bridge-next-v1", editorialReviewVersion, catalogueProposals, creativeWork, blockedBooks, catalogueSource:editorialCatalogue.source,
          harvestId: selected.row.id, seedId: selected.row.seed_id, title: selected.row.title,
          score: selected.editorial.score, copy: selectedCopy,
          media: null,
          production: { capability: "text-only-fallback", generated: false, mediaFailures: failures },
          compatibleNetworks: ["facebook"],
          networkRules: { facebook: { mediaOptional: true }, instagram: { compatible: false, reason: "media-required" }, youtube: { compatible: false, reason: "video-required" } },
          metricool: { draft: true, autoPublish: false, destination: resolveMetricoolDestination({ category: selected.editorial.editorialClass }) },
          guardrails: metricoolPublicationGuardrails({ duplicateProtection: "required-before-live-execution", action: "retain-until-scheduling-verified" }),
          provenance: { source: "garden-autoselection", harvestId: selected.row.id, seedId: selected.row.seed_id },
        });
      }
    }

    if (!media || typeof media.url !== "string" || !media.url) {
      return c.json({
        status: "media-failed",
        contract: "gerard-metricool-bridge-next-v1",
        harvestId: selected.row.id,
        seedId: selected.row.seed_id,
        title: selected.row.title,
        copy: selectedCopy,
        guardrails: { draft: true, autoPublish: false, action: "do-not-schedule" },
      }, 502);
    }

    return c.json({
      status: "ready", catalogueProposals, creativeWork, blockedBooks, catalogueSource:editorialCatalogue.source,
      contract: "gerard-metricool-bridge-next-v1",
      editorialReviewVersion,
      harvestId: selected.row.id,
      seedId: selected.row.seed_id,
      title: selected.row.title,
      score: selected.editorial.score,
      copy: selectedCopy,
      media,
      production,
      compatibleNetworks: ["facebook", "instagram"],
      networkRules: {
        instagram: { requiresMedia: true, isAiGenerated: Boolean(production?.generated) },
        youtube: { compatible: false, reason: "image-only-media-requires-video" },
      },
      metricool: { draft: true, autoPublish: false, destination: resolveMetricoolDestination({ category: selected.editorial.editorialClass }) },
      guardrails: metricoolPublicationGuardrails({ duplicateProtection: "caller-supplied-excludeCopy" }),
      provenance: { source: "garden-autoselection", harvestId: selected.row.id, seedId: selected.row.seed_id },
    });
  } catch (error) {
    return c.json({ status: "failed", contract: "gerard-metricool-bridge-next-v1", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/production/innovation-atelier", async (c) => {
  if (!(await isComposioConfigured(c.env))) return c.json({ configured: false, status: "unavailable", error: "Composio is not configured." }, 503);
  try {
    const accounts = await listComposioConnectedAccounts(c.env);
    const connected = new Set(accounts.filter((account) => isActiveComposioStatus(account.status)).map((account) => account.toolkitSlug));
    const candidates = new Map<string, ComposioTool>();
    for (const radar of INNOVATION_RADAR_QUERIES) {
      for (const tool of await searchComposioInnovationTools(c.env, radar.query)) candidates.set(tool.slug, tool);
    }
    const evaluations = [...candidates.values()]
      .map((tool) => ({ tool: { slug: tool.slug, toolkit: tool.toolkitSlug, name: tool.name }, ...evaluateInnovationCandidate(tool, connected.has(tool.toolkitSlug)) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 40);
    let remembered = 0;
    if (await isDatabaseConfigured(c.env)) {
      const sql = await getSql(c.env);
      remembered = await rememberInnovationCandidates(sql, evaluations.map((item) => ({
        toolSlug: item.tool.slug,
        toolkitSlug: item.tool.toolkit,
        name: item.tool.name,
        score: item.score,
        verdict: item.verdict,
        connected: connected.has(item.tool.toolkit),
      })));
    }
    return c.json({
      status: "ready",
      contract: "publisher-innovation-atelier-v1",
      role: "geo-trouvetou-lab",
      execution: "disabled",
      policy: "evaluate-without-external-side-effects",
      evaluatedAt: new Date().toISOString(),
      memory: { persisted: remembered, configured: await isDatabaseConfigured(c.env) },
      summary: {
        promoteCandidates: evaluations.filter((x) => x.verdict === "promote-candidate").length,
        sandboxCandidates: evaluations.filter((x) => x.verdict === "sandbox-candidate").length,
        rejected: evaluations.filter((x) => x.verdict === "reject").length,
      },
      evaluations,
    });
  } catch (error) {
    return c.json({ status: "failed", contract: "publisher-innovation-atelier-v1", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

// Read-only bounded diagnostic: surface the database error class without leaking SQL,
// credentials, URLs or raw exception messages. A 200 response means the diagnostic ran,
// NOT that the innovation-memory feature is healthy.
app.get("/api/diagnostics/innovation-memory", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ status: "degraded", reason: "database-not-configured" });
  try {
    const sql = await getSql(c.env);
    const items = await listInnovationMemory(sql, 1);
    return c.json({ status: "ready", sampleCount: items.length });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code.slice(0, 10) : "unknown";
    return c.json({ status: "degraded", reason: "innovation-memory-query-failed", databaseCode: code });
  }
});

app.get("/api/production/innovation-memory", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ status: "unavailable", error: "Publisher database is not configured." }, 503);
  try {
    const sql = await getSql(c.env);
    const items = await listInnovationMemory(sql, 100);
    return c.json({ status: "ready", contract: "publisher-innovation-memory-v1", items });
  } catch (error) {
    return c.json({ status: "failed", contract: "publisher-innovation-memory-v1", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/production/innovation-radar", async (c) => {
  if (!(await isComposioConfigured(c.env))) return c.json({ configured: false, status: "unavailable", error: "Composio is not configured." }, 503);
  try {
    const accounts = await listComposioConnectedAccounts(c.env);
    const connected = new Set(accounts.filter((account) => isActiveComposioStatus(account.status)).map((account) => account.toolkitSlug));
    const discoveries = new Map<string, Record<string, unknown>>();
    for (const radar of INNOVATION_RADAR_QUERIES) {
      const tools = await searchComposioInnovationTools(c.env, radar.query);
      for (const tool of tools) {
        const score = innovationScore(tool);
        if (score < 3) continue;
        const current = discoveries.get(tool.slug);
        const domains = new Set<string>(Array.isArray(current?.domains) ? current.domains as string[] : []);
        domains.add(radar.domain);
        discoveries.set(tool.slug, {
          slug: tool.slug,
          toolkit: tool.toolkitSlug,
          name: tool.name,
          description: tool.description,
          score: Math.max(score, Number(current?.score ?? 0)),
          domains: [...domains],
          connected: connected.has(tool.toolkitSlug),
          stage: "discovered",
          execution: "disabled",
        });
      }
    }
    const ranked = [...discoveries.values()]
      .sort((a, b) => Number(b.score ?? 0) - Number(a.score ?? 0))
      .slice(0, 40);
    return c.json({
      status: "ready",
      contract: "publisher-innovation-radar-v1",
      role: "geo-trouvetou",
      policy: "discover-first-test-in-sandbox-before-promotion",
      execution: "read-only",
      source: "composio-v3.1-latest",
      scannedAt: new Date().toISOString(),
      connectedToolkits: [...connected].sort(),
      discoveries: ranked,
      nextStage: "sandbox-evaluation",
    });
  } catch (error) {
    return c.json({ status: "failed", contract: "publisher-innovation-radar-v1", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/social/publication/candidate-plans", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, status: "invalid", error: "Database unavailable." }, 503);
  try {
    const sql = await getSql(c.env);
    const rows = await listGardenHarvests(sql, { limit: 1000, reusableOnly: true });
    const requestedLimit = Number(c.req.query("limit") ?? 10);
    const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(25, Math.trunc(requestedLimit))) : 10;
    const candidates = rows
      .map((row) => ({ row, editorial: classifyHarvestForSocial(row), copy: extractSocialCopy(row.content) }))
      .filter(({ editorial, copy }) => editorial.eligible && copy.text.length > 0)
      .sort((a, b) => b.editorial.score - a.editorial.score || String(b.row.created_at ?? "").localeCompare(String(a.row.created_at ?? "")))
      .slice(0, limit)
      .map(({ row, editorial, copy }) => ({
        harvestId: row.id,
        seedId: row.seed_id,
        title: row.title,
        score: editorial.score,
        copy,
        editorial,
        media: {
          status: editorial.media.direct ? "publishable" : editorial.media.canvaEditLink ? "needs-export" : "missing",
          url: editorial.media.url,
          direct: editorial.media.direct,
          canvaEditLink: editorial.media.canvaEditLink,
        },
        recommendedNetworks: editorial.media.direct ? ["facebook", "instagram"] : ["facebook"],
        provenance: {
          source: "garden-autoselection",
          decision: "highest-ranked-reusable-harvest",
          seedId: row.seed_id,
          harvestId: row.id,
        },
      }));
    return c.json({
      status: "ready",
      contract: "garden-social-candidate-plans-v1",
      selectionPolicy: "highest-editorial-score-then-newest",
      execution: "read-only",
      candidates,
      guardrails: metricoolPublicationGuardrails({
        duplicateProtection: "compare-copy-before-scheduling",
        killSwitch: "draft-only",
      }),
    });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/social/publication/next-plan", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, status: "invalid", error: "Database unavailable." }, 503);
  try {
    const sql = await getSql(c.env);
    const rows = await listGardenHarvests(sql, { limit: 1000, reusableOnly: true });
    const ranked = rows
      .map((row) => ({ row, editorial: classifyHarvestForSocial(row) }))
      .filter(({ editorial }) => editorial.eligible)
      .sort((a, b) => b.editorial.score - a.editorial.score || String(b.row.created_at ?? "").localeCompare(String(a.row.created_at ?? "")));
    const selected = ranked[0];
    if (!selected) return c.json({ status: "empty", contract: "garden-next-social-plan-v1", message: "Aucune récolte sociale éligible." }, 404);

    const requestedDate = c.req.query("publicationDate")?.trim();
    // Best-time candidates must come from Metricool's per-network recommendation API.
    // The orchestration layer supplies them as ISO timestamps; never fabricate an
    // audience-derived hour. Keep this endpoint in dry-run until scheduling is wired.
    const bestTimeCandidates = (c.req.query("metricoolBestTimes") ?? "")
      .split(",").map((value) => value.trim()).filter(Boolean)
      .filter((value) => Number.isFinite(Date.parse(value)) && Date.parse(value) > Date.now() + 4 * 60 * 60 * 1000)
      .sort((a, b) => Date.parse(a) - Date.parse(b));
    // Metricool's heatmap uses a score per day/hour, not chronological priority.
    // Accept scored candidate timestamps as ISO@score and select the strongest
    // future slot; only a trusted scheduler should supply these values.
    const scoredCandidates = (c.req.query("metricoolScoredTimes") ?? "")
      .split(",").map((entry) => {
        const separator = entry.lastIndexOf("@");
        const date = entry.slice(0, separator);
        const score = Number(entry.slice(separator + 1));
        return { date, score };
      })
      .filter(({ date, score }) => Number.isFinite(score) && score >= 0 && Number.isFinite(Date.parse(date)) && Date.parse(date) > Date.now() + 4 * 60 * 60 * 1000)
      .sort((a, b) => b.score - a.score || Date.parse(a.date) - Date.parse(b.date));
    // Never trust arbitrary caller-provided "Metricool" scores as verified data.
    // The scheduler must attach a verified source marker; otherwise retain a
    // safe non-optimized fallback and report that the integration is pending.
    const verifiedMetricoolSource = c.req.query("metricoolSource") === "verified-scheduler";
    if (!verifiedMetricoolSource) {
      scoredCandidates.length = 0;
      bestTimeCandidates.length = 0;
    }
    const fallbackDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const publicationDate = requestedDate || scoredCandidates[0]?.date || bestTimeCandidates[0] || fallbackDate;
    const timingSource = requestedDate ? "explicit-request" : scoredCandidates.length ? "metricool-scored-times-supplied" : bestTimeCandidates.length ? "metricool-best-times-supplied" : "fallback-24h-not-optimized";
    if (!Number.isFinite(Date.parse(publicationDate)) || Date.parse(publicationDate) <= Date.now()) {
      return c.json({ status: "invalid", error: "publicationDate future ISO requise." }, 422);
    }

    const prepared = prepareSocialPublication({
      networks: ["facebook"],
      text: extractSocialCopy(selected.row.content).text,
      media: [],
      publicationDate,
      source: "garden-autoselection",
      decision: "highest-ranked-reusable-harvest",
      seedId: selected.row.seed_id,
    });
    if (prepared.status !== "prepared") return c.json({ ...prepared, harvestId: selected.row.id, editorial: selected.editorial }, 422);

    return c.json({
      status: "planned",
      contract: "garden-next-social-plan-v1",
      selectionPolicy: "highest-editorial-score-then-newest",
      timing: { source: timingSource, publicationDate, candidateCount: scoredCandidates.length || bestTimeCandidates.length, selectedScore: timingSource === "metricool-scored-times-supplied" ? scoredCandidates[0]?.score : null, network: "facebook", requiresMetricoolBestTimesIntegration: timingSource === "fallback-24h-not-optimized" },
      execution: "dry-run",
      executable: false,
      autoPublish: false,
      draft: true,
      copy: extractSocialCopy(selected.row.content),
      selected: {
        harvestId: selected.row.id,
        seedId: selected.row.seed_id,
        title: selected.row.title,
        score: selected.editorial.score,
        editorial: selected.editorial,
      },
      metricool: metricoolPayloadFromPrepared(prepared),
      provenance: { ...prepared.provenance, harvestId: selected.row.id },
      guardrails: metricoolPublicationGuardrails({
        duplicateProtection: "required-before-live-execution",
        killSwitch: "live-execution-disabled",
      }),
    });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.post("/api/social/publication/from-harvest/plan", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, status: "invalid", error: "Database unavailable." }, 503);
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const harvestId = String(body.harvestId ?? "").trim();
  if (!harvestId) return c.json({ status: "invalid", error: "harvestId est requis." }, 422);

  try {
    const sql = await getSql(c.env);
    const harvest = await getGardenHarvestById(sql, harvestId);
    if (!harvest) return c.json({ status: "invalid", error: "Récolte introuvable." }, 404);

    const editorial = classifyHarvestForSocial(harvest);
    if (!editorial.eligible) {
      return c.json({ status: "rejected", harvestId, seedId: harvest.seed_id, editorial }, 422);
    }

    const networks = Array.isArray(body.networks) ? body.networks : ["facebook"];
    const prepared = prepareSocialPublication({
      networks,
      text: String(body.text ?? harvest.content ?? "").trim(),
      media: editorial.media.direct && editorial.media.url ? [editorial.media.url] : [],
      publicationDate: body.publicationDate,
      source: "garden-harvest",
      decision: String(body.decision ?? "reuse-existing-harvest").trim(),
      seedId: harvest.seed_id,
    });
    if (prepared.status !== "prepared") return c.json({ ...prepared, harvestId, editorial }, 422);
    if (!prepared.publicationDate || !Number.isFinite(Date.parse(prepared.publicationDate)) || Date.parse(prepared.publicationDate) <= Date.now()) {
      return c.json({ ...prepared, status: "invalid", harvestId, editorial, errors: [...prepared.errors, "publicationDate future ISO requise."] }, 422);
    }

    return c.json({
      status: "planned",
      contract: prepared.contract,
      execution: "dry-run",
      executable: false,
      autoPublish: false,
      draft: true,
      harvest: { harvestId: harvest.id, seedId: harvest.seed_id, title: harvest.title },
      editorial,
      metricool: metricoolPayloadFromPrepared(prepared),
      provenance: { ...prepared.provenance, harvestId: harvest.id },
      guardrails: metricoolPublicationGuardrails({
        duplicateProtection: "required-before-live-execution",
        killSwitch: "live-execution-disabled",
      }),
    });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.post("/api/social/publication/plan", async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const prepared = prepareSocialPublication(body);
  if (prepared.status !== "prepared") return c.json(prepared, 422);
  if (!prepared.publicationDate) {
    return c.json({ ...prepared, status: "invalid", errors: ["publicationDate est requis pour planifier."] }, 422);
  }
  const parsedDate = Date.parse(prepared.publicationDate);
  if (!Number.isFinite(parsedDate)) {
    return c.json({ ...prepared, status: "invalid", errors: ["publicationDate doit être une date ISO valide."] }, 422);
  }
  if (parsedDate <= Date.now()) {
    return c.json({ ...prepared, status: "invalid", errors: ["publicationDate doit être dans le futur."] }, 422);
  }

  const metricool = metricoolPayloadFromPrepared(prepared);
  return c.json({
    status: "planned",
    contract: prepared.contract,
    execution: "dry-run",
    executable: false,
    autoPublish: false,
    draft: true,
    metricool,
    provenance: prepared.provenance,
    guardrails: metricoolPublicationGuardrails({
      duplicateProtection: "required-before-live-execution",
      killSwitch: "live-execution-disabled",
    }),
  });
});

// No live /publish endpoint yet. /plan deliberately returns the exact
// Metricool-shaped payload without executing it. This is the boundary that
// lets Gérard plan autonomously while public publication remains disabled.

app.post("/api/production/execute", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Record<string, any>;
  const tool = String(body.tool ?? "").toLowerCase();
  const action = String(body.action ?? "").toLowerCase();

  try {
    if (isCopyExecution(tool, action, body)) {
      const input = body.input ?? {};
      const title = (input.title ?? body.title ?? "Livrable textuel Publisher") as string;
      const prompt = (input.prompt ?? body.prompt ?? input.objective ?? body.objective ?? "") as string;
      if (!prompt.trim()) return c.json({ status: "failed", code: "PROMPT_REQUIRED", error: "Un prompt est requis pour copy.generate." }, 400);

      const slugCandidates = [
        body.context?.parcelId, body.context?.seedId, body.parcelId, body.universe, input.universe,
      ].filter(Boolean);
      const notionApiKey = await resolveSecret(c.env.NOTION_API_KEY);
      const knowledge = await resolveKnowledgePackage(
        { NOTION_API_KEY: notionApiKey, NOTION_DATABASE_ID: c.env.NOTION_DATABASE_ID, NOTION_PAGE_ID: c.env.NOTION_PAGE_ID, NOTION_EDITORIAL_CATALOG_DATABASE_ID: c.env.NOTION_EDITORIAL_CATALOG_DATABASE_ID },
        slugCandidates,
      );

      if (!knowledge.verified) {
        return c.json({
          status: "failed",
          code: "KNOWLEDGE_PACKAGE_NOT_VERIFIED",
          error: `Publisher ne trouve pas de Knowledge Package vérifié pour « ${knowledge.slug} ». Aucune rédaction n'est lancée.`,
          diagnostics: knowledge.diagnostics,
          resolution: editorialResolution(["KNOWLEDGE_PACKAGE_NOT_VERIFIED"]),
          creativeWorkAllowed: true, publishingEnabled: false,
        }, 422);
      }

      const artifact = await executePublisherText(c.env, {
        title,
        prompt,
        systemPrompt: [knowledge.prompt, input.systemPrompt ?? body.systemPrompt].filter(Boolean).join("\n\n"),
        maxTokens: Number(input.maxTokens ?? body.maxTokens ?? 5000),
        temperature: Number(input.temperature ?? body.temperature ?? 0.25),
      });
      return c.json({ status: "completed", provider: artifact.metadata.provider, tool: artifact.metadata.provider, action: "copy.generate", artifact, knowledgePackage: { slug: knowledge.slug, source: knowledge.source, verified: knowledge.verified } });
    }

    const capability = String(body.capability ?? body.type ?? tool).toLowerCase();
    if (["html", "html-local", "landing", "landing-page"].includes(capability) || tool === "html-local" || action.includes("landing")) {
      const artifact = generateLandingPage({ title: body.title, input: body.input });
      return c.json({ status: "completed", provider: "production-engine", tool: "html-local", action: "HTML_LOCAL_LANDING_PAGE", artifact });
    }

    if (["canva", "visual", "social-visual"].includes(capability) || tool === "canva") {
      if (!(await isComposioConfigured(c.env))) return c.json({ status: "waiting-authorization", code: "COMPOSIO_NOT_CONFIGURED", error: "Composio n'est pas configuré dans Publisher." }, 409);
      const accounts = await listComposioConnectedAccounts(c.env);
      if (!accountFor(accounts, "canva")) return c.json({ status: "waiting-authorization", code: "CANVA_NOT_CONNECTED", error: "Canva nécessite une connexion ou une autorisation." }, 409);
      const title = (body.input?.title as string) || (body.title as string) || "Production Publisher";
      const result = await executeCanvaDesign(c.env, title);
      if (!result) return c.json({ status: "failed", code: "CANVA_EXECUTION_FAILED", error: "Aucune action Canva n'a produit de visuel exploitable." }, 502);
      return c.json({ status: "completed", provider: "composio", tool: "canva", action: result.toolSlug, artifact: result.artifact });
    }

    return c.json({ status: "failed", code: "PRODUCER_NOT_IMPLEMENTED", error: `Le producteur ${tool || "inconnu"}/${action || "action inconnue"} n'a pas encore d'exécuteur validé sur ce Worker (ElevenLabs pas encore porté).` }, 400);
  } catch (error) {
    return c.json({ status: "failed", code: "PRODUCTION_PROVIDER_ERROR", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#039;" } as Record<string, string>)[char] ?? char);
}
function textInput(input: Record<string, unknown> | undefined, keys: string[], fallback = ""): string {
  for (const key of keys) {
    const value = input?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return fallback;
}
function listInput(input: Record<string, unknown> | undefined, keys: string[], fallback: string[]): string[] {
  for (const key of keys) {
    const value = input?.[key];
    if (Array.isArray(value)) {
      const items = value.filter((item): item is string => typeof item === "string" && Boolean(item.trim())).map((item) => item.trim());
      if (items.length) return items.slice(0, 6);
    }
  }
  return fallback;
}
function safeUrl(value: string): string {
  if (!value) return "#contact";
  if (/^(https?:|mailto:|tel:|#)/i.test(value)) return value;
  return "#contact";
}

function generateLandingPage(request: { title?: string; input?: Record<string, unknown> }) {
  const input = request.input ?? {};
  const headline = textInput(input, ["headline", "title", "projectName"], request.title?.trim() || "Une proposition à découvrir");
  const eyebrow = textInput(input, ["eyebrow", "category", "universe"], "Une création indépendante");
  const objective = textInput(input, ["objective", "promise", "description"], "Découvrez une proposition singulière, pensée pour offrir une expérience claire et mémorable.");
  const audience = textInput(input, ["audience", "targetAudience"], "Pour les curieux, les lecteurs et les partenaires à la recherche d'une expérience originale.");
  const offer = textInput(input, ["offer", "product", "service"], "Une création prête à être découverte, partagée ou proposée à votre public.");
  const price = textInput(input, ["price", "offerPrice"], "");
  const callToAction = textInput(input, ["callToAction", "cta", "buttonLabel"], price ? `Découvrir — ${price}` : "Découvrir le projet");
  const secondaryCta = textInput(input, ["secondaryCallToAction", "secondaryCta"], "En savoir plus");
  const actionUrl = safeUrl(textInput(input, ["url", "actionUrl", "purchaseUrl", "projectUrl"], "#contact"));
  const contactUrl = safeUrl(textInput(input, ["contactUrl", "email", "contact"], "#contact"));
  const benefits = listInput(input, ["benefits", "features", "highlights"], [
    "Une proposition compréhensible en quelques secondes",
    "Un univers identifiable et une promesse concrète",
    "Une prochaine action simple, sans parcours labyrinthique",
  ]);
  const steps = listInput(input, ["steps", "nextSteps"], [
    "Découvrez la proposition et vérifiez qu'elle vous correspond.",
    "Consultez les détails utiles avant de vous décider.",
    "Passez à l'action ou prenez contact simplement.",
  ]);
  const proof = textInput(input, ["proof", "credibility", "authorNote"], "Projet indépendant présenté sans chiffres, témoignages ni promesses inventées.");
  const footer = textInput(input, ["footer", "brand"], "Produit avec Blacklace Publisher");

  const benefitCards = benefits.map((benefit, index) => `
          <article class="card">
            <span class="number">0${index + 1}</span>
            <p>${escapeHtml(benefit)}</p>
          </article>`).join("");
  const stepCards = steps.map((step, index) => `
          <li><span>${index + 1}</span><p>${escapeHtml(step)}</p></li>`).join("");

  const content = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(objective.slice(0, 155))}">
  <title>${escapeHtml(headline)}</title>
  <style>
    :root{color-scheme:dark;--bg:#0d0d12;--panel:#171720;--line:#30303c;--text:#f7f4ee;--muted:#b8b3bd;--accent:#ff6542;--accent2:#9e70ff;--max:1120px}
    *{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:radial-gradient(circle at 80% 0,#291b3e 0,transparent 33%),radial-gradient(circle at 0 30%,#302018 0,transparent 28%),var(--bg);color:var(--text);font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;line-height:1.6}
    a{color:inherit}.wrap{width:min(calc(100% - 32px),var(--max));margin:auto}.topbar{display:flex;justify-content:space-between;align-items:center;padding:22px 0;font-size:.78rem;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}.dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--accent);margin-right:9px;box-shadow:0 0 18px var(--accent)}
    .hero{min-height:76vh;display:grid;align-items:center;padding:72px 0 96px}.hero-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(280px,.65fr);gap:48px;align-items:end}.eyebrow{color:var(--accent);font-weight:800;text-transform:uppercase;letter-spacing:.18em;font-size:.78rem}.hero h1{font-family:Georgia,"Times New Roman",serif;font-size:clamp(3rem,8vw,7.4rem);line-height:.92;letter-spacing:-.055em;margin:18px 0 28px;max-width:920px}.lead{font-size:clamp(1.1rem,2vw,1.45rem);color:var(--muted);max-width:720px}.actions{display:flex;gap:14px;flex-wrap:wrap;margin-top:34px}.button{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 24px;border-radius:999px;text-decoration:none;font-weight:800;border:1px solid var(--accent);background:var(--accent);color:#160b08}.button.secondary{background:transparent;color:var(--text);border-color:var(--line)}.offer{padding:26px;border:1px solid var(--line);border-radius:24px;background:linear-gradient(145deg,rgba(255,255,255,.07),rgba(255,255,255,.02));box-shadow:0 30px 80px rgba(0,0,0,.28)}.offer small{color:var(--muted);text-transform:uppercase;letter-spacing:.16em}.offer strong{display:block;font-family:Georgia,serif;font-size:1.8rem;line-height:1.15;margin:14px 0}.price{color:var(--accent);font-size:1.1rem;font-weight:800}
    section{padding:84px 0;border-top:1px solid var(--line)}.section-head{display:grid;grid-template-columns:.65fr 1.35fr;gap:32px;margin-bottom:38px}.section-head h2{font-family:Georgia,serif;font-size:clamp(2.2rem,5vw,4.2rem);line-height:1;margin:0}.section-head p{color:var(--muted);font-size:1.1rem;margin:0}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}.card{min-height:190px;padding:24px;border-radius:22px;border:1px solid var(--line);background:var(--panel)}.number{color:var(--accent2);font-family:monospace;font-size:.82rem}.card p{font-size:1.1rem;margin:38px 0 0}.steps{list-style:none;padding:0;margin:0;display:grid;gap:14px}.steps li{display:grid;grid-template-columns:52px 1fr;gap:20px;align-items:center;padding:18px 20px;border:1px solid var(--line);border-radius:18px;background:rgba(255,255,255,.025)}.steps span{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:var(--accent2);color:#120d19;font-weight:900}.steps p{margin:0}.proof{margin-top:28px;color:var(--muted);font-size:.9rem}.final{padding:96px 0;text-align:center}.final h2{font-family:Georgia,serif;font-size:clamp(2.4rem,6vw,5rem);line-height:1;margin:0 auto 22px;max-width:850px}.final p{color:var(--muted);max-width:680px;margin:0 auto 28px}footer{padding:32px 0 44px;border-top:1px solid var(--line);color:var(--muted);font-size:.85rem}
    @media(max-width:780px){.hero{padding:46px 0 72px}.hero-grid,.section-head{grid-template-columns:1fr}.hero-grid{gap:34px}.cards{grid-template-columns:1fr}.topbar{align-items:flex-start;gap:12px}.button{width:100%}.offer{padding:22px}.hero h1{font-size:clamp(3rem,16vw,5.4rem)}}
  </style>
</head>
<body>
  <header class="wrap topbar"><span><i class="dot"></i>${escapeHtml(eyebrow)}</span><span>${escapeHtml(headline)}</span></header>
  <main>
    <section class="hero">
      <div class="wrap hero-grid">
        <div>
          <p class="eyebrow">${escapeHtml(eyebrow)}</p>
          <h1>${escapeHtml(headline)}</h1>
          <p class="lead">${escapeHtml(objective)}</p>
          <div class="actions">
            <a class="button" href="${escapeHtml(actionUrl)}">${escapeHtml(callToAction)}</a>
            <a class="button secondary" href="#details">${escapeHtml(secondaryCta)}</a>
          </div>
        </div>
        <aside class="offer">
          <small>La proposition</small>
          <strong>${escapeHtml(offer)}</strong>
          <p>${escapeHtml(audience)}</p>
          ${price ? `<p class="price">${escapeHtml(price)}</p>` : ""}
        </aside>
      </div>
    </section>
    <section id="details">
      <div class="wrap">
        <div class="section-head"><h2>Pourquoi regarder de plus près ?</h2><p>${escapeHtml(audience)}</p></div>
        <div class="cards">${benefitCards}
        </div>
      </div>
    </section>
    <section>
      <div class="wrap">
        <div class="section-head"><h2>La suite, sans brouillard.</h2><p>Un parcours court et compréhensible pour passer de la découverte à une décision utile.</p></div>
        <ol class="steps">${stepCards}
        </ol>
        <p class="proof">${escapeHtml(proof)}</p>
      </div>
    </section>
    <section class="final" id="contact">
      <div class="wrap">
        <h2>${escapeHtml(callToAction)}</h2>
        <p>${escapeHtml(objective)}</p>
        <a class="button" href="${escapeHtml(contactUrl === "#contact" ? actionUrl : contactUrl)}">${escapeHtml(callToAction)}</a>
      </div>
    </section>
  </main>
  <footer><div class="wrap">${escapeHtml(footer)} · ${new Date().getFullYear()}</div></footer>
</body>
</html>`;

  return {
    id: `artifact-${Date.now()}`,
    type: "landing-page.html",
    title: headline,
    content,
    url: null,
    downloadUrl: null,
    mimeType: "text/html; charset=utf-8",
    createdAt: new Date().toISOString(),
    metadata: { producer: "HTML local enrichi", template: "publisher-rich-landing-v2", responsive: true, selfContained: true, sections: ["hero", "offer", "benefits", "steps", "cta"] },
  };
}

// ============================================================================
// Neon-backed tentacles — Gérard working "sans relâche" on his harvests,
// server-side, without needing a browser tab open. One Neon Postgres table
// per tentacle (mirrors a Seed), fed by the client via /api/tentacles/sync,
// worked on by either a Cron Trigger (scheduled()) or a manual nudge
// (/api/tentacles/run-cycle) — same runOneTentacle() either way, so there is
// exactly one place this logic lives, whether it fires on a timer or on
// request. This is internal work (draft text + private Canva designs in the
// user's own account) — never publishing or contacting anyone — so it stays
// autonomous under the authorization policy restored in poulpe-fiction.
// ============================================================================

function buildImprovePrompt(tentacle: TentacleRow, previous: { content: string | null } | null, groundingText: string, learning: string): string {
  const parts = [
    `Graine : ${tentacle.title}`,
    `Objectif : ${tentacle.objective || "non précisé"}`,
    `Première récolte visée : ${tentacle.first_harvest || "non précisée"}`,
    `Faits vérifiés disponibles :\n${groundingText}`,
    previous?.content ? `Récolte précédente (à approfondir sans la répéter) :\n${previous.content.slice(0, 900)}` : "Aucune récolte précédente — c'est le premier passage.",
    learning,
    "Formule une hypothèse testable pour cette itération. Change une seule variable par rapport à la récolte précédente quand elle existe et indique le résultat observable qui permettrait de juger l'essai.",
    "Produis un livrable court, concret et directement exploitable pour cette étape (angle, accroche ou premier élément de contenu).",
    "N'invente aucun fait vérifiable : pas de chiffre, pas de témoignage, pas de preuve sociale, pas de nom de personne réelle.",
    "Invente librement des concepts, protocoles, mécaniques, angles et cadres fictifs nouveaux. Identifie-les comme propositions ou expériences, jamais comme faits déjà établis.",
    previous?.content ? "Aller plus loin peut aussi signifier proposer un thème, un objet ou une mécanique nouvelle, puis définir comment l'évaluer." : "",
  ];
  return parts.filter(Boolean).join("\n\n");
}

function buildPlayPrompt(tentacle: TentacleRow, previous: { content: string | null } | null, triedNewTool: boolean, groundingText: string): string {
  const parts = [
    `Graine : ${tentacle.title}`,
    `Objectif habituel : ${tentacle.objective || "non précisé"}`,
    `Faits vérifiés sur ce sujet (le jeu reste permis, mais toujours à propos de ce sujet-là, jamais d'un autre) :\n${groundingText}`,
    previous?.content ? `Ce qui existe déjà (pour ne pas répéter, mais librement s'en écarter) :\n${previous.content.slice(0, 600)}` : "",
    triedNewTool
      ? "Gérard vient d'essayer une nouvelle association d'outils sur cette graine (un nouvel outil Canva jamais utilisé ici) — imagine en une phrase ou deux ce que ça pourrait donner de surprenant, sans certitude, comme une hypothèse ludique."
      : "Gérard prend une pause exploratoire sur cette graine : propose un angle inattendu, un peu décalé, qu'il n'oserait pas proposer en mode sérieux.",
    "Reste honnête : n'invente aucun fait vérifiable, aucun chiffre, aucun témoignage. C'est un brouillon d'exploration, pas une récolte finale.",
    "Le jeu créatif peut aussi explorer de nouveaux objets, publics ou mécaniques comme hypothèses, sans les confondre avec le produit existant ni inventer de preuves.",
  ];
  return parts.filter(Boolean).join("\n\n");
}

async function runImproveCycle(env: Env, sql: Awaited<ReturnType<typeof getSql>>, tentacle: TentacleRow): Promise<{ seedId: string; mode: TentacleMode; status: string; diagnostics?: Record<string, unknown> }> {
  const previous = await latestIteration(sql, tentacle.seed_id);
  let textStatus = "not-attempted";
  let textError: string | null = null;
  let canvaStatus = "not-attempted";
  let canvaError: string | null = null;
  const notionApiKey = await resolveSecret(env.NOTION_API_KEY);
  const knowledge = await resolveKnowledgePackage(
    { NOTION_API_KEY: notionApiKey, NOTION_DATABASE_ID: env.NOTION_DATABASE_ID, NOTION_PAGE_ID: env.NOTION_PAGE_ID, NOTION_EDITORIAL_CATALOG_DATABASE_ID: env.NOTION_EDITORIAL_CATALOG_DATABASE_ID },
    [tentacle.knowledge_slug, tentacle.parcel_id, tentacle.seed_id],
  );
  let content: string | null = null;
  // Comme pour /api/production/execute : sans Knowledge Package vérifié,
  // pas d'appel Mistral. C'est ce cycle-ci, tournant seul toutes les 15
  // minutes sans supervision, qui a produit la majorité des inventions
  // complètes (concepts, publics cibles fictifs) sur des Seeds sans source
  // Notion fiable — corrigé ici à la racine plutôt que côté client seul.
  if (knowledge.verified) {
    try {
      const history = await readTentacleLearning(sql, tentacle.seed_id).catch(() => []);
      const stats = history.find((row) => row.mode === "improve");
      const learning = stats && stats.recent_attempts >= 3 && stats.baseline_attempts >= 3
        ? `Historique opérationnel (deux fenêtres de sept jours) : ${stats.recent_deliveries}/${stats.recent_attempts} livrables présents récemment contre ${stats.baseline_deliveries}/${stats.baseline_attempts} auparavant. La présence d'un livrable ne renseigne ni sur sa qualité ni sur son audience.`
        : "Historique insuffisant pour départager les approches. Garde l'hypothèse ouverte.";
      const artifact = await executePublisherText(env, { title: tentacle.title, prompt: buildImprovePrompt(tentacle, previous, knowledge.prompt, learning) });
      content = artifact.content;
      textStatus = "success";
    } catch (error) {
      textStatus = "error";
      textError = error instanceof Error ? error.message : String(error);
    }
  } else {
    textStatus = "needs-knowledge-enrichment";
  }

  let visualUrl: string | null = null;
  let toolCombination: string | null = null;
  try {
    const canva = knowledge.verified ? await executeCanvaDesign(env, tentacle.title) : null;
    if (canva) {
      visualUrl = canva.artifact.url;
      toolCombination = `canva:${canva.toolSlug}`;
      canvaStatus = "success";
    } else {
      canvaStatus = knowledge.verified ? "no-artifact" : "skipped-unverified";
    }
  } catch (error) {
    canvaStatus = "error";
    canvaError = error instanceof Error ? error.message : String(error);
  }

  await recordIteration(sql, { seedId: tentacle.seed_id, mode: "improve", content, visualUrl, toolCombination });
  return {
    seedId: tentacle.seed_id,
    mode: "improve",
    status: content || visualUrl ? "completed" : "skipped-no-provider",
    diagnostics: {
      knowledge: { verified: knowledge.verified, slug: knowledge.slug, source: knowledge.source },
      text: { provider: env.TEXT_PROVIDER === "gemini" ? "google-gemini" : env.TEXT_PROVIDER === "cloudflare" ? "cloudflare-workers-ai" : "mistral", status: textStatus, error: textError },
      canva: { status: canvaStatus, error: canvaError, toolCombination },
      visualUrl,
    },
  };
}

async function runPlayCycle(env: Env, sql: Awaited<ReturnType<typeof getSql>>, tentacle: TentacleRow): Promise<{ seedId: string; mode: TentacleMode; status: string }> {
  const previous = await latestIteration(sql, tentacle.seed_id);
  const notionApiKey = await resolveSecret(env.NOTION_API_KEY);
  const knowledge = await resolveKnowledgePackage(
    { NOTION_API_KEY: notionApiKey, NOTION_DATABASE_ID: env.NOTION_DATABASE_ID, NOTION_PAGE_ID: env.NOTION_PAGE_ID, NOTION_EDITORIAL_CATALOG_DATABASE_ID: env.NOTION_EDITORIAL_CATALOG_DATABASE_ID },
    [tentacle.knowledge_slug, tentacle.parcel_id, tentacle.seed_id],
  );
  const triedCanvaSlugs = (tentacle.tools_tried || []).filter((entry) => entry.startsWith("canva:")).map((entry) => entry.slice("canva:".length));
  let visualUrl: string | null = null;
  let toolCombination: string | null = null;
  const canva = knowledge.verified
    ? await executeCanvaDesign(env, `${tentacle.title} · expérimentation`, { excludeSlugs: triedCanvaSlugs, requireNovel: true }).catch(() => null)
    : null;
  if (canva) { visualUrl = canva.artifact.url; toolCombination = `canva:${canva.toolSlug}`; }

  let content: string | null = null;
  if (knowledge.verified) {
    try {
      const artifact = await executePublisherText(env, { title: tentacle.title, prompt: buildPlayPrompt(tentacle, previous, Boolean(toolCombination), knowledge.prompt), temperature: 0.9 });
      content = artifact.content;
      if (!toolCombination) toolCombination = `${artifact.metadata.provider}:playful-riff`;
    } catch (_) { /* fine — this cycle just yields whatever it managed */ }
  }

  await recordIteration(sql, { seedId: tentacle.seed_id, mode: "play", content, visualUrl, toolCombination });
  return { seedId: tentacle.seed_id, mode: "play", status: content || visualUrl ? "completed" : "skipped-no-provider" };
}

// Roughly one cycle in four is play/dream/experiment rather than a serious
// improvement pass — Gérard stays "rêveur, joueur et inventif" instead of
// only ever grinding on the same objective.
function decideMode(): TentacleMode {
  return Math.random() < 0.25 ? "play" : "improve";
}

// One tentacle per invocation by default — Cloudflare caps subrequests per
// invocation, and a single "improve" pass (Mistral + Canva discovery/
// execute + several Neon queries) already uses a meaningful slice of that
// budget; a full sweep across tentacles happens over successive Cron ticks
// (every 15min) instead of all at once, and each tentacle's own cooldown
// (20min-6h) means most ticks only have one or two candidates due anyway.
async function runTentacleCycle(env: Env, options: { limit?: number } = {}): Promise<{ processed: number; results: Array<{ seedId: string; mode: TentacleMode; status: string }> }> {
  if (!(await isDatabaseConfigured(env))) return { processed: 0, results: [] };
  const sql = await getSql(env);
  await ensureSchema(sql);
  const due = await listDueTentacles(sql, options.limit ?? 1);
  const results: Array<{ seedId: string; mode: TentacleMode; status: string }> = [];
  for (const tentacle of due) {
    try {
      const mode = decideMode();
      const result = mode === "play" ? await runPlayCycle(env, sql, tentacle) : await runImproveCycle(env, sql, tentacle);
      results.push(result);
    } catch (error) {
      results.push({ seedId: tentacle.seed_id, mode: "improve", status: `error: ${error instanceof Error ? error.message : String(error)}` });
    }
  }
  return { processed: results.length, results };
}

// One-time cleanup: null out the visual_url on every stored iteration that
// still carries a pre-fix fake Canva link (canva.com/design/log_.../edit —
// Composio's own execution-trace id, not a real design, see 859d2ac2). Only
// touches visual_url; the generated text content is untouched. Safe to
// call more than once (matches nothing the second time).
app.post("/api/tentacles/purge-broken-visuals", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, purged: 0 });
  try {
    const sql = await getSql(c.env);
    await ensureSchema(sql);
    const rows = await sql`
      UPDATE tentacle_iterations
      SET visual_url = NULL
      WHERE visual_url LIKE '%/design/log\_%' ESCAPE '\'
      RETURNING id
    `;
    return c.json({ configured: true, purged: rows.length });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.post("/api/tentacles/sync", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ status: "waiting-authorization", code: "DATABASE_NOT_CONFIGURED", error: "DATABASE_URL n'est pas configuré dans Publisher." }, 409);
  const body = (await c.req.json().catch(() => ({}))) as { seeds?: unknown };
  const seeds = Array.isArray(body.seeds) ? body.seeds : [];
  const inputs: TentacleSeedInput[] = seeds.map((raw) => {
    const item = (raw ?? {}) as Record<string, unknown>;
    return {
      seedId: String(item.seedId ?? item.id ?? ""),
      parcelId: String(item.parcelId ?? ""),
      title: String(item.title ?? ""),
      objective: item.objective ? String(item.objective) : undefined,
      firstHarvest: item.firstHarvest ? String(item.firstHarvest) : undefined,
      knowledgeSlug: item.knowledgeSlug ? String(item.knowledgeSlug) : undefined,
    };
  });
  try {
    const sql = await getSql(c.env);
    await ensureSchema(sql);
    const count = await upsertTentacles(sql, inputs);
    return c.json({ status: "ok", synced: count });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/tentacles/state", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, tentacles: [] });
  try {
    const sql = await getSql(c.env);
    await ensureSchema(sql);
    const rows = await sql`SELECT seed_id, parcel_id, title, mode, iteration_count, last_run_at, cooldown_until, tools_tried FROM tentacles ORDER BY updated_at DESC LIMIT 100`;
    return c.json({ configured: true, tentacles: rows });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

// Full iteration content (text + visual URL), not just tentacle summaries —
// this is what poulpe-fiction's client reads to actually mirror the Neon
// loop's output into the Garden (see neon-harvest-sync.js). Without this,
// runTentacleCycle() keeps producing real work server-side that no one
// ever sees, which is exactly what it was doing until this route existed.
/**
 * Sonde Canva, en lecture seule.
 *
 * Le cycle appelle executeCanvaDesign derrière un `.catch(() => null)` : depuis
 * des dizaines d'itérations, Canva échoue et l'erreur est jetée, si bien que
 * visual_url reste null sans que personne sache pourquoi. Cette route refait
 * exactement la même tentative et **renvoie l'erreur telle quelle**.
 *
 * Volontairement en GET, et sans écriture : aucune itération n'est enregistrée,
 * aucun cooldown touché. Elle doit être ouvrable depuis un simple navigateur —
 * y compris un téléphone, où lancer un POST n'est pas praticable.
 */
app.get("/api/tentacles/diagnose-canva", async (c) => {
  const title = c.req.query("title") || "Diagnostic Canva";

  if (!(await isComposioConfigured(c.env))) {
    return c.json({ configured: false, canvaError: "COMPOSIO_API_KEY n'est pas configuré." });
  }

  const accounts = await listComposioConnectedAccounts(c.env).catch(() => []);
  const account = accountFor(accounts, "canva");
  const tools = await listComposioTools(c.env, "canva").catch(() => []);
  const candidates = selectCanvaCreateTools(tools);

  const base = {
    configured: true,
    composioUserId: composioUserId(c.env),
    canvaAccount: account ? { id: account.id, status: account.status } : null,
    discoveredToolCount: tools.length,
    // L'ordre compte : c'est celui dans lequel le cycle les essaie.
    creationCandidates: candidates.slice(0, 5).map((tool) => tool.slug),
    candidateDiagnostics: candidates.slice(0, 5).map((tool) => ({
      slug: tool.slug,
      inputSchema: tool.inputSchema,
      required: schemaRequired(tool),
      propertyNames: Object.keys(schemaProperties(tool)),
      constructedArguments: canvaArguments(tool, title),
    })),
  };

  if (!account) {
    return c.json({ ...base, canvaStatus: "no-account", canvaError: "Aucun compte Canva actif pour cet identifiant utilisateur." });
  }

  try {
    const attemptFailures: Array<{ toolSlug: string; error: string }> = [];
    const result = await executeCanvaDesign(c.env, title, { onAttemptFailure: (failure) => attemptFailures.push(failure) });
    return result
      ? c.json({ ...base, canvaStatus: "success", toolSlug: result.toolSlug, artifactUrl: result.artifact.url, attemptFailures })
      : candidates.length
        ? c.json({ ...base, canvaStatus: "generation-failed", canvaError: "Les outils de création ont été trouvés mais aucune tentative n’a produit d’artefact Canva.", attemptFailures })
        : c.json({ ...base, canvaStatus: "no-candidate", canvaError: "Aucun outil de création exploitable parmi les outils découverts.", attemptFailures });
  } catch (error) {
    // Le message brut de Composio : précisément ce que le cycle avalait.
    return c.json({ ...base, canvaStatus: "error", canvaError: error instanceof Error ? error.message : String(error) });
  }
});

type HarvestEditorialClass = "creative-promotable" | "internal" | "research" | "commercial";

function extractSocialCopy(content: string | null): { text: string; strategy: string } {
  const source = String(content ?? "").trim();
  if (!source) return { text: "", strategy: "empty" };

  const numbered = [...source.matchAll(/^\s*1\.\s+(.+)$/gim)];
  if (numbered[0]?.[1]?.trim()) return { text: numbered[0][1].trim(), strategy: "first-explicit-angle" };

  const central = source.match(/\*{0,2}Accroche centrale\*{0,2}\s*:\s*\n?\s*\*?["“]?([^\n*"”]+)["”]?\*?/i);
  if (central?.[1]?.trim()) return { text: central[1].trim(), strategy: "central-hook" };

  const firstContent = source.match(/(?:Premier contenu exploitable|Format TikTok\/Reels[^\n]*)\s*:?\s*\n+([\s\S]{1,500}?)(?=\n\n|\n#{1,4}\s|$)/i);
  if (firstContent?.[1]?.trim()) {
    const cleaned = firstContent[1].replace(/^\s*[*>"“”]+|[*>"“”]+\s*$/g, "").trim();
    if (cleaned) return { text: cleaned, strategy: "explicit-social-content" };
  }

  return { text: source, strategy: "source-fallback" };
}

function classifyHarvestForSocial(row: {
  title: string; content: string | null; seed_id: string | null; parcel_id: string;
  url: string | null; download_url: string | null; type: string | null;
}) {
  const text = [row.title, row.content, row.seed_id, row.parcel_id].filter(Boolean).join("\n").toLowerCase();
  const reasons: string[] = [];
  let editorialClass: HarvestEditorialClass = "creative-promotable";

  const commercial = /(prospect|prospection|préqualification|qualification commerciale|lead|crm|décisionnaire|score sur 100|message de premier contact)/i.test(text);
  const internal = /(journal de bord autonome|traçabilité|protocole|diagnostic|outil\/source|validation technique|workflow|publisher|observatoire)/i.test(text);
  const research = /(hypothèse|recherche|brainstorm|à vérifier|test a\/b|prochaine étape suggérée|visuel suggéré|maquette)/i.test(text);
  const knowledgeMissing = /(knowledge pack vérifié|manque encore d.un knowledge pack|rassembler les faits vérifiés)/i.test(text);
  const hasReadyAngles = /(trois angles immédiatement exploitables|premier contenu exploitable|accroche centrale|accroche primaire|format tiktok|format story instagram|bookstagram|booktok)/i.test(text);

  if (commercial) {
    editorialClass = "commercial";
    reasons.push("matière commerciale/prospection, pas un contenu social de marque prêt à diffuser");
  } else if (internal) {
    editorialClass = "internal";
    reasons.push("document de travail ou de traçabilité interne");
  } else if (research) {
    editorialClass = "research";
    reasons.push("hypothèse, recherche ou brief nécessitant encore une transformation éditoriale");
  }

  const mediaUrl = row.download_url || row.url;
  const canvaEditLink = Boolean(mediaUrl && /canva\.com\/design\/.+\/edit(?:$|[?#])/i.test(mediaUrl));
  const hasDirectMedia = Boolean(mediaUrl && !canvaEditLink && /\.(?:png|jpe?g|webp|gif|mp4|mov|webm)(?:$|[?#])/i.test(mediaUrl));
  const hasContent = Boolean(row.content?.trim());

  if (!hasContent) reasons.push("aucun contenu textuel exploitable");
  if (canvaEditLink) reasons.push("le média est un lien d'édition Canva, pas un fichier publiable");
  if (!mediaUrl) reasons.push("aucun média associé");

  let score = editorialClass === "creative-promotable" ? 60 : editorialClass === "research" ? 25 : 10;
  if (hasContent) score += 10;
  if (hasDirectMedia) score += 25;
  if (canvaEditLink) score -= 15;
  score = Math.max(0, Math.min(100, score));

  if (knowledgeMissing) {
    score -= 35;
    reasons.push("Knowledge Pack non vérifié : récolte de cadrage, pas publication prête");
  }
  if (hasReadyAngles) score += 15;
  score = Math.max(0, Math.min(100, score));

  const eligible = editorialClass === "creative-promotable" && hasContent && !knowledgeMissing && hasReadyAngles;
  if (eligible && reasons.length === 0) reasons.push("matière créative avec angle social explicite, exploitable sans nouvelle génération");

  return { editorialClass, eligible, score, reasons, signals: { knowledgeMissing, hasReadyAngles }, media: { url: mediaUrl, direct: hasDirectMedia, canvaEditLink } };
}

app.get("/api/garden/harvests/social-candidates", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, candidates: [] }, 503);
  try {
    const sql = await getSql(c.env);
    const limit = Math.min(Math.max(Number(c.req.query("limit")) || 100, 1), 200);
    const rows = await listGardenHarvests(sql, { limit, reusableOnly: true });
    const evaluated = rows.map((row) => ({ row, evaluation: classifyHarvestForSocial(row) }));
    const candidates = evaluated
      .filter(({ evaluation }) => evaluation.eligible)
      .sort((a, b) => b.evaluation.score - a.evaluation.score)
      .map(({ row, evaluation }) => ({
        harvestId: row.id,
        seedId: row.seed_id,
        parcelId: row.parcel_id,
        title: row.title,
        content: row.content,
        mediaUrl: row.download_url || row.url,
        type: row.type,
        status: row.status,
        createdAt: row.created_at,
        editorial: evaluation,
      }));
    const rejected = evaluated
      .filter(({ evaluation }) => !evaluation.eligible)
      .map(({ row, evaluation }) => ({
        harvestId: row.id,
        seedId: row.seed_id,
        title: row.title,
        editorial: evaluation,
      }));
    return c.json({
      configured: true,
      contract: "garden-social-candidates-v1",
      policy: "reuse-first-deterministic-no-ai",
      scanned: rows.length,
      candidateCount: candidates.length,
      rejectedCount: rejected.length,
      candidates,
      rejected,
    });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/garden/harvests", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, harvests: [] }, 503);
  try {
    const sql = await getSql(c.env);
    const limit = Math.min(Math.max(Number(c.req.query("limit")) || 50, 1), 200);
    const seedId = c.req.query("seedId")?.trim() || undefined;
    const includeAll = c.req.query("all") === "true";
    const rows = await listGardenHarvests(sql, { limit, seedId, reusableOnly: !includeAll });
    return c.json({
      configured: true,
      contract: "garden-reusable-harvests-v1",
      selectionPolicy: includeAll ? "all" : "reusable-existing-first",
      count: rows.length,
      harvests: rows.map((row) => ({
        harvestId: row.id,
        seedId: row.seed_id,
        parcelId: row.parcel_id,
        operationId: row.operation_id,
        title: row.title,
        content: row.content,
        mediaUrl: row.download_url || row.url,
        sourceUrl: row.url,
        type: row.type,
        status: row.status,
        source: row.source,
        createdAt: row.created_at,
        syncedAt: row.synced_at,
      })),
    });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.post("/api/garden/harvests/sync", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, synced: 0 }, 503);
  try {
    const body = await c.req.json<{ harvests?: unknown[] }>().catch(() => ({ harvests: [] }));
    const raw = Array.isArray(body.harvests) ? body.harvests.slice(0, 1000) : [];
    const harvests = raw.flatMap((value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return [];
      const item = value as Record<string, unknown>;
      const id = String(item.id ?? "").trim();
      const parcelId = String(item.parcelId ?? "").trim();
      const title = String(item.title ?? "").trim();
      if (!id || !parcelId || !title) return [];
      return [{
        id, parcelId, title,
        seedId: item.seedId ? String(item.seedId) : null,
        operationId: item.operationId ? String(item.operationId) : null,
        content: item.content ? String(item.content) : null,
        url: item.url ? String(item.url) : null,
        downloadUrl: item.downloadUrl ? String(item.downloadUrl) : null,
        type: item.type ? String(item.type) : null,
        status: item.status ? String(item.status) : null,
        createdAt: item.createdAt ? String(item.createdAt) : null,
      }];
    });
    const sql = await getSql(c.env);
    const synced = await upsertGardenHarvests(sql, harvests);
    return c.json({ status: "ok", received: raw.length, synced });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/tentacles/iterations", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, iterations: [] });
  try {
    const sql = await getSql(c.env);
    await ensureSchema(sql);
    const limit = Math.min(Number(c.req.query("limit")) || 200, 500);
    const rows = await sql`
      SELECT i.id, i.seed_id, t.parcel_id, t.title, i.iteration_number, i.mode, i.content, i.visual_url, i.tool_combination, i.created_at
      FROM tentacle_iterations i
      JOIN tentacles t ON t.seed_id = i.seed_id
      ORDER BY i.created_at DESC
      LIMIT ${limit}
    `;
    return c.json({ configured: true, iterations: rows });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

// Manual nudge — runs the exact same cycle the Cron Trigger runs, so this
// can be verified on demand instead of waiting for the schedule to fire.
app.post("/api/tentacles/run-cycle", async (c) => {
  try {
    // Safety gate: autonomous/manual tentacle cycles must not silently spend
    // Mistral quota. AI generation is owned by Octopus; Publisher remains the
    // adapter/memory surface. Keep this endpoint read/write-safe until the
    // cultivate path is routed through an Octopus mission.
    const source = String((await c.req.json<{ source?: string }>().catch(() => ({ source: undefined }))).source || "").trim();
    if (source === "poulpe-fiction-gerard-cycle") {
      return c.json({
        status: "blocked",
        code: "DIRECT_AI_BYPASS_BLOCKED",
        reason: "Gerard cultivate must use Octopus for AI generation; direct Publisher tentacle inference is disabled.",
        processed: 0,
        results: [],
      }, 409);
    }
    const requestedLimit = Number(c.req.query("limit"));
    const result = await runTentacleCycle(c.env, { limit: Number.isFinite(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 3) : 1 });
    return c.json({ status: "ok", ...result });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

// ============================================================================
// Octopus adapter surface
//
// Octopus executes only its seven intrinsic capabilities itself; everything
// else needs a registered external adapter. Publisher used to provide that from
// the Render api-server, whose host is dead — so the deployed Octopus has had
// no live executor at all. These routes move that surface here, where the
// Worker is already deployed and already has a Cron Trigger.
// ============================================================================

function publisherPublicUrl(env: Env): string {
  return (env.PUBLISHER_PUBLIC_URL || "https://blacklace-publisher-worker.benoitlubert.workers.dev").trim();
}

function octopusEngineUrl(env: Env): string {
  return (env.OCTOPUS_ENGINE_URL || DEFAULT_OCTOPUS_URL).trim();
}

async function knowledgeEnvFor(env: Env) {
  return {
    DATABASE_URL: env.DATABASE_URL,
    NOTION_API_KEY: await resolveSecret(env.NOTION_API_KEY),
    NOTION_DATABASE_ID: env.NOTION_DATABASE_ID,
    NOTION_PAGE_ID: env.NOTION_PAGE_ID,
    NOTION_EDITORIAL_CATALOG_DATABASE_ID: env.NOTION_EDITORIAL_CATALOG_DATABASE_ID,
  };
}

/**
 * Met les diagnostics Notion à la forme attendue par la carte « Source de
 * connaissance » du dashboard (schéma KnowledgeSourcePreview de
 * lib/api-spec/openapi.yaml). Exportée pour être testée directement : c'est
 * la seule logique de la route, le reste n'est que du transport.
 */
export function knowledgeSourcePreview(diagnostics: NotionDiagnostics) {
  return {
    connected: diagnostics.connected,
    source: diagnostics.source,
    title: diagnostics.title,
    charCount: diagnostics.charCount,
    sectionCount: diagnostics.sectionCount,
    error: diagnostics.error,
    items: diagnostics.items.slice(0, 10).map((item) => ({
      id: item.id,
      title: item.title,
      universe: item.universe,
      excerpt: item.content.slice(0, 200),
      isMock: item.isMock,
    })),
  };
}

// La carte « Source de connaissance » du dashboard appelait cette route
// depuis l'api-server Render, mort depuis. Seul le Worker est déployé, il ne
// l'exposait pas : 404 permanent, carte en erreur. Portée telle quelle depuis
// artifacts/api-server/src/routes/connectors.ts.
//
// fetchBlacklaceKnowledgeWithDiagnostics ne lève jamais : sans clé Notion, ou
// si l'API Notion échoue, elle renvoie le mock avec la raison dans `error`.
// La route répond donc toujours 200 — la carte doit afficher « Mock » et sa
// cause, pas une erreur de chargement.
app.get("/api/connectors/knowledge-source/preview", async (c) => {
  const env = await knowledgeEnvFor(c.env);
  const preview = knowledgeSourcePreview(await knowledgeSourceDiagnostics(env));
  if(c.req.query('includeIdentity')==='true')
    return c.json({...preview,integration:await notionIntegrationIdentity(env)});
  return c.json(preview);
});

/** Health of *this adapter* — distinct from the octopus-witness view above. */
app.get("/api/diagnostics/database", async (c) => {
  return c.json(await databaseBindingDiagnostics(c.env));
});

type PublisherCapability = "content.plan" | "content.write" | "content.repurpose" | "social.publish" | "visual.generate" | "video.generate" | "analytics.read";

function capabilitiesFromToolText(value: string): PublisherCapability[] {
  const text = String(value || "").toLowerCase();
  const rules: Array<[PublisherCapability, RegExp]> = [
    ["content.plan", /content plan|planning|calendar/],
    ["content.write", /writing|draft|post generator|generate.*post|content creation|text generation/],
    ["content.repurpose", /repurpose|various formats|multiple formats/],
    ["social.publish", /publish|publishing|multi-platform|social network|social media manager/],
    // Generation must be an action of the tool itself. Merely mentioning
    // "image", "design" or "create documents" in a list/get description is
    // not evidence that the tool can generate a visual.
    ["visual.generate", /text.?to.?image|image generation|image generator|visual generation|generate(?:s|d|ing)?[^.]{0,50}(?:image|visual)|(?:create|creates|creating)[^.]{0,40}(?:image|visual)/],
    ["video.generate", /text.?to.?video|video generation|generate(?:s|d|ing)?[^.]{0,50}video|reel generator/],
    ["analytics.read", /analytics|performance|insights/],
  ];
  return rules.filter(([, pattern]) => pattern.test(text)).map(([capability]) => capability);
}

/** Match the actual mission, not just a generic capability label.
 * ElevenLabs conversation analytics cannot satisfy social post analytics.
 * Read-only discovery: this never authorizes tool execution.
 */
function toolMatchesMission(tool: ComposioTool, capability: PublisherCapability, mission: string): boolean {
  const requested = mission.toLowerCase().trim();
  if (!requested) return true;
  const description = toolText(tool).toLowerCase();
  const slug = tool.slug.toLowerCase();
  const toolkit = tool.toolkitSlug.toLowerCase();
  const socialMission = /social|facebook|instagram|metricool|post.?performance|engagement|reach|impression/.test(requested);
  if (capability === "analytics.read" && socialMission) {
    if (/elevenlabs|convai|conversation|voice|speech|audio|dashboard.settings/.test(toolkit + " " + slug)) return false;
    if (!/social|facebook|instagram|metricool|post|engagement|reach|impression|insight/.test(description + " " + toolkit)) return false;
    if (!/get|list|fetch|read|retrieve|analytics|insight|report/.test(slug)) return false;
  }
  if (capability === "social.publish" && socialMission) {
    if (!/publish|schedule|create.post|queue.post/.test(slug + " " + description)) return false;
    if (/delete|remove|list|read|fetch/.test(slug)) return false;
  }
  return true;
}

function executableToolPack(tool: ComposioTool, connected: boolean) {
  const capabilities = capabilitiesFromToolText(toolText(tool));
  return {
    contract: "publisher-tool-pack-v1",
    id: `composio:${tool.toolkitSlug}:${tool.slug}`,
    role: "tool-pack",
    provider: "composio",
    toolkit: tool.toolkitSlug,
    toolSlug: tool.slug,
    name: tool.name,
    description: tool.description,
    capabilities,
    discovered: true,
    connectionActive: connected,
    executionVerified: false,
    candidateForExecution: connected && capabilities.length > 0 && Boolean(tool.inputSchema),
    executable: false,
    connectionRequired: !connected,
    inputSchema: tool.inputSchema,
    provenance: { source: "live-composio-inventory", discoveredAt: new Date().toISOString() },
  };
}

// Live capability registry: Publisher turns connected tool inventories into
// reusable Tool Packs. Gérard/Poulpe Fiction can ask for a capability without
// hard-coding a vendor. This route only discovers/qualifies; it executes nothing.
// Capability-gap discovery: when Publisher has no connected executable pack,
// it formulates a vendor-neutral search mission for the Observatory instead of
// silently falling back to an unrelated tool.
// Autonomous gap resolver: executes the Observatory search mission and returns
// evidence-bearing candidates. It does not install, connect or execute a newly
// found vendor; promotion to an executable Tool Pack remains evidence-gated.
app.get("/api/observatory/capability-discover", async (c) => {
  const capability = String(c.req.query("capability") || "").trim() as PublisherCapability;
  const queries: Partial<Record<PublisherCapability, string>> = {
    "visual.generate": "AI image generation API text to image developer API Mistral image generation",
    "video.generate": "AI video generation API text to video developer tool",
    "social.publish": "social media publishing scheduling API tool",
    "analytics.read": "social media analytics API tool",
    "content.plan": "AI content planning API tool",
    "content.write": "AI text generation API tool",
    "content.repurpose": "AI content repurposing API tool",
  };
  const query = queries[capability];
  if (!query) return c.json({ status: "rejected", error: "Unknown capability." }, 400);
  try {
    const preview = await searchPublicWeb(query);
    const root = asRecord(preview);
    const data = asRecord(root.data);
    const citations = Array.isArray(data.citations) ? data.citations : [];
    const candidates = citations.slice(0, 8).map((citation: any, index: number) => ({
      rank: index + 1,
      title: stringValue(citation.title ?? citation.name),
      url: stringValue(citation.url ?? citation.link),
      description: stringValue(citation.snippet ?? citation.description ?? citation.text),
      evidence: {
        engine: "keenable-public",
        capability,
        verifiedExecutable: false,
        requiresEnrichment: true,
      },
    })).filter((candidate: any) => candidate.url || candidate.title);
    return c.json({
      status: candidates.length ? "candidates-found" : "no-candidates",
      contract: "publisher-capability-discovery-v1",
      capability,
      query,
      count: candidates.length,
      candidates,
      promotionPolicy: "enrich-and-verify-before-tool-pack",
      executable: false,
    });
  } catch (error) {
    return c.json({ status: "failed", contract: "publisher-capability-discovery-v1", capability, error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

// Evidence gate for a discovered candidate. Fetches the candidate's own
// documentation through the Observatory and only promotes capabilities that
// are explicitly supported by the fetched evidence.
app.get("/api/observatory/capability-verify", async (c) => {
  const capability = String(c.req.query("capability") || "").trim() as PublisherCapability;
  const url = String(c.req.query("url") || "").trim();
  if (!capability || !/^https?:\/\//i.test(url)) return c.json({ status: "rejected", error: "capability and public url are required." }, 400);
  try {
    const fetched = await fetchPublicPage(url);
    const evidenceText = JSON.stringify(fetched);
    const detected = capabilitiesFromToolText(evidenceText);
    const explicitCapability = detected.includes(capability);
    const apiEvidence = /api|endpoint|request|agent|tool|connector|sdk/i.test(evidenceText);
    const imageGenerationEvidence = capability !== "visual.generate" || /image_generation|image generation|generate(?:s|d|ing)?[^.]{0,80}image|text.?to.?image/i.test(evidenceText);
    const verified = explicitCapability && apiEvidence && imageGenerationEvidence;
    return c.json({
      status: verified ? "verified" : "insufficient-evidence",
      contract: "publisher-tool-verification-v1",
      capability,
      url,
      verifiedExecutableCapability: verified,
      evidence: { explicitCapability, apiEvidence, imageGenerationEvidence, source: url, engine: "keenable-public" },
      promotion: verified ? {
        contract: "publisher-tool-pack-v1",
        role: "verified-candidate",
        capabilities: [capability],
        source: url,
        executable: false,
        reason: "Capability verified from documentation; runtime integration still required.",
      } : null,
    });
  } catch (error) {
    return c.json({ status: "failed", contract: "publisher-tool-verification-v1", capability, url, error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/observatory/capability-gap", async (c) => {
  const capability = String(c.req.query("capability") || "").trim() as PublisherCapability;
  const mission = String(c.req.query("mission") || "").slice(0, 250);
  const allowed: PublisherCapability[] = ["content.plan","content.write","content.repurpose","social.publish","visual.generate","video.generate","analytics.read"];
  if (!allowed.includes(capability)) return c.json({ status: "rejected", error: "Unknown capability." }, 400);
  // Keep generic capability discovery unchanged; bounded social reads use
  // only the existing relevant connected toolkits, never provider execution.
  if (capability === "analytics.read" && /social|facebook|instagram|metricool|post.?performance|engagement|reach|impression/i.test(mission)) {
    const result = await discoverSocialAnalytics({
      accounts: signal => listComposioConnectedAccounts(c.env, signal),
      tools: (toolkit, signal) => listComposioTools(c.env, toolkit, undefined, 30, signal),
      active: account => isActiveComposioStatus(account.status),
      matches: tool => {
        const pack = executableToolPack(tool, true);
        return pack.candidateForExecution && pack.capabilities.includes(capability) && toolMatchesMission(tool, capability, mission) ? pack : null;
      },
    });
    const status = result.matches.length ? "candidates-found" : result.complete ? "gap" : "unavailable";
    return c.json({
      status, contract: "publisher-capability-gap-v1", capability,
      mission: mission || null, matches: result.matches, discoveryRequired: result.complete && !result.matches.length,
      discoveryComplete: result.complete, failures: result.failures,
      executionVerified: false, executable: false, measurementsVerified: false,
      scope: "primary-project-social-tool-inventory",
    });
  }
  try {
    const accounts = await listComposioConnectedAccounts(c.env);
    const toolkits = [...new Set(accounts.filter((account) => isActiveComposioStatus(account.status)).map((account) => account.toolkitSlug))];
    const matches: any[] = [];
    for (const toolkit of toolkits) {
      try {
        for (const tool of await listComposioTools(c.env, toolkit)) {
          const pack = executableToolPack(tool, Boolean(accountFor(accounts, toolkit)));
          if (pack.candidateForExecution && pack.capabilities.includes(capability) && toolMatchesMission(tool, capability, mission)) matches.push(pack);
        }
      } catch (_) {}
    }
    if (matches.length) return c.json({ status: "candidates-found", contract: "publisher-capability-gap-v1", capability, mission: mission || null, matches, discoveryRequired: false, executionVerified: false, executable: false });

    const queries: Record<PublisherCapability, string> = {
      "visual.generate": "AI image generation API text to image tool developer API Mistral image generation",
      "video.generate": "AI video generation API text to video developer tool",
      "social.publish": "social media publishing scheduling API tool",
      "analytics.read": "social media analytics API tool",
      "content.plan": "AI content planning API tool",
      "content.write": "AI text generation API tool",
      "content.repurpose": "AI content repurposing API tool",
    };
    return c.json({
      status: "gap",
      contract: "publisher-capability-gap-v1",
      capability,
      discoveryRequired: true,
      connectedMatches: 0,
      mission: {
        role: "tool-discovery",
        query: queries[capability],
        acceptance: ["documented capability match", "developer/API access", "executable integration path", "no inferred capability from marketing nouns"],
        nextEndpoint: "/api/observatory/discovery/preview",
      },
    });
  } catch (error) {
    return c.json({ status: "failed", contract: "publisher-capability-gap-v1", capability, error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/observatory/tool-packs", async (c) => {
  try {
    if (!(await isComposioConfigured(c.env))) return c.json({ status: "unavailable", contract: "publisher-tool-registry-v1", packs: [], error: "Composio not configured." }, 503);
    const requested = String(c.req.query("capability") || "").trim();
    const mission = String(c.req.query("mission") || "").slice(0, 250);
    const accounts = await listComposioConnectedAccounts(c.env);
    const toolkits = [...new Set(accounts.filter((account) => isActiveComposioStatus(account.status)).map((account) => account.toolkitSlug))];
    const packs: any[] = [];
    for (const toolkit of toolkits) {
      try {
        const tools = await listComposioTools(c.env, toolkit);
        for (const tool of tools) {
          const pack = executableToolPack(tool, Boolean(accountFor(accounts, toolkit)));
          if (!pack.capabilities.length) continue;
          if (requested && !pack.capabilities.includes(requested as PublisherCapability)) continue;
          if (requested && !toolMatchesMission(tool, requested as PublisherCapability, mission)) continue;
          packs.push(pack);
        }
      } catch (_) {
        // One broken toolkit must not hide the rest of the registry.
      }
    }
    return c.json({
      status: "ok",
      contract: "publisher-tool-registry-v1",
      requestedCapability: requested || null,
      count: packs.length,
      packs,
      selectionPolicy: "connected-capability-match-first",
      executable: false,
    });
  } catch (error) {
    return c.json({ status: "failed", contract: "publisher-tool-registry-v1", packs: [], error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/observatory/discovery/schema", (c) => c.json({
  status: "ok", executable: false, provider: "keenable-public", credentialRequired: false,
  tools: [
    { slug: "public.web.search", inputSchema: { type: "object", required: ["query"], properties: { query: { type: "string", maxLength: 1200 } } } },
    { slug: "public.web.fetch", inputSchema: { type: "object", required: ["url"], properties: { url: { type: "string", format: "uri" } } } },
  ],
}));

app.get("/api/observatory/discovery/account", (c) => c.json({
  status: "ok", configured: true, provider: "keenable-public", credentialRequired: false,
  searchAccountCount: 0, searchAccounts: [], executable: false,
}));

app.post("/api/observatory/discovery/preview", async (c) => {
  try {
    const body = await c.req.json<{ query?: string }>().catch(() => ({ query: undefined }));
    const query = String(body.query || "").trim();
    if (!query) return c.json({ status: "failed", executable: false, error: "query is required" }, 400);

    const preview = await searchPublicWeb(query);

    const previewRecord = asRecord(preview);
    const data = asRecord(previewRecord.data);
    const citations = Array.isArray(data.citations) ? data.citations : [];
    const answer = stringValue(data.answer);
    const citedDescriptions = new Map<number, string>();
    const citationPattern = /(?:^|\\s)([^[]*?)\\s*\\[(\\d+)](?=\\s|$)/g;
    for (const match of (answer ?? "").matchAll(citationPattern)) {
      const citationNumber = Number.parseInt(match[2], 10);
      const description = String(match[1] || "").trim();
      if (Number.isFinite(citationNumber) && description) citedDescriptions.set(citationNumber, description);
    }
    const candidates = citations
      .map((citation, index) => {
        const item = asRecord(citation);
        const url = stringValue(item.url ?? item.id);
        const title = stringValue(item.title);
        if (!url || !title) return null;
        const citedDescription = citedDescriptions.get(index + 1) ?? "";
        return {
          title,
          url,
          description: stringValue(item.description ?? item.snippet) || citedDescription,
          publishedDate: stringValue(item.publishedDate ?? item.published_date),
          image: stringValue(item.image),
          provenance: {
            engine: "keenable-public",
            query,
          },
        };
      })
      .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null)
      .slice(0, 5);

    return c.json({
      status: "ok",
      executable: false,
      persisted: false,
      engine: "keenable-public",
      limit: 5,
      query,
      candidates,
      preview,
    });
  } catch (error) {
    return c.json({
      status: "failed",
      executable: false,
      persisted: false,
      error: error instanceof Error ? error.message : String(error),
    }, 502);
  }
});

app.post("/api/observatory/discovery/enrich", async (c) => {
  try {
    const body = await c.req.json<{ url?: string }>().catch(() => ({ url: undefined }));
    const url = String(body.url || "").trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      return c.json({ status: "rejected", executable: false, persisted: false, code: "INVALID_URL", error: "A public http(s) url is required." }, 400);
    }

    const preview = await fetchPublicPage(url);

    return c.json({
      status: "ok",
      executable: false,
      persisted: false,
      engine: "keenable-public",
      url,
      preview,
    });
  } catch (error) {
    return c.json({
      status: "failed",
      executable: false,
      persisted: false,
      error: error instanceof Error ? error.message : String(error),
    }, 502);
  }
});

app.post("/api/observatory/discovery/accept", async (c) => {
  const body = await c.req.json<{
    candidate?: { title?: string; url?: string; description?: string; publishedDate?: string; image?: string };
    decision?: string;
    autonomous?: boolean;
  }>().catch(() => ({ candidate: undefined, decision: undefined, autonomous: undefined }));
  const candidate = body.candidate;
  const title = String(candidate?.title || "").trim();
  const url = String(candidate?.url || "").trim();
  if (!candidate || !title || !url) {
    return c.json({ status: "rejected", persisted: false, code: "INVALID_CANDIDATE", error: "candidate.title and candidate.url are required" }, 400);
  }
  const autonomous = body.autonomous === true;
  if (!autonomous && body.decision !== "watch") {
    return c.json({ status: "waiting-authorization", persisted: false, code: "WATCH_CONFIRMATION_REQUIRED", error: "Explicit decision=watch is required unless autonomous discovery ingestion is requested." }, 409);
  }
  if (!(await isDatabaseConfigured(c.env))) {
    return c.json({ status: "waiting-authorization", persisted: false, code: "DATABASE_NOT_CONFIGURED", error: "DATABASE_URL n'est pas configuré dans Publisher." }, 409);
  }

  try {
    const sql = await getSql(c.env);
    await ensureObservatorySchema(sql);
    const description = String(candidate.description || "").trim();
    const searchable = `${title} ${description}`.toLowerCase();
    const capabilityRules: Array<[string, RegExp]> = [
      ["content.plan", /content plan|planning|month of content|calendar/],
      ["content.write", /writing|draft|post generator|generate.*post|content creation/],
      ["content.repurpose", /repurpose|single idea|one idea|various formats|multiple formats/],
      ["social.publish", /publish|publishing|multi-platform|social network|social media manager/],
      ["visual.generate", /infographic|carousel|image|visual/],
      ["video.generate", /video|reel/],
      ["analytics.read", /analytics|performance/],
    ];
    const capabilities = capabilityRules.filter(([, pattern]) => pattern.test(searchable)).map(([capability]) => capability);
    const source = await upsertObservatorySource(sql, {
      kind: "web",
      value: url,
      name: title,
      category: "external-discovery",
      summary: description || undefined,
      tags: ["external-discovery", "composio-search", ...capabilities],
      pack: {
        role: "discovered-tool",
        capabilities,
        provenance: {
          engine: "keenable-public",
          publishedDate: String(candidate.publishedDate || "").trim() || null,
          image: String(candidate.image || "").trim() || null,
        },
      },
    });
    const watched = await setObservatoryDecision(sql, source.id, "watch");
    return c.json({
      status: "ok",
      persisted: true,
      decision: "watch",
      autonomous,
      source: observatorySourceResponse(watched ?? source),
    });
  } catch (error) {
    return c.json({ status: "failed", persisted: false, error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.get("/api/adapter/health", async (c) => {
  const textProducerConfigured = c.env.TEXT_PROVIDER === "gemini" ? Boolean(await resolveSecret(c.env.GEMINI_API_KEY)) : c.env.TEXT_PROVIDER === "cloudflare" ? Boolean(c.env.AI) : Boolean(await mistralApiKey(c.env));
  return c.json({
    status: "ok",
    adapterId: PUBLISHER_ADAPTER_ID,
    contract: ADAPTER_EXECUTION_CONTRACT,
    runtime: "cloudflare-worker",
    capabilities: [...PUBLISHER_ADAPTER_CAPABILITIES],
    executeUrl: `${publisherPublicUrl(c.env)}/api/octopus-adapter/execute`,
    textProducerConfigured,
    textProvider: c.env.TEXT_PROVIDER === "gemini" ? "google-gemini" : c.env.TEXT_PROVIDER === "cloudflare" ? "cloudflare-workers-ai" : "mistral",
    generationVerified: false,
    dailyTextRequestLimit: c.env.TEXT_PROVIDER === "cloudflare" ? 20 : null,
    composioConfigured: await isComposioConfigured(c.env),
  });
});

app.post("/api/octopus-adapter/execute", async (c) => {
  const envelope = await c.req.json<OctopusAdapterEnvelope>().catch(() => ({}) as OctopusAdapterEnvelope);
  const result = await executeAdapterMission(envelope, {
    generateText: (request) => executePublisherText(c.env, request),
    knowledgeEnv: await knowledgeEnvFor(c.env),
    publishSocial: async (input) => finalizeSocialPublication(c.env, input, c.req.header("Authorization")),
    discoverTools: async query => {
      const tools=await discoverBusinessTools(query,{userId:await composioUserId(c.env),request:(path: string, init: RequestInit = {})=>composioRequest(c.env,path,{...init,signal:AbortSignal.timeout(15000)})});
      return {status:"discovered",tools:tools.map(t=>({slug:t.slug,name:t.name,toolkit:t.toolkit,inputSchema:t.schema,discovered:true,connected:t.connected,authMode:t.authMode,supportedReadPolicy:t.readPolicy})),executionVerified:false};
    },
    searchBusinessSources: async (query,options) => {
      if (options.sourceType === "job-postings" && options.authorized && !options.dryRun) {
        const { jobs } = await searchPublicJobPages(query);
        if (jobs.length) return {
          capability: "business.sources.search", status: "sources-found", executed: true,
          candidates: jobs, selectedTool: "public-job-pages",
        };
      }
      const deps={
        userId:await composioUserId(c.env),
        request:(path: string, init: RequestInit = {})=>composioRequest(c.env,path,{...init,signal:AbortSignal.timeout(15000)}),
        store:async()=>composioOperationStore(await getSql(c.env)),
      };
      if (options.sourceType === "job-search") {
        return executeLinkedInJobSearch({query,operationId:options.operationId,location:options.location},deps);
      }
      const search = await executeBusinessSearch({query,...options},deps);
      if (options.sourceType !== "job-postings" || !("status" in search) || search.status !== "sources-found" ||
          !("candidates" in search) || !Array.isArray(search.candidates)) return search;
      const { jobs, attempted, opened } = await verifyJobPostings(search.candidates);
      if (attempted && !opened) {
        return { ...search, status: "blocked", reason: "JOB_SOURCE_VERIFICATION_UNAVAILABLE", candidates: [] };
      }
      return { ...search, status: jobs.length ? "sources-found" : "no-sources", candidates: jobs };
    },
  });
  // Always 200: the outcome travels in `status`, which is what Octopus reads.
  // A non-2xx would be recorded as an adapter transport failure and lose the
  // readable summary.
  return c.json(result);
});

/** Manual registration, for when waiting for the next cron tick is too slow. */
app.post("/api/adapter/register", async (c) => {
  const outcome = await registerWithOctopus({
    octopusUrl: octopusEngineUrl(c.env),
    publicBaseUrl: publisherPublicUrl(c.env),
    fetcher: c.env.OCTOPUS_ENGINE ? c.env.OCTOPUS_ENGINE.fetch.bind(c.env.OCTOPUS_ENGINE) as typeof fetch : undefined,
  });
  return c.json(outcome, outcome.registered ? 200 : 502);
});

// Sends a neutral observation (no business meaning) into Octopus's
// observation.receive capability, and returns the universal knowledge it
// already holds about related observations, translated into a
// Publisher-specific signal. Ported from the dead Render api-server (see
// octopus-observation.ts's header comment) — this is what
// artifacts/blacklace-publisher's Radar/Observatoire calls.
app.post("/api/octopus-adapter/observe", async (c) => {
  const input = await c.req.json<PublisherObservationInput>().catch(() => null);
  if (!input || !input.kind || !input.title) {
    return c.json({ status: "rejected", code: "INVALID_OBSERVATION", summary: "Publisher requires a neutral observation with kind and title." }, 400);
  }
  try {
    const result = await observeWithOctopus(octopusEngineUrl(c.env), input);
    return c.json(result);
  } catch (error) {
    return c.json({ status: "failed", code: "OCTOPUS_UNAVAILABLE", summary: error instanceof Error ? error.message : "Octopus could not process the observation." }, 502);
  }
});

// ---------------------------------------------------------------------------
// Observatoire : sources persistées dans Neon.
//
// Avant ces routes, "ajouter une source" depuis le dashboard n'écrivait que
// dans le localStorage du navigateur. Rien n'atteignait jamais le serveur,
// donc le job nocturne (Autonomous Knowledge Observatory) ne voyait aucune
// source utilisateur et les compteurs du tableau de bord restaient à 0 dès
// qu'on changeait de navigateur ou d'appareil.
//
// L'ordre compte : on écrit d'abord en base, on interroge Octopus ensuite.
// Une panne d'Octopus ne doit plus faire perdre la source.
// ---------------------------------------------------------------------------

function observatorySourceResponse(row: ObservatorySourceRow) {
  return {
    id: row.id,
    sourceKey: row.source_key,
    kind: row.kind,
    value: row.value,
    name: row.name,
    category: row.category,
    summary: row.summary,
    averageConfidence: Number(row.average_confidence ?? 0),
    tags: row.tags ?? [],
    decision: row.decision,
    observationCount: row.observation_count,
    pack: row.pack ?? null,
    octopus: row.octopus ?? null,
    firstObservedAt: row.first_observed_at,
    lastObservedAt: row.last_observed_at,
    processedAt: row.processed_at,
  };
}

app.post("/api/observatory/sources", async (c) => {
  const body = (await c.req.json().catch(() => null)) as
    | (ObservatorySourceInput & {
        language?: string;
        features?: string[];
        patterns?: string[];
        recommendations?: string[];
      })
    | null;

  if (!body || typeof body.value !== "string" || !body.value.trim() || typeof body.kind !== "string" || !body.kind.trim()) {
    return c.json({ status: "rejected", code: "INVALID_SOURCE", error: "Une source requiert un `kind` et une `value`." }, 400);
  }

  if (!(await isDatabaseConfigured(c.env))) {
    return c.json({ status: "waiting-authorization", code: "DATABASE_NOT_CONFIGURED", error: "DATABASE_URL n'est pas configuré dans Publisher." }, 409);
  }

  let row: ObservatorySourceRow;
  try {
    const sql = await getSql(c.env);
    await ensureObservatorySchema(sql);
    row = await upsertObservatorySource(sql, {
      id: body.id,
      kind: body.kind,
      value: body.value,
      name: body.name,
      category: body.category,
      summary: body.summary,
      confidence: body.confidence,
      tags: body.tags,
      pack: body.pack,
    });
  } catch (error) {
    return c.json({ status: "failed", code: "PERSISTENCE_FAILED", error: error instanceof Error ? error.message : String(error) }, 502);
  }

  // Enrichissement Octopus : best-effort. La source est déjà en base, donc
  // un échec ici est signalé mais ne perd rien.
  const features = Array.isArray(body.features) ? body.features : [];
  const patterns = Array.isArray(body.patterns) ? body.patterns : [];
  const recommendations = Array.isArray(body.recommendations) ? body.recommendations : [];

  try {
    const observation = await observeWithOctopus(octopusEngineUrl(c.env), {
      id: row.id,
      kind: `knowledge-observation:${row.kind}`,
      title: row.name,
      source: "publisher-observatory",
      occurredAt: new Date().toISOString(),
      metrics: {
        confidence: Number(row.average_confidence ?? 0),
        featureCount: features.length,
        patternCount: patterns.length,
        recommendationCount: recommendations.length,
      },
      context: {
        category: row.category,
        language: typeof body.language === "string" ? body.language : null,
      },
      tags: [...new Set([row.kind, ...(row.category ? [row.category] : []), ...(row.tags ?? [])])],
      metadata: {
        summary: row.summary,
        features,
        patterns,
        recommendations,
      },
    });
    const sql = await getSql(c.env);
    const enriched = await attachObservatoryOctopus(sql, row.id, {
      ...observation.publisher,
      receivedAt: new Date().toISOString(),
    });
    return c.json({ status: "ok", source: observatorySourceResponse(enriched ?? row), publisher: observation.publisher });
  } catch (error) {
    return c.json({
      status: "persisted-without-octopus",
      source: observatorySourceResponse(row),
      octopusError: error instanceof Error ? error.message : "Octopus n'a pas pu mémoriser cette observation.",
    });
  }
});

// `status=pending` : ce que le job nocturne doit encore traiter (jamais
// traité, ou ré-observé depuis son dernier passage), en excluant les
// sources que l'utilisateur a décidé d'ignorer.
app.get("/api/observatory/sources", async (c) => {
  if (!(await isDatabaseConfigured(c.env))) return c.json({ configured: false, sources: [] });
  try {
    const sql = await getSql(c.env);
    await ensureObservatorySchema(sql);
    const limitParam = Number.parseInt(c.req.query("limit") ?? "", 10);
    const rows = await listObservatorySources(sql, {
      limit: Number.isFinite(limitParam) ? limitParam : undefined,
      pendingOnly: c.req.query("status") === "pending",
    });
    return c.json({ configured: true, sources: rows.map(observatorySourceResponse) });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

app.post("/api/observatory/sources/:id/decision", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { decision?: string };
  const decision = String(body.decision ?? "") as ObservatoryDecision;
  if (!OBSERVATORY_DECISIONS.includes(decision)) {
    return c.json({ status: "rejected", code: "INVALID_DECISION", error: `Décision inconnue : ${body.decision}.` }, 400);
  }
  if (!(await isDatabaseConfigured(c.env))) {
    return c.json({ status: "waiting-authorization", code: "DATABASE_NOT_CONFIGURED", error: "DATABASE_URL n'est pas configuré dans Publisher." }, 409);
  }
  try {
    const sql = await getSql(c.env);
    await ensureObservatorySchema(sql);
    const row = await setObservatoryDecision(sql, c.req.param("id"), decision);
    if (!row) return c.json({ status: "not-found", error: "Source inconnue." }, 404);
    return c.json({ status: "ok", source: observatorySourceResponse(row) });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

// Appelé par le job nocturne une fois les sources intégrées à un Knowledge
// Pack : elles sortent de la file `status=pending` jusqu'à leur prochaine
// ré-observation.
app.post("/api/observatory/sources/mark-processed", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.map((id) => String(id)) : [];
  if (!(await isDatabaseConfigured(c.env))) {
    return c.json({ status: "waiting-authorization", code: "DATABASE_NOT_CONFIGURED", error: "DATABASE_URL n'est pas configuré dans Publisher." }, 409);
  }
  try {
    const sql = await getSql(c.env);
    await ensureObservatorySchema(sql);
    const processed = await markObservatorySourcesProcessed(sql, ids);
    return c.json({ status: "ok", processed });
  } catch (error) {
    return c.json({ status: "failed", error: error instanceof Error ? error.message : String(error) }, 502);
  }
});

// Public, fixed-asset video delivery for the author-supplied TERRA teaser.
// GitHub Raw serves MP4 files as application/octet-stream; social publishers
// require a video content type. This endpoint cannot proxy arbitrary URLs.
app.get("/media/books/terra/teaser.mp4", async (c) => {
  const source = "https://raw.githubusercontent.com/benoitlub/blacklace-publisher-ai/main/public/media/books/terra/Terra%20book%20teaser.mp4";
  try {
    const upstream = await fetch(source, { signal: AbortSignal.timeout(15000) });
    if (!upstream.ok || !upstream.body) return c.text("TERRA video unavailable", 502);
    const length = upstream.headers.get("Content-Length");
    // Source is a fixed, author-uploaded 4.45 MB MP4. Reject unexpected content.
    if (length && Number(length) !== 4447386) return c.text("TERRA video changed", 502);
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "video/mp4",
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
        ...(length ? { "Content-Length": length } : {}),
      },
    });
  } catch (_) {
    return c.text("TERRA video unavailable", 502);
  }
});

export default {
  fetch: app.fetch,
  async scheduled(event: { cron: string; scheduledTime?: number }, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    const plan = publisherCronPlan(event.cron, event.scheduledTime);
    if (plan.observeLearning) {
      ctx.waitUntil((async () => {
        if (!(await isDatabaseConfigured(env))) {
          console.info("publisher-learning", { status: "database-unavailable" });
          return;
        }
        const sql = await getSql(env);
        const cohorts = await readTentacleLearning(sql);
        console.info("publisher-learning", {
          status: cohorts.length ? "observed" : "no-observations",
          cohorts: cohorts.length,
          comparable: cohorts.filter((row) => row.recent_attempts >= 3 && row.baseline_attempts >= 3).length,
          recentAttempts: cohorts.reduce((sum, row) => sum + row.recent_attempts, 0),
          recentDeliveries: cohorts.reduce((sum, row) => sum + row.recent_deliveries, 0),
        });
      })().catch(() => console.error("publisher-learning", { status: "observation-failed" })));
    }
    if (!plan.runTentacle) return;
    ctx.waitUntil(runTentacleCycle(env, { limit: 1 }).catch(() => {}));
    // Octopus keeps adapters in an in-memory Map that does not survive isolate
    // recycling, so the registration has to be renewed. Every cron tick is the
    // cheapest place to do it.
    ctx.waitUntil(
      registerWithOctopus({
        octopusUrl: octopusEngineUrl(env),
        publicBaseUrl: publisherPublicUrl(env),
        fetcher: env.OCTOPUS_ENGINE ? env.OCTOPUS_ENGINE.fetch.bind(env.OCTOPUS_ENGINE) as typeof fetch : undefined,
      }).catch(() => {}),
    );
  },
};
