import "server-only";

/**
 * Llamadas del panel al motor (PRD 5 y 6.8). Solo del lado del servidor:
 * MOTOR_PANEL_TOKEN nunca llega al navegador. Toda acción que termina en un
 * mensaje de WhatsApp pasa por aquí, para respetar el límite de ráfagas.
 */
export async function llamarMotor<T = unknown>(
  ruta: string,
  opciones: { metodo?: "GET" | "POST"; cuerpo?: unknown } = {},
): Promise<{ ok: true; datos: T } | { ok: false; error: string; estado?: number }> {
  const base = process.env.MOTOR_API_URL;
  const token = process.env.MOTOR_PANEL_TOKEN;
  if (!base || !token) return { ok: false, error: "El panel no tiene configurada la conexión con el motor." };
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}${ruta}`, {
      method: opciones.metodo ?? "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const texto = await res.text();
    const datos = texto ? JSON.parse(texto) : {};
    if (!res.ok) return { ok: false, error: datos?.error ?? `El motor respondió ${res.status}`, estado: res.status };
    return { ok: true, datos: datos as T };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo contactar al motor." };
  }
}
