import "server-only";
import { exigirEquipo, type Sesion } from "@/lib/sesion";

export interface ResultadoAccion<T = undefined> {
  ok: boolean;
  mensaje: string;
  datos?: T;
}

/**
 * Para server actions del Control del agente y de Equipo: vuelve a verificar en el servidor
 * que la persona tenga sesión, fila activa en `equipo` y rol admin. Las políticas de la base
 * también lo exigen; esta revisión da un mensaje claro antes de intentar escribir.
 */
export async function sesionAdmin(): Promise<Sesion | null> {
  const s = await exigirEquipo();
  return s.rol === "admin" ? s : null;
}

export const SIN_PERMISO = { ok: false, mensaje: "Solo un administrador puede hacer este cambio." } as const;

/** Versión de reglas en hora de Bogotá: AAAA-MM-DD-hhmm. */
export function versionBogota(f: Date = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(f);
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${v("year")}-${v("month")}-${v("day")}-${v("hour")}${v("minute")}`;
}

/** Quita caracteres que alteran los filtros de PostgREST en búsquedas de texto. */
export function limpiarBusqueda(q: string): string {
  return q.replace(/[,()*%\\:"'.]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}
