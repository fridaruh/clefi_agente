"use client";
import { useState, useTransition } from "react";
import type { MiembroEquipo, Rol } from "@/types/db";
import { cambiarActivo, cambiarRol, invitarMiembro } from "@/app/(panel)/equipo/acciones";
import { fecha } from "@/lib/formato";
import { Aviso, Confirmar } from "@/components/agente/Confirmar";

const ROLES: Record<Rol, { nombre: string; descripcion: string }> = {
  admin: { nombre: "Administrador(a)", descripcion: "Ve todo y cambia la configuración del agente y del equipo." },
  analista: { nombre: "Analista", descripcion: "Ve a todas las personas y registra etapas. No cambia la configuración." },
  formador: { nombre: "Formador(a)", descripcion: "Solo ve a las personas de sus talleres." },
};

export function InvitarMiembro({ formadores }: { formadores: string[] }) {
  const vacio = { nombre: "", correo: "", rol: "analista" as Rol, formador_nombre: "" };
  const [f, setF] = useState(vacio);
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <form
      className="tarjeta space-y-4"
      aria-labelledby="titulo-invitar"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = await invitarMiembro({ ...f, formador_nombre: f.formador_nombre || undefined });
          setAviso(r);
          if (r.ok) setF(vacio);
        });
      }}
    >
      <h2 id="titulo-invitar" className="t-seccion">Invitar a alguien</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="t-sub">Nombre</span>
          <input className="campo" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} required autoComplete="off" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub">Correo</span>
          <input className="campo" type="email" value={f.correo} onChange={(e) => setF({ ...f, correo: e.target.value })} required autoComplete="off" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub">Rol</span>
          <select className="campo" value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value as Rol })}>
            {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v.nombre}</option>)}
          </select>
          <span className="t-pequeno">{ROLES[f.rol].descripcion}</span>
        </label>
        {f.rol === "formador" && (
          <label className="flex flex-col gap-1">
            <span className="t-sub">Nombre como formador(a)</span>
            <input className="campo" list="lista-formadores" value={f.formador_nombre} onChange={(e) => setF({ ...f, formador_nombre: e.target.value })} required />
            <span className="t-pequeno">Igual que en la lista de talleres, para que vea a sus personas.</span>
          </label>
        )}
      </div>
      <datalist id="lista-formadores">{formadores.map((x) => <option key={x} value={x} />)}</datalist>
      <div className="flex items-center gap-3">
        <button type="submit" className="boton-primario" disabled={ocupado}>{ocupado ? "Enviando…" : "Enviar invitación"}</button>
        <Aviso estado={aviso} />
      </div>
    </form>
  );
}

