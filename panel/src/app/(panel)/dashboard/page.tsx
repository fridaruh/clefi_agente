import Link from "next/link";
import { Suspense } from "react";
import { FiltrosBarra } from "@/components/filtros/FiltrosBarra";
import { Encabezado } from "@/components/ui/Encabezado";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { Ayuda } from "@/components/ui/Ayuda";
import { Bloque, Cifra } from "@/components/dashboard/Bloque";
import { DecoracionL } from "@/components/dashboard/DecoracionL";
import { TablaDatos } from "@/components/dashboard/TablaDatos";
import { BarrasHorizontales, BarrasSemaforo, TendenciaMovilidad } from "@/components/dashboard/Graficos";
import { CLAVES_FILTRO, cargarOpcionesFiltro, leerFiltros } from "@/lib/filtros";
import { decimal, entero, fecha, porcentaje } from "@/lib/formato";
import { exigirEquipo } from "@/lib/sesion";
import { AGRUPACIONES, cargarDashboard, type Agrupar } from "./datos";

export const metadata = { title: "Dashboard de impacto | Panel Clefi" };

type Params = Record<string, string | string[] | undefined>;

const DEF = {
  movilidad:
    "De las personas cuya primera versión completa del diagnóstico fue 🟡 y que tienen 2 o más versiones completas, el porcentaje cuya versión más reciente es 🟢. Fuente: vista v_movilidad. Cuenta personas, no diagnósticos, y respeta los filtros de la pantalla.",
  repeticion:
    "De las personas cuya primera versión completa fue 🟡, el porcentaje que completó al menos una versión más.",
  cambio:
    "Promedio de (puntaje de la versión más reciente menos puntaje de la primera versión) entre las personas que empezaron en 🟡 y repitieron el diagnóstico. El puntaje lo calcula el motor; el panel solo promedia.",
  resueltos:
    "Detalles que figuraban en una versión completa y ya no aparecen en la versión siguiente de la misma persona. Se cuenta una vez por persona y versión. Fuente: vista v_detalles_resueltos.",
  tendencia:
    "La misma movilidad, calculada por mes de la versión más reciente de cada persona (hora de Bogotá). Cada barra usa solo a las personas cuya última versión completa cayó en ese mes.",
  personas: "Personas con diagnóstico vigente (su versión completa más reciente) dentro de los filtros elegidos.",
  semaforo:
    "Personas con diagnóstico vigente por semáforo, agrupadas por taller, formador o municipio. Formador sale del taller; si la persona se registró sin taller se usa el taller que declaró, y quienes llegaron por su cuenta van como Por su cuenta. Municipio sale de la respuesta de la persona. Se muestran los 20 grupos más grandes y el resto se suma en Otros.",
  embudo:
    "Una persona en la etapa N cuenta en todas las etapas anteriores o iguales a N. Excepción de la Ruta 2: quien recibe enlace sin tener match con 0 requisitos faltantes salta la etapa 3 y no cuenta en ella. El % de paso compara cada etapa con la anterior; para la etapa 4 la comparación es con quienes llegaron a la 3 más quienes la saltaron por la Ruta 2, así nunca supera 100 %.",
  conversion:
    "Conversión enlace a intención: personas que respondieron Sí a ¿Vas a solicitarlo? dividido entre personas con al menos un enlace en estado enviado. Los avisos de enlace pendiente se cuentan aparte, porque la persona todavía no tiene un enlace que usar.",
  razonesNo:
    "Razones que dieron las personas que respondieron No a ¿Vas a solicitarlo? Las 7 razones del flujo 1 más Otra razón (texto libre). Cuenta personas con envío en intención No, ordenadas de mayor a menor.",
  ruta2:
    "Razón en texto libre que dio la persona cuando dijo que no podía conseguir los detalles pendientes (Ruta 2 y requisito de aliado). Se muestran las 20 más recientes porque no hay una clasificación guardada.",
  completos:
    "Diagnósticos completos entre consentimientos aceptados. Cuenta diagnósticos (una persona puede tener varias versiones). Los filtros de fecha usan el día en que se inició el diagnóstico.",
  tiempo:
    "Promedio de (completado_en menos creado_en) en los diagnósticos completos. Si alguien deja la conversación abierta horas, el promedio sube; por eso se muestra también la mediana.",
  satisfaccion:
    "Promedio de la calificación de 1 a 5 de la pregunta de satisfacción (#3023), entre las personas dentro de los filtros que respondieron.",
  sinConsentimiento:
    "Registros que no aceptaron el tratamiento de datos. Solo se muestra el total: no se ve ningún dato de esas personas. No cambia con los filtros.",
  abandono:
    "Diagnósticos en estado abandonado agrupados por la pregunta en la que se quedaron (pregunta_actual), con el texto de la pregunta. Los filtros por persona (formador, municipio, semáforo, aliado...) solo cuentan a quienes ya tienen un diagnóstico completo.",
  frecuentes:
    "Detalles que aparecen en el resultado vigente de cada persona, de mayor a menor. El porcentaje es sobre las personas dentro de los filtros.",
} as const;

