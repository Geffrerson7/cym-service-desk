import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth";

// Endpoints de Better Auth (sesión, cierre de sesión, JWKS y token JWT).
// El registro público está desactivado en lib/auth.ts.
export const { GET, POST } = toNextJsHandler(auth);
