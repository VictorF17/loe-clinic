// Shared by the server and the authorization CLI. Never silently generate a
// production activation link pointing at the previous hosting provider.
export function resolveSiteUrl(environment = process.env, requestOrigin) {
  const configured = environment.SITE_URL?.trim() || environment.NEXT_PUBLIC_SITE_URL?.trim();
  const value = configured || requestOrigin || (environment.NODE_ENV !== "production" ? "http://localhost:3000" : undefined);
  if (!value) throw new Error("Defina SITE_URL com a URL pública desta instalação.");

  const url = new URL(value);
  if (!(["https:", "http:"].includes(url.protocol)) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("SITE_URL deve conter apenas a origem do site, sem caminho ou credenciais.");
  }
  if (environment.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("SITE_URL deve usar HTTPS em produção.");
  }
  return url.origin;
}
