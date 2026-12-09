"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PlantillaResultado } from "@/types/db";
import { VARIABLES, LIMITE_CARACTERES } from "@/lib/plantilla/variables";
import { construirVariables, largoCaracteres, normalizarSaltos, renderizarPlantilla, validarPlantilla, type DatosResultado } from "@/lib/plantilla/motor";
import { casosPrueba } from "@/lib/plantilla/casos";
import { fechaHora } from "@/lib/formato";
import {
  buscarDiagnosticos, datosDiagnostico, guardarBorrador, publicarPlantilla, restaurarVersion, type ResultadoBusqueda,
} from "@/app/(panel)/agente/plantilla/acciones";
import { BurbujaWhatsApp } from "./BurbujaWhatsApp";
import { Aviso, Confirmar } from "./Confirmar";
import { BANDAS } from "@/lib/catalogo";

interface Props {
  plantillas: (PlantillaResultado & { autor: string | null })[];
  nombresDetalle: Record<string, string>;
}

const ESTADOS: Record<PlantillaResultado["estado"], { texto: string; fondo: string }> = {
  publicada: { texto: "Publicada", fondo: "color-mix(in srgb, var(--verde) 18%, white)" },
  borrador: { texto: "Borrador", fondo: "color-mix(in srgb, var(--amarillo) 22%, white)" },
  archivada: { texto: "Archivada", fondo: "#EEF1F4" },
};

