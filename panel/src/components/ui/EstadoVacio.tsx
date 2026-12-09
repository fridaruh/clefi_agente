/** Estado vacío con el patrón de flechas en L al 15% (PRD 11.4). */
export function EstadoVacio({ titulo, texto }: { titulo: string; texto?: string }) {
  return (
    <div className="tarjeta relative overflow-hidden text-center py-16">
      <PatronL className="absolute inset-0 w-full h-full opacity-15" />
      <div className="relative">
        <p className="t-seccion">{titulo}</p>
        {texto && <p className="mt-2 text-ceniza">{texto}</p>}
      </div>
    </div>
  );
}

export function PatronL({ className }: { className?: string }) {
  return (
    <svg className={className} aria-hidden preserveAspectRatio="xMidYMid slice" viewBox="0 0 240 120">
      <defs>
        <pattern id="patron-l" width="60" height="60" patternUnits="userSpaceOnUse">
          <path d="M8 8 v28 h28" fill="none" stroke="#EFB22D" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M38 22 v28 h16" fill="none" stroke="#00BCE2" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M24 44 h0" fill="none" stroke="#002D47" strokeWidth="8" strokeLinecap="round" />
        </pattern>
      </defs>
      <rect width="240" height="120" fill="url(#patron-l)" />
    </svg>
  );
}
