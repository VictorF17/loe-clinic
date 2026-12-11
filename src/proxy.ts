import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE } from "@/lib/session-cookie";

// Checagem otimista: só olha se o cookie existe. A validação real da sessão
// acontece nas páginas/actions (requireUser).
export function proxy(request: NextRequest) {
  // Preserve query parameters (including activation tokens) on both runtimes.
  // The vinext config redirect path currently drops the query string.
  if (request.nextUrl.hostname === "www.loeclinic.com.br") {
    const canonical = new URL(request.url);
    canonical.protocol = "https:";
    canonical.hostname = "loeclinic.com.br";
    canonical.port = "";
    return NextResponse.redirect(canonical, 308);
  }

  const { pathname } = request.nextUrl;
  const isBriefing = pathname === "/briefing" || pathname.startsWith("/briefing/") || pathname.startsWith("/api/briefing/");
  if (!isBriefing) return NextResponse.next();
  const hasCookie = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  // A página de login decide sozinha (valida a sessão de verdade); redirecionar
  // daqui só pela presença do cookie causaria loop com um cookie inválido.
  const isPublic = ["/briefing/entrar", "/briefing/primeiro-acesso", "/briefing/ativar"].includes(pathname);
  if (isPublic || hasCookie) return NextResponse.next();
  if (pathname.startsWith("/api/briefing/")) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  return NextResponse.redirect(new URL("/briefing/entrar", request.url));
}

export const config = { matcher: ["/:path*"] };
