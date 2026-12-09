import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { MiembroEquipo, Rol } from "@/types/db";

export interface Sesion {
  userId: string;
  miembro: MiembroEquipo;
  rol: Rol;
  supabase: Awaited<ReturnType<typeof crearClienteServidor>>;
}

/**
 * Exige sesión válida y fila activa en `equipo` (PRD 6.7 capa 4).
 * Verifica la identidad con getClaims() (nunca con getSession()).
 * Sin fila activa: cierra la sesión y manda a /sin-acceso.
 */
export const exigirEquipo = cache(async (): Promise<Sesion> => {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/ingresar");

  const { data: miembro } = await supabase
    .from("equipo")
    .select("*")
    .eq("user_id", userId)
    .eq("activo", true)
    .maybeSingle<MiembroEquipo>();

  if (!miembro) {
    await supabase.auth.signOut();
    redirect("/sin-acceso");
  }
  return { userId, miembro, rol: miembro.rol, supabase };
});

/** Exige uno de los roles indicados; si no, manda al embudo. */
export async function exigirRol(roles: Rol[]): Promise<Sesion> {
  const sesion = await exigirEquipo();
  if (!roles.includes(sesion.rol)) redirect("/embudo");
  return sesion;
}

/**
 * Para rutas API (route handlers): devuelve la sesión o null, sin redirigir.
 * La ruta debe responder 401/403 si es null o el rol no alcanza.
 */
export async function sesionApi(roles?: Rol[]): Promise<Sesion | null> {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: miembro } = await supabase
    .from("equipo").select("*").eq("user_id", userId).eq("activo", true).maybeSingle<MiembroEquipo>();
  if (!miembro) return null;
  if (roles && !roles.includes(miembro.rol)) return null;
  return { userId, miembro, rol: miembro.rol, supabase };
}
