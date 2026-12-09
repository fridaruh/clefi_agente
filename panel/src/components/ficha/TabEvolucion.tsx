import { InsigniaSemaforo } from "@/components/ui/InsigniaSemaforo";
import { DIMENSIONES } from "@/lib/catalogo";
import { decimal, fecha, fechaHora } from "@/lib/formato";
import { ESTADO_VERSION } from "./detalles";
import { GraficoPuntaje } from "./GraficoPuntaje";
import { nombreDetalle, type ContenidoFicha, type DiagnosticoFicha, type ResultadoFicha } from "./tipos";

export interface DetalleResueltoVista {
  detalle_id: string;
  version_previa: number;
  version: number;
  pregunta: string | null;
  antes: string | null;
  ahora: string | null;
}

interface Props {
  versiones: DiagnosticoFicha[];
  resultados: Record<string, ResultadoFicha>;
  resueltos: DetalleResueltoVista[];
  /** Detalles que aparecen en la última versión completa y no estaban en la anterior. */
  nuevos: string[];
  hayComparacion: boolean;
  contenidos: Record<string, ContenidoFicha>;
}

function Flecha({ actual, previo }: { actual: number | null; previo: number | null }) {
  if (actual === null || previo === null) return null;
  const d = Math.round((actual - previo) * 100) / 100;
  if (d === 0) return <span className="t-pequeno"> = sin cambio</span>;
  return (
    <span className="t-pequeno font-medium text-azul-oscuro">
      {" "}
      <span aria-hidden>{d > 0 ? "▲" : "▼"}</span>
      <span className="sr-only">{d > 0 ? "subió" : "bajó"}</span> {decimal(Math.abs(d))}
    </span>
  );
}

export function TabEvolucion({ versiones, resultados, resueltos, nuevos, hayComparacion, contenidos }: Props) {
  const completas = versiones.filter((v) => v.estado === "completo" && resultados[v.id]);
  const puntos = completas.map((v) => ({ version: `Versión ${v.version}`, puntaje: Number(resultados[v.id].puntaje_final) }));

  return (
    <div className="flex flex-col gap-6">
      <section className="tarjeta" aria-labelledby="ev-linea">
        <h2 id="ev-linea" className="t-seccion mb-4">Línea de tiempo</h2>
        <ol className="flex flex-col gap-3">
          {versiones.map((v) => {
            const r = resultados[v.id];
            return (
              <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-l-4 border-azul-claro pl-4">
                <span className="t-sub">Versión {v.version}</span>
                <span className="rounded-full border border-linea px-2.5 py-0.5 text-[13px]">{ESTADO_VERSION[v.estado] ?? v.estado}</span>
                {r && <InsigniaSemaforo banda={r.banda} puntaje={r.puntaje_final} />}
                <span className="t-pequeno">
                  {v.completado_en ? `Completada el ${fechaHora(v.completado_en)}` : `Empezó el ${fechaHora(v.creado_en)}`}
                </span>
                {v.estado !== "completo" && v.pregunta_actual && <span className="t-pequeno">Se quedó en la pregunta {v.pregunta_actual}</span>}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="tarjeta" aria-labelledby="ev-puntaje">
        <h2 id="ev-puntaje" className="t-seccion mb-4">Puntaje final por versión</h2>
        {puntos.length === 0 ? (
          <p>Todavía no hay versiones completas.</p>
        ) : puntos.length === 1 ? (
          <p>
            Solo hay una versión completa ({decimal(puntos[0].puntaje)}). La gráfica aparece cuando la persona repita el diagnóstico.
          </p>
        ) : (
          <GraficoPuntaje datos={puntos} />
        )}
        {completas.length > 0 && (
          <div className="overflow-x-auto mt-4">
            <table className="tabla">
              <caption className="sr-only">Puntaje por dimensión y versión</caption>
              <thead>
                <tr>
                  <th scope="col">Dimensión</th>
                  {completas.map((v) => (
                    <th key={v.id} scope="col">Versión {v.version}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DIMENSIONES.map((d) => (
                  <tr key={d.clave}>
                    <th scope="row" className="!bg-transparent !font-normal">{d.nombre}</th>
                    {completas.map((v, i) => {
                      const val = resultados[v.id][d.campo] as number | null;
                      const prev = i > 0 ? (resultados[completas[i - 1].id][d.campo] as number | null) : null;
                      return (
                        <td key={v.id} className="cifra">
                          {decimal(val)}
                          <Flecha actual={val} previo={prev} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="!bg-transparent">Puntaje final</th>
                  {completas.map((v, i) => (
                    <td key={v.id} className="cifra font-semibold">
                      {decimal(resultados[v.id].puntaje_final)}
                      <Flecha actual={Number(resultados[v.id].puntaje_final)} previo={i > 0 ? Number(resultados[completas[i - 1].id].puntaje_final) : null} />
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="tarjeta" aria-labelledby="ev-resueltos">
          <h2 id="ev-resueltos" className="t-seccion mb-1">Detalles resueltos</h2>
          <p className="t-pequeno mb-4">Estaban en una versión y ya no aparecen en la siguiente.</p>
          {!hayComparacion ? (
            <p>Se muestran cuando la persona tenga dos versiones completas.</p>
          ) : resueltos.length === 0 ? (
            <p>Todavía no se resolvió ningún detalle.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {resueltos.map((r) => (
                <li key={`${r.version}-${r.detalle_id}`} className="rounded-xl border border-linea p-3">
                  <p className="t-sub">
                    <span aria-hidden>✔ </span>
                    {nombreDetalle(contenidos, r.detalle_id)}
                    <span className="t-pequeno"> (versión {r.version_previa} a versión {r.version})</span>
                  </p>
                  {r.pregunta && <p className="t-pequeno mt-1">{r.pregunta}</p>}
                  {(r.antes || r.ahora) && (
                    <p className="mt-1">
                      <span className="font-medium">Antes:</span> {r.antes ?? "–"} <span aria-hidden>→</span>{" "}
                      <span className="font-medium">Ahora:</span> {r.ahora ?? "–"}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="tarjeta" aria-labelledby="ev-nuevos">
          <h2 id="ev-nuevos" className="t-seccion mb-1">Detalles nuevos</h2>
          <p className="t-pequeno mb-4">Aparecen en la versión más reciente y no estaban antes.</p>
          {!hayComparacion ? (
            <p>Se muestran cuando la persona tenga dos versiones completas.</p>
          ) : nuevos.length === 0 ? (
            <p>No aparecieron detalles nuevos.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {nuevos.map((id) => (
                <li key={id}>
                  <span aria-hidden>📌 </span>
                  {nombreDetalle(contenidos, id)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <p className="t-pequeno">Última actualización de datos: {fecha(versiones.at(-1)?.actualizado_en)}</p>
    </div>
  );
}
