"use client";
import { useState, useTransition } from "react";
import type { OpcionPregunta, Pregunta } from "@/types/db";
import { guardarPuntajes, guardarTextosPregunta } from "@/app/(panel)/agente/configuracion/acciones";
import { DIMENSIONES } from "@/lib/catalogo";
import { Aviso, Confirmar } from "./Confirmar";
import { FRASE_PUNTAJES } from "./constantes";

const nombreDimension = (d: string | null) => DIMENSIONES.find((x) => x.clave === d)?.nombre ?? null;

/** Pestaña Preguntas: solo textos. Las opciones no se agregan, borran ni reordenan. */
export function ConfigPreguntas({ preguntas }: { preguntas: Pregunta[] }) {
  return (
    <div className="space-y-3">
      <p className="t-pequeno">
        Puedes cambiar cómo está escrita cada pregunta y cada opción. Para no romper la lectura de respuestas ya guardadas, las opciones
        no se pueden agregar, borrar ni cambiar de orden.
      </p>
      {preguntas.map((p) => <FormPregunta key={p.id} p={p} />)}
    </div>
  );
}

function FormPregunta({ p }: { p: Pregunta }) {
  const [texto, setTexto] = useState(p.texto);
  const [opciones, setOpciones] = useState((p.opciones ?? []).map((o) => ({ id: o.id, texto: o.texto })));
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const cambio = texto !== p.texto || opciones.some((o, i) => o.texto !== (p.opciones ?? [])[i]?.texto);
  const dim = nombreDimension(p.dimension);

  return (
    <details className="tarjeta !p-0 overflow-hidden">
      <summary className="cursor-pointer px-5 py-3 flex flex-wrap gap-2 items-center">
        <span className="cifra t-pequeno !font-medium">#{p.id}</span>
        <span className="flex-1 min-w-[200px] truncate">{p.texto.split("\n")[0]}</span>
        {dim && <span className="rounded-full px-2 py-0.5 text-[12px] bg-fondo text-azul-oscuro">Suma puntos: {dim}</span>}
        {!p.activa && <span className="rounded-full px-2 py-0.5 text-[12px] bg-fondo text-ceniza">Inactiva</span>}
      </summary>
      <form
        className="px-5 pb-5 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => setAviso(await guardarTextosPregunta({ id: p.id, texto, opciones })));
        }}
      >
        <label className="block">
          <span className="t-sub">Texto de la pregunta</span>
          <textarea className="campo mt-1 min-h-[110px]" value={texto} onChange={(e) => setTexto(e.target.value)} required />
        </label>
        {opciones.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="t-sub">Opciones</legend>
            {opciones.map((o, i) => (
              <label key={o.id} className="flex items-center gap-2">
                <span className="cifra t-pequeno w-6 text-right">{i + 1}.</span>
                <input
                  className="campo"
                  value={o.texto}
                  onChange={(e) => setOpciones((l) => l.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))}
                  aria-label={`Texto de la opción ${i + 1} (código ${o.id})`}
                  required
                />
                <code className="t-pequeno hidden sm:inline">{o.id}</code>
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex items-center gap-3">
          <button type="submit" className="boton-primario" disabled={!cambio || ocupado}>{ocupado ? "Guardando…" : "Guardar textos"}</button>
          <Aviso estado={aviso} />
        </div>
      </form>
    </details>
  );
}

/** Pestaña Puntajes: cambio protegido con frase de confirmación. */
export function ConfigPuntajes({ preguntas }: { preguntas: Pregunta[] }) {
  const conPuntos = preguntas.filter((p) => p.dimension);
  return (
    <div className="space-y-4">
      <div role="note" className="tarjeta !p-4 border-l-4" style={{ borderLeftColor: "var(--rojo)" }}>
        <p className="t-sub">Cambio protegido</p>
        <ul className="list-disc pl-5 mt-1 space-y-1">
          <li>Los diagnósticos que ya se calcularon <strong>no se recalculan</strong>: solo cambian los nuevos.</li>
          <li>El cálculo deja de ser igual al del Apps Script original (la prueba de paridad deja de aplicar).</li>
          <li>Una opción con 1 punto genera un &quot;detalle en rojo&quot; para la persona.</li>
          <li>Cada cambio sube la versión de reglas, que queda guardada con cada resultado nuevo.</li>
        </ul>
      </div>
      {conPuntos.map((p) => <FormPuntajes key={p.id} p={p} />)}
    </div>
  );
}

function FormPuntajes({ p }: { p: Pregunta }) {
  const original = (p.opciones ?? []) as OpcionPregunta[];
  const [puntos, setPuntos] = useState<Record<string, string>>(Object.fromEntries(original.map((o) => [o.id, String(o.puntos ?? 1).replace(".", ",")])));
  const [confirmar, setConfirmar] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const valor = (id: string) => Number((puntos[id] ?? "").replace(",", "."));
  const invalidos = original.filter((o) => !Number.isFinite(valor(o.id)) || valor(o.id) < 1 || valor(o.id) > 5);
  const cambiados = original.filter((o) => valor(o.id) !== (o.puntos ?? 1));
  const version = (p.reglas_puntaje as { reglas_version?: string } | null)?.reglas_version;

  return (
    <section className="tarjeta space-y-3" aria-labelledby={`pts-${p.id}`}>
      <div className="flex flex-wrap justify-between gap-2">
        <h3 id={`pts-${p.id}`} className="t-sub !text-[17px]">#{p.id} · {p.detalle ?? p.texto.slice(0, 60)}</h3>
        <span className="t-pequeno">{nombreDimension(p.dimension)}{version ? ` · reglas ${version}` : " · reglas originales"}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="tabla">
          <thead><tr><th>Opción</th><th>Puntos (1 a 5)</th></tr></thead>
          <tbody>
            {original.map((o) => (
              <tr key={o.id}>
                <td>{o.texto}</td>
                <td>
                  <input
                    className="campo !py-1 max-w-[100px] cifra"
                    inputMode="decimal"
                    value={puntos[o.id]}
                    onChange={(e) => setPuntos((x) => ({ ...x, [o.id]: e.target.value }))}
                    aria-label={`Puntos de ${o.texto}`}
                    aria-invalid={invalidos.includes(o)}
                  />
                  {valor(o.id) === 1 && <span className="t-pequeno ml-2">genera detalle en rojo</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {invalidos.length > 0 && <p className="t-pequeno !font-normal" style={{ color: "#9B1C1C" }}>Los puntos deben estar entre 1 y 5.</p>}
      <div className="flex items-center gap-3">
        <button type="button" className="boton-primario" disabled={!cambiados.length || invalidos.length > 0 || ocupado} onClick={() => setConfirmar(true)}>
          Guardar puntajes
        </button>
        <Aviso estado={aviso} />
      </div>
      <Confirmar
        abierto={confirmar}
        titulo={`¿Cambiar los puntos de la pregunta #${p.id}?`}
        textoConfirmar="Cambiar puntajes"
        fraseRequerida={FRASE_PUNTAJES}
        peligro
        ocupado={ocupado}
        onCancelar={() => setConfirmar(false)}
        onConfirmar={(frase) =>
          iniciar(async () => {
            const r = await guardarPuntajes({ id: p.id, frase, puntos: Object.fromEntries(original.map((o) => [o.id, valor(o.id)])) });
            setAviso(r);
            setConfirmar(false);
          })
        }
      >
        <ul className="list-disc pl-5 space-y-1">
          {cambiados.map((o) => (
            <li key={o.id}>{o.texto}: {String(o.puntos ?? 1).replace(".", ",")} → {String(valor(o.id)).replace(".", ",")}</li>
          ))}
        </ul>
        <p>Los diagnósticos ya calculados no se recalculan y la paridad con el Apps Script deja de aplicar.</p>
      </Confirmar>
    </section>
  );
}
