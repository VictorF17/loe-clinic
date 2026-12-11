"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  briefingSchema, findOwnedAttachment, upsertBriefing, type BriefingInput,
} from "@/lib/briefing";
import { deleteSession } from "@/lib/session";
import { attachmentBucket, store } from "@/lib/cloudflare";
import { requireUser } from "@/lib/users";

export type SaveState = { ok?: boolean; error?: string; savedAt?: string };

function value(formData: FormData, name: string) { return String(formData.get(name) ?? "").trim(); }
function values(formData: FormData, name: string) { return formData.getAll(name).map(String).filter(Boolean); }

function toInput(formData: FormData): BriefingInput {
  return briefingSchema.parse({
    brandName: value(formData, "brandName"), legalName: value(formData, "legalName"),
    contactName: value(formData, "contactName"), contactEmail: value(formData, "contactEmail"),
    contactPhone: value(formData, "contactPhone"), story: value(formData, "story"),
    offer: value(formData, "offer"), audience: value(formData, "audience"),
    desiredFeeling: value(formData, "desiredFeeling"), visualReferences: value(formData, "visualReferences"),
    avoid: value(formData, "avoid"), primaryCta: value(formData, "primaryCta"),
    domain: value(formData, "domain"), instagram: value(formData, "instagram"),
    facebook: value(formData, "facebook"), linkedin: value(formData, "linkedin"), tiktok: value(formData, "tiktok"),
    competitors: value(formData, "competitors"), seoKeywords: value(formData, "seoKeywords"),
    timeline: value(formData, "timeline"), notes: value(formData, "notes"),
    selectedPages: values(formData, "selectedPages"), selectedFeatures: values(formData, "selectedFeatures"),
    selectedIntegrations: values(formData, "selectedIntegrations"), ready: formData.get("ready") === "on",
  });
}

export async function saveBriefing(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireUser();
  let input: BriefingInput;
  try {
    input = toInput(formData);
  } catch {
    return { error: "Revise os campos: algum valor é inválido ou longo demais." };
  }
  try {
    await upsertBriefing(user.id, input);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Não foi possível salvar o briefing." };
  }
  revalidatePath("/briefing");
  return { ok: true, savedAt: new Date().toISOString() };
}

export async function deleteAttachment(attachmentId: string) {
  const user = await requireUser();
  const attachment = await findOwnedAttachment(user.id, attachmentId);
  if (!attachment) return;
  await attachmentBucket().delete(attachment.storage_path);
  await store().deleteAttachment(user.id, attachment.id);
  revalidatePath("/briefing");
}

export async function signOut() {
  await deleteSession();
  redirect("/briefing/entrar");
}
