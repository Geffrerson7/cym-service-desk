import { prisma } from "@/db/prisma";

/**
 * Registra un intento para `key` y devuelve cuántos lleva en la ventana actual.
 * Es atómico (un solo INSERT ... ON CONFLICT), así que funciona aunque Vercel
 * atienda las peticiones en instancias distintas.
 */
export async function hitRateLimit(
  key: string,
  windowSeconds: number,
): Promise<number> {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "rate_limit" ("key", "count", "windowStart")
    VALUES (${key}, 1, now())
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "rate_limit"."windowStart" < now() - make_interval(secs => ${windowSeconds}::double precision)
        THEN 1
        ELSE "rate_limit"."count" + 1
      END,
      "windowStart" = CASE
        WHEN "rate_limit"."windowStart" < now() - make_interval(secs => ${windowSeconds}::double precision)
        THEN now()
        ELSE "rate_limit"."windowStart"
      END
    RETURNING "count"
  `;
  return rows[0]?.count ?? 1;
}

export async function resetRateLimit(key: string): Promise<void> {
  await prisma.rateLimit.deleteMany({ where: { key } });
}
