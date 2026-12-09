import "server-only";
import type { Sesion } from "@/lib/sesion";

/** Filtros del embudo y del dashboard (PRD 7.2 y 9). Viven en la URL. */
export interface Filtros {
  desde?: string; // AAAA-MM-DD, sobre completado_en
  hasta?: string;
  taller?: string; // talleres.id
  formador?: string;
  departamento?: string;
  municipio?: string;
  banda?: string;
  aliado?: string; // aliado con más match
  etapa?: string; // 1..8
  asesoria?: string; // "1"
  pendiente?: string; // "1"
  q?: string; // nombre o últimos 4 dígitos del teléfono
}

export const CLAVES_FILTRO: (keyof Filtros)[] = [
  "desde", "hasta", "taller", "formador", "departamento", "municipio", "banda", "aliado", "etapa", "asesoria", "pendiente", "q",
];

type Params = Record<string, string | string[] | undefined>;

export function leerFiltros(params: Params): Filtros {
  const f: Filtros = {};
  for (const k of CLAVES_FILTRO) {
    const v = params[k];
    const valor = Array.isArray(v) ? v[0] : v;
    if (valor && valor.trim()) f[k] = valor.trim();
  }
  return f;
}

const seguro = (s: string) => s.replace(/[,()*%\\]/g, " ").trim();

/**
 * Aplica los filtros a una consulta sobre v_beneficiarios.
 * Uso: aplicarFiltros(supabase.from("v_beneficiarios").select("*"), filtros)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function aplicarFiltros<Q extends { [k: string]: any }>(consulta: Q, f: Filtros): Q {
  let c = consulta;
  if (f.desde) c = c.gte("completado_en", `${f.desde}T00:00:00-05:00`);
  if (f.hasta) c = c.lte("completado_en", `${f.hasta}T23:59:59-05:00`);
  if (f.taller) c = c.eq("taller_id", f.taller);
  if (f.formador) c = c.eq("formador", f.formador);
  if (f.departamento) c = c.eq("departamento", f.departamento);
  if (f.municipio) c = c.eq("municipio", f.municipio);
  if (f.banda) c = c.eq("banda", f.banda);
  if (f.aliado) c = c.eq("aliado_top", f.aliado);
  if (f.etapa) c = c.eq("etapa_orden", Number(f.etapa));
  if (f.asesoria === "1") c = c.eq("requiere_asesoria", true);
  if (f.pendiente === "1") c = c.eq("enlace_pendiente", true);
  if (f.q) {
    const q = seguro(f.q);
    if (/^\d{4}$/.test(q)) c = c.like("telefono", `%${q}`);
    else if (q) c = c.ilike("nombre", `%${q}%`);
  }
  return c;
}

export interface OpcionesFiltro {
  talleres: { id: string; nombre: string }[];
  formadores: string[];
  departamentos: string[];
  municipios: string[];
  aliados: { id: string; nombre: string }[];
}

/** Valores posibles de cada filtro, ya limitados por RLS a lo que la persona puede ver. */
export async function cargarOpcionesFiltro(supabase: Sesion["supabase"]): Promise<OpcionesFiltro> {
  const [talleres, aliados, valores] = await Promise.all([
    supabase.from("talleres").select("id, codigo_qr, municipio, fecha").order("fecha", { ascending: false }),
    supabase.from("aliados").select("id, nombre").order("prioridad"),
    supabase.from("v_beneficiarios").select("formador, departamento, municipio").limit(10000),
  ]);
  const unicos = (k: "formador" | "departamento" | "municipio") =>
    [...new Set((valores.data ?? []).map((r) => r[k]).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "es"));
  return {
    talleres: (talleres.data ?? []).map((t) => ({
      id: t.id,
      nombre: [t.codigo_qr, t.municipio].filter(Boolean).join(" · "),
    })),
    formadores: unicos("formador"),
    departamentos: unicos("departamento"),
    municipios: unicos("municipio"),
    aliados: aliados.data ?? [],
  };
}
