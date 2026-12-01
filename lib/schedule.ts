// Horario de atención de una sucursal: un tramo por día (abre y cierra).
// Se guarda como JSON en `branch.openingSchedule` y se muestra agrupado:
// "Lun a vie, 9:00 a 18:00 · Sáb, 9:00 a 13:00".

import { z } from "zod";

/** Días ISO: 1 = lunes … 7 = domingo. */
export const WEEK_DAYS = [
  { day: 1, name: "Lunes", short: "Lun" },
  { day: 2, name: "Martes", short: "Mar" },
  { day: 3, name: "Miércoles", short: "Mié" },
  { day: 4, name: "Jueves", short: "Jue" },
  { day: 5, name: "Viernes", short: "Vie" },
  { day: 6, name: "Sábado", short: "Sáb" },
  { day: 7, name: "Domingo", short: "Dom" },
] as const;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const timeSchema = z
  .string({ error: "Ingresa la hora." })
  .regex(TIME_PATTERN, { error: "Ingresa una hora válida (HH:MM)." });

const dayScheduleSchema = z.object({
  day: z.number().int().min(1).max(7),
  opens: timeSchema,
  closes: timeSchema,
});

export type DaySchedule = z.infer<typeof dayScheduleSchema>;

function dayName(day: number): string {
  return WEEK_DAYS[day - 1]?.name ?? `Día ${day}`;
}

export const scheduleSchema = z
  .array(dayScheduleSchema)
  .min(1, { error: "Marca al menos un día de atención." })
  .superRefine((days, context) => {
    const seen = new Set<number>();
    for (const day of days) {
      if (seen.has(day.day)) {
        context.addIssue({
          code: "custom",
          message: `${dayName(day.day)} está repetido.`,
        });
      }
      seen.add(day.day);
      // "HH:MM" se compara bien como texto.
      if (day.closes <= day.opens) {
        context.addIssue({
          code: "custom",
          message: `${dayName(day.day)}: la hora de cierre debe ser después de la de apertura.`,
        });
      }
    }
  })
  .transform((days) => [...days].sort((a, b) => a.day - b.day));

/** Lee el valor JSON guardado; si no es válido, devuelve un horario vacío. */
export function parseStoredSchedule(value: unknown): DaySchedule[] {
  const result = scheduleSchema.safeParse(value);
  return result.success ? result.data : [];
}

/** "09:00" → "9:00" */
function formatTime(time: string): string {
  return time.replace(/^0(\d)/, "$1");
}

function shortName(day: number, lowercase: boolean): string {
  const short = WEEK_DAYS[day - 1]?.short ?? String(day);
  return lowercase ? short.toLowerCase() : short;
}

/** Texto legible del horario, agrupando días seguidos con las mismas horas. */
export function formatSchedule(schedule: readonly DaySchedule[]): string {
  if (schedule.length === 0) return "Sin horario registrado";

  const sorted = [...schedule].sort((a, b) => a.day - b.day);
  const groups: {
    first: number;
    last: number;
    opens: string;
    closes: string;
  }[] = [];
  for (const day of sorted) {
    const current = groups.at(-1);
    if (
      current &&
      current.last === day.day - 1 &&
      current.opens === day.opens &&
      current.closes === day.closes
    ) {
      current.last = day.day;
    } else {
      groups.push({ first: day.day, last: day.day, ...day });
    }
  }

  return groups
    .map((group) => {
      const days =
        group.first === group.last
          ? shortName(group.first, false)
          : `${shortName(group.first, false)} ${
              group.last - group.first === 1 ? "y" : "a"
            } ${shortName(group.last, true)}`;
      return `${days}, ${formatTime(group.opens)} a ${formatTime(group.closes)}`;
    })
    .join(" · ");
}
