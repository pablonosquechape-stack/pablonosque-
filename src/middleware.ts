import { NextResponse, type NextRequest } from "next/server";

// Primer filtro: sin cookie de sesión no se accede a nada. La validación real (sesión vigente,
// rol y cliente) se hace en el servidor en cada página, acción y ruta de API.
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/login")) return NextResponse.next();
  if (!req.cookies.get("avm_session")) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Se excluyen recursos estáticos, la subida de archivos (cuerpos grandes) y los enlaces firmados.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/upload|api/files|api/health).*)"],
};
