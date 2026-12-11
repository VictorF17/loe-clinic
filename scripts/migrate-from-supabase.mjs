// One-time, read-only extraction from the shared source. Secrets and hashes
// travel only in memory over HTTPS; no exports with customer data are written.
import { loadEnvFile } from "node:process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { query } from "./cloudflare-api.mjs";

loadEnvFile(".env.local");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VICTOR_DATABASE_SERVICE_ROLE_KEY;
const base = process.env.SUPABASE_URL;
if (!base || !key) throw new Error("Credenciais de origem ausentes.");
if ((await query("SELECT * FROM migration_state WHERE name = ?", ["supabase-loe"])).results.length) {
  throw new Error("Migração já concluída. Importação repetida foi bloqueada para preservar atualizações no D1.");
}
async function source(table, filter) {
  const result = [];
  for (let offset = 0;; offset += 500) {
    const response = await fetch(`${base}/rest/v1/${table}?${filter}&select=*&limit=500&offset=${offset}&order=id`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!response.ok) throw new Error(`Leitura de ${table} falhou (${response.status}).`);
    const rows = await response.json();
    result.push(...rows);
    if (rows.length < 500) return result;
  }
}
const projects = await source("projects", "slug=eq.loe-clinic");
assert.equal(projects.length, 1);
const project = projects[0];
const filter = `project_id=eq.${project.id}`;
const users = await source("site_users", filter);
const briefs = await source("briefings", filter);
const events = await source("briefing_events", filter);
const attachments = briefs.length ? await source("briefing_attachments", `briefing_id=in.(${briefs.map(b => b.id).join(",")})`) : [];
// The inventory had no attachments. Never silently skip files if that changes.
if (attachments.length) throw new Error("Foram encontrados anexos novos na origem. Copie e confira os objetos antes de fazer a virada.");
const existing = await query("SELECT (SELECT count(*) FROM site_users) + (SELECT count(*) FROM briefings) AS total");
assert.equal(existing.results[0].total, 0, "Destination must be empty before the first import");

await query("INSERT INTO projects(id,slug,name,site_url) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,name=excluded.name,site_url=excluded.site_url", [project.id,project.slug,project.name,process.env.SITE_URL]);
for (const user of users) {
  const columns = ["id","project_id","email","name","password_hash","active","activation_token_hash","activation_expires_at","last_login_at","created_at","updated_at"];
  await query(`INSERT INTO site_users(${columns.join(",")}) VALUES(${columns.map(() => "?").join(",")})`, columns.map(c => c === "active" ? Number(user[c]) : user[c] ?? null));
}
for (const brief of briefs) {
  const columns = ["id","project_id","external_submission_id","status","answers","specification_markdown","submitted_at","created_at","updated_at"];
  await query(`INSERT INTO briefings(${columns.join(",")}) VALUES(${columns.map(() => "?").join(",")})`, columns.map(c => c === "answers" ? JSON.stringify(brief[c]) : brief[c] ?? null));
}
for (const event of events) {
  const columns = ["id","project_id","briefing_id","event_type","payload","created_at"];
  await query(`INSERT INTO briefing_events(${columns.join(",")}) VALUES(${columns.map(() => "?").join(",")})`, columns.map(c => c === "payload" ? JSON.stringify(event[c]) : event[c] ?? null));
}
const copied = (await query("SELECT * FROM site_users WHERE project_id = ? ORDER BY id", [project.id])).results;
const fingerprint = (rows) => createHash("sha256").update(JSON.stringify(rows.map(u => [u.id,u.email,u.password_hash,Number(u.active),u.activation_token_hash,u.activation_expires_at]).sort((a,b) => a[0].localeCompare(b[0])))).digest("hex");
assert.equal(fingerprint(copied), fingerprint(users), "User IDs, passwords and activation tokens must be preserved");
assert.equal(fingerprint(await source("site_users", filter)), fingerprint(users), "Source users changed during the copy; do not cut over");
for (const [table, expected] of [["site_users",users.length],["briefings",briefs.length],["briefing_events",events.length],["briefing_attachments",0]]) {
  const result = await query(`SELECT count(*) AS total FROM ${table}`);
  assert.equal(result.results[0].total, expected);
  console.log(`Verified ${table}: ${expected} rows`);
}
await query("INSERT INTO migration_state(name,completed_at) VALUES(?,?)", ["supabase-loe", new Date().toISOString()]);
console.log("Migration verified. Source data and the shared Supabase project were not modified.");
