"use client";
import { useMemo, useState } from "react";

export interface MensajeVista {
  id: number;
  version: number;
  direccion: "entrada" | "salida";
  texto: string;
  dia: string;
  hora: string;
}

const sinTilde = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Chat de mensajes_log agrupado por versión, con buscador de texto (PRD 8.2). */
export function TabConversacion({ mensajes }: { mensajes: MensajeVista[] }) {
  const [q, setQ] = useState("");
  const visibles = useMemo(() => {
    const t = sinTilde(q.trim());
    return t ? mensajes.filter((m) => sinTilde(m.texto).includes(t)) : mensajes;
  }, [mensajes, q]);

  const grupos = useMemo(() => {
    const mapa = new Map<number, MensajeVista[]>();
    for (const m of visibles) mapa.set(m.version, [...(mapa.get(m.version) ?? []), m]);
    return [...mapa.entries()].sort((a, b) => a[0] - b[0]);
  }, [visibles]);

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 max-w-md">
        <span className="t-pequeno">Buscar en la conversación</span>
        <input className="campo" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escribe una palabra" />
      </label>
      <p className="t-pequeno" role="status" aria-live="polite">
        {q.trim() ? `${visibles.length} de ${mensajes.length} mensajes coinciden.` : `${mensajes.length} mensajes.`}
      </p>
      {grupos.length === 0 ? (
        <div className="tarjeta">{mensajes.length === 0 ? "No hay mensajes guardados." : "Ningún mensaje coincide con la búsqueda."}</div>
      ) : (
        grupos.map(([version, lista]) => (
          <section key={version} className="tarjeta flex flex-col gap-3" aria-labelledby={`conv-v${version}`}>
            <h2 id={`conv-v${version}`} className="t-seccion">Versión {version}</h2>
            <ul className="flex flex-col gap-2">
              {lista.map((m, i) => (
                <li key={m.id} className="flex flex-col">
                  {(i === 0 || lista[i - 1].dia !== m.dia) && <p className="t-pequeno text-center my-2">{m.dia}</p>}
                  <div className={`max-w-[85%] md:max-w-[70%] rounded-2xl px-4 py-2 ${
                    m.direccion === "entrada" ? "self-start bg-white border border-linea" : "self-end bg-azul-claro/15"
                  }`}>
                    <p className="sr-only">{m.direccion === "entrada" ? "La persona escribió:" : "El agente escribió:"}</p>
                    <p className="whitespace-pre-wrap break-words">{m.texto}</p>
                    <p className="text-[12px] text-ceniza/80 text-right mt-1">{m.hora}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
