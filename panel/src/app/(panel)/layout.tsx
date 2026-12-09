import { BarraLateral } from "@/components/navegacion/BarraLateral";
import { PieTricolor } from "@/components/ui/PieTricolor";
import { exigirEquipo } from "@/lib/sesion";

export const dynamic = "force-dynamic";

export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  const { miembro } = await exigirEquipo();
  return (
    <div className="md:flex min-h-screen">
      <BarraLateral rol={miembro.rol} nombre={miembro.nombre} />
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 px-4 md:px-8 py-6 md:py-8 max-w-[1600px] w-full">{children}</main>
        <PieTricolor />
      </div>
    </div>
  );
}
