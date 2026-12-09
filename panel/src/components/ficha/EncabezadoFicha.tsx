import Link from "next/link";
import { InsigniaSemaforo } from "@/components/ui/InsigniaSemaforo";
import { Etiquetas } from "@/components/embudo/Etiquetas";
import { ETAPAS, TEXTO_ACTIVIDAD, TEXTO_PROPOSITO } from "@/lib/catalogo";
import { enlaceWhatsApp, fecha, nombrePropio } from "@/lib/formato";
import type { Beneficiario } from "@/types/db";
import { DocumentoRevelable } from "./DocumentoRevelable";

interface Props {
  b: Beneficiario;
  /** null para formador (no ve el documento) o si no hay documento. */
  documentoEnmascarado: string | null;
  puedeRevelar: boolean;
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="t-pequeno">{etiqueta}</dt>
      <dd className="text-[15px] text-ceniza">{children}</dd>
    </div>
  );
}

/** Encabezado de la ficha (PRD 8.1). */
export function EncabezadoFicha({ b, documentoEnmascarado, puedeRevelar }: Props) {
  const etapa = ETAPAS.find((e) => e.orden === b.etapa_orden);
  const ubicacion = [b.municipio, b.departamento].filter(Boolean).join(", ");
  return (
    <header className="tarjeta flex flex-col gap-4">
      <Link href="/beneficiarios" className="t-pequeno text-azul-oscuro hover:underline self-start">
        ← Volver a beneficiarios
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="t-pagina">{nombrePropio(b.nombre)}</h1>
          <p className="t-sub">
            {[b.edad !== null ? `${Math.round(b.edad)} años` : null, ubicacion || null].filter(Boolean).join(" · ")}
          </p>
          <Etiquetas b={b} />
        </div>
        <div className="flex flex-col items-start md:items-end gap-1">
          <InsigniaSemaforo banda={b.banda} puntaje={b.puntaje_final} largo />
          <span className="t-pequeno">
            {etapa ? `Etapa ${etapa.orden} de 8: ${etapa.nombre}` : ""}
          </span>
        </div>
      </div>
      <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        <Dato etiqueta="Actividad del negocio">{(b.actividad && TEXTO_ACTIVIDAD[b.actividad]) ?? b.actividad ?? "–"}</Dato>
        <Dato etiqueta="Propósito del crédito">{(b.proposito && TEXTO_PROPOSITO[b.proposito]) ?? b.proposito ?? "–"}</Dato>
        <Dato etiqueta="Taller">
          {b.taller_codigo ? `${b.taller_codigo}${b.taller_fecha ? ` (${fecha(b.taller_fecha)})` : ""}` : b.taller_declarado ?? "Sin taller"}
        </Dato>
        <Dato etiqueta="Formador">{b.formador}</Dato>
        <Dato etiqueta="Teléfono">
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="cifra">{b.telefono}</span>
            <a
              className="boton-secundario !py-0.5 !px-2.5 !text-[13px]"
              href={enlaceWhatsApp(b.telefono)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Abrir WhatsApp con ${nombrePropio(b.nombre)} (se abre en otra pestaña)`}
            >
              Abrir WhatsApp
            </a>
          </span>
        </Dato>
        <Dato etiqueta="Correo">
          {b.correo ? (
            <a className="text-azul-oscuro underline break-all" href={`mailto:${b.correo}`}>{b.correo}</a>
          ) : (
            "–"
          )}
        </Dato>
        {documentoEnmascarado && (
          <Dato etiqueta="Documento">
            <DocumentoRevelable participanteId={b.participante_id} enmascarado={documentoEnmascarado} puedeRevelar={puedeRevelar} />
          </Dato>
        )}
        <Dato etiqueta="Versión vigente">
          {`Versión ${b.version}${b.completado_en ? `, completada el ${fecha(b.completado_en)}` : ""}`}
        </Dato>
      </dl>
    </header>
  );
}