export default async function PaginaDashboard({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const sesion = await exigirEquipo();
  const filtros = leerFiltros(params);
  const agrupar: Agrupar = (AGRUPACIONES.find((a) => a.id === params.agrupar)?.id ?? "taller") as Agrupar;

  const [datos, opciones] = await Promise.all([cargarDashboard(sesion, filtros), cargarOpcionesFiltro(sesion.supabase)]);

  // Enlaces: conservan los filtros activos.
  const base = new URLSearchParams();
  for (const k of CLAVES_FILTRO) if (k !== "etapa" && k !== "q" && filtros[k]) base.set(k, filtros[k] as string);
  const hrefCsv = (bloque?: string) => {
    const p = new URLSearchParams(base);
    if (bloque) p.set("bloque", bloque);
    return `/api/exportar/dashboard?${p.toString()}`;
  };
  const hrefAgrupar = (a: Agrupar) => {
    const p = new URLSearchParams(base);
    p.set("agrupar", a);
    return `/dashboard?${p.toString()}`;
  };

  const m = datos.movilidad;
  const sem = datos.semaforo[agrupar];
  const nombreAgrupar = AGRUPACIONES.find((a) => a.id === agrupar)?.nombre ?? "Taller";
  const ap = datos.apoyo;
  const dg = ap.diagnosticos;

  return (
    <div className="relative">
      <DecoracionL />
      <div className="relative z-10">
        <Encabezado titulo="Dashboard de impacto" subtitulo="Cifras del equipo Clefi y para los reportes. Usa los mismos filtros del embudo.">
          <a href={hrefCsv()} className="boton-primario" download>Descargar reporte</a>
          <button type="button" className="boton-borde" disabled title="Disponible en la fase 4">PDF (próximamente)</button>
        </Encabezado>

        <Suspense fallback={<div className="tarjeta !p-4 h-[82px]" aria-hidden />}>
          <FiltrosBarra opciones={opciones} ocultar={["etapa", "q"]} />
        </Suspense>

        {datos.personas === 0 ? (
          <div className="mt-6">
            <EstadoVacio titulo="Aún no hay diagnósticos con estos filtros" texto="Prueba con otro rango de fechas o quita algún filtro." />
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-6">
            {/* 9.1 Métrica estrella */}
            <Bloque id="movilidad" titulo="Movilidad 🟡 → 🟢" hrefCsv={hrefCsv("movilidad")} definicion={DEF.movilidad}>
              <div className="grid gap-6 lg:grid-cols-[minmax(260px,1fr)_2fr]">
                <div className="flex flex-col gap-4">
                  <div>
                    <p
                      className="font-extrabold text-azul-oscuro"
                      style={{ fontSize: 64, lineHeight: "68px", fontVariantNumeric: "normal" }}
                      aria-label={`Movilidad: ${porcentaje(m.movilidad, 1)}`}
                    >
                      {porcentaje(m.movilidad, 1)}
                    </p>
                    <p className="mt-1">
                      {m.movilidad === null
                        ? "Aún no hay personas que empezaron en 🟡 y repitieron el diagnóstico."
                        : `${entero(m.llegaronVerde)} de ${entero(m.repitieron)} personas que empezaron en 🟡 y repitieron el diagnóstico hoy están en 🟢.`}
                    </p>
                  </div>
                  <dl className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-linea p-3">
                      <dt className="flex items-center gap-1 t-pequeno text-ceniza">Tasa de repetición <Ayuda texto={DEF.repeticion} /></dt>
                      <dd className="t-kpi !text-[28px] !leading-8">{porcentaje(m.repeticion, 1)}</dd>
                      <dd className="t-pequeno">{entero(m.repitieron)} de {entero(m.empezaronAmarillo)} que empezaron en 🟡</dd>
                    </div>
                    <div className="rounded-xl border border-linea p-3">
                      <dt className="flex items-center gap-1 t-pequeno text-ceniza">Cambio medio de puntaje <Ayuda texto={DEF.cambio} /></dt>
                      <dd className="t-kpi !text-[28px] !leading-8">
                        {m.cambioMedioPuntaje === null ? "–" : `${m.cambioMedioPuntaje > 0 ? "+" : ""}${decimal(m.cambioMedioPuntaje)}`}
                      </dd>
                      <dd className="t-pequeno">entre quienes repitieron</dd>
                    </div>
                  </dl>
                  <p className="t-pequeno flex items-center gap-1">
                    {entero(datos.personas)} personas en la vista <Ayuda texto={DEF.personas} />
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-1 mb-1">
                    <h3 className="t-sub">Tendencia mensual</h3>
                    <Ayuda texto={DEF.tendencia} />
                  </div>
                  {datos.tendencia.length ? (
                    <>
                      <TendenciaMovilidad datos={datos.tendencia} />
                      <TablaDatos
                        resumen="Ver tabla de la tendencia"
                        columnas={["Mes", "Personas en la base", "Hoy en 🟢", "Movilidad"]}
                        filas={datos.tendencia.map((t) => [t.etiqueta, entero(t.base), entero(t.verdes), porcentaje(t.movilidad, 1)])}
                      />
                    </>
                  ) : (
                    <p className="t-pequeno py-8">Todavía no hay meses con personas que hayan repetido el diagnóstico.</p>
                  )}
                </div>
              </div>

              <div className="mt-6">
                <div className="flex items-center gap-1 mb-1">
                  <h3 className="t-sub">Detalles más resueltos</h3>
                  <Ayuda texto={DEF.resueltos} />
                </div>
                {datos.detallesResueltos.length ? (
                  <BarrasHorizontales
                    nombreSerie="Personas que lo resolvieron"
                    datos={datos.detallesResueltos.map((r) => ({ etiqueta: r.nombre, valor: r.n }))}
                  />
                ) : (
                  <p className="t-pequeno py-4">Aún no hay detalles resueltos entre versiones consecutivas.</p>
                )}
              </div>
            </Bloque>

            {/* 9.2 Semáforo */}
            <Bloque
              id="semaforo"
              titulo="Distribución del semáforo"
              definicion={DEF.semaforo}
              hrefCsv={hrefCsv("semaforo")}
              acciones={
                <nav aria-label="Agrupar por" className="inline-flex rounded-xl border border-linea overflow-hidden">
                  {AGRUPACIONES.map((a) => (
                    <Link
                      key={a.id}
                      href={hrefAgrupar(a.id)}
                      scroll={false}
                      aria-current={a.id === agrupar ? "true" : undefined}
                      className={`px-3 py-1.5 text-[14px] font-medium ${a.id === agrupar ? "bg-azul-oscuro text-white" : "bg-white text-azul-oscuro"}`}
                    >
                      {a.nombre}
                    </Link>
                  ))}
                </nav>
              }
            >
              <p className="t-pequeno mb-2">
                Por {nombreAgrupar.toLowerCase()}
                {sem.omitidos > 0 ? `. Los ${sem.omitidos} grupos más pequeños se suman en Otros.` : "."}
              </p>
              <BarrasSemaforo datos={sem.grupos} />
              <TablaDatos
                abierta
                resumen="Tabla de conteos y porcentajes"
                columnas={[nombreAgrupar, "🟢 Listo", "🟡 Acompañamiento", "🔴 No apto", "Total"]}
                filas={sem.grupos.map((g) => [
                  g.grupo,
                  `${entero(g.verde)} (${porcentaje(g.total ? g.verde / g.total : null)})`,
                  `${entero(g.amarillo)} (${porcentaje(g.total ? g.amarillo / g.total : null)})`,
                  `${entero(g.rojo)} (${porcentaje(g.total ? g.rojo / g.total : null)})`,
                  entero(g.total),
                ])}
              />
            </Bloque>

            {/* 9.3 Embudo */}
            <Bloque id="embudo" titulo="Conversión a solicitud" definicion={DEF.embudo} hrefCsv={hrefCsv("embudo")}>
              <BarrasHorizontales
                nombreSerie="Personas"
                anchoEtiqueta={230}
                datos={datos.embudo.map((e) => ({
                  etiqueta: `${e.orden}. ${e.nombre}`,
                  valor: e.n,
                  sub: e.paso === null ? undefined : `${porcentaje(e.paso)} de paso`,
                  detalle: [
                    e.paso === null ? "Etapa de partida" : `Paso desde la etapa anterior: ${porcentaje(e.paso, 1)}`,
                    `Sobre el diagnóstico completo: ${porcentaje(e.sobreInicio, 1)}`,
                  ],
                }))}
              />
              <TablaDatos
                resumen="Ver tabla del embudo"
                columnas={["Etapa", "Personas", "% de paso", "% sobre el inicio"]}
                filas={datos.embudo.map((e) => [`${e.orden}. ${e.nombre}`, entero(e.n), porcentaje(e.paso, 1), porcentaje(e.sobreInicio, 1)])}
              />

              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Cifra
                  etiqueta="Conversión enlace a intención"
                  valor={porcentaje(datos.conversion.conversion, 1)}
                  nota={`${entero(datos.conversion.dijeronSi)} de ${entero(datos.conversion.conEnlace)} personas con enlace enviado dijeron Sí`}
                  definicion={DEF.conversion}
                />
                <Cifra
                  etiqueta="Dijeron No"
                  valor={entero(datos.conversion.dijeronNo)}
                  nota={`${entero(datos.conversion.sinRespuesta)} sin respuesta todavía`}
                  definicion="Personas con enlace enviado cuya respuesta a ¿Vas a solicitarlo? fue No. Quien dijo Sí con otro aliado no se cuenta aquí."
                />
                <Cifra
                  etiqueta="Enlace pendiente (aparte)"
                  valor={entero(datos.conversion.pendientes)}
                  nota="Aún no tienen un enlace que usar"
                  definicion="Personas con un aviso de enlace pendiente: el aliado todavía no tiene URL. No entran en la conversión."
                />
              </div>
            </Bloque>

            {/* 9.4 Razones */}
            <Bloque id="razones" titulo="Razones del No" definicion={DEF.razonesNo} hrefCsv={hrefCsv("razones")}>
              {datos.razonesNo.length ? (
                <>
                  <BarrasHorizontales
                    nombreSerie="Personas"
                    anchoEtiqueta={290}
                    maxCaracteres={40}
                    datos={datos.razonesNo.map((r) => ({
                      etiqueta: r.etiqueta,
                      valor: r.n,
                      detalle: [`${porcentaje(datos.totalNo ? r.n / datos.totalNo : null, 1)} de quienes dijeron No`],
                    }))}
                  />
                  <TablaDatos
                    resumen="Ver tabla de razones"
                    columnas={["Razón", "Personas", "%"]}
                    filas={datos.razonesNo.map((r) => [r.etiqueta, entero(r.n), porcentaje(datos.totalNo ? r.n / datos.totalNo : null, 1)])}
                  />
                </>
              ) : (
                <p className="t-pequeno py-4">Todavía nadie respondió No después de recibir un enlace.</p>
              )}

              <div className="mt-6">
                <div className="flex items-center gap-1 mb-2">
                  <h3 className="t-sub">Razones para no conseguir los detalles (Ruta 2)</h3>
                  <Ayuda texto={DEF.ruta2} />
                </div>
                {datos.ruta2.recientes.length ? (
                  <>
                    <p className="t-pequeno mb-2">
                      {entero(datos.ruta2.total)} respuestas en total; se muestran las {entero(datos.ruta2.recientes.length)} más recientes.
                    </p>
                    <ul className="divide-y divide-linea">
                      {datos.ruta2.recientes.map((r, i) => (
                        <li key={i} className="py-2 flex flex-wrap gap-x-4">
                          <span className="t-pequeno w-28 shrink-0">{fecha(r.fecha)}</span>
                          <span className="flex-1 min-w-[200px]">{r.razon}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="t-pequeno py-2">Aún no hay respuestas de la Ruta 2.</p>
                )}
              </div>
            </Bloque>

            {/* 9.5 Indicadores de apoyo */}
            <Bloque id="apoyo" titulo="Indicadores de apoyo" hrefCsv={hrefCsv("apoyo")}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Cifra
                  etiqueta="Completos / consentimientos"
                  valor={`${entero(dg.completos)} / ${entero(dg.consentimientos)}`}
                  nota={dg.tasaCompletado === null ? undefined : `${porcentaje(dg.tasaCompletado, 1)} completó el diagnóstico`}
                  definicion={DEF.completos}
                />
                <Cifra
                  etiqueta="Tiempo medio para completar"
                  valor={dg.minutosMedio === null ? "–" : `${decimal(dg.minutosMedio, 1)} min`}
                  nota={dg.minutosMediana === null ? undefined : `Mediana: ${decimal(dg.minutosMediana, 1)} min`}
                  definicion={DEF.tiempo}
                />
                <Cifra
                  etiqueta="Satisfacción promedio"
                  valor={ap.satisfaccion.promedio === null ? "–" : `${decimal(ap.satisfaccion.promedio)} / 5`}
                  nota={`${entero(ap.satisfaccion.respuestas)} respuestas`}
                  definicion={DEF.satisfaccion}
                />
                <Cifra
                  etiqueta="Registros sin consentimiento"
                  valor={entero(ap.sinConsentimiento)}
                  nota="Solo el total, sin datos de las personas"
                  definicion={DEF.sinConsentimiento}
                />
              </div>

              <div className="mt-6 grid gap-8 xl:grid-cols-2">
                <div>
                  <div className="flex items-center gap-1 mb-1">
                    <h3 className="t-sub">Abandono por pregunta</h3>
                    <Ayuda texto={DEF.abandono} />
                  </div>
                  {ap.abandono.length ? (
                    <BarrasHorizontales
                      color="azul-claro"
                      nombreSerie="Personas que abandonaron"
                      datos={ap.abandono.slice(0, 10).map((a) => ({ etiqueta: a.texto, valor: a.n }))}
                    />
                  ) : (
                    <p className="t-pequeno py-4">No hay diagnósticos abandonados.</p>
                  )}
                  {ap.abandono.length > 10 && (
                    <p className="t-pequeno">Se muestran las 10 preguntas con más abandonos de {entero(ap.abandono.length)}. El CSV trae todas.</p>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-1 mb-1">
                    <h3 className="t-sub">Detalles más frecuentes</h3>
                    <Ayuda texto={DEF.frecuentes} />
                  </div>
                  {ap.detallesFrecuentes.length ? (
                    <BarrasHorizontales
                      nombreSerie="Personas"
                      datos={ap.detallesFrecuentes.map((f) => ({
                        etiqueta: f.nombre,
                        valor: f.n,
                        detalle: [`${porcentaje(f.proporcion, 1)} de las personas`],
                      }))}
                    />
                  ) : (
                    <p className="t-pequeno py-4">No hay detalles pendientes en los resultados vigentes.</p>
                  )}
                </div>
              </div>
              {datos.filtroPersonaActivo && (
                <p className="t-pequeno mt-4">
                  Con filtros por persona, los indicadores de diagnóstico cuentan solo a quienes ya tienen un diagnóstico completo.
                </p>
              )}
            </Bloque>
          </div>
        )}
      </div>
    </div>
  );
}
