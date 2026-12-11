// Transfer only the application's secrets through stdin. Never send the Vercel
// OIDC token or put secret values in command-line arguments or generated files.
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const values = {
  SESSION_SECRET: process.env.SESSION_SECRET,
};
if (process.env.EMAIL_PROVIDER === "resend") {
  values.RESEND_API_KEY = process.env.RESEND_API_KEY;
  values.EMAIL_FROM = process.env.EMAIL_FROM;
}
for (const [name, value] of Object.entries(values)) {
  if (!value) throw new Error(`Missing required secret: ${name}`);
}
if (values.SESSION_SECRET.length < 32) throw new Error("SESSION_SECRET must contain at least 32 characters");

const cli = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const child = spawn(process.execPath, [cli, "secret", "bulk", "--config", "wrangler.jsonc"], {
  stdio: ["pipe", "inherit", "inherit"],
  env: { ...process.env, CI: "true" },
});
child.stdin.end(JSON.stringify(values));
child.on("error", () => { console.error("Unable to start Wrangler"); process.exitCode = 1; });
child.on("exit", (code) => { process.exitCode = code ?? 1; });
