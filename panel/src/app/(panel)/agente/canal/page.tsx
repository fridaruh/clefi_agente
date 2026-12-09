import { Encabezado } from "@/components/ui/Encabezado";
import { Kpi } from "@/components/ui/Kpi";
import { SubNavAgente } from "@/components/agente/Confirmar";
import { BotonRevisarCanal, GraficoTokens, TablaCostos } from "@/components/agente/Canal";
import { exigirRol } from "@/lib/sesion";
import { entero, fechaHora, hoyBogota, porcentaje, usd } from "@/lib/formato";
import { mesSiguiente, minutosDesde, proporcionConectado, resumenCostos } from "@/lib/costos";
import type { CanalEstado, CostoConfig, UsoModeloDiario } from "@/types/db";

export const metadata = { title: "Canal y costos · Control del agente" };

const TAREAS: Record<string, string> = {
  interpretar: "Interpretar respuestas",
  duda: "Resolver dudas",
  clasificar_razon: "Clasificar razón del No",
  otra: "Otra",
};
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;

export default async function PaginaCanal({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { supabase } = await exigirRol(["admin"]);
  const hoy = hoyBogota();
  const { mes: mesParam } = await searchParams;
  const mes = mesParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(mesParam) ? mesParam : hoy.slice(0, 7);
  const inicio = `${mes}-01`;
  const fin = mesSiguiente(mes);
  // Colombia no tiene horario de verano: los límites del mes en Bogotá son -05:00.
  const inicioTz = `${inicio}T00:00:00-05:00`;
  const finTz = `${fin}T00:00:00-05:00`;
  const hace30 = new Date(Date.now() - 30 * 864e5);

  const [ultimas, recientes, uso, costos, completos, iniciados] = await Promise.all([
    supabase.from("canal_estado").select("*").order("revisado_en", { ascending: false }).limit(72),
    supabase.from("canal_estado").select("revisado_en, conectado").gte("revisado_en", hace30.toISOString()).limit(5000),
    supabase.from("v_uso_modelo_diario").select("*").gte("dia", inicio).lt("dia", fin).order("dia"),
    supabase.from("costos_config").select("*").order("concepto").order("tipo").order("vigente_desde", { ascending: false }),
    supabase.from("diagnosticos").select("id", { count: "exact", head: true }).eq("estado", "completo").gte("completado_en", inicioTz).lt("completado_en", finTz),
    supabase.from("diagnosticos").select("id", { count: "exact", head: true }).neq("estado", "sin_consentimiento").gte("creado_en", inicioTz).lt("creado_en", finTz),
  ]);

  const revisiones = (ultimas.data ?? []) as CanalEstado[];
  const ultima = revisiones[0];
  const minutos = minutosDesde(ultima?.revisado_en);
  const historial = (recientes.data ?? []) as Pick<CanalEstado, "revisado_en" | "conectado">[];
  const p7 = proporcionConectado(historial, new Date(Date.now() - 7 * 864e5));
  const p30 = proporcionConectado(historial, hace30);

  const filas = ((uso.data ?? []) as UsoModeloDiario[]).map((u) => ({
    ...u,
    dia: String(u.dia).slice(0, 10),
    llamadas: Number(u.llamadas),
    tokens_entrada: Number(u.tokens_entrada ?? 0),
    tokens_salida: Number(u.tokens_salida ?? 0),
    fallas: Number(u.fallas),
    p95_ms: u.p95_ms == null ? null : Number(u.p95_ms),
  }));
  const listaCostos = (costos.data ?? []) as CostoConfig[];
  const resumen = resumenCostos({
    costos: listaCostos, uso: filas, mes, hoy, completos: completos.count ?? 0, iniciados: iniciados.count ?? 0,
  });

  // Por día (todas las tareas y modelos). El p95 no se puede sumar: se muestra el mayor del día.
  const porDia = new Map<string, { llamadas: number; entrada: number; salida: number; fallas: number; p95: number | null }>();
  const porTarea = new Map<string, { llamadas: number; entrada: number; salida: number; fallas: number; p95: number | null }>();
  for (const f of filas) {
    for (const [mapa, clave] of [[porDia, f.dia], [porTarea, f.tarea]] as const) {
      const a = mapa.get(clave) ?? { llamadas: 0, entrada: 0, salida: 0, fallas: 0, p95: null };
      a.llamadas += f.llamadas; a.entrada += f.tokens_entrada; a.salida += f.tokens_salida; a.fallas += f.fallas;
      if (f.p95_ms != null) a.p95 = Math.max(a.p95 ?? 0, f.p95_ms);
      mapa.set(clave, a);
    }
  }
  const tot = [...porDia.values()].reduce(
    (s, d) => ({ llamadas: s.llamadas + d.llamadas, entrada: s.entrada + d.entrada, salida: s.salida + d.salida, fallas: s.fallas + d.fallas }),
    { llamadas: 0, entrada: 0, salida: 0, fallas: 0 },
  );
  const modelos = [...new Set(filas.map((f) => f.modelo))];

  return (
    <>
      <Encabezado titulo="Control del agente" subtitulo="Estado de la conexión de WhatsApp y lo que cuesta operar el agente." />
      <SubNavAgente activa="canal" />

      {/* Estado del canal */}
      <section aria-labelledby="titulo-canal" className="tarjeta space-y-5 mb-8">
        <h2 id="titulo-canal" className="t-seccion">Estado del canal de WhatsApp</h2>
        {minutos !== null && minutos > 90 && (
          <div role="alert" className="rounded-xl border p-3" style={{ borderColor: "var(--rojo)", background: "color-mix(in srgb, var(--rojo) 6%, white)", color: "#9B1C1C" }}>
            ⚠ La última revisión fue hace {entero(minutos)} minutos: la tarea programada que revisa el canal cada hora no está corriendo. Avisa a quien administra el servidor.
          </div>
        )}
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-4">
            <span aria-hidden className="text-[56px] leading-none">{!ultima ? "⚪" : ultima.conectado ? "🟢" : "🔴"}</span>
            <div>
              <p className="t-kpi">{!ultima ? "Sin revisiones" : ultima.conectado ? "Conectado" : "Desconectado"}</p>
              <p className="t-pequeno mt-1">
                {ultima ? <>Última revisión: {fechaHora(ultima.revisado_en)} ({ultima.origen === "manual" ? "manual" : "automática"})</> : "Todavía no hay revisiones registradas."}
                {ultima?.detalle && <> · {ultima.detalle}</>}
              </p>
            </div>
          </div>
          <div className="ml-auto"><BotonRevisarCanal /></div>
        </div>

        <div>
          <p className="t-sub mb-2">Últimas {revisiones.length} revisiones (la más reciente a la derecha)</p>
          {revisiones.length ? (
            <ol className="flex flex-wrap gap-1" aria-label={`${revisiones.filter((r) => r.conectado).length} de ${revisiones.length} revisiones conectadas`}>
              {[...revisiones].reverse().map((r) => (
                <li
                  key={r.id}
                  title={`${fechaHora(r.revisado_en)}: ${r.conectado ? "conectado" : "desconectado"}`}
                  className="w-3 h-3 rounded-full"
                  style={{ background: r.conectado ? "var(--verde)" : "var(--rojo)" }}
                >
                  <span className="sr-only">{fechaHora(r.revisado_en)}: {r.conectado ? "conectado" : "desconectado"}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="t-pequeno">Sin datos.</p>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Kpi etiqueta="Tiempo conectado, últimos 7 días" valor={porcentaje(p7, 1)} definicion="Revisiones con WhatsApp conectado ÷ revisiones totales de los últimos 7 días (una revisión por hora)." />
          <Kpi etiqueta="Tiempo conectado, últimos 30 días" valor={porcentaje(p30, 1)} definicion="Revisiones con WhatsApp conectado ÷ revisiones totales de los últimos 30 días." />
        </div>
      </section>

      {/* Consumo y costos */}
      <section aria-labelledby="titulo-costos" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="titulo-costos" className="t-seccion">Consumo y costos del modelo</h2>
            <p className="t-pequeno">Periodo: {nombreMes(mes)}{mes === hoy.slice(0, 7) ? " (en curso)" : ""}{modelos.length ? ` · Modelos: ${modelos.join(", ")}` : ""}</p>
          </div>
          <form method="get" className="flex items-end gap-2">
            <label className="flex flex-col gap-1">
              <span className="t-sub">Mes</span>
              <input type="month" name="mes" defaultValue={mes} max={hoy.slice(0, 7)} className="campo" />
            </label>
            <button type="submit" className="boton-borde">Ver</button>
          </form>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi etiqueta="Costo por usuario" valor={usd(resumen.porUsuario)} definicion="(Costo variable del modelo + costos fijos del mes prorrateados) ÷ diagnósticos completos del periodo." />
          <Kpi etiqueta="Costo por diagnóstico iniciado" valor={usd(resumen.porIniciado)} definicion="(Costo variable + fijos prorrateados) ÷ diagnósticos iniciados en el periodo (sin contar quienes no dieron autorización)." />
          <Kpi etiqueta="Costo variable del modelo" valor={usd(resumen.variable)} definicion="Tokens de entrada y salida × tarifa por millón vigente cada día en la tabla de costos." />
          <Kpi etiqueta="Costos fijos prorrateados" valor={usd(resumen.fijos)} definicion="Suma de los costos fijos mensuales vigentes, repartidos por día. En el mes en curso cuenta solo los días transcurridos." />
          <Kpi etiqueta="Diagnósticos completos" valor={entero(resumen.completos)} />
          <Kpi etiqueta="Diagnósticos iniciados" valor={entero(resumen.iniciados)} />
          <Kpi etiqueta="Llamadas al modelo" valor={entero(tot.llamadas)} definicion="Suma de llamadas registradas en uso_modelo en el periodo." />
          <Kpi etiqueta="Fallas" valor={entero(tot.fallas)} definicion="Llamadas al modelo que no respondieron bien." />
        </div>

        <div className="tarjeta space-y-4">
          <h3 className="t-sub !text-[17px]">Por día</h3>
          <GraficoTokens datos={[...porDia.entries()].map(([dia, d]) => ({ dia: dia.slice(8, 10), entrada: d.entrada, salida: d.salida }))} />
          {porDia.size ? (
            <div className="overflow-x-auto">
              <table className="tabla cifra">
                <thead>
                  <tr><th>Día</th><th>Llamadas</th><th>Tokens de entrada</th><th>Tokens de salida</th><th>Fallas</th><th>Latencia p95</th></tr>
                </thead>
                <tbody>
                  {[...porDia.entries()].map(([dia, d]) => (
                    <tr key={dia}>
                      <td>{dia}</td><td>{entero(d.llamadas)}</td><td>{entero(d.entrada)}</td><td>{entero(d.salida)}</td>
                      <td style={d.fallas ? { color: "#9B1C1C", fontWeight: 500 } : undefined}>{entero(d.fallas)}</td>
                      <td>{d.p95 == null ? "–" : `${entero(d.p95)} ms`}</td>
                    </tr>
                  ))}
                  <tr className="font-medium">
                    <td>Total</td><td>{entero(tot.llamadas)}</td><td>{entero(tot.entrada)}</td><td>{entero(tot.salida)}</td><td>{entero(tot.fallas)}</td><td />
                  </tr>
                </tbody>
              </table>
              <p className="t-pequeno mt-2">La latencia p95 del día es la mayor entre tareas y modelos (el 95 % de las llamadas tardó menos que eso).</p>
            </div>
          ) : (
            <p className="t-pequeno">No hay consumo registrado en este periodo.</p>
          )}
        </div>

        {porTarea.size > 0 && (
          <div className="tarjeta">
            <h3 className="t-sub !text-[17px] mb-3">Por tarea</h3>
            <div className="overflow-x-auto">
              <table className="tabla cifra">
                <thead>
                  <tr><th>Tarea</th><th>Llamadas</th><th>Tokens de entrada</th><th>Tokens de salida</th><th>Fallas</th><th>Latencia p95 (mayor)</th></tr>
                </thead>
                <tbody>
                  {[...porTarea.entries()].map(([t, d]) => (
                    <tr key={t}>
                      <td>{TAREAS[t] ?? t}</td><td>{entero(d.llamadas)}</td><td>{entero(d.entrada)}</td><td>{entero(d.salida)}</td>
                      <td>{entero(d.fallas)}</td><td>{d.p95 == null ? "–" : `${entero(d.p95)} ms`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {Object.keys(resumen.fijosPorConcepto).length > 0 && (
          <div className="tarjeta">
            <h3 className="t-sub !text-[17px] mb-3">Costos fijos prorrateados del periodo</h3>
            <ul className="space-y-1">
              {Object.entries(resumen.fijosPorConcepto).map(([c, v]) => (
                <li key={c} className="flex justify-between max-w-md"><span>{c}</span><span className="cifra">{usd(v)}</span></li>
              ))}
            </ul>
          </div>
        )}

        <div className="tarjeta">
          <h3 className="t-sub !text-[17px] mb-3">Tarifas y costos fijos</h3>
          <TablaCostos costos={listaCostos} hoy={hoy} />
        </div>
      </section>
    </>
  );
}
