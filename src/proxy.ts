import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "./lib/session";

// Next 16: "proxy" reemplaza a "middleware". Redirige al login antes de renderizar el panel.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();

  // Solo verifica la firma; rol y estado del usuario se validan en cada página contra la base.
  const claims = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (claims) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/admin/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/admin/:path*"] };
