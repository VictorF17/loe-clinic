import fs from "node:fs";
import path from "node:path";

export const config = JSON.parse(fs.readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
let token;
function credential() {
  if (token) return token;
  token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token && process.env.APPDATA) {
    const local = fs.readFileSync(path.join(process.env.APPDATA, "xdg.config/.wrangler/config/default.toml"), "utf8");
    token = local.match(/^oauth_token\s*=\s*"([^"]+)"/m)?.[1];
  }
  if (!token) throw new Error("Autentique a conta Cloudflare pelo Wrangler.");
  return token;
}

export async function cloudflare(endpoint, body, method = body ? "POST" : "GET") {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${config.account_id}/${endpoint}`, {
    method, headers: { Authorization: `Bearer ${credential()}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(`Falha na API Cloudflare (${response.status}; ${data.errors?.map(e => e.code).join(",") ?? "unknown"}).`);
  return data.result;
}

export async function query(sql, params = []) {
  const result = await cloudflare(`d1/database/${config.d1_databases[0].database_id}/query`, { sql, params });
  if (!result?.[0]?.success) throw new Error("A operação no banco D1 falhou.");
  return result[0];
}
