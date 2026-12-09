import Link from "next/link";
export default function NoEncontrado() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="tarjeta text-center">
        <p className="t-seccion">No encontramos esta página</p>
        <p className="mt-2">Puede que no exista o que no tengas acceso a ella.</p>
        <Link href="/embudo" className="boton-primario mt-6">Ir al embudo</Link>
      </div>
    </div>
  );
}
