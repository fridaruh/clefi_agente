"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BANDAS, PALETA_GRAFICOS } from "@/lib/catalogo";
import { entero, porcentaje } from "@/lib/formato";

// Los gráficos reciben datos ya calculados en el servidor. Texto siempre en tinta ceniza o azul oscuro, nunca del color de la serie.
const TINTA = "#212322";
const TINTA_SUAVE = "#4a4f4d";
const LINEA = "#dce3ea";
const [AZUL_OSCURO, AZUL_CLARO] = PALETA_GRAFICOS;

/** Parte un texto en líneas de hasta `max` caracteres, a lo sumo `lineas` líneas. */
function partir(texto: string, max: number, lineas = 2): string[] {
  const palabras = texto.split(" ");
  const out: string[] = [];
  let actual = "";
  for (const p of palabras) {
    if ((actual + " " + p).trim().length > max && actual) {
      out.push(actual);
      actual = p;
    } else actual = (actual + " " + p).trim();
  }
  if (actual) out.push(actual);
  if (out.length > lineas) {
    const resto = out.slice(lineas - 1).join(" ");
    return [...out.slice(0, lineas - 1), resto.length > max ? `${resto.slice(0, max - 1)}…` : resto];
  }
  return out;
}

interface PropsTick {
  x?: number;
  y?: number;
  payload?: { value: string };
  subs: Map<string, string>;
  maxCaracteres: number;
}

/** Etiqueta de categoría de hasta dos líneas, con una línea secundaria opcional (por ejemplo el % de paso). */
function TickCategoria({ x = 0, y = 0, payload, subs, maxCaracteres }: PropsTick) {
  const valor = payload?.value ?? "";
  const lineas = partir(valor, maxCaracteres);
  const sub = subs.get(valor);
  const total = lineas.length + (sub ? 1 : 0);
  const inicio = -((total - 1) * 8);
  return (
    <text x={x - 8} y={y} textAnchor="end" fill={TINTA} fontSize={13}>
      {lineas.map((l, i) => (
        <tspan key={i} x={x - 8} dy={i === 0 ? inicio + 4 : 16}>{l}</tspan>
      ))}
      {sub && (
        <tspan x={x - 8} dy={16} fill={TINTA_SUAVE} fontSize={12}>{sub}</tspan>
      )}
    </text>
  );
}

interface PropsTooltip {
  active?: boolean;
  payload?: readonly { payload?: unknown }[];
}

