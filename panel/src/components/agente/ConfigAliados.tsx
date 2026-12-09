"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Aliado, OpcionPregunta, RequisitoAliado } from "@/types/db";
import {
  enviarPendiente, guardarAliado, guardarRequisitos, listarPendientes, terminarEnvios, vistaPreviaRequisitos,
  type EnvioPendiente, type VistaPreviaRequisitos,
} from "@/app/(panel)/agente/configuracion/acciones";
import { NOMBRE_GRUPO, REGLAS_ESPECIALES, type ReglaEspecial } from "@/lib/requisitos";
import { esUrlHttps } from "@/lib/plantilla/motor";
import { entero, fecha } from "@/lib/formato";
import { Aviso, Confirmar } from "./Confirmar";
import { PAUSA_ENVIOS_MS } from "./constantes";

// ----------------------------------------------------------------------------- requisitos

interface PropsRequisitos {
  aliados: Aliado[];
  requisitos: RequisitoAliado[];
  opciones: Record<string, OpcionPregunta[]>;
}

export function ConfigRequisitos({ aliados, requisitos, opciones }: PropsRequisitos) {
  return (
    <div className="space-y-6">
      <p className="t-pequeno">
        Define qué necesita una persona para que su perfil coincida con cada aliado. Antes de guardar, revisa cuántas personas cambiarían
        de grupo. Los diagnósticos ya calculados no cambian: la regla nueva aplica a los siguientes.
      </p>
      {aliados.map((a) => (
        <RequisitosAliado key={a.id} aliado={a} requisitos={requisitos.filter((r) => r.aliado_id === a.id)} opciones={opciones} />
      ))}
    </div>
  );
}

type Edicion = { id: string; activo: boolean; nombre_persona: string; opciones_cumple: string[] };

