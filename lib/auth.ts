// Configuración de Better Auth. Solo se usa en el servidor.
// La sesión se lee con auth.api.getSession (nunca con hooks en el navegador).

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { jwt } from "better-auth/plugins";

import { prisma } from "@/db/prisma";
import { isUserActive } from "@/repositories/user-repository";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),

  // Sin registro público: solo el ADMIN_GENERAL crea cuentas de personal.
  emailAndPassword: { enabled: true, disableSignUp: true },

  session: {
    // Caché de sesión en cookie cifrada (JWE). Desactivar una cuenta revoca
    // sus sesiones, y getCurrentUser vuelve a comprobar isActive en la base.
    cookieCache: { enabled: true, maxAge: 5 * 60, strategy: "jwe" },
  },

  user: {
    // Campos del servidor: el navegador nunca puede enviarlos (input: false).
    additionalFields: {
      role: {
        type: ["ADMIN_GENERAL", "ADMIN_SUCURSAL", "TECNICO", "DEMO"],
        required: true,
        input: false,
      },
      branchId: { type: "string", required: false, input: false },
      isActive: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
    },
  },

  databaseHooks: {
    session: {
      create: {
        // Una cuenta desactivada no puede abrir sesión, ni siquiera por la API.
        before: async (session) => {
          if (!(await isUserActive(session.userId))) return false;
        },
      },
    },
  },

  plugins: [
    // JWT para las rutas de API: 15 minutos y solo el id del usuario.
    jwt({
      jwt: {
        expirationTime: "15m",
        definePayload: ({ user }) => ({ id: user.id }),
      },
    }),
    // Debe ir al final: aplica las cookies en Server Actions.
    nextCookies(),
  ],
});
