const FORMA_L = "M76 0 H108 V64 H132 V96 H100 A24 24 0 0 1 76 72 Z"; // esquina exterior con radio de 24 px

/** Formas en L con esquinas redondeadas (radio 24 px) en la esquina superior derecha (PRD 11.4). Solo decorativa. */
export function DecoracionL() {
  return (
    <svg
      aria-hidden
      focusable="false"
      className="pointer-events-none absolute top-0 right-0 z-0 hidden sm:block"
      width="132"
      height="108"
      viewBox="0 0 132 108"
    >
      <path d={FORMA_L} fill="#00BCE2" transform="translate(-36 -16)" />
      <path d={FORMA_L} fill="#EFB22D" />
    </svg>
  );
}
