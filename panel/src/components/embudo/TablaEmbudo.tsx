import Link from "next/link";
import { InsigniaSemaforo } from "@/components/ui/InsigniaSemaforo";
import { ETAPAS } from "@/lib/catalogo";
import { fecha, nombrePropio } from "@/lib/formato";
import { Etiquetas } from "./Etiquetas";
import { textoDias } from "./TarjetaBeneficiario";
import type { FilaEmbudo, OpcionAliado } from "./tipos";

export const COLUMNAS_ORDENABLES: Record<string, string> = {
  nombre: "nombre",
  semaforo: "puntaje_final",
  etapa: "etapa_orden",
  aliado: "aliado_top",
  municipio: "municipio",
  taller: "taller_codigo",
  formador: "formador",
  movimiento: "ultimo_movimiento",
  completado: "completado_en",
};

const ENCABEZADOS: { clave: string; texto: string }[] = [
  { clave: "nombre", texto: "Nombre" },
  { clave: "semaforo", texto: "Semáforo" },
  { clave: "etapa", texto: "Etapa" },
  { clave: "aliado", texto: "Aliado" },
  { clave: "municipio", texto: "Municipio" },
  { clave: "taller", texto: "Taller" },
  { clave: "formador", texto: "Formador" },
  { clave: "movimiento", texto: "Último movimiento" },
];

interface Props {
  filas: FilaEmbudo[];
  aliados: OpcionAliado[];
  /** Orden actual, por ejemplo "-movimiento" (descendente) o "nombre". */
  orden: string;
  params: Record<string, string>;
  pagina: number;
  total: number;
  porPagina: number;
}

export function TablaEmbudo({ filas, aliados, orden, params, pagina, total, porPagina }: Props) {
  const clave = orden.replace(/^-/, "");
  const desc = orden.startsWith("-");
  const enlace = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    p.set("vista", "tabla");
    for (const [k, v] of Object.entries(extra)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    return `/embudo?${p.toString()}`;
  };
  const ordenar = (k: string) => enlace({ orden: clave === k && !desc ? `-${k}` : k, pagina: null });
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const desdeFila = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const hastaFila = Math.min(total, pagina * porPagina);

  return (
    <div className="flex flex-col gap-4">
      <div className="tarjeta !p-0 overflow-x-auto">
        <table className="tabla">
          <caption className="sr-only">Beneficiarios del embudo</caption>
          <thead>
            <tr>
              {ENCABEZADOS.map((e) => {
                const activa = clave === e.clave;
                return (
                  <th key={e.clave} scope="col" aria-sort={activa ? (desc ? "descending" : "ascending") : "none"}>
                    <Link href={ordenar(e.clave)} className="inline-flex items-center gap-1 hover:underline">
                      {e.texto}
                      <span aria-hidden>{activa ? (desc ? "▼" : "▲") : ""}</span>
                    </Link>
                  </th>
                );
              })}
              <th scope="col">Marcas</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const aliado = aliados.find((a) => a.id === f.aliado_top)?.nombre ?? f.aliado_top;
              const etapa = ETAPAS.find((e) => e.orden === f.etapa_orden);
              return (
                <tr key={f.participante_id}>
                  <td>
                    <Link href={`/beneficiarios/${f.participante_id}`} className="font-medium text-azul-oscuro hover:underline">
                      {nombrePropio(f.nombre)}
                    </Link>
                  </td>
                  <td><InsigniaSemaforo banda={f.banda} puntaje={f.puntaje_final} /></td>
                  <td className="whitespace-nowrap">{etapa ? `${etapa.orden}. ${etapa.nombre}` : "–"}</td>
                  <td className="whitespace-nowrap">{aliado ? `${f.aliado_top_etiqueta ?? ""} ${aliado}`.trim() : "–"}</td>
                  <td>{f.municipio ?? "–"}</td>
                  <td className="whitespace-nowrap">{f.taller_codigo ?? "–"}</td>
                  <td className="whitespace-nowrap">{f.formador}</td>
                  <td className="whitespace-nowrap" title={fecha(f.ultimo_movimiento)}>{textoDias(f.ultimo_movimiento)}</td>
                  <td><Etiquetas b={f} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <nav aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-3">
        <p className="t-pequeno">
          {total === 0 ? "Sin resultados" : `Mostrando ${desdeFila} a ${hastaFila} de ${total}`}
        </p>
        <div className="flex gap-2">
          {pagina > 1 ? (
            <Link className="boton-borde" href={enlace({ pagina: String(pagina - 1) })} rel="prev">Anterior</Link>
          ) : (
            <span className="boton-borde opacity-50" aria-disabled="true">Anterior</span>
          )}
          <span className="self-center t-pequeno">Página {pagina} de {paginas}</span>
          {pagina < paginas ? (
            <Link className="boton-borde" href={enlace({ pagina: String(pagina + 1) })} rel="next">Siguiente</Link>
          ) : (
            <span className="boton-borde opacity-50" aria-disabled="true">Siguiente</span>
          )}
        </div>
      </nav>
    </div>
  );
}
