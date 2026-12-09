import { Ayuda } from "@/components/ui/Ayuda";

/** Tarjeta de un bloque del dashboard con título, ayuda con la definición exacta y descarga CSV del bloque. */
export function Bloque({
  id, titulo, definicion, hrefCsv, acciones, children,
}: {
  id: string;
  titulo: string;
  definicion?: string;
  hrefCsv?: string;
  acciones?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-titulo`} className="tarjeta relative z-10">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <h2 id={`${id}-titulo`} className="t-seccion">{titulo}</h2>
          {definicion && <Ayuda texto={definicion} />}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {acciones}
          {hrefCsv && (
            <a href={hrefCsv} className="t-sub underline underline-offset-2" download>
              Descargar CSV
            </a>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Cifra de apoyo (9.5) con etiqueta, valor, nota y definición. */
export function Cifra({
  etiqueta, valor, nota, definicion,
}: {
  etiqueta: string;
  valor: string;
  nota?: string;
  definicion: string;
}) {
  return (
    <div className="rounded-xl border border-linea p-4 flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <span className="t-pequeno text-ceniza">{etiqueta}</span>
        <Ayuda texto={definicion} />
      </div>
      <span className="t-kpi">{valor}</span>
      {nota && <span className="t-pequeno">{nota}</span>}
    </div>
  );
}
