// Exercise the actual deployed bindings with a temporary, random test account.
// No real customer passwords or sessions are used; cleanup is scoped by UUID.
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { config, query } from "./cloudflare-api.mjs";
import { runBriefingChecks } from "./test-local-briefing.mjs";

assert.equal(config.name,"loe-clinic");
assert.equal(config.account_id,"62175234244aabb2fd04fc6f2edb13fa");
const origin = config.vars.SITE_URL;
assert.ok(["https://loe-clinic.victor-conceicao.workers.dev","https://www.loeclinic.com.br"].includes(origin));
const project = (await query("SELECT id FROM projects WHERE slug = ?",["loe-clinic"])).results[0];
assert.ok(project,"Migrated project must exist");
const id = randomUUID();
const email = `migration-test-${id}@invalid.example`;
const token = randomBytes(32).toString("base64url");
const password = randomBytes(32).toString("base64url");
await query("INSERT INTO site_users(id,project_id,email,name,activation_token_hash,activation_expires_at) VALUES(?,?,?,?,?,?)",[id,project.id,email,"Migration verification",createHash("sha256").update(token).digest("hex"),new Date(Date.now()+15*60*1000).toISOString()]);
try {
  await runBriefingChecks({origin,email,token,password,label:"Loê — temporary deployment verification"});
} finally {
  // Clean up any object remaining after an interrupted or failed check before
  // deleting its metadata; do not leave untracked objects in the private bucket.
  const leftovers = (await query("SELECT a.storage_path FROM briefing_attachments a JOIN briefings b ON b.id=a.briefing_id WHERE b.project_id=? AND b.external_submission_id=?",[project.id,id])).results;
  for (const object of leftovers) {
    const cli = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js",import.meta.url));
    const cleanup = spawnSync(process.execPath,[cli,"r2","object","delete",`${config.r2_buckets[0].bucket_name}/${object.storage_path}`,"--remote"],{stdio:"pipe"});
    if(cleanup.status!==0)throw new Error("Temporary R2 test object cleanup failed; its D1 reference was retained for recovery.");
  }
  await query("DELETE FROM site_users WHERE id=? AND project_id=? AND email=?",[id,project.id,email]);
  assert.equal((await query("SELECT count(*) AS total FROM site_users WHERE id=?",[id])).results[0].total,0);
  console.log("Temporary test user and associated data removed.");
}
console.log(`Authenticated production checks passed: ${origin}`);
