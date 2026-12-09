import { Hono } from "hono";
import { decodeJobId, encodeJobId } from "./job-id";
import { buildProceduralGlb, planProceduralAsset, recipePattern } from "./procedural";

type Bindings = {
  OCTOPUS_ENGINE?: { fetch(request: Request): Promise<Response> };
  OCTOPUS_ENGINE_URL?: string;
};

export const metaverse = new Hono<{ Bindings: Bindings }>();
const prefix = "/api/metaverse";
const octopusCapability = "execution.track";
const provider = "procedural";

const links = (id: string) => ({
  status: `${prefix}/jobs/${id}`,
  model: `${prefix}/jobs/${id}/model.glb`,
});

function recipeFromJob(id: string) {
  try {
    const job = decodeJobId(id);
    return job.provider === provider && recipePattern.test(job.providerJobId) ? job.providerJobId : null;
  } catch {
    return null;
  }
}

metaverse.get("/health", (c) => c.json({
  status: "ok",
  service: "blacklace-metaverse",
  providers: {
    context: { name: "none", endpointConfigured: false },
    generation: {
      mode: "live",
      capability: octopusCapability,
      endpointConfigured: Boolean(c.env.OCTOPUS_ENGINE || c.env.OCTOPUS_ENGINE_URL),
    },
    asset: { name: provider, credentialConfigured: false },
  },
}));

metaverse.post("/generate", async (c) => {
  const body = await c.req.json<{ intent?: unknown }>().catch(() => null);
  const intent = typeof body?.intent === "string" ? body.intent.trim() : "";
  if (!intent || intent.length > 4_000) return c.json({ error: "Provide an intent of 1 to 4000 characters." }, 400);

  let recipe: string;
  try {
    recipe = planProceduralAsset(intent);
  } catch {
    return c.json({ error: "Describe exactly one supported asset: crate, robot, stool, pontoon, lantern or book." }, 400);
  }

  const engine = c.env.OCTOPUS_ENGINE_URL;
  if (!engine) return c.json({ error: "Octopus is not configured." }, 503);

  const post = (path: string, payload: unknown) => {
    const request = new Request(new URL(path, engine), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    });
    return c.env.OCTOPUS_ENGINE ? c.env.OCTOPUS_ENGINE.fetch(request) : fetch(request);
  };

  try {
    const operationId = crypto.randomUUID();
    const response = await post("/mission", {
      operationId,
      title: "Track a procedural 3D asset",
      objective: "Track a supported procedural generation request.",
      requiredCapabilities: [octopusCapability],
      authorizedResources: [],
      context: { id: operationId, label: "metaverse-creator" },
    });
    const mission = await response.json<{ status?: string; operationId?: string }>();
    if (!response.ok || mission.status !== "completed" || mission.operationId !== operationId) {
      return c.json({ error: "Octopus could not complete the 3D mission." }, 502);
    }

    const id = encodeJobId(provider, recipe);
    return c.json({
      status: "accepted", intent, prompt: recipe, provider,
      job: { id, state: "succeeded", progress: 100 },
      links: links(id),
      trace: { generatedAt: new Date().toISOString(), loreSource: "none", backendStatus: mission.status, operationId },
    }, 202);
  } catch {
    return c.json({ error: "Octopus is unavailable." }, 502);
  }
});

metaverse.get("/jobs/:id", (c) => {
  const id = c.req.param("id");
  if (!recipeFromJob(id)) return c.json({ error: "Unknown procedural job." }, 404);
  return c.json({ id, provider, state: "succeeded", progress: 100, ready: true, links: links(id) });
});

metaverse.get("/jobs/:id/model.glb", (c) => {
  const recipe = recipeFromJob(c.req.param("id"));
  if (!recipe) return c.json({ error: "Unknown procedural job." }, 404);
  return new Response(buildProceduralGlb(recipe), { headers: { "Content-Type": "model/gltf-binary" } });
});
