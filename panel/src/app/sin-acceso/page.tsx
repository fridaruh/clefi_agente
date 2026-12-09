import Link from "next/link";
import { Logos } from "@/components/marca/Logos";

export default function SinAcceso() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="tarjeta max-w-md text-center">
        <div className="flex justify-center mb-6"><Logos /></div>
        <p className="t-seccion">Tu cuenta no tiene acceso al panel</p>
        <p className="mt-2">Pide a un administrador que te invite.</p>
        <Link href="/ingresar" className="boton-borde mt-6">Volver a ingresar</Link>
      </div>
    </div>
  );
}
