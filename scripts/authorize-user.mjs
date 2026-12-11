// Production access management in the dedicated Loe D1 database.
// list: npm run user:authorize
// invite: npm run user:authorize -- email@example.com "Name"
// first access/reset/disable: --link / --reset / --remove email@example.com
import { existsSync } from "node:fs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { query } from "./cloudflare-api.mjs";
import { resolveSiteUrl } from "./site-url.mjs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const [command, argument] = process.argv.slice(2);
const project = (await query("SELECT id FROM projects WHERE slug = ?", ["loe-clinic"])).results[0];
if (!project) throw new Error("Migre os dados da Loê para D1 antes de gerenciar os acessos.");
if (!command) {
  const users = (await query("SELECT email,name,active,password_hash IS NOT NULL AS has_password,last_login_at FROM site_users WHERE project_id = ? ORDER BY created_at", [project.id])).results;
  for (const user of users) console.log(`${user.email}\t${user.name ?? "-"}\t${!user.active ? "desativado" : user.has_password ? "ativo" : "aguardando primeiro acesso"}\t${user.last_login_at ?? ""}`);
  if (!users.length) console.log("Nenhum usuário autorizado ainda.");
  process.exit(0);
}
if (command.startsWith("--") && !["--link","--reset","--remove"].includes(command)) throw new Error("Opção inválida.");
const email = (command.startsWith("--") ? argument : command)?.trim().toLowerCase();
if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Informe um e-mail válido.");
if (command === "--remove") {
  await query("UPDATE site_users SET active=0,activation_token_hash=NULL,activation_expires_at=NULL,updated_at=? WHERE project_id=? AND email=?", [new Date().toISOString(),project.id,email]);
  console.log("Acesso desativado.");
  process.exit(0);
}
const siteUrl = resolveSiteUrl({ ...process.env, NODE_ENV: "production" });
const now = new Date().toISOString();
if (!command.startsWith("--")) {
  await query("INSERT INTO site_users(id,project_id,email,name) VALUES(?,?,?,?) ON CONFLICT(project_id,email) DO UPDATE SET name=excluded.name,active=1,updated_at=?", [randomUUID(),project.id,email,argument?.slice(0,120) ?? null,now]);
}
const token = randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token).digest("hex");
const expires = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
const result = await query(`UPDATE site_users SET ${command === "--reset" ? "password_hash=NULL," : ""}activation_token_hash=?,activation_expires_at=?,updated_at=? WHERE project_id=? AND email=? AND active=1 ${command === "--reset" ? "" : "AND password_hash IS NULL"} RETURNING id`, [hash,expires,now,project.id,email]);
console.log(result.results.length ? `Link de ativação (48 h):\n${siteUrl}/briefing/ativar?token=${token}` : "Nenhum convite pendente alterado; verifique se o usuário já tem senha ou está desativado.");
