import Link from "next/link";
import { Encabezado } from "@/components/ui/Encabezado";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { SubNavAgente } from "@/components/agente/Confirmar";
import { diferencias } from "@/components/agente/diferencias";
import { exigirRol } from "@/lib/sesion";
import { entero, fechaHora } from "@/lib/formato";
import type { AuditoriaConfig } from "@/types/db";

export const metadata = { title: "Historial de cambios · Control del agente" };

const POR_PAGINA = 50;
const TABLAS: Record<string, string> = {
  plantillas_resultado: "Plantilla del resultado",
  contenidos_detalle: "Contenidos por detalle",
  preguntas: "Preguntas y puntajes",
  requisitos_aliado: "Requisitos de aliados",
  aliados: "Aliados",
  costos_config: "Costos",
  equipo: "Equipo",
  revelar_documento: "Documento revelado",
};

export default async function PaginaHistorial({ searchParams }: { searchParams: Promise<{ pagina?: string; tabla?: string }> }) {
  const { supabase } = await exigirRol(["admin"]);
  const sp = await searchParams;
  const pagina = Math.max(1, Number.parseInt(sp.pagina ?? "1", 10) || 1);
  const tabla = sp.tabla && TABLAS[sp.tabla] ? sp.tabla : "";

  let consulta = supabase.from("auditoria_config").select("*", { count: "exact" }).order("creado_en", { ascending: false }).order("id", { ascending: false });
  if (tabla) consulta = consulta.eq("tabla", tabla);
  const [{ data, count }, { data: equipo }] = await Promise.all([
    consulta.range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1),
    supabase.from("equipo").select("user_id, nombre"),
  ]);
  const filas = (data ?? []) as AuditoriaConfig[];
  const nombres = new Map(((equipo ?? []) as { user_id: string; nombre: string }[]).map((e) => [e.user_id, e.nombre]));
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const enlace = (n: number) => `/agente/historial?${new URLSearchParams({ ...(tabla ? { tabla } : {}), pagina: String(n) })}`;

  return (
    <>
      <Encabezado titulo="Control del agente" subtitulo="Quién cambió qué y cuándo, con el valor anterior y el nuevo." />
      <SubNavAgente activa="historial" />
      <form method="get" className="flex flex-wrap items-end gap-2 mb-4">
        <label className="flex flex-col gap-1">
          <span className="t-sub">Qué se cambió</span>
          <select name="tabla" defaultValue={tabla} className="campo min-w-[240px]">
            <option value="">Todo</option>
            {Object.entries(TABLAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <button type="submit" className="boton-borde">Filtrar</button>
        <span className="t-pequeno ml-auto">{entero(total)} cambios</span>
      </form>

      {!filas.length ? (
        <EstadoVacio titulo="Aún no hay cambios registrados" texto="Cuando alguien edite la configuración, aparecerá aquí." />
      ) : (
        <div className="tarjeta !p-0 overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr><th>Cuándo</th><th>Quién</th><th>Qué</th><th>Registro</th><th>Cambios</th></tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const accion = f.tabla === "revelar_documento" ? "revelar" : !f.antes ? "creado" : !f.despues ? "borrado" : "editado";
                const difs = f.tabla === "revelar_documento" ? [] : diferencias(f.antes, f.despues);
                return (
                  <tr key={f.id} className="align-top">
                    <td className="py-3 whitespace-nowrap">{fechaHora(f.creado_en)}</td>
                    <td className="py-3">{f.usuario ? (nombres.get(f.usuario) ?? "Persona fuera del equipo") : "Agente o sistema"}</td>
                    <td className="py-3">
                      {TABLAS[f.tabla] ?? f.tabla}
                      <span className="block t-pequeno">{accion === "revelar" ? "Vio el documento completo" : accion === "creado" ? "Creado" : accion === "borrado" ? "Borrado" : "Editado"}</span>
                    </td>
                    <td className="py-3"><code className="text-[13px] break-all">{f.registro_id}</code></td>
                    <td className="py-3 min-w-[320px]">
                      {f.tabla === "revelar_documento" ? (
                        <span className="t-pequeno !font-normal">Se mostró el número de documento de esta persona.</span>
                      ) : difs.length ? (
                        <details>
                          <summary className="cursor-pointer text-azul-oscuro">{difs.length} {difs.length === 1 ? "campo" : "campos"}: {difs.slice(0, 3).map((d) => d.campo).join(", ")}{difs.length > 3 ? "…" : ""}</summary>
                          <dl className="mt-2 space-y-2">
                            {difs.map((d) => (
                              <div key={d.campo} className="text-[13.5px]">
                                <dt className="font-medium text-azul-oscuro">{d.campo}</dt>
                                <dd className="grid gap-1 sm:grid-cols-2">
                                  <span className="rounded px-2 py-1 whitespace-pre-wrap break-words" style={{ background: "color-mix(in srgb, var(--rojo) 8%, white)" }}>
                                    <span className="sr-only">Antes: </span>{d.antes}
                                  </span>
                                  <span className="rounded px-2 py-1 whitespace-pre-wrap break-words" style={{ background: "color-mix(in srgb, var(--verde) 12%, white)" }}>
                                    <span className="sr-only">Después: </span>{d.despues}
                                  </span>
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      ) : (
                        <span className="t-pequeno">Sin diferencias visibles</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="t-pequeno mt-2">En cada cambio, a la izquierda el valor anterior y a la derecha el nuevo.</p>

      {paginas > 1 && (
        <nav aria-label="Paginación" className="flex items-center gap-3 mt-4">
          {pagina > 1 ? <Link className="boton-borde" href={enlace(pagina - 1)}>Anterior</Link> : <span className="boton-borde opacity-50" aria-disabled>Anterior</span>}
          <span className="t-pequeno">Página {pagina} de {paginas}</span>
          {pagina < paginas ? <Link className="boton-borde" href={enlace(pagina + 1)}>Siguiente</Link> : <span className="boton-borde opacity-50" aria-disabled>Siguiente</span>}
        </nav>
      )}
    </>
  );
}
