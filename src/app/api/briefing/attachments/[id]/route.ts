import { NextResponse } from "next/server";

import { findOwnedAttachment } from "@/lib/briefing";
import { getSession } from "@/lib/session";
import { attachmentBucket } from "@/lib/cloudflare";
import { findUserById } from "@/lib/users";

// Download autenticado pelo Worker; nunca publica o bucket nem URLs de objetos.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !await findUserById(session.userId)) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await params;
  const attachment = await findOwnedAttachment(session.userId, id);
  if (!attachment) return NextResponse.json({ error: "Anexo não encontrado." }, { status: 404 });

  const object = await attachmentBucket().get(attachment.storage_path);
  if (!object) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  return new Response(object.body, { headers: {
    "Content-Type": attachment.mime_type,
    "Content-Length": String(object.size),
    "Content-Disposition": `attachment; filename="anexo"; filename*=UTF-8''${encodeURIComponent(attachment.file_name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`)}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox",
  } });
}
