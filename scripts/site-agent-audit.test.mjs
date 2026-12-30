import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const script = readFileSync(new URL("./site-agent-audit.mjs", import.meta.url), "utf8");
const fixture = `<!doctype html><html lang="fr"><head>
<title>Portail de création Blacklace</title>
<meta name="description" content="Un portail de création avec des ressources pour nos visiteurs.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="canonical" href="https://example.test/">
<script type="application/ld+json">{}</script>
<meta property="og:title" content="Portail">
</head><body><nav><a href="/learn">Découvrir</a></nav><h1>Bienvenue</h1>
<img src="/cover.png" alt="Couverture"></body></html>`;
function run(target, mode = "fixture") {
  const mock = `const fixture=${JSON.stringify(fixture)};
    const mode=${JSON.stringify(mode)};
    globalThis.fetch = async (raw, options) => {
      if (mode === "forbidden") throw new Error("Unexpected request");
      const url = new URL(raw);
      if (url.hostname !== "example.test" || options.redirect !== "manual") throw new Error("Unexpected target or redirect");
      if (mode === "redirect") return new Response(null, {status:302, headers:{location:"https://another.test/"}});
      if (mode === "binary") return new Response("binary", {headers:{"content-type":"image/png"}});
      if (url.pathname === "/robots.txt") return new Response("User-agent: *", {headers:{"content-type":"text/plain"}});
      if (url.pathname === "/sitemap.xml") return new Response("<urlset/>", {headers:{"content-type":"application/xml"}});
      return new Response(fixture, {headers:{"content-type":"text/html; charset=utf-8"}});
    };`;
  const child = spawnSync(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(mock), "--input-type=module", "-", target], {input:script, encoding:"utf8"});
  assert.equal(child.status, 0, child.stderr);
  assert.ok(child.stdout.endsWith("\n"), "output must be valid newline-terminated JSON");
  return JSON.parse(child.stdout);
}
test("audits a complete HTML fixture, reports robots/sitemap and remains read-only", () => {
  const report = run("https://example.test/");
  assert.equal(report.mode, "read-only");
  assert.equal(report.autoFix, false);
  assert.equal(report.autoPublish, false);
  const [site] = report.reports;
  assert.equal(site.httpStatus, 200);
  assert.equal(site.checks.length, 13);
  assert.ok(site.checks.every(check => check.status === "pass"), JSON.stringify(site.checks));
  assert.deepEqual(site.linkSample, ["/learn"]);
});
test("rejects insecure, credentialed, local and IP targets before fetch", () => {
  for (const target of ["http://example.test/","https://user:pw@example.test/","https://example.test:444/","https://localhost/","https://foo.localhost/","https://box.local/","https://foo.internal/","https://127.0.0.1/","https://[::1]/"]) {
    const report = run(target, "forbidden");
    assert.match(report.reports[0].error, /HTTPS public hostname required|Private\/IP hosts forbidden/);
    assert.equal(report.reports[0].httpStatus, undefined);
  }
});
test("refuses redirects and unsupported content instead of presenting a successful audit", () => {
  const redirect = run("https://example.test/", "redirect").reports[0];
  assert.equal(redirect.httpStatus, 302);
  assert.match(redirect.fetchError, /redirect; not followed/);
  const binary = run("https://example.test/", "binary").reports[0];
  assert.equal(binary.httpStatus, 200);
  assert.equal(binary.fetchError, "Unsupported content type");
});
