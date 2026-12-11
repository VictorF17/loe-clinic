import "server-only";

// Segredos de aplicação. D1 e R2 são acessados por bindings do Worker.
function required(name: string, ...aliases: string[]) {
  const value = [name, ...aliases].map((key) => process.env[key]).find(Boolean);
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`);
  return value;
}

export const env = {
  get sessionSecret() { return required("SESSION_SECRET"); },
  get projectSlug() { return process.env.BRIEFING_PROJECT_SLUG ?? "loe-clinic"; },
};
