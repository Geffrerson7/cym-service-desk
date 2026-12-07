"use client";

import { type Dispatch, type SetStateAction, useId } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { type DaySchedule, WEEK_DAYS } from "@/lib/schedule";

type DayState = { enabled: boolean; opens: string; closes: string };

/** Estado del campo: los 7 días, marcados o no, con sus horas. */
export type ScheduleState = Record<number, DayState>;

const DEFAULT_OPENS = "09:00";
const DEFAULT_CLOSES = "18:00";

const TIME_INPUT =
  "min-h-11 w-full min-w-0 rounded-lg border border-line bg-card px-2 font-mono text-sm text-fg focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring aria-invalid:focus-visible:border-danger aria-invalid:focus-visible:ring-danger focus-visible:outline-none";

export function scheduleStateFrom(
  schedule: readonly DaySchedule[],
): ScheduleState {
  const state: ScheduleState = {};
  for (const { day } of WEEK_DAYS) {
    const saved = schedule.find((entry) => entry.day === day);
    state[day] = saved
      ? { enabled: true, opens: saved.opens, closes: saved.closes }
      : { enabled: false, opens: DEFAULT_OPENS, closes: DEFAULT_CLOSES };
  }
  return state;
}

/** Días marcados, en el formato que valida `scheduleSchema`. */
export function scheduleFromState(state: ScheduleState): DaySchedule[] {
  return WEEK_DAYS.flatMap(({ day }) => {
    const entry = state[day];
    return entry?.enabled
      ? [{ day, opens: entry.opens, closes: entry.closes }]
      : [];
  });
}

/**
 * Horario de atención por día: una casilla por día y, si está marcada,
 * dos <input type="time"> (abre y cierra). Envía day-N, opens-N y closes-N.
 */
export function ScheduleField({
  days,
  onChange: setDays,
  error,
  disabled = false,
}: {
  /** Controlado por el formulario, que necesita saber si el horario es válido. */
  days: ScheduleState;
  onChange: Dispatch<SetStateAction<ScheduleState>>;
  error?: string;
  disabled?: boolean;
}) {
  const errorId = useId();
  const enabledDays = WEEK_DAYS.filter(({ day }) => days[day]?.enabled);

  function update(day: number, changes: Partial<DayState>) {
    setDays((current) => ({
      ...current,
      [day]: { ...(current[day] as DayState), ...changes },
    }));
  }

  /** Copia las horas del primer día marcado a los demás días marcados. */
  function copyFirstToEnabled() {
    const first = enabledDays[0];
    if (!first) return;
    const { opens, closes } = days[first.day] as DayState;
    setDays((current) => {
      const next = { ...current };
      for (const { day } of enabledDays) {
        next[day] = { ...(next[day] as DayState), opens, closes };
      }
      return next;
    });
  }

  return (
    <fieldset
      aria-describedby={error ? errorId : undefined}
      aria-invalid={error ? true : undefined}
      className="flex flex-col gap-1"
    >
      <legend className="mb-1.5 text-sm font-medium text-fg">
        Horario de atención
      </legend>
      <p className="mb-1 text-sm text-fg-muted">
        Marca los días que atiende la sucursal y su horario.
      </p>

      <ul className="flex flex-col divide-y divide-line rounded-lg border border-line px-3">
        {WEEK_DAYS.map(({ day, name }) => {
          const state = days[day] as DayState;
          return (
            <li
              key={day}
              className="grid grid-cols-1 gap-1 py-1 sm:grid-cols-[6.5rem_1fr] sm:items-center"
            >
              <Checkbox
                name={`day-${day}`}
                checked={state.enabled}
                disabled={disabled}
                onChange={(event) =>
                  update(day, { enabled: event.target.checked })
                }
              >
                {name}
              </Checkbox>
              {state.enabled ? (
                <div className="flex items-center gap-2 pb-1 sm:pb-0">
                  <input
                    type="time"
                    name={`opens-${day}`}
                    aria-label={`${name}: abre`}
                    value={state.opens}
                    required
                    disabled={disabled}
                    onChange={(event) =>
                      update(day, { opens: event.target.value })
                    }
                    className={TIME_INPUT}
                  />
                  <span className="text-sm text-fg-muted">a</span>
                  <input
                    type="time"
                    name={`closes-${day}`}
                    aria-label={`${name}: cierra`}
                    value={state.closes}
                    required
                    disabled={disabled}
                    onChange={(event) =>
                      update(day, { closes: event.target.value })
                    }
                    className={TIME_INPUT}
                  />
                </div>
              ) : (
                <p className="pb-1 text-sm text-fg-muted sm:pb-0">Cerrado</p>
              )}
            </li>
          );
        })}
      </ul>

      {enabledDays.length > 1 ? (
        <div>
          <Button
            variant="ghost"
            onClick={copyFirstToEnabled}
            disabled={disabled}
            className="-ml-2"
          >
            Copiar el horario de {enabledDays[0]?.name.toLowerCase()} a los días
            marcados
          </Button>
        </div>
      ) : null}

      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
