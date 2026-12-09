import { Logos } from "@/components/marca/Logos";
import { PatronL } from "@/components/ui/EstadoVacio";
import { PieTricolor } from "@/components/ui/PieTricolor";
import { FormularioIngreso } from "./FormularioIngreso";

export const metadata = { title: "Ingresar | Panel Clefi" };

/** Pantalla de ingreso (PRD 11.3 y 11.4): fondo azul oscuro, formas en L y logos en blanco. */
export default async function Ingresar({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="min-h-screen flex flex-col bg-azul-oscuro relative overflow-hidden">
      <PatronL className="absolute inset-0 w-full h-full opacity-15" />
      <div aria-hidden className="absolute -top-24 -right-24 w-80 h-80 border-[28px] border-azul-claro rounded-[24px] rotate-0 opacity-90"
        style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 75% 100%, 75% 25%, 0 25%)" }} />
      <div aria-hidden className="absolute bottom-10 left-8 flex items-end gap-3">
        <span className="w-6 h-6 rounded-full bg-azul-claro/70" />
        <span className="w-10 h-10 rounded-full bg-azul-claro/50" />
        <span className="w-16 h-16 rounded-full bg-azul-claro/30" />
      </div>
      <div className="relative flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center"><Logos blanco /></div>
          <div className="tarjeta">
            <h1 className="t-seccion">Panel de seguimiento</h1>
            <p className="mt-1 mb-6 t-pequeno">Ingresa con el correo con el que te invitaron. Te enviaremos un enlace para entrar.</p>
            <FormularioIngreso errorInicial={error === "enlace" ? "El enlace no es válido o ya venció. Pide uno nuevo." : undefined} />
          </div>
          {/* Sello B Corp (PRD 11.3): pendiente PS1, el archivo y la URL del perfil. */}
        </div>
      </div>
      <PieTricolor />
    </div>
  );
}