export function EditorPlantilla({ plantillas, nombresDetalle }: Props) {
  const router = useRouter();
  const publicada = plantillas.find((p) => p.estado === "publicada");
  const inicial = publicada ?? plantillas[0];

  const [baseId, setBaseId] = useState<string | null>(inicial?.id ?? null);
  const [cuerpo, setCuerpo] = useState(inicial?.cuerpo_texto ?? "");
  const [incluyeCapacidad, setIncluyeCapacidad] = useState(inicial?.incluye_capacidad ?? false);
  const [caso, setCaso] = useState<string>("verde");
  const [real, setReal] = useState<{ etiqueta: string; datos: DatosResultado } | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [confirmar, setConfirmar] = useState<{ id: string | null; version: number | null } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);

  const base = plantillas.find((p) => p.id === baseId) ?? null;
  const sucio = !base || normalizarSaltos(cuerpo) !== base.cuerpo_texto || incluyeCapacidad !== base.incluye_capacidad;
  const errores = useMemo(() => validarPlantilla(cuerpo), [cuerpo]);
  const largo = largoCaracteres(normalizarSaltos(cuerpo));

  const nombreDetalle = (id: string) => nombresDetalle[id] ?? id;
  const casos = casosPrueba(nombreDetalle);
  const datos = caso === "real" && real ? real.datos : (casos.find((c) => c.id === caso) ?? casos[0]).datos;
  const vista = renderizarPlantilla(cuerpo, construirVariables(datos, { incluyeCapacidad }));

  function insertar(nombre: string) {
    const t = area.current;
    const marca = `{{${nombre}}}`;
    if (!t) return setCuerpo((c) => c + marca);
    const ini = t.selectionStart ?? cuerpo.length;
    const fin = t.selectionEnd ?? cuerpo.length;
    const nuevo = cuerpo.slice(0, ini) + marca + cuerpo.slice(fin);
    setCuerpo(nuevo);
    requestAnimationFrame(() => {
      t.focus();
      t.setSelectionRange(ini + marca.length, ini + marca.length);
    });
  }

  function abrir(p: PlantillaResultado) {
    if (sucio && !window.confirm("Tienes cambios sin guardar en el editor. ¿Quieres descartarlos y abrir esta versión?")) return;
    setBaseId(p.id);
    setCuerpo(p.cuerpo_texto);
    setIncluyeCapacidad(p.incluye_capacidad);
    setAviso(null);
  }

  function guardar() {
    iniciar(async () => {
      const r = await guardarBorrador({ cuerpo, incluye_capacidad: incluyeCapacidad });
      setAviso(r);
      if (r.ok && r.datos) {
        setBaseId(r.datos.id);
        router.refresh();
      }
    });
  }

  function pedirPublicar() {
    if (errores.length) {
      setAviso({ ok: false, mensaje: "Corrige los puntos marcados en rojo antes de publicar." });
      return;
    }
    if (!sucio && base?.estado === "publicada") {
      setAviso({ ok: true, mensaje: "Este texto ya es el que está publicado." });
      return;
    }
    setConfirmar({ id: !sucio && base ? base.id : null, version: !sucio && base ? base.version : null });
  }

  function publicar() {
    const objetivo = confirmar;
    iniciar(async () => {
      let id = objetivo?.id ?? null;
      if (!id) {
        const g = await guardarBorrador({ cuerpo, incluye_capacidad: incluyeCapacidad });
        if (!g.ok || !g.datos) {
          setAviso(g);
          setConfirmar(null);
          return;
        }
        id = g.datos.id;
        setBaseId(id);
      }
      const r = await publicarPlantilla(id);
      setAviso(r);
      setConfirmar(null);
      router.refresh();
    });
  }

  function restaurar(p: PlantillaResultado) {
    if (sucio && !window.confirm("Tienes cambios sin guardar en el editor. ¿Quieres descartarlos?")) return;
    iniciar(async () => {
      const r = await restaurarVersion(p.id);
      setAviso(r);
      if (r.ok && r.datos) {
        setBaseId(r.datos.id);
        setCuerpo(p.cuerpo_texto);
        setIncluyeCapacidad(p.incluye_capacidad);
        router.refresh();
      }
    });
  }

  return (
    <section aria-labelledby="titulo-plantilla" className="space-y-6">
      <div className="tarjeta !p-4 flex flex-wrap items-center gap-3" style={{ background: "color-mix(in srgb, var(--azul-claro) 10%, white)" }}>
        <span aria-hidden>ℹ️</span>
        <p className="flex-1 min-w-[240px]">
          El agente siempre usa la versión <strong>publicada</strong>. Después de publicar, el cambio tarda hasta 1 minuto en
          llegar a los mensajes nuevos.
          {publicada ? <> Hoy está publicada la versión <strong>{publicada.version}</strong>.</> : <> Todavía no hay una versión publicada: el agente usa el mensaje que trae de fábrica.</>}
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Editor */}
        <div className="tarjeta space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="titulo-plantilla" className="t-seccion">Plantilla del resultado</h2>
            <span className="t-pequeno">
              {base ? <>Editando a partir de la versión {base.version} ({ESTADOS[base.estado].texto.toLowerCase()})</> : "Versión nueva"}
              {sucio && " · cambios sin guardar"}
            </span>
          </div>

          <label className="block">
            <span className="t-sub">Texto del mensaje</span>
            <textarea
              ref={area}
              className="campo mt-1 font-mono !text-[14px] leading-[21px] min-h-[420px]"
              value={cuerpo}
              onChange={(e) => setCuerpo(e.target.value)}
              spellCheck
              aria-describedby="contador-plantilla errores-plantilla"
            />
          </label>
          <p id="contador-plantilla" className="t-pequeno cifra" style={{ color: largo > LIMITE_CARACTERES ? "var(--rojo)" : undefined }}>
            {largo.toLocaleString("es-CO")} de {LIMITE_CARACTERES.toLocaleString("es-CO")} caracteres
          </p>

          <div>
            <p className="t-sub mb-1">Variables (clic para insertar donde está el cursor)</p>
            <div className="flex flex-wrap gap-1.5">
              {VARIABLES.map((v) => (
                <button
                  key={v.nombre}
                  type="button"
                  title={v.descripcion}
                  aria-label={`Insertar {{${v.nombre}}}: ${v.descripcion}`}
                  onClick={() => insertar(v.nombre)}
                  className="px-2 py-0.5 rounded-md border border-linea bg-white text-azul-oscuro font-mono text-[12.5px] hover:bg-fondo"
                >
                  {`{{${v.nombre}}}`}
                </button>
              ))}
            </div>
            <p className="t-pequeno mt-2">
              Obligatorias: {"{{nombre}}"}, {"{{semaforo}}"} y {"{{siguiente_paso}}"}. Un párrafo que quede vacío (por ejemplo, sin
              aliados) se borra solo. Usa *asteriscos* para negrita y _guiones bajos_ para cursiva.
            </p>
          </div>

          <div className="space-y-2">
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={incluyeCapacidad} onChange={(e) => setIncluyeCapacidad(e.target.checked)} />
              <span>
                Mostrar la capacidad mensual estimada ({"{{capacidad}}"})
                <span className="block t-pequeno">Si está apagada, {"{{capacidad}}"} queda vacía y su párrafo desaparece.</span>
              </span>
            </label>
            <label className="flex items-start gap-2 opacity-70">
              <input type="checkbox" className="mt-1" disabled checked={false} readOnly />
              <span>
                Enviar también una tarjeta con imagen del resultado
                <span className="block t-pequeno">Disponible en la fase 4.</span>
              </span>
            </label>
          </div>

          <div id="errores-plantilla">
            {errores.length > 0 && (
              <ul className="rounded-xl border p-3 space-y-1" style={{ borderColor: "var(--rojo)", background: "color-mix(in srgb, var(--rojo) 6%, white)" }}>
                {errores.map((e, i) => (
                  <li key={i} className="text-[14px]" style={{ color: "#9B1C1C" }}>⚠ {e.mensaje}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="boton-borde" disabled={ocupado || !sucio || !cuerpo.trim()} onClick={guardar}>
              Guardar como borrador
            </button>
            <button type="button" className="boton-primario" disabled={ocupado || errores.length > 0} onClick={pedirPublicar}>
              Publicar
            </button>
          </div>
          <Aviso estado={aviso} />
        </div>

        {/* Vista previa */}
        <div className="tarjeta space-y-4 xl:sticky xl:top-6 self-start">
          <h2 className="t-seccion">Vista previa en WhatsApp</h2>
          <fieldset>
            <legend className="t-sub mb-1">Caso de prueba</legend>
            <div className="flex flex-wrap gap-2">
              {casos.map((c) => (
                <label key={c.id} className={`px-3 py-1.5 rounded-full border cursor-pointer text-[14px] ${caso === c.id ? "bg-azul-oscuro text-white border-azul-oscuro" : "bg-white border-linea text-azul-oscuro"}`}>
                  <input type="radio" name="caso" value={c.id} checked={caso === c.id} onChange={() => setCaso(c.id)} className="sr-only" />
                  {c.etiqueta}
                </label>
              ))}
              <label className={`px-3 py-1.5 rounded-full border cursor-pointer text-[14px] ${caso === "real" ? "bg-azul-oscuro text-white border-azul-oscuro" : "bg-white border-linea text-azul-oscuro"}`}>
                <input type="radio" name="caso" value="real" checked={caso === "real"} onChange={() => setCaso("real")} className="sr-only" />
                🔎 Diagnóstico real
              </label>
            </div>
          </fieldset>
          {caso === "real" && <BuscadorReal onElegir={(r) => setReal(r)} elegido={real?.etiqueta ?? null} />}
          {caso === "real" && !real ? (
            <p className="t-pequeno">Busca a una persona para ver cómo le llegaría el mensaje.</p>
          ) : (
            <BurbujaWhatsApp texto={vista} />
          )}
          <p className="t-pequeno">
            {"{{siguiente_paso}}"} es una frase corta de transición según la ruta de la persona; los mensajes de cada ruta (enlace, detalles por ajustar o cierre) los envía el agente justo después, en otro mensaje.
          </p>
        </div>
      </div>

      {/* Versiones */}
      <div className="tarjeta">
        <h2 className="t-seccion mb-3">Versiones</h2>
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr><th>Versión</th><th>Estado</th><th>Creada</th><th>Publicada</th><th>Por</th><th><span className="sr-only">Acciones</span></th></tr>
            </thead>
            <tbody>
              {plantillas.map((p) => (
                <tr key={p.id} aria-current={p.id === baseId ? "true" : undefined} style={p.id === baseId ? { background: "rgba(0,188,226,0.08)" } : undefined}>
                  <td className="cifra font-medium">{p.version}</td>
                  <td>
                    <span className="rounded-full px-2.5 py-0.5 text-[13px] text-azul-oscuro" style={{ background: ESTADOS[p.estado].fondo }}>
                      {ESTADOS[p.estado].texto}
                    </span>
                  </td>
                  <td className="whitespace-nowrap">{fechaHora(p.creada_en)}</td>
                  <td className="whitespace-nowrap">{p.publicada_en ? fechaHora(p.publicada_en) : "–"}</td>
                  <td>{p.autor ?? "–"}</td>
                  <td className="whitespace-nowrap py-2">
                    <div className="flex gap-2 justify-end">
                      <button type="button" className="boton-borde !py-1 !px-3 !text-[14px]" onClick={() => abrir(p)} disabled={ocupado}>
                        Abrir en el editor
                      </button>
                      {p.estado === "borrador" && (
                        <button
                          type="button"
                          className="boton-borde !py-1 !px-3 !text-[14px]"
                          disabled={ocupado || validarPlantilla(p.cuerpo_texto).length > 0}
                          title={validarPlantilla(p.cuerpo_texto).length ? "Esta versión tiene errores: ábrela en el editor para corregirlos" : undefined}
                          onClick={() => setConfirmar({ id: p.id, version: p.version })}
                        >
                          Publicar
                        </button>
                      )}
                      {p.estado === "archivada" && (
                        <button type="button" className="boton-borde !py-1 !px-3 !text-[14px]" disabled={ocupado} onClick={() => restaurar(p)}>
                          Volver a esta versión
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="t-pequeno mt-2">&quot;Volver a esta versión&quot; crea un borrador nuevo con ese texto; para que el agente lo use, publícalo.</p>
      </div>

      <Confirmar
        abierto={confirmar !== null}
        titulo={confirmar?.version ? `¿Publicar la versión ${confirmar.version}?` : "¿Guardar y publicar este texto?"}
        textoConfirmar="Sí, publicar"
        ocupado={ocupado}
        onCancelar={() => setConfirmar(null)}
        onConfirmar={publicar}
      >
        <p>Todas las personas que terminen el diagnóstico desde ahora recibirán este mensaje.</p>
        {!confirmar?.version && <p>Primero se guardará como una versión nueva en borrador.</p>}
        <p>{publicada ? `La versión ${publicada.version} pasará a archivada; puedes volver a ella cuando quieras.` : "Es la primera versión publicada: reemplaza el mensaje de fábrica del agente."}</p>
        <p className="t-pequeno">El agente toma el cambio en máximo 1 minuto.</p>
      </Confirmar>
    </section>
  );
}

function BuscadorReal({ onElegir, elegido }: { onElegir: (r: { etiqueta: string; datos: DatosResultado }) => void; elegido: string | null }) {
  const [q, setQ] = useState("");
  const [lista, setLista] = useState<ResultadoBusqueda[] | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  return (
    <div className="space-y-2">
      <form
        role="search"
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            setMensaje(null);
            const r = await buscarDiagnosticos(q);
            setLista(r);
            if (!r.length) setMensaje("No encontramos personas con ese nombre o esos dígitos.");
          });
        }}
      >
        <label className="flex-1">
          <span className="sr-only">Nombre o últimos 4 dígitos del celular</span>
          <input className="campo" placeholder="Nombre o últimos 4 dígitos del celular" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button type="submit" className="boton-borde" disabled={ocupado || q.trim().length < 2}>Buscar</button>
      </form>
      {elegido && <p className="t-pequeno">Mostrando: <strong>{elegido}</strong></p>}
      {lista && lista.length > 0 && (
        <ul className="border border-linea rounded-xl divide-y divide-linea max-h-56 overflow-auto">
          {lista.map((r) => (
            <li key={r.diagnostico_id}>
              <button
                type="button"
                className="w-full text-left px-3 py-2 hover:bg-fondo flex justify-between gap-2"
                onClick={() =>
                  iniciar(async () => {
                    const d = await datosDiagnostico(r.diagnostico_id);
                    if (!d.ok || !d.datos) return setMensaje(d.mensaje);
                    onElegir({ etiqueta: `${r.nombre} (•••${r.telefono4}, versión ${r.version})`, datos: d.datos });
                    setLista(null);
                  })
                }
              >
                <span>{r.nombre} <span className="t-pequeno">•••{r.telefono4}</span></span>
                <span className="t-pequeno">{r.banda ? `${BANDAS[r.banda].emoji} ${BANDAS[r.banda].corto}` : ""} · v{r.version}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {mensaje && <p className="t-pequeno" role="status">{mensaje}</p>}
    </div>
  );
}