function RequisitosAliado({ aliado, requisitos, opciones }: { aliado: Aliado; requisitos: RequisitoAliado[]; opciones: Record<string, OpcionPregunta[]> }) {
  const router = useRouter();
  const inicial = useMemo<Edicion[]>(
    () => [...requisitos].sort((a, b) => a.orden - b.orden).map((r) => ({ id: r.id, activo: r.activo, nombre_persona: r.nombre_persona, opciones_cumple: [...r.opciones_cumple] })),
    [requisitos],
  );
  const [edicion, setEdicion] = useState<Edicion[]>(inicial);
  const [previa, setPrevia] = useState<{ firma: string; datos: VistaPreviaRequisitos } | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, iniciar] = useTransition();

  const firma = JSON.stringify(edicion);
  const cambio = firma !== JSON.stringify(inicial);
  const previaVigente = previa?.firma === firma;
  const porId = new Map(requisitos.map((r) => [r.id, r]));
  const actualizar = (id: string, f: (e: Edicion) => Edicion) => setEdicion((l) => l.map((e) => (e.id === id ? f(e) : e)));

  return (
    <section className="tarjeta space-y-4" aria-labelledby={`req-${aliado.id}`}>
      <div className="flex flex-wrap justify-between gap-2 items-baseline">
        <h3 id={`req-${aliado.id}`} className="t-seccion">{aliado.nombre}</h3>
        <span className="t-pequeno">{aliado.requisitos_version ? `Versión de requisitos ${aliado.requisitos_version}` : ""}{!aliado.activo ? " · aliado inactivo" : ""}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="tabla">
          <thead><tr><th>Activo</th><th>Nombre que ve la persona</th><th>Cumple si…</th></tr></thead>
          <tbody>
            {edicion.map((e) => {
              const r = porId.get(e.id)!;
              const ops = r.pregunta_id ? opciones[r.pregunta_id] ?? [] : [];
              return (
                <tr key={e.id} className="align-top">
                  <td className="py-3">
                    <input type="checkbox" checked={e.activo} onChange={(x) => actualizar(e.id, (v) => ({ ...v, activo: x.target.checked }))} aria-label={`Requisito ${e.nombre_persona} activo`} />
                  </td>
                  <td className="py-2 min-w-[220px]">
                    <input className="campo !py-1" value={e.nombre_persona} onChange={(x) => actualizar(e.id, (v) => ({ ...v, nombre_persona: x.target.value }))} aria-label={`Nombre del requisito ${r.clave}`} />
                    <code className="t-pequeno">{r.clave}</code>
                  </td>
                  <td className="py-2">
                    {r.regla_especial ? (
                      <span className="t-pequeno !font-normal">{REGLAS_ESPECIALES[r.regla_especial as ReglaEspecial] ?? r.regla_especial} <span className="block">(regla fija)</span></span>
                    ) : (
                      <fieldset>
                        <legend className="t-pequeno">Pregunta #{r.pregunta_id}: marca las respuestas que cumplen</legend>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                          {ops.map((o) => (
                            <label key={o.id} className="flex items-center gap-1.5 text-[14px]">
                              <input
                                type="checkbox"
                                checked={e.opciones_cumple.includes(o.id)}
                                onChange={(x) =>
                                  actualizar(e.id, (v) => ({
                                    ...v,
                                    opciones_cumple: x.target.checked ? [...v.opciones_cumple, o.id] : v.opciones_cumple.filter((y) => y !== o.id),
                                  }))
                                }
                              />
                              {o.texto}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {previaVigente && previa && <ResumenImpacto d={previa.datos} />}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="boton-borde"
          disabled={!cambio || ocupado}
          onClick={() =>
            iniciar(async () => {
              setAviso(null);
              const r = await vistaPreviaRequisitos({ aliado_id: aliado.id, requisitos: edicion });
              if (r.ok && r.datos) setPrevia({ firma, datos: r.datos });
              else setAviso(r);
            })
          }
        >
          {ocupado && !confirmar ? "Calculando…" : "Ver a cuántas personas afecta"}
        </button>
        <button type="button" className="boton-primario" disabled={!cambio || !previaVigente || ocupado} onClick={() => setConfirmar(true)}>
          Guardar requisitos
        </button>
        {cambio && (
          <button type="button" className="boton-borde" disabled={ocupado} onClick={() => { setEdicion(inicial); setPrevia(null); }}>
            Deshacer cambios
          </button>
        )}
        {cambio && !previaVigente && <span className="t-pequeno">Primero revisa a cuántas personas afecta.</span>}
      </div>
      <Aviso estado={aviso} />

      <Confirmar
        abierto={confirmar}
        titulo={`¿Guardar los requisitos de ${aliado.nombre}?`}
        textoConfirmar="Sí, guardar"
        ocupado={ocupado}
        onCancelar={() => setConfirmar(false)}
        onConfirmar={() =>
          iniciar(async () => {
            const r = await guardarRequisitos({ aliado_id: aliado.id, requisitos: edicion });
            setAviso(r);
            setConfirmar(false);
            if (r.ok) {
              setPrevia(null);
              router.refresh();
            }
          })
        }
      >
        {previa && <p>Con la regla nueva, <strong>{entero(previa.datos.cambian)}</strong> de {entero(previa.datos.evaluadas)} personas evaluadas cambiarían de grupo.</p>}
        <p>Los resultados ya entregados no cambian. La regla nueva aplica a los diagnósticos que terminen desde ahora (el agente la toma en máximo 1 minuto).</p>
      </Confirmar>
    </section>
  );
}

function ResumenImpacto({ d }: { d: VistaPreviaRequisitos }) {
  const movimientos = Object.entries(d.movimientos).sort((a, b) => b[1] - a[1]);
  return (
    <div className="rounded-xl border border-linea p-4 space-y-2" style={{ background: "color-mix(in srgb, var(--azul-claro) 8%, white)" }} role="status">
      <p>
        Con la regla nueva, <strong className="cifra">{entero(d.cambian)}</strong> de <span className="cifra">{entero(d.evaluadas)}</span> personas con
        diagnóstico vigente cambiarían de grupo.
      </p>
      <ul className="t-pequeno !font-normal space-y-0.5">
        <li>Empezarían a aplicar: <strong>{entero(d.empiezanAAplicar)}</strong></li>
        <li>Dejarían de aplicar: <strong>{entero(d.dejanDeAplicar)}</strong></li>
        {movimientos.map(([k, n]) => {
          const [a, b] = k.split("->").map(Number) as [0 | 1 | 2 | 3, 0 | 1 | 2 | 3];
          return <li key={k}>{NOMBRE_GRUPO[a]} → {NOMBRE_GRUPO[b]}: {entero(n)}</li>;
        })}
      </ul>
      <p className="t-pequeno">Es una simulación: no cambia lo que ya vio cada persona. Solo cuenta a quienes ya fueron evaluados con este aliado.</p>
    </div>
  );
}

// ----------------------------------------------------------------------------- aliados

export function ConfigAliados({ aliados, pendientes }: { aliados: Aliado[]; pendientes: Record<string, number> }) {
  return (
    <div className="space-y-4">
      <p className="t-pequeno">
        Cuando un aliado tiene URL, el agente envía el enlace de solicitud de inmediato. Sin URL, el envío queda pendiente y se puede
        mandar después desde aquí. Si dos aliados empatan en requisitos, gana el de menor número de prioridad.
      </p>
      {aliados.map((a) => <FormAliado key={a.id} a={a} nPendientes={pendientes[a.id] ?? 0} />)}
    </div>
  );
}

function FormAliado({ a, nPendientes }: { a: Aliado; nPendientes: number }) {
  const router = useRouter();
  const [f, setF] = useState({ url: a.url ?? "", prioridad: String(a.prioridad), activo: a.activo });
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [pendientes, setPendientes] = useState<EnvioPendiente[] | null>(null);
  const [ocupado, iniciar] = useTransition();
  const urlMala = f.url.trim() !== "" && !esUrlHttps(f.url.trim());
  const cambio = f.url.trim() !== (a.url ?? "") || f.prioridad !== String(a.prioridad) || f.activo !== a.activo;

  return (
    <section className="tarjeta space-y-3" aria-labelledby={`aliado-${a.id}`}>
      <h3 id={`aliado-${a.id}`} className="t-seccion">{a.nombre}</h3>
      <form
        className="grid gap-3 md:grid-cols-[3fr_1fr_auto_auto] items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (urlMala) return;
          if (a.url && !f.url.trim() && !window.confirm(`Vas a quitar la URL de ${a.nombre}. Los próximos envíos quedarán pendientes. ¿Continuar?`)) return;
          if (a.activo && !f.activo && !window.confirm(`Vas a desactivar a ${a.nombre}: el agente dejará de evaluar y enviar a este aliado. ¿Continuar?`)) return;
          iniciar(async () => {
            const r = await guardarAliado({ id: a.id, url: f.url, prioridad: f.prioridad, activo: f.activo });
            setAviso(r);
            if (r.ok && r.datos?.urlNueva) setPendientes(r.datos.pendientes);
            if (r.ok) router.refresh();
          });
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="t-sub">URL de solicitud</span>
          <input className="campo" type="url" inputMode="url" placeholder="https://" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} aria-invalid={urlMala} />
          {urlMala && <span className="t-pequeno !font-normal" style={{ color: "#9B1C1C" }}>Debe empezar por https:// y ser una dirección completa.</span>}
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub">Prioridad</span>
          <input className="campo cifra" type="number" min={1} max={99} value={f.prioridad} onChange={(e) => setF({ ...f, prioridad: e.target.value })} />
        </label>
        <label className="flex items-center gap-2 pb-2">
          <input type="checkbox" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Activo
        </label>
        <button type="submit" className="boton-primario" disabled={!cambio || urlMala || ocupado}>Guardar</button>
      </form>
      <Aviso estado={aviso} />

      {pendientes === null && a.url && nPendientes > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-linea p-3">
          <span>Hay <strong>{entero(nPendientes)}</strong> {nPendientes === 1 ? "enlace pendiente" : "enlaces pendientes"} de {a.nombre}.</span>
          <button type="button" className="boton-secundario !py-1.5" disabled={ocupado} onClick={() => iniciar(async () => setPendientes(await listarPendientes(a.id)))}>
            Ver y enviar
          </button>
        </div>
      )}
      {pendientes !== null && <EnvioPendientes aliado={a.nombre} lista={pendientes} />}
    </section>
  );
}

type EstadoEnvio = { ok: boolean; mensaje: string } | "enviando";

function EnvioPendientes({ aliado, lista }: { aliado: string; lista: EnvioPendiente[] }) {
  const router = useRouter();
  const [estado, setEstado] = useState<Record<string, EstadoEnvio>>({});
  const [corriendo, setCorriendo] = useState(false);
  const [confirmar, setConfirmar] = useState<string[] | null>(null);
  const faltan = lista.filter((e) => !(estado[e.id] && estado[e.id] !== "enviando" && (estado[e.id] as { ok: boolean }).ok));
  const hechos = lista.length - faltan.length;

  async function enviar(ids: string[]) {
    setCorriendo(true);
    for (let i = 0; i < ids.length; i++) {
      setEstado((x) => ({ ...x, [ids[i]]: "enviando" }));
      const r = await enviarPendiente(ids[i]);
      setEstado((x) => ({ ...x, [ids[i]]: r }));
      if (i < ids.length - 1) await new Promise((res) => setTimeout(res, PAUSA_ENVIOS_MS));
    }
    await terminarEnvios();
    setCorriendo(false);
    router.refresh();
  }

  if (!lista.length) return <p className="t-pequeno">No hay enlaces pendientes de {aliado}.</p>;

  return (
    <div className="rounded-xl border border-linea p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="t-sub">Enlaces pendientes de {aliado}: {entero(lista.length)}</p>
        <button type="button" className="boton-secundario" disabled={corriendo || !faltan.length} onClick={() => setConfirmar(faltan.map((e) => e.id))}>
          Enviar todos ({entero(faltan.length)})
        </button>
      </div>
      {(corriendo || hechos > 0) && (
        <div>
          <div className="h-2 rounded-full bg-fondo overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={lista.length} aria-valuenow={hechos} aria-label="Progreso del envío">
            <div className="h-full" style={{ width: `${(hechos / lista.length) * 100}%`, background: "var(--verde)" }} />
          </div>
          <p className="t-pequeno mt-1" aria-live="polite">{entero(hechos)} de {entero(lista.length)} enviados{corriendo ? " (un envío cada 1,5 segundos)" : ""}.</p>
        </div>
      )}
      <ul className="divide-y divide-linea max-h-80 overflow-auto">
        {lista.map((e) => {
          const s = estado[e.id];
          return (
            <li key={e.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="flex-1 min-w-[180px]">{e.nombre} <span className="t-pequeno">•••{e.telefono4} · desde {fecha(e.enviado_en)}</span></span>
              {s === "enviando" ? (
                <span className="t-pequeno">Enviando…</span>
              ) : s ? (
                <span className="t-pequeno !font-normal" style={{ color: s.ok ? "var(--azul-oscuro)" : "#9B1C1C" }}>{s.ok ? "✔ " : "⚠ "}{s.mensaje}</span>
              ) : null}
              {(!s || (s !== "enviando" && !s.ok)) && (
                <button type="button" className="boton-borde !py-1 !px-3 !text-[14px]" disabled={corriendo} onClick={() => setConfirmar([e.id])}>
                  {s ? "Reintentar" : "Enviar"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <Confirmar
        abierto={confirmar !== null}
        titulo={confirmar && confirmar.length > 1 ? `¿Enviar ${confirmar.length} enlaces por WhatsApp?` : "¿Enviar este enlace por WhatsApp?"}
        textoConfirmar="Sí, enviar"
        onCancelar={() => setConfirmar(null)}
        onConfirmar={() => {
          const ids = confirmar ?? [];
          setConfirmar(null);
          void enviar(ids);
        }}
      >
        <p>Cada persona recibirá por WhatsApp el enlace de {aliado} para presentar su solicitud. Este mensaje no se puede deshacer.</p>
        {confirmar && confirmar.length > 1 && <p>Se envían de uno en uno, con una pausa de 1,5 segundos. No cierres esta página hasta que termine.</p>}
        <p className="t-pequeno">Si acabas de cargar la URL y el envío falla, espera un minuto y reintenta: el agente puede tardar ese tiempo en ver la URL nueva.</p>
      </Confirmar>
    </div>
  );
}
