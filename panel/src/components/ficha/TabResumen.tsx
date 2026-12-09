import { DIMENSIONES } from "@/lib/catalogo";
import { decimal, pesos } from "@/lib/formato";
import type { Beneficiario } from "@/types/db";
import type { ContenidoFicha } from "./tipos";
import { nombreDetalle } from "./tipos";

/** Barra horizontal de 1 a 5 con el peso en texto pequeño (PRD 8.2). */
export function BarraDimension({ nombre, peso, valor }: { nombre: string; peso: number; valor: number | null }) {
  const pct = valor === null ? 0 : Math.max(0, Math.min(100, (valor / 5) * 100));
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px]">
          {nombre} <span className="t-pequeno">(peso {Math.round(peso * 100)} %)</span>
        </span>
        <span className="cifra font-semibold text-azul-oscuro">{decimal(valor)}</span>
      </div>
      <div
        role="meter"
        aria-label={nombre}
        aria-valuemin={1}
        aria-valuemax={5}
        aria-valuenow={valor ?? undefined}
        aria-valuetext={valor === null ? "Sin dato" : `${decimal(valor)} de 5`}
        className="h-3 rounded-full bg-azul-oscuro/10 overflow-hidden"
      >
        <div className="h-full rounded-full bg-azul-oscuro" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function TabResumen({ b, contenidos }: { b: Beneficiario; contenidos: Record<string, ContenidoFicha> }) {
  const detalles = b.detalles ?? [];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="tarjeta flex flex-col gap-4" aria-labelledby="res-puntaje">
        <div>
          <h2 id="res-puntaje" className="t-seccion">Puntaje final</h2>
          <p className="t-kpi mt-1">
            {decimal(b.puntaje_final)} <span className="t-pequeno">de 5,00</span>
          </p>
          {b.reglas_version && <p className="t-pequeno">Reglas de cálculo versión {b.reglas_version}</p>}
        </div>
        <div className="flex flex-col gap-3">
          {DIMENSIONES.map((d) => (
            <BarraDimension key={d.clave} nombre={d.nombre} peso={d.peso} valor={b[d.campo] as number | null} />
          ))}
        </div>
      </section>

      <div className="flex flex-col gap-6">
        <section className="tarjeta" aria-labelledby="res-capacidad">
          <h2 id="res-capacidad" className="t-seccion">Capacidad mensual estimada</h2>
          <p className="t-kpi mt-1">{pesos(b.capacidad_mensual)}</p>
          <p className="t-pequeno mt-1">Es una referencia interna, no es un monto de crédito.</p>
        </section>
        <section className="tarjeta" aria-labelledby="res-inversion">
          <h2 id="res-inversion" className="t-seccion">En qué quiere invertir</h2>
          <p className="mt-2 whitespace-pre-line">{b.detalle_inversion || "No lo contó."}</p>
        </section>
      </div>

      <section className="tarjeta lg:col-span-2" aria-labelledby="res-detalles">
        <h2 id="res-detalles" className="t-seccion">Detalles en rojo</h2>
        <p className="t-pequeno mb-4">Lo que el agente le explicó a la persona en esta versión.</p>
        {detalles.length === 0 ? (
          <p>No tiene detalles en rojo en esta versión.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {detalles.map((id) => {
              const c = contenidos[id];
              return (
                <li key={id} className="rounded-xl border border-linea p-4 flex flex-col gap-2">
                  <h3 className="t-sub">
                    <span aria-hidden>📌 </span>
                    {nombreDetalle(contenidos, id)}
                  </h3>
                  {c?.que_es && <p><span className="font-medium">Qué es: </span>{c.que_es}</p>}
                  {c?.por_que_importa && <p><span className="font-medium">Por qué importa: </span>{c.por_que_importa}</p>}
                  {c?.como_conseguirlo && <p><span className="font-medium">Cómo conseguirlo: </span>{c.como_conseguirlo}</p>}
                  {c?.enlace && (
                    <a className="text-azul-oscuro underline break-all" href={c.enlace} target="_blank" rel="noopener noreferrer">
                      {c.enlace}
                    </a>
                  )}
                  {!c && <p className="t-pequeno">Este detalle no tiene contenido cargado.</p>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
