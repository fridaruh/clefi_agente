"use client";
import { useState, useTransition } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CostoConfig } from "@/types/db";
import { revisarCanal, agregarCosto, editarCosto } from "@/app/(panel)/agente/canal/acciones";
import { TIPOS_COSTO, type TipoCosto } from "@/lib/costos";
import { PALETA_GRAFICOS } from "@/lib/catalogo";
import { Aviso } from "./Confirmar";

export function BotonRevisarCanal() {
  const [ocupado, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <button type="button" className="boton-primario self-start" disabled={ocupado} onClick={() => iniciar(async () => setAviso(await revisarCanal()))}>
        {ocupado ? "Revisando…" : "Revisar ahora"}
      </button>
      <Aviso estado={aviso} />
    </div>
  );
}

const formatoEje = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n));

export function GraficoTokens({ datos }: { datos: { dia: string; entrada: number; salida: number }[] }) {
  if (!datos.length) return null;
  return (
    <figure aria-label="Tokens de entrada y salida por día">
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={datos} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#DCE3EA" />
            <XAxis dataKey="dia" tick={{ fontSize: 12, fill: "#212322" }} tickLine={false} />
            <YAxis tickFormatter={formatoEje} tick={{ fontSize: 12, fill: "#212322" }} tickLine={false} axisLine={false} width={56} />
            <Tooltip formatter={(v) => Number(v).toLocaleString("es-CO")} />
            <Legend wrapperStyle={{ fontSize: 13 }} />
            <Bar dataKey="entrada" name="Tokens de entrada" stackId="t" fill={PALETA_GRAFICOS[0]} />
            <Bar dataKey="salida" name="Tokens de salida" stackId="t" fill={PALETA_GRAFICOS[1]} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="t-pequeno mt-1">Los mismos valores están en la tabla por día.</figcaption>
    </figure>
  );
}

export function TablaCostos({ costos, hoy }: { costos: CostoConfig[]; hoy: string }) {
  const conceptos = [...new Set(costos.map((c) => c.concepto))];
  const [nuevo, setNuevo] = useState({ concepto: "", tipo: "fijo_mensual" as TipoCosto, valor_usd: "", vigente_desde: hoy });
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [ocupado, iniciar] = useTransition();

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table className="tabla">
          <thead>
            <tr><th>Concepto</th><th>Tipo</th><th>Valor (US$)</th><th>Vigente desde</th><th><span className="sr-only">Guardar</span></th></tr>
          </thead>
          <tbody>
            {costos.map((c) => <FilaCosto key={c.id} c={c} onAviso={setAviso} />)}
          </tbody>
        </table>
      </div>

      <form
        className="grid gap-3 md:grid-cols-[1.5fr_1.5fr_1fr_1fr_auto] items-end border-t border-linea pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            const r = await agregarCosto({ ...nuevo, valor_usd: nuevo.valor_usd.replace(",", ".") });
            setAviso(r);
            if (r.ok) setNuevo({ concepto: "", tipo: "fijo_mensual", valor_usd: "", vigente_desde: hoy });
          });
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="t-sub">Concepto</span>
          <input className="campo" list="conceptos-costo" value={nuevo.concepto} onChange={(e) => setNuevo({ ...nuevo, concepto: e.target.value })} required />
          <datalist id="conceptos-costo">
            {["Ollama Cloud", "Railway", "VPS Hostinger", "Supabase", ...conceptos].filter((v, i, a) => a.indexOf(v) === i).map((c) => <option key={c} value={c} />)}
          </datalist>
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub">Tipo</span>
          <select className="campo" value={nuevo.tipo} onChange={(e) => setNuevo({ ...nuevo, tipo: e.target.value as TipoCosto })}>
            {Object.entries(TIPOS_COSTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub">Valor (US$)</span>
          <input className="campo" inputMode="decimal" value={nuevo.valor_usd} onChange={(e) => setNuevo({ ...nuevo, valor_usd: e.target.value })} required />
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub">Vigente desde</span>
          <input className="campo" type="date" value={nuevo.vigente_desde} onChange={(e) => setNuevo({ ...nuevo, vigente_desde: e.target.value })} required />
        </label>
        <button type="submit" className="boton-secundario" disabled={ocupado}>Agregar</button>
      </form>
      <p className="t-pequeno">
        Para cambiar una tarifa desde una fecha, agrega una fila nueva con esa fecha: así los meses anteriores conservan su costo. Si
        Ollama Cloud es una suscripción, regístralo como &quot;Fijo mensual&quot;.
      </p>
      <Aviso estado={aviso} />
    </div>
  );
}

function FilaCosto({ c, onAviso }: { c: CostoConfig; onAviso: (a: { ok: boolean; mensaje: string }) => void }) {
  const [valor, setValor] = useState(String(c.valor_usd).replace(".", ","));
  const [desde, setDesde] = useState(String(c.vigente_desde).slice(0, 10));
  const [ocupado, iniciar] = useTransition();
  const cambio = valor.replace(",", ".") !== String(c.valor_usd) || desde !== String(c.vigente_desde).slice(0, 10);
  return (
    <tr>
      <td>{c.concepto}</td>
      <td className="t-pequeno !font-normal">{TIPOS_COSTO[c.tipo]}</td>
      <td>
        <label className="sr-only" htmlFor={`valor-${c.id}`}>Valor de {c.concepto}</label>
        <input id={`valor-${c.id}`} className="campo !py-1 max-w-[120px] cifra" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
      </td>
      <td>
        <label className="sr-only" htmlFor={`desde-${c.id}`}>Vigente desde</label>
        <input id={`desde-${c.id}`} className="campo !py-1 max-w-[160px]" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
      </td>
      <td>
        <button
          type="button"
          className="boton-borde !py-1 !px-3 !text-[14px]"
          disabled={!cambio || ocupado}
          onClick={() => iniciar(async () => onAviso(await editarCosto({ id: c.id, valor_usd: valor.replace(",", "."), vigente_desde: desde })))}
        >
          Guardar
        </button>
      </td>
    </tr>
  );
}
