import { RegistrarEtapa } from "@/components/embudo/RegistrarEtapa";
import { BotonEnviarEnlace } from "@/components/embudo/BotonEnviarEnlace";
import { ETAPAS_SEGUIMIENTO, GRUPOS_MATCH } from "@/lib/catalogo";
import { fecha, fechaHora } from "@/lib/formato";
import type { Aliado, EnvioEnlace, MatchAliado, RequisitoAliado, Ruta2, SeguimientoCredito } from "@/types/db";
import { nombreDetalle, type ContenidoFicha } from "./tipos";

interface Props {
  participanteId: string;
  aliados: Aliado[];
  matches: Record<string, MatchAliado>;
  requisitos: Pick<RequisitoAliado, "id" | "aliado_id" | "clave" | "nombre_persona" | "orden">[];
  envios: EnvioEnlace[];
  seguimiento: SeguimientoCredito[];
  ruta2: (Ruta2 & { version: number })[];
  versionVigente: number;
  contenidos: Record<string, ContenidoFicha>;
  puedeActuar: boolean;
  aliadoSugerido: string | null;
  hoy: string;
}

const nombreEtapa = (id: string) => ETAPAS_SEGUIMIENTO.find((e) => e.id === id)?.nombre ?? id;
const si = (v: boolean | null) => (v === null ? "Sin respuesta" : v ? "Sí" : "No");

