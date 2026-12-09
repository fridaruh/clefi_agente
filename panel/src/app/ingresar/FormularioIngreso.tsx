"use client";
import { useActionState } from "react";
import { enviarEnlace, type EstadoIngreso } from "./acciones";

export function FormularioIngreso({ errorInicial }: { errorInicial?: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoIngreso, FormData>(enviarEnlace, { error: errorInicial });
  if (estado.ok) {
    return (
      <p role="status" className="rounded-xl bg-fondo p-4">
        Si tu correo está invitado, te llegará un enlace para entrar. Revisa también la carpeta de spam.
      </p>
    );
  }
  return (
    <form action={accion} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="t-sub">Correo</span>
        <input className="campo" type="email" name="correo" required autoComplete="email" placeholder="nombre@clefi.co" />
      </label>
      {estado.error && <p role="alert" className="text-sm" style={{ color: "var(--rojo)" }}>{estado.error}</p>}
      <button type="submit" className="boton-primario justify-center" disabled={pendiente}>
        {pendiente ? "Enviando..." : "Enviarme el enlace"}
      </button>
    </form>
  );
}
