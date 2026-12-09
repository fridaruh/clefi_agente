"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { llamarMotor } from "@/lib/motor";
import { sesionAdmin, SIN_PERMISO, type ResultadoAccion } from "../admin";

const RUTA = "/agente/canal";

/** "Revisar ahora": el motor consulta la sesión de WhatsApp y escribe en canal_estado. */
export async function revisarCanal(): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const r = await llamarMotor<{ conectado?: boolean }>("/v1/panel/canal/revisar");
  if (!r.ok) return { ok: false, mensaje: `No se pudo revisar el canal: ${r.error}` };
  revalidatePath(RUTA);
  if (r.datos?.conectado === true) return { ok: true, mensaje: "Revisión lista: WhatsApp está conectado." };
  if (r.datos?.conectado === false) return { ok: true, mensaje: "Revisión lista: WhatsApp está desconectado." };
  return { ok: true, mensaje: "Revisión lista." };
}

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha no es válida.");
const valor = z.coerce.number({ message: "Escribe un valor numérico." }).min(0, "El valor no puede ser negativo.").max(1_000_000, "El valor es demasiado alto.");

const esquemaNuevo = z.object({
  concepto: z.string().trim().min(2, "Escribe el concepto, por ejemplo Railway.").max(80),
  tipo: z.enum(["fijo_mensual", "usd_por_millon_entrada", "usd_por_millon_salida"]),
  valor_usd: valor,
  vigente_desde: fecha,
});

export async function agregarCosto(entrada: z.input<typeof esquemaNuevo>): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const p = esquemaNuevo.safeParse(entrada);
  if (!p.success) return { ok: false, mensaje: p.error.issues[0]?.message ?? "Revisa los datos." };
  const { error } = await s.supabase.from("costos_config").insert(p.data);
  if (error) return { ok: false, mensaje: "No se pudo agregar el costo. Intenta de nuevo." };
  revalidatePath(RUTA);
  return { ok: true, mensaje: "Costo agregado." };
}

const esquemaEditar = z.object({ id: z.string().uuid(), valor_usd: valor, vigente_desde: fecha });

export async function editarCosto(entrada: z.input<typeof esquemaEditar>): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const p = esquemaEditar.safeParse(entrada);
  if (!p.success) return { ok: false, mensaje: p.error.issues[0]?.message ?? "Revisa los datos." };
  const { error, count } = await s.supabase
    .from("costos_config")
    .update({ valor_usd: p.data.valor_usd, vigente_desde: p.data.vigente_desde }, { count: "exact" })
    .eq("id", p.data.id);
  if (error || !count) return { ok: false, mensaje: "No se pudo guardar el cambio." };
  revalidatePath(RUTA);
  return { ok: true, mensaje: "Costo actualizado." };
}
