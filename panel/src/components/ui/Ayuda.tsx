/** Ícono de ayuda con la definición exacta de una cifra (PRD 9). Accesible por teclado. */
export function Ayuda({ texto }: { texto: string }) {
  return (
    <span className="relative inline-flex group">
      <button
        type="button"
        aria-label={`Definición: ${texto}`}
        className="w-4 h-4 rounded-full border border-linea text-[10px] leading-none text-azul-oscuro bg-white"
      >
        ?
      </button>
      <span
        role="tooltip"
        className="invisible group-hover:visible group-focus-within:visible absolute z-20 left-5 top-0 w-72 tarjeta !p-3 t-pequeno !font-normal"
      >
        {texto}
      </span>
    </span>
  );
}
