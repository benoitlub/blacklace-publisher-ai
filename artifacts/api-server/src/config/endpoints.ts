/** Existing deployed services. Resolve overrides at call time for local runners. */
export const DEFAULT_ENDPOINTS = {
  octopus: 'https://octopus-engine-app.benoitlubert.workers.dev',
  publisher: 'https://blacklace-publisher-worker.benoitlubert.workers.dev',
} as const;
export function octopusEndpoint(env = process.env): string {
  return (env.OCTOPUS_ENGINE_URL?.trim() || env.OCTOPUS_URL?.trim() || DEFAULT_ENDPOINTS.octopus).replace(/\/+$/, '');
}
export function publisherEndpoint(env = process.env): string {
  return (env.PUBLISHER_URL?.trim() || env.PUBLISHER_WORKER_URL?.trim() || DEFAULT_ENDPOINTS.publisher).replace(/\/+$/, '');
}
/** A return URL is an explicit deployment setting, never an inferred API route. */
export function composioCallback(env = process.env): string {
  const configured = env.COMPOSIO_CALLBACK_URL?.trim() || env.PUBLISHER_FRONTEND_URL?.trim();
  if (!configured) throw new Error('COMPOSIO_CALLBACK_URL_REQUIRED');
  let url: URL;
  try { url = new URL(configured); } catch { throw new Error('COMPOSIO_CALLBACK_URL_INVALID'); }
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('COMPOSIO_CALLBACK_URL_INVALID');
  return url.href;
}
