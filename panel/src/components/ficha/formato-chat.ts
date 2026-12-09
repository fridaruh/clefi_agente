// Formatos del chat en zona America/Bogota, calculados en el servidor para evitar diferencias de hidratación.
const ZONA = "America/Bogota";

export function dia(iso: string): string {
  return new Date(iso).toLocaleDateString("es-CO", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-CO", { timeZone: ZONA, hour: "numeric", minute: "2-digit", hour12: true });
}
