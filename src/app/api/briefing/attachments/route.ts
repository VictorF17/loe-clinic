import { revalidatePath } from "next/cache";
import { ALLOWED_MIME_TYPES, ATTACHMENT_KINDS, MAX_FILE_SIZE, type AttachmentKind } from "@/lib/briefing";
import { attachmentBucket, store } from "@/lib/cloudflare";
import { env } from "@/lib/env";
import { getSession } from "@/lib/session";
import { findUserById } from "@/lib/users";

const error = (message: string, status: number) => Response.json({ error: message }, { status });

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return error("Origem inválida.", 403);
  const session = await getSession();
  if (!session || !await findUserById(session.userId)) return error("Não autenticado.", 401);
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;")) return error("Envio inválido.", 400);

  const limit = MAX_FILE_SIZE + 65536;
  if (Number(request.headers.get("content-length")) > limit) return error("O arquivo ultrapassa o limite de 10 MB.", 413);
  const reader = request.body?.getReader();
  if (!reader) return error("Arquivo ausente.", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    size += next.value.byteLength;
    if (size > limit) { await reader.cancel(); return error("O arquivo ultrapassa o limite de 10 MB.", 413); }
    chunks.push(next.value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  let form: FormData;
  try { form = await new Response(body, { headers: { "Content-Type": request.headers.get("content-type")! } }).formData(); }
  catch { return error("Envio inválido.", 400); }
  const file = form.get("file");
  const kind = String(form.get("kind"));
  if (!(file instanceof File) || !file.size) return error("Escolha um arquivo.", 400);
  if (file.size > MAX_FILE_SIZE) return error("O arquivo ultrapassa o limite de 10 MB.", 413);
  if (!ATTACHMENT_KINDS.includes(kind as AttachmentKind) || !ALLOWED_MIME_TYPES.includes(file.type)) return error("Tipo de anexo inválido.", 400);

  const repository = store();
  const briefingId = await repository.ensureBriefing(session.userId);
  const id = crypto.randomUUID();
  const safeName = file.name.normalize("NFKD").replace(/[^\w.-]+/g, "-").slice(0, 120) || "arquivo";
  const path = `${env.projectSlug}/${briefingId}/${id}-${safeName}`;
  const bucket = attachmentBucket();
  await bucket.put(path, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  try {
    await repository.addAttachment(session.userId, { id, kind, storage_path: path, file_name: file.name.slice(0, 255), mime_type: file.type, size_bytes: file.size });
  } catch {
    await bucket.delete(path);
    return error("Não foi possível registrar o anexo.", 500);
  }
  await repository.log(briefingId, "attachment.added", { kind, fileName: file.name });
  revalidatePath("/briefing");
  return Response.json({ id }, { status: 201 });
}