function CajaTooltip({ children }: { children: React.ReactNode }) {
  return (
    <div className="tarjeta !p-3 t-pequeno !font-normal text-ceniza" style={{ boxShadow: "0 2px 12px rgba(0,45,71,0.18)" }}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Barras horizontales de una sola serie (embudo, razones, abandono, detalles)
// ---------------------------------------------------------------------------

export interface DatoBarra {
  etiqueta: string;
  valor: number;
  /** Segunda línea bajo la etiqueta (por ejemplo "62 % de la etapa anterior"). */
  sub?: string;
  /** Texto del tooltip, una línea por elemento. */
  detalle?: string[];
}

export function BarrasHorizontales({
  datos, color = "azul-oscuro", nombreSerie, anchoEtiqueta = 250, maxCaracteres = 34,
}: {
  datos: DatoBarra[];
  color?: "azul-oscuro" | "azul-claro" | "ceniza";
  nombreSerie: string;
  anchoEtiqueta?: number;
  maxCaracteres?: number;
}) {
  const relleno = color === "azul-claro" ? AZUL_CLARO : color === "ceniza" ? PALETA_GRAFICOS[4] : AZUL_OSCURO;
  const subs = new Map(datos.filter((d) => d.sub).map((d) => [d.etiqueta, d.sub as string]));
  const alto = datos.length * 52 + 16;
  return (
    <div role="img" aria-label={`Gráfico de barras: ${nombreSerie}. ${datos.map((d) => `${d.etiqueta}: ${entero(d.valor)}`).join("; ")}`}>
      <ResponsiveContainer width="100%" height={alto}>
        <BarChart data={datos} layout="vertical" margin={{ top: 4, right: 56, bottom: 4, left: 0 }} barCategoryGap={12}>
          <CartesianGrid horizontal={false} stroke={LINEA} />
          <XAxis type="number" hide domain={[0, "dataMax"]} />
          <YAxis
            type="category"
            dataKey="etiqueta"
            width={anchoEtiqueta}
            tickLine={false}
            axisLine={{ stroke: LINEA }}
            interval={0}
            tick={<TickCategoria subs={subs} maxCaracteres={maxCaracteres} />}
          />
          <Tooltip
            cursor={{ fill: "rgba(0,45,71,0.05)" }}
            content={({ active, payload }: PropsTooltip) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as DatoBarra;
              return (
                <CajaTooltip>
                  <p className="font-medium text-azul-oscuro">{d.etiqueta}</p>
                  <p>{nombreSerie}: <span className="cifra font-medium">{entero(d.valor)}</span></p>
                  {d.detalle?.map((l) => <p key={l}>{l}</p>)}
                </CajaTooltip>
              );
            }}
          />
          <Bar dataKey="valor" fill={relleno} barSize={20} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="valor" position="right" fill={TINTA} fontSize={13} formatter={(v: unknown) => entero(Number(v))} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 9.2 Barras apiladas del semáforo (conteos o porcentajes)
// ---------------------------------------------------------------------------

export interface DatoSemaforo {
  grupo: string;
  verde: number;
  amarillo: number;
  rojo: number;
  total: number;
}

const SERIES_SEMAFORO = [
  { clave: "verde", ...BANDAS.verde },
  { clave: "amarillo", ...BANDAS.amarillo },
  { clave: "rojo", ...BANDAS.rojo },
] as const;

export function LeyendaSemaforo() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1" aria-label="Leyenda del semáforo">
      {SERIES_SEMAFORO.map((s) => (
        <li key={s.clave} className="flex items-center gap-2 t-pequeno !font-normal text-ceniza">
          <span aria-hidden className="inline-block w-3 h-3 rounded-sm" style={{ background: s.color }} />
          <span aria-hidden>{s.emoji}</span>
          {s.corto}
        </li>
      ))}
    </ul>
  );
}

export function BarrasSemaforo({ datos }: { datos: DatoSemaforo[] }) {
  const [modo, setModo] = useState<"cantidad" | "porcentaje">("cantidad");
  const subs = new Map(datos.map((d) => [d.grupo, `${entero(d.total)} ${d.total === 1 ? "persona" : "personas"}`]));
  const alto = datos.length * 52 + (modo === "porcentaje" ? 56 : 56);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <LeyendaSemaforo />
        <div role="group" aria-label="Mostrar como" className="inline-flex rounded-xl border border-linea overflow-hidden">
          {(["cantidad", "porcentaje"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={modo === m}
              onClick={() => setModo(m)}
              className={`px-3 py-1.5 text-[14px] font-medium ${modo === m ? "bg-azul-oscuro text-white" : "bg-white text-azul-oscuro"}`}
            >
              {m === "cantidad" ? "Cantidad" : "Porcentaje"}
            </button>
          ))}
        </div>
      </div>
      <div
        role="img"
        aria-label={`Barras apiladas del semáforo por grupo. ${datos
          .map((d) => `${d.grupo}: ${d.verde} listos, ${d.amarillo} en acompañamiento, ${d.rojo} no aptos`)
          .join("; ")}`}
      >
        <ResponsiveContainer width="100%" height={alto}>
          <BarChart
            data={datos}
            layout="vertical"
            stackOffset={modo === "porcentaje" ? "expand" : "none"}
            margin={{ top: 4, right: 24, bottom: 4, left: 0 }}
            barCategoryGap={12}
          >
            <CartesianGrid horizontal={false} stroke={LINEA} />
            <XAxis
              type="number"
              tickLine={false}
              axisLine={{ stroke: LINEA }}
              tick={{ fill: TINTA, fontSize: 12 }}
              allowDecimals={false}
              tickFormatter={(v: number) => (modo === "porcentaje" ? `${Math.round(v * 100)} %` : entero(v))}
            />
            <YAxis
              type="category"
              dataKey="grupo"
              width={230}
              tickLine={false}
              axisLine={{ stroke: LINEA }}
              interval={0}
              tick={<TickCategoria subs={subs} maxCaracteres={30} />}
            />
            <Tooltip
              cursor={{ fill: "rgba(0,45,71,0.05)" }}
              content={({ active, payload }: PropsTooltip) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as DatoSemaforo;
                return (
                  <CajaTooltip>
                    <p className="font-medium text-azul-oscuro">{d.grupo}</p>
                    {SERIES_SEMAFORO.map((s) => (
                      <p key={s.clave}>
                        <span aria-hidden>{s.emoji}</span> {s.corto}:{" "}
                        <span className="cifra font-medium">{entero(d[s.clave])}</span>{" "}
                        ({porcentaje(d.total ? d[s.clave] / d.total : null, 1)})
                      </p>
                    ))}
                    <p>Total: <span className="cifra font-medium">{entero(d.total)}</span></p>
                  </CajaTooltip>
                );
              }}
            />
            {SERIES_SEMAFORO.map((s) => (
              <Bar
                key={s.clave}
                dataKey={s.clave}
                name={s.corto}
                stackId="semaforo"
                fill={s.color}
                stroke="#ffffff"
                strokeWidth={2}
                barSize={20}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 9.1 Tendencia mensual de la movilidad
// ---------------------------------------------------------------------------

export interface DatoTendencia {
  etiqueta: string;
  mes: string;
  movilidad: number; // 0 a 1
  verdes: number;
  base: number;
}

export function TendenciaMovilidad({ datos }: { datos: DatoTendencia[] }) {
  return (
    <div
      role="img"
      aria-label={`Movilidad mensual. ${datos.map((d) => `${d.etiqueta}: ${porcentaje(d.movilidad)} (${d.verdes} de ${d.base})`).join("; ")}`}
    >
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={datos} margin={{ top: 24, right: 8, bottom: 4, left: 0 }}>
          <CartesianGrid vertical={false} stroke={LINEA} />
          <XAxis dataKey="etiqueta" tickLine={false} axisLine={{ stroke: LINEA }} tick={{ fill: TINTA, fontSize: 12 }} />
          <YAxis
            domain={[0, 1]}
            ticks={[0, 0.25, 0.5, 0.75, 1]}
            tickLine={false}
            axisLine={false}
            width={44}
            tick={{ fill: TINTA, fontSize: 12 }}
            tickFormatter={(v: number) => `${Math.round(v * 100)} %`}
          />
          <Tooltip
            cursor={{ fill: "rgba(0,45,71,0.05)" }}
            content={({ active, payload }: PropsTooltip) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as DatoTendencia;
              return (
                <CajaTooltip>
                  <p className="font-medium text-azul-oscuro">{d.etiqueta}</p>
                  <p>Movilidad 🟡 → 🟢: <span className="cifra font-medium">{porcentaje(d.movilidad, 1)}</span></p>
                  <p>{entero(d.verdes)} de {entero(d.base)} personas</p>
                </CajaTooltip>
              );
            }}
          />
          <Bar dataKey="movilidad" fill={AZUL_OSCURO} barSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            <LabelList dataKey="movilidad" position="top" fill={TINTA} fontSize={12} formatter={(v: unknown) => porcentaje(Number(v))} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
