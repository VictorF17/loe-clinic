// Only local emulated D1. Never use real customer accounts for smoke tests.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const sql = ["INSERT INTO projects(id,slug,name) VALUES('local-loe','loe-clinic','Loê Clinic') ON CONFLICT(slug) DO NOTHING"];
if (process.argv.includes("--test-user")) {
  const hash = createHash("sha256").update("local-activation-for-tests").digest("hex");
  sql.push(`INSERT INTO site_users(id,project_id,email,name,activation_token_hash,activation_expires_at) SELECT 'local-smoke-user',id,'local-smoke@invalid.example','Local Test','${hash}',strftime('%Y-%m-%dT%H:%M:%fZ','now','+1 hour') FROM projects WHERE slug='loe-clinic' ON CONFLICT(id) DO UPDATE SET password_hash=NULL,active=1,activation_token_hash=excluded.activation_token_hash,activation_expires_at=excluded.activation_expires_at`);
}
const result = spawnSync(process.execPath, [fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url)), "d1", "execute", "loe-clinic-db", "--local", "--command", sql.join("; ")], { stdio: "inherit" });
process.exitCode = result.status ?? 1;