export function TabAliados({
  participanteId, aliados, matches, requisitos, envios, seguimiento, ruta2, versionVigente, contenidos, puedeActuar, aliadoSugerido, hoy,
}: Props) {
  const nombreAliado = (id: string) => aliados.find((a) => a.id === id)?.nombre ?? id;
  const opcionesAliado = aliados.map((a) => ({ id: a.id, nombre: a.nombre }));

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="al-tarjetas">
        <h2 id="al-tarjetas" className="t-seccion mb-1">Aliados activos</h2>
        <p className="t-pequeno mb-4">Requisitos de la versión {versionVigente} del diagnóstico, con los nombres que ve la persona.</p>
        {aliados.length === 0 ? (
          <p>No hay aliados activos.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {aliados.map((a) => {
              const m = matches[a.id];
              const g = m ? GRUPOS_MATCH[Math.min(m.grupo ?? m.n_faltantes, 3)] : null;
              const reqs = requisitos.filter((r) => r.aliado_id === a.id).sort((x, y) => x.orden - y.orden);
              const faltan = new Set(m?.faltantes ?? []);
              return (
                <article key={a.id} className="tarjeta flex flex-col gap-3" aria-labelledby={`aliado-${a.id}`}>
                  <header className="flex flex-wrap items-center justify-between gap-2">
                    <h3 id={`aliado-${a.id}`} className="t-sub">{a.nombre}</h3>
                    {g ? (
                      <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[13px] font-medium text-azul-oscuro" style={{ borderColor: g.color, background: `color-mix(in srgb, ${g.color} 15%, white)` }}>
                        <span aria-hidden>{g.icono}</span> {g.texto}
                      </span>
                    ) : (
                      <span className="t-pequeno">Sin evaluación</span>
                    )}
                  </header>
                  {!a.url && <p className="t-pequeno"><span aria-hidden>⏳ </span>Este aliado todavía no tiene enlace cargado.</p>}
                  {m && reqs.length > 0 ? (
                    <ul className="flex flex-col gap-1.5">
                      {reqs.map((r) => {
                        const falta = faltan.has(r.clave);
                        return (
                          <li key={r.id} className="flex items-start gap-2">
                            <span aria-hidden>{falta ? "✖" : "✔"}</span>
                            <span>
                              {r.nombre_persona}
                              <span className="sr-only">{falta ? ": falta" : ": cumple"}</span>
                              <span className="t-pequeno">{falta ? " (falta)" : " (cumple)"}</span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="t-pequeno">Sin datos de requisitos para esta versión.</p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="tarjeta" aria-labelledby="al-envios">
        <h2 id="al-envios" className="t-seccion mb-3">Envíos de enlace</h2>
        {envios.length === 0 ? (
          <p>Todavía no se le envió ningún enlace.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <caption className="sr-only">Historial de envíos de enlace</caption>
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Aliado</th>
                  <th scope="col">Estado</th>
                  <th scope="col">¿Va a solicitarlo?</th>
                  <th scope="col">Razón del «No»</th>
                  {puedeActuar && <th scope="col">Acción</th>}
                </tr>
              </thead>
              <tbody>
                {envios.map((e) => {
                  const a = aliados.find((x) => x.id === e.aliado_id);
                  return (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap">{fechaHora(e.enviado_en)}</td>
                      <td>{nombreAliado(e.aliado_id)}</td>
                      <td>{e.estado === "enviado" ? "Enviado" : "Enlace pendiente"}</td>
                      <td>{e.intencion === "si" ? "Sí" : e.intencion === "no" ? "No" : "Sin respuesta"}</td>
                      <td>{e.razon_no ?? "–"}</td>
                      {puedeActuar && (
                        <td style={{ paddingTop: 8, paddingBottom: 8 }}>
                          {e.estado === "enlace_pendiente" ? (
                            <BotonEnviarEnlace envioId={e.id} participanteId={participanteId} aliadoNombre={nombreAliado(e.aliado_id)} habilitado={Boolean(a?.url)} />
                          ) : (
                            "–"
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="tarjeta" aria-labelledby="al-seguimiento">
        <h2 id="al-seguimiento" className="t-seccion mb-3">Seguimiento del crédito</h2>
        {seguimiento.length === 0 ? (
          <p>Todavía no hay etapas registradas.</p>
        ) : (
          <ul className="flex flex-col gap-2 mb-4">
            {seguimiento.map((s) => (
              <li key={s.id} className="flex flex-wrap items-baseline gap-x-3 border-l-4 border-amarillo pl-3">
                <span className="t-sub">{nombreEtapa(s.etapa)}</span>
                <span>{nombreAliado(s.aliado_id)}</span>
                <span className="t-pequeno">{fecha(s.fecha)} · {s.fuente === "manual" ? "registro manual" : `fuente: ${s.fuente}`}</span>
                {s.nota && <span className="basis-full">{s.nota}</span>}
              </li>
            ))}
          </ul>
        )}
        {puedeActuar && <RegistrarEtapa participanteId={participanteId} aliados={opcionesAliado} aliadoInicial={aliadoSugerido} hoy={hoy} />}
      </section>

      <section className="tarjeta" aria-labelledby="al-ruta2">
        <h2 id="al-ruta2" className="t-seccion mb-3">Ruta 2</h2>
        {ruta2.length === 0 ? (
          <p>No pasó por la Ruta 2.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {ruta2.map((r) => {
              const lista = Array.isArray(r.detalles) ? (r.detalles as string[]) : [];
              return (
                <li key={r.diagnostico_id} className="rounded-xl border border-linea p-4">
                  <h3 className="t-sub mb-2">Versión {r.version}</h3>
                  <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
                    <div><dt className="t-pequeno">¿Aceptó conversar?</dt><dd>{si(r.acepta_conversar)}</dd></div>
                    <div><dt className="t-pequeno">¿Puede conseguir los detalles este mes?</dt><dd>{si(r.puede_conseguir)}</dd></div>
                    <div><dt className="t-pequeno">¿Quiso presentación con el aliado?</dt><dd>{si(r.quiere_presentacion)}</dd></div>
                    <div><dt className="t-pequeno">Razón</dt><dd>{r.razon || "–"}</dd></div>
                    {lista.length > 0 && (
                      <div className="sm:col-span-2">
                        <dt className="t-pequeno">Detalles que se le explicaron</dt>
                        <dd>{lista.map((d) => nombreDetalle(contenidos, d)).join(", ")}</dd>
                      </div>
                    )}
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
