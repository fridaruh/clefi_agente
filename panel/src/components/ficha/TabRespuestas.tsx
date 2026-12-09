import Link from "next/link";
import { decimal, entero } from "@/lib/formato";
import type { Pregunta, Respuesta } from "@/types/db";
import { ESTADO_VERSION } from "./detalles";
import type { DiagnosticoFicha } from "./tipos";

interface Props {
  preguntas: Pregunta[];
  respuestas: Record<string, Respuesta>;
  versiones: DiagnosticoFicha[];
  versionActiva: number;
  base: string;
}

const UMBRAL = 0.75;
// Las reglas de .tabla en globals.css quitan el relleno vertical; se restablece aquí.
const CELDA = { paddingTop: 8, paddingBottom: 8, verticalAlign: "top" } as const;

export function interpretada(r: Respuesta | undefined, p: Pregunta): { texto: string; puntos: number | null } {
  if (!r) return { texto: "Sin respuesta", puntos: null };
  if (r.opcion_id === "NA") return { texto: "N/A (no se pudo interpretar)", puntos: null };
  const o = p.opciones?.find((x) => x.id === r.opcion_id);
  if (o) return { texto: o.texto, puntos: typeof o.puntos === "number" ? o.puntos : null };
  if (r.valor_numerico !== null) {
    const n = Number(r.valor_numerico);
    return { texto: Number.isInteger(n) ? entero(n) : decimal(n), puntos: null };
  }
  if (r.valor_texto) return { texto: r.valor_texto, puntos: null };
  return { texto: r.opcion_id ?? "–", puntos: null };
}

/** Pestaña Respuestas (PRD 8.2). La #3010 (documento) nunca aparece. */
export function TabRespuestas({ preguntas, respuestas, versiones, versionActiva, base }: Props) {
  return (
    <div className="flex flex-col gap-4">
      {versiones.length > 1 && (
        <nav aria-label="Versión del diagnóstico" className="flex flex-wrap items-center gap-2">
          <span className="t-pequeno">Versión:</span>
          {versiones.map((v) => (
            <Link
              key={v.id}
              href={`${base}?pestana=respuestas&version=${v.version}`}
              aria-current={v.version === versionActiva ? "true" : undefined}
              className={`rounded-full px-3 py-1 text-[14px] border ${
                v.version === versionActiva ? "bg-azul-oscuro text-white border-azul-oscuro" : "bg-white text-azul-oscuro border-linea"
              }`}
            >
              {v.version} ({ESTADO_VERSION[v.estado] ?? v.estado})
            </Link>
          ))}
        </nav>
      )}
      <p className="t-pequeno">
        <span aria-hidden>⚠ </span>Las filas resaltadas tienen confianza menor a {decimal(UMBRAL)} o quedaron como N/A: conviene validarlas en la llamada.
      </p>
      <div className="tarjeta !p-0 overflow-x-auto">
        <table className="tabla">
          <caption className="sr-only">Respuestas del diagnóstico, versión {versionActiva}</caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Pregunta</th>
              <th scope="col">Lo que escribió</th>
              <th scope="col">Opción interpretada</th>
              <th scope="col">Confianza</th>
              <th scope="col">Puntos</th>
            </tr>
          </thead>
          <tbody>
            {preguntas.map((p, i) => {
              const r = respuestas[p.id];
              const { texto, puntos } = interpretada(r, p);
              const dudosa = Boolean(r) && (r.opcion_id === "NA" || (r.confianza !== null && Number(r.confianza) < UMBRAL));
              return (
                <tr key={p.id} className={dudosa ? "bg-amarillo/15" : undefined}>
                  <td className="cifra" style={CELDA}>{i + 1}</td>
                  <td className="min-w-[260px]" style={CELDA}>{p.texto}</td>
                  <td className="min-w-[160px]" style={CELDA}>{r?.texto_crudo || "–"}</td>
                  <td className="min-w-[160px]" style={CELDA}>
                    {dudosa && <span className="font-medium"><span aria-hidden>⚠ </span>Validar: </span>}
                    {texto}
                  </td>
                  <td className="cifra whitespace-nowrap" style={CELDA}>{r?.confianza !== null && r?.confianza !== undefined ? decimal(Number(r.confianza)) : "–"}</td>
                  <td className="cifra" style={CELDA}>{puntos ?? "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
