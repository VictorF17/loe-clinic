import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const directory = "dist/client";
if (!existsSync(directory)) throw new Error("Build the Cloudflare client before checking its contents");
const secrets = ["SUPABASE_SERVICE_ROLE_KEY", "VICTOR_DATABASE_SERVICE_ROLE_KEY", "SESSION_SECRET", "VERCEL_OIDC_TOKEN"]
  .map((name) => ({ name, value: process.env[name] }))
  .filter(({ value }) => value && value.length >= 12);
if (!secrets.length) throw new Error("No local secrets available for comparison");

let scanned = 0;
function scan(path) {
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const file = join(path, entry.name);
    if (entry.isDirectory()) { scan(file); continue; }
    const contents = readFileSync(file);
    for (const { name, value } of secrets) {
      if (contents.includes(Buffer.from(value))) throw new Error(`Secret ${name} found in public build output`);
    }
    scanned++;
  }
}
scan(directory);
console.log(`PASS: ${scanned} public files checked; configured server secrets were not found.`);