export function TablaEquipo({ miembros, yo }: { miembros: MiembroEquipo[]; yo: string }) {
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [confirmar, setConfirmar] = useState<MiembroEquipo | null>(null);
  const [ocupado, iniciar] = useTransition();
  const adminsActivos = miembros.filter((m) => m.rol === "admin" && m.activo).length;

  return (
    <div className="tarjeta !p-0">
      <div className="overflow-x-auto">
        <table className="tabla">
          <thead>
            <tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Desde</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr>
          </thead>
          <tbody>
            {miembros.map((m) => (
              <FilaMiembro
                key={m.user_id}
                m={m}
                soyYo={m.user_id === yo}
                unicoAdmin={m.rol === "admin" && m.activo && adminsActivos <= 1}
                ocupado={ocupado}
                onAviso={setAviso}
                onDesactivar={() => setConfirmar(m)}
                onReactivar={() => iniciar(async () => setAviso(await cambiarActivo({ user_id: m.user_id, activo: true })))}
              />
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-6 py-3"><Aviso estado={aviso} /></div>
      <Confirmar
        abierto={confirmar !== null}
        titulo={`¿Quitar el acceso de ${confirmar?.nombre ?? ""}?`}
        textoConfirmar="Sí, desactivar"
        peligro
        ocupado={ocupado}
        onCancelar={() => setConfirmar(null)}
        onConfirmar={() =>
          iniciar(async () => {
            const r = await cambiarActivo({ user_id: confirmar!.user_id, activo: false });
            setAviso(r);
            setConfirmar(null);
          })
        }
      >
        <p>No podrá volver a entrar al panel y su sesión se cerrará en su próxima acción. Sus cambios anteriores siguen en el historial.</p>
        <p>Puedes reactivarla cuando quieras.</p>
      </Confirmar>
    </div>
  );
}

function FilaMiembro({
  m, soyYo, unicoAdmin, ocupado, onAviso, onDesactivar, onReactivar,
}: {
  m: MiembroEquipo; soyYo: boolean; unicoAdmin: boolean; ocupado: boolean;
  onAviso: (a: { ok: boolean; mensaje: string }) => void; onDesactivar: () => void; onReactivar: () => void;
}) {
  const [rol, setRol] = useState<Rol>(m.rol);
  const [formador, setFormador] = useState(m.formador_nombre ?? "");
  const [guardando, iniciar] = useTransition();
  const cambio = rol !== m.rol || (rol === "formador" && formador !== (m.formador_nombre ?? ""));
  const bloqueoRol = unicoAdmin ? "Es el único administrador activo: nombra a otro admin antes de cambiar su rol." : undefined;

  return (
    <tr className="align-top">
      <td className="py-3 font-medium">{m.nombre}{soyYo && <span className="t-pequeno"> (tú)</span>}</td>
      <td className="py-3 break-all">{m.correo}</td>
      <td className="py-2 min-w-[220px]">
        <label className="sr-only" htmlFor={`rol-${m.user_id}`}>Rol de {m.nombre}</label>
        <select id={`rol-${m.user_id}`} className="campo !py-1" value={rol} disabled={Boolean(bloqueoRol) || !m.activo} title={bloqueoRol} onChange={(e) => setRol(e.target.value as Rol)}>
          {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v.nombre}</option>)}
        </select>
        {rol === "formador" && (
          <>
            <label className="sr-only" htmlFor={`form-${m.user_id}`}>Nombre como formador(a)</label>
            <input id={`form-${m.user_id}`} className="campo !py-1 mt-1" list="lista-formadores" placeholder="Nombre en los talleres" value={formador} onChange={(e) => setFormador(e.target.value)} />
          </>
        )}
        {bloqueoRol && <span className="block t-pequeno mt-1">Único admin activo</span>}
        {cambio && (
          <button
            type="button"
            className="boton-borde !py-1 !px-3 !text-[14px] mt-1"
            disabled={guardando || (rol === "formador" && !formador.trim())}
            onClick={() => {
              if (soyYo && m.rol === "admin" && rol !== "admin" && !window.confirm("Vas a quitarte el rol de administrador: dejarás de ver esta página. ¿Continuar?")) return;
              iniciar(async () => onAviso(await cambiarRol({ user_id: m.user_id, rol, formador_nombre: rol === "formador" ? formador : undefined })));
            }}
          >
            Guardar rol
          </button>
        )}
      </td>
      <td className="py-3 whitespace-nowrap">{fecha(m.creado_en)}</td>
      <td className="py-3">{m.activo ? "✔ Activo" : "Inactivo"}</td>
      <td className="py-2 whitespace-nowrap">
        {m.activo ? (
          <button
            type="button"
            className="boton-borde !py-1 !px-3 !text-[14px]"
            disabled={ocupado || soyYo || unicoAdmin}
            title={soyYo ? "No puedes desactivarte a ti misma(o)" : unicoAdmin ? "Es el único administrador activo" : undefined}
            onClick={onDesactivar}
          >
            Desactivar
          </button>
        ) : (
          <button type="button" className="boton-borde !py-1 !px-3 !text-[14px]" disabled={ocupado} onClick={onReactivar}>Reactivar</button>
        )}
      </td>
    </tr>
  );
}
