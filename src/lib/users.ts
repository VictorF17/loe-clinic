import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";

import { getSession } from "./session";
import { store } from "./cloudflare";

export type SiteUser = {
  id: string;
  project_id: string;
  email: string;
  name: string | null;
  password_hash: string | null;
  active: 0 | 1;
};

export const ACTIVATION_HOURS = 48;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Usuário autorizado (pré-cadastrado) deste projeto, ou null. */
export async function findAuthorizedUser(email: string) {
  return await store().authorizedUser(normalizeEmail(email)) as SiteUser | null;
}

export async function findUserById(id: string) {
  return await store().userById(id) as SiteUser | null;
}

/**
 * Gera um token de ativação de uso único para um usuário convidado (sem senha)
 * e guarda só o hash. Devolve o token bruto para compor o link.
 */
export async function createActivationToken(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ACTIVATION_HOURS * 60 * 60 * 1000).toISOString();
  await store().createActivation(userId, hashToken(token), expiresAt);
  return token;
}

/** Usuário convidado dono de um token válido e não expirado, ou null. */
export async function findUserByActivationToken(token: string) {
  if (!token) return null;
  const user = await store().userByActivation(hashToken(token)) as (SiteUser & { activation_expires_at: string | null }) | null;
  if (!user?.activation_expires_at || new Date(user.activation_expires_at) < new Date()) return null;
  return user;
}

/** Define a senha no primeiro acesso e invalida o token. */
export async function activateUser(userId: string, passwordHash: string, token: string) {
  await store().activate(userId, hashToken(token), passwordHash);
}

export async function touchLogin(userId: string) {
  await store().touchLogin(userId);
}

/** Usuário da sessão atual; redireciona para o login se não houver. */
export async function requireUser() {
  const session = await getSession();
  const user = session ? await findUserById(session.userId) : null;
  if (!user) redirect("/briefing/entrar");
  return user;
}
