// Formato de WhatsApp para la vista previa: *negrita*, _cursiva_, ~tachado~ y ```monoespaciado```.
// Devuelve segmentos (sin HTML) para que React los pinte de forma segura.

export interface Segmento {
  texto: string;
  negrita?: boolean;
  cursiva?: boolean;
  tachado?: boolean;
  mono?: boolean;
}

const MARCAS: { simbolo: string; clave: keyof Omit<Segmento, "texto"> }[] = [
  { simbolo: "```", clave: "mono" },
  { simbolo: "*", clave: "negrita" },
  { simbolo: "_", clave: "cursiva" },
  { simbolo: "~", clave: "tachado" },
];

function escapar(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Regla de WhatsApp (simplificada): la marca abre al inicio o después de un espacio o
 * puntuación, el contenido no empieza ni termina con espacio y no cruza saltos de línea.
 */
export function segmentosWhatsApp(linea: string, base: Omit<Segmento, "texto"> = {}): Segmento[] {
  for (const { simbolo, clave } of MARCAS) {
    if (base[clave]) continue;
    const s = escapar(simbolo);
    const re = new RegExp(`(^|[\\s([{¡¿"'.,;:!?-])${s}(?!\\s)([^\\n]*?[^\\s])${s}(?=$|[\\s)\\]}.,;:!?"'-])`);
    const m = re.exec(linea);
    if (!m) continue;
    const inicio = m.index + m[1].length;
    const fin = m.index + m[0].length;
    return [
      ...segmentosWhatsApp(linea.slice(0, inicio), base),
      ...segmentosWhatsApp(m[2], { ...base, [clave]: true }),
      ...segmentosWhatsApp(linea.slice(fin), base),
    ];
  }
  return linea ? [{ texto: linea, ...base }] : [];
}
