"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

interface Props {
  abierto: boolean;
  titulo: string;
  children: React.ReactNode;
  textoConfirmar: string;
  /** Recibe la frase escrita (si se pidió) para volver a validarla en el servidor. */
  onConfirmar: (frase: string) => void;
  onCancelar: () => void;
  /** Si se indica, la persona debe escribir esta frase exacta para habilitar el botón. */
  fraseRequerida?: string;
  peligro?: boolean;
  ocupado?: boolean;
}

/** Ventana de confirmación accesible (dialog nativo: foco atrapado y cierre con Escape). */
export function Confirmar({ abierto, titulo, children, textoConfirmar, onConfirmar, onCancelar, fraseRequerida, peligro, ocupado }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [frase, setFrase] = useState("");
  const idTitulo = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) {
      setFrase("");
      d.showModal();
    }
    if (!abierto && d.open) d.close();
  }, [abierto]);

  const habilitado = !ocupado && (!fraseRequerida || frase.trim() === fraseRequerida);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(e) => { e.preventDefault(); onCancelar(); }}
      className="tarjeta max-w-lg w-[calc(100%-2rem)] backdrop:bg-black/40 m-auto"
    >
      <h2 id={idTitulo} className="t-seccion mb-3">{titulo}</h2>
      <div className="space-y-2 text-ceniza">{children}</div>
      {fraseRequerida && (
        <label className="block mt-4">
          <span className="t-sub">Para confirmar, escribe <strong>{fraseRequerida}</strong></span>
          <input className="campo mt-1" value={frase} onChange={(e) => setFrase(e.target.value)} autoComplete="off" />
        </label>
      )}
      <div className="flex flex-wrap justify-end gap-2 mt-6">
        <button type="button" className="boton-borde" onClick={onCancelar}>Cancelar</button>
        <button
          type="button"
          className="boton-primario"
          style={peligro ? { background: "var(--rojo)" } : undefined}
          disabled={!habilitado}
          onClick={() => onConfirmar(frase.trim())}
        >
          {ocupado ? "Un momento…" : textoConfirmar}
        </button>
      </div>
    </dialog>
  );
}

/** Mensaje de resultado de una acción, anunciado a lectores de pantalla. */
export function Aviso({ estado }: { estado: { ok: boolean; mensaje: string } | null }) {
  return (
    <p role="status" aria-live="polite" className="t-pequeno !font-normal min-h-[18px]" style={{ color: estado && !estado.ok ? "var(--rojo)" : "var(--azul-oscuro)" }}>
      {estado ? `${estado.ok ? "✔ " : "⚠ "}${estado.mensaje}` : ""}
    </p>
  );
}

/** Pestañas internas del Control del agente. */
export function SubNavAgente({ activa }: { activa: "plantilla" | "canal" | "configuracion" | "historial" }) {
  const items = [
    { id: "plantilla", href: "/agente/plantilla", texto: "Plantilla y contenidos" },
    { id: "canal", href: "/agente/canal", texto: "Canal y costos" },
    { id: "configuracion", href: "/agente/configuracion", texto: "Configuración" },
    { id: "historial", href: "/agente/historial", texto: "Historial de cambios" },
  ] as const;
  return (
    <nav aria-label="Secciones del control del agente" className="flex flex-wrap gap-2 mb-6">
      {items.map((i) => (
        <Link
          key={i.id}
          href={i.href}
          aria-current={activa === i.id ? "page" : undefined}
          className={`px-3 py-1.5 rounded-full border text-[14px] ${activa === i.id ? "bg-azul-oscuro text-white border-azul-oscuro" : "bg-white text-azul-oscuro border-linea"}`}
        >
          {i.texto}
        </Link>
      ))}
    </nav>
  );
}
