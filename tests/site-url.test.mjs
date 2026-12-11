import test from "node:test";
import assert from "node:assert/strict";
import { resolveSiteUrl } from "../scripts/site-url.mjs";

test("activation links follow the configured official domain, not request Origin", () => {
  assert.equal(resolveSiteUrl({ NODE_ENV: "production", SITE_URL: "https://www.loeclinic.com.br/" }, "https://old.vercel.app"), "https://www.loeclinic.com.br");
});

test("the Worker URL works before the DNS cutover", () => {
  assert.equal(resolveSiteUrl({ NODE_ENV: "production", SITE_URL: "https://loe-clinic.example.workers.dev" }), "https://loe-clinic.example.workers.dev");
});

test("legacy public configuration is accepted", () => {
  assert.equal(resolveSiteUrl({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://loeclinic.com.br" }), "https://loeclinic.com.br");
});

test("an unset production URL never falls back to Vercel or localhost", () => {
  assert.throws(() => resolveSiteUrl({ NODE_ENV: "production" }), /Defina SITE_URL/);
});

test("local development and request-origin fallback still work", () => {
  assert.equal(resolveSiteUrl({ NODE_ENV: "development" }), "http://localhost:3000");
  assert.equal(resolveSiteUrl({ NODE_ENV: "production" }, "https://loeclinic.com.br"), "https://loeclinic.com.br");
});

test("production activation links require HTTPS and a plain origin", () => {
  for (const SITE_URL of ["http://loeclinic.com.br", "https://loeclinic.com.br/path", "https://user:password@loeclinic.com.br", "https://loeclinic.com.br?token=x", "https://loeclinic.com.br#x", "javascript:alert(1)"]) {
    assert.throws(() => resolveSiteUrl({ NODE_ENV: "production", SITE_URL }));
  }
});
