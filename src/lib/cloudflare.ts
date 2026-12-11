import "server-only";
import { env as bindings } from "cloudflare:workers";
import { DataStore } from "./data-store";
import { env } from "./env";

export function store() {
  if (!bindings.DB) throw new Error("O banco D1 da Loê não está configurado.");
  return new DataStore(bindings.DB, env.projectSlug);
}

export function attachmentBucket() {
  if (!bindings.BRIEFING_ASSETS) throw new Error("O armazenamento de anexos não está configurado.");
  return bindings.BRIEFING_ASSETS;
}
