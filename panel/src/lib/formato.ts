// Formatos de Colombia (PRD 13): decimales con coma, moneda "$ 150.000", zona America/Bogota.
const ZONA = "America/Bogota";

export function decimal(n: number | null | undefined, digitos = 2): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "–";
  return Number(n).toLocaleString("es-CO", { minimumFractionDigits: digitos, maximumFractionDigits: digitos });
}

export function entero(n: number | null | undefined): string {
  if (n === null || n === undefined) return "–";
  return Math.round(Number(n)).toLocaleString("es-CO");
}

export function pesos(n: number | null | undefined): string {
  if (n === null || n === undefined) return "–";
  return `$ ${Math.round(Number(n)).toLocaleString("es-CO")}`;
}

export function usd(n: number | null | undefined, digitos = 2): string {
  if (n === null || n === undefined) return "–";
  return `US$ ${Number(n).toLocaleString("es-CO", { minimumFractionDigits: digitos, maximumFractionDigits: digitos })}`;
}

export function porcentaje(n: number | null | undefined, digitos = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  return `${(n * 100).toLocaleString("es-CO", { maximumFractionDigits: digitos })} %`;
}

export function fecha(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Date(iso).toLocaleDateString("es-CO", { timeZone: ZONA, day: "numeric", month: "short", year: "numeric" });
}

export function fechaHora(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Date(iso).toLocaleString("es-CO", {
    timeZone: ZONA, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

export function hora(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Date(iso).toLocaleTimeString("es-CO", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" });
}

export function diasDesde(iso: string | null | undefined): number | null {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/** "MARÍA PÉREZ" -> "María Pérez" */
export function nombrePropio(texto: string | null | undefined): string {
  if (!texto) return "Sin nombre";
  return texto.toLowerCase().replace(/(^|\s)\p{L}/gu, (l) => l.toUpperCase());
}

export function enlaceWhatsApp(telefono: string): string {
  return `https://wa.me/57${telefono.replace(/\D/g, "")}`;
}

/** Fecha de hoy en Bogotá como AAAA-MM-DD. */
export function hoyBogota(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: ZONA });
}
