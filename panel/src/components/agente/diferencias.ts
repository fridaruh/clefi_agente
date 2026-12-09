// Diferencias campo a campo entre `antes` y `despues` de auditoria_config.

export interface Diferencia {
  campo: string;
  antes: string;
  despues: string;
}

const IGNORAR = new Set(["actualizado_en", "actualizado_por"]);

function texto(v: unknown): string {
  if (v === undefined) return "(no existía)";
  if (v === null) return "(vacío)";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (typeof v === "string") return v === "" ? "(vacío)" : v;
  return JSON.stringify(v);
}

export function diferencias(antes: Record<string, unknown> | null, despues: Record<string, unknown> | null): Diferencia[] {
  const a = antes ?? {};
  const d = despues ?? {};
  const campos = [...new Set([...Object.keys(a), ...Object.keys(d)])].filter((c) => !IGNORAR.has(c));
  const salida: Diferencia[] = [];
  for (const c of campos) {
    if (JSON.stringify(a[c]) === JSON.stringify(d[c])) continue;
    // Listas de opciones: mostrar solo las opciones que cambiaron.
    if (Array.isArray(a[c]) && Array.isArray(d[c])) {
      const la = a[c] as unknown[];
      const ld = d[c] as unknown[];
      const n = Math.max(la.length, ld.length);
      let parcial = false;
      for (let i = 0; i < n; i++) {
        if (JSON.stringify(la[i]) === JSON.stringify(ld[i])) continue;
        const ia = la[i] as Record<string, unknown> | undefined;
        const id = (ia && typeof ia === "object" && "id" in ia ? ia.id : i + 1) as string | number;
        salida.push({ campo: `${c} [${id}]`, antes: texto(la[i]), despues: texto(ld[i]) });
        parcial = true;
      }
      if (parcial) continue;
    }
    salida.push({ campo: c, antes: texto(antes ? a[c] : undefined), despues: texto(despues ? d[c] : undefined) });
  }
  return salida;
}
