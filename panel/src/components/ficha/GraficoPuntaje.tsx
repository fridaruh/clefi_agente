"use client";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { decimal } from "@/lib/formato";

export interface PuntoPuntaje {
  version: string;
  puntaje: number;
}

/** Línea del puntaje final por versión completa (PRD 8.2). Los mismos datos van en la tabla de abajo. */
export function GraficoPuntaje({ datos }: { datos: PuntoPuntaje[] }) {
  return (
    <div className="h-[260px] w-full" role="img" aria-label={`Puntaje final por versión: ${datos.map((d) => `${d.version} ${decimal(d.puntaje)}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={datos} margin={{ top: 12, right: 24, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="#DCE3EA" vertical={false} />
          <XAxis dataKey="version" tick={{ fill: "#212322", fontSize: 13 }} stroke="#DCE3EA" />
          <YAxis
            domain={[1, 5]}
            ticks={[1, 2, 3, 4, 5]}
            tick={{ fill: "#212322", fontSize: 13 }}
            tickFormatter={(v: number) => decimal(v, 0)}
            stroke="#DCE3EA"
            width={32}
          />
          <Tooltip
            formatter={(v) => [decimal(Number(v)), "Puntaje final"]}
            contentStyle={{ borderRadius: 12, border: "1px solid #DCE3EA", fontSize: 13 }}
          />
          <Line
            type="monotone"
            dataKey="puntaje"
            stroke="#002D47"
            strokeWidth={2.5}
            dot={{ r: 5, fill: "#002D47", stroke: "#fff", strokeWidth: 2 }}
            activeDot={{ r: 7 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
