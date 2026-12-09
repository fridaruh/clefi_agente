"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logos } from "@/components/marca/Logos";
import type { Rol } from "@/types/db";

interface Item { href: string; texto: string; roles?: Rol[] }
interface Grupo { titulo?: string; items: Item[] }

const GRUPOS: Grupo[] = [
  {
    items: [
      { href: "/embudo", texto: "Embudo" },
      { href: "/beneficiarios", texto: "Beneficiarios" },
      { href: "/dashboard", texto: "Dashboard" },
    ],
  },
  {
    titulo: "Control del agente",
    items: [
      { href: "/agente/plantilla", texto: "Plantilla y contenidos", roles: ["admin"] },
      { href: "/agente/canal", texto: "Canal y costos", roles: ["admin"] },
      { href: "/agente/configuracion", texto: "Configuración", roles: ["admin"] },
      { href: "/agente/historial", texto: "Historial de cambios", roles: ["admin"] },
    ],
  },
  { items: [{ href: "/equipo", texto: "Equipo", roles: ["admin"] }] },
];

/** Barra lateral azul oscuro; ítem activo con borde izquierdo azul claro (PRD 11.5 y 11.6). En celular se colapsa. */
export function BarraLateral({ rol, nombre }: { rol: Rol; nombre: string }) {
  const ruta = usePathname();
  const [abierta, setAbierta] = useState(false);
  const visibles = GRUPOS.map((g) => ({ ...g, items: g.items.filter((i) => !i.roles || i.roles.includes(rol)) })).filter(
    (g) => g.items.length,
  );

  return (
    <>
      <div className="md:hidden flex items-center justify-between bg-azul-oscuro px-4 py-3">
        <Logos blanco />
        <button
          type="button"
          className="text-white border border-white/40 rounded-lg px-3 py-1"
          aria-expanded={abierta}
          aria-controls="menu-lateral"
          onClick={() => setAbierta((a) => !a)}
        >
          Menú
        </button>
      </div>
      <nav
        id="menu-lateral"
        aria-label="Navegación principal"
        className={`${abierta ? "block" : "hidden"} md:flex md:flex-col bg-azul-oscuro text-white md:w-64 md:min-h-screen md:sticky md:top-0 shrink-0`}
      >
        <div className="hidden md:block px-6 py-6">
          <Logos blanco />
        </div>
        <div className="flex-1 py-2">
          {visibles.map((g, i) => (
            <div key={i} className="mb-4">
              {g.titulo && <p className="px-6 pb-1 t-pequeno text-white/60">{g.titulo}</p>}
              {g.items.map((it) => {
                const activo = ruta === it.href || ruta.startsWith(`${it.href}/`);
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    onClick={() => setAbierta(false)}
                    aria-current={activo ? "page" : undefined}
                    className={`block px-6 py-2.5 border-l-4 ${activo ? "border-azul-claro bg-white/10 font-medium" : "border-transparent hover:bg-white/5"}`}
                  >
                    {it.texto}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
        <div className="px-6 py-4 border-t border-white/15">
          <p className="text-sm font-medium truncate">{nombre}</p>
          <p className="t-pequeno text-white/70 capitalize">{rol}</p>
          <form action="/auth/salir" method="post" className="mt-2">
            <button type="submit" className="t-pequeno underline text-white/80 hover:text-white">Cerrar sesión</button>
          </form>
        </div>
      </nav>
    </>
  );
}
