import assert from "node:assert/strict";
import http from "node:http";
import { resolveSiteUrl } from "./site-url.mjs";
import { SITE_URL } from "../src/lib/site.ts";

const origin = resolveSiteUrl({ NODE_ENV: "development", SITE_URL: process.argv[2] });
const fetchPage = (pathname, options = {}) => fetch(new URL(pathname, origin), { redirect: "manual", signal: AbortSignal.timeout(30000), ...options });

const home = await fetchPage("/");
assert.equal(home.status, 200, "Homepage must respond successfully");
const html = await home.text();
assert.ok(/Loê Clinic/.test(html), "Homepage must contain the clinic brand");
assert.ok(!html.includes("/_next/image?"), "Images should not depend on the Vercel optimizer");
console.log("PASS homepage and independent image URLs");
assert.match(html, new RegExp(`<link[^>]+rel="canonical"[^>]+href="${SITE_URL.replaceAll(".", "\\.")}/?"`));
assert.match(html, new RegExp(`<meta[^>]+property="og:url"[^>]+content="${SITE_URL.replaceAll(".", "\\.")}/?"`));
const sitemap = await fetchPage("/sitemap.xml");
assert.equal(sitemap.status, 200);
const sitemapXml = await sitemap.text();
assert.ok(sitemapXml.includes(`<loc>${SITE_URL}</loc>`));
assert.ok(!sitemapXml.includes("/briefing"), "Private briefing must not appear in the sitemap");
console.log("PASS www canonical, Open Graph and public-only sitemap");

for (const pathname of ["/?probe=pos-deploy", "/briefing/ativar?token=smoke-test-token", "/briefing/entrar?probe=path-query", "/missing-smoke-path?probe=path-query"]) {
  const result = await fetchPage(pathname);
  assert.equal(result.status, pathname.startsWith("/missing-") ? 404 : 200, `${pathname} must preserve its route without redirecting`);
  assert.equal(result.headers.get("location"), null);
  if (pathname.startsWith("/briefing/ativar")) assert.match(await result.text(), /Este link não é mais válido/);
  else await result.arrayBuffer();
}
console.log("PASS direct GET with query parameters, activation path and unknown path");

for (const pathname of ["/loe-clinic-brand.jpeg", "/treatments/resultado-01.jpeg"]) {
  const result = await fetchPage(pathname);
  assert.equal(result.status, 200, `${pathname} must load`);
  assert.match(result.headers.get("content-type") ?? "", /^image\//);
  console.log(`PASS asset ${pathname}`);
  await result.arrayBuffer();
}

for (const pathname of ["/briefing/entrar", "/briefing/primeiro-acesso"]) {
  const result = await fetchPage(pathname);
  assert.equal(result.status, 200, `${pathname} must be public`);
  assert.match(await result.text(), /Loê|briefing/i);
  console.log(`PASS public page ${pathname}`);
}

for (const pathname of ["/briefing", "/api/briefing/specification", "/api/briefing/attachments/00000000-0000-0000-0000-000000000000"]) {
  const result = await fetchPage(pathname);
  if (pathname.startsWith("/api/")) {
    assert.equal(result.status, 401, `${pathname} must reject anonymous API access`);
  } else {
    assert.ok([302, 303, 307, 308].includes(result.status), `${pathname} must require login`);
    assert.equal(new URL(result.headers.get("location"), origin).pathname, "/briefing/entrar");
  }
  console.log(`PASS protected route ${pathname}`);
}

const invalidCookie = await fetchPage("/briefing", { headers: { cookie: "loe_briefing_session=invalid" } });
assert.ok([302, 303, 307, 308].includes(invalidCookie.status), "Invalid session must redirect to login");
assert.equal(new URL(invalidCookie.headers.get("location"), origin).pathname, "/briefing/entrar");
const login = await fetchPage("/briefing/entrar", { headers: { cookie: "loe_briefing_session=invalid" } });
assert.equal(login.status, 200, "Invalid cookies must not cause a login redirect loop");
console.log("PASS invalid-session handling without redirect loop");

// Submit the same progressive-enhancement fields a browser receives. This
// exercises a Server Action and the D1 connection without creating or
// changing any user. .example is reserved and cannot be a customer's address.
const loginHtml = await login.text();
const formHtml = loginHtml.match(/<form\b[^>]*>[\s\S]*?<\/form>/)?.[0];
assert.ok(formHtml, "Login form must be rendered");
const decode = (value) => value.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const form = new FormData();
for (const [tag] of formHtml.matchAll(/<input\b[^>]*>/g)) {
  if (!/type="hidden"/.test(tag)) continue;
  const name = tag.match(/name="([^"]*)"/)?.[1];
  if (name) form.append(decode(name), decode(tag.match(/value="([^"]*)"/)?.[1] ?? ""));
}
assert.ok([...form.keys()].some((key) => key.startsWith("$ACTION_")), "Login form must have a Server Action");
form.set("email", `cloudflare-smoke-${Date.now()}@invalid.example`);
form.set("password", "not-a-real-password");
const rejected = await fetchPage("/briefing/entrar", { method: "POST", headers: { Origin: origin }, body: form });
assert.equal(rejected.status, 200, "Invalid login action must respond normally");
assert.ok((await rejected.text()).includes("E-mail ou senha incorretos."), "Invalid login must show its generic error");
assert.ok(!rejected.headers.get("set-cookie")?.includes("loe_briefing_session="), "Invalid login must not create a session");
console.log("PASS login Server Action rejects an unknown user");

if (origin.startsWith("http://127.0.0.1:")) {
  for (const pathname of ["/?probe=pos-deploy", "/briefing/ativar?token=smoke-test-token", "/briefing/entrar?probe=path-query", "/missing-smoke-path?probe=path-query", "/briefing?probe=auth", "/api/briefing/specification?probe=auth"]) {
    const result = await new Promise((resolve, reject) => {
      const request = http.get(new URL(pathname, origin), { headers: { Host: "www.loeclinic.com.br" } }, (response) => {
        response.resume();
        resolve({ status: response.statusCode, location: response.headers.location });
      });
      request.on("error", reject);
      request.setTimeout(30000, () => request.destroy(new Error("www request timeout")));
    });
    if (pathname.startsWith("/briefing?")) {
      assert.ok([302, 303, 307].includes(result.status));
      assert.equal(new URL(result.location, origin).pathname, "/briefing/entrar");
    } else {
      assert.equal(result.status, pathname.startsWith("/api/") ? 401 : pathname.startsWith("/missing-") ? 404 : 200, "www must reach the requested route directly");
      assert.equal(result.location, undefined);
    }
  }
  console.log("PASS www serves requested paths directly and preserves briefing authentication");
}
console.log(`Smoke checks passed: ${origin}`);
