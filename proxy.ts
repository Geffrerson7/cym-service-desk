import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Redirección optimista: solo comprueba que exista la cookie de sesión.
// NO es una barrera de seguridad: cada página, Server Action y ruta de API
// valida la sesión y los permisos en el servidor (services/).
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Todo excepto: login, consulta pública, API, archivos de Next.js e íconos.
    "/((?!login|seguimiento|api|_next/static|_next/image|icon|apple-icon|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
  ],
};
