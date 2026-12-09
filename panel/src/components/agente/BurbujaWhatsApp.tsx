import { segmentosWhatsApp } from "@/lib/plantilla/whatsapp";

/** Texto con el formato de WhatsApp (*negrita*, _cursiva_, ~tachado~), sin HTML. */
export function TextoWhatsApp({ texto }: { texto: string }) {
  const lineas = texto.split("\n");
  return (
    <>
      {lineas.map((linea, i) => (
        <span key={i}>
          {segmentosWhatsApp(linea).map((s, j) => {
            let nodo: React.ReactNode = s.texto;
            if (s.mono) nodo = <code className="font-mono text-[13px]">{nodo}</code>;
            if (s.tachado) nodo = <s>{nodo}</s>;
            if (s.cursiva) nodo = <em>{nodo}</em>;
            if (s.negrita) nodo = <strong>{nodo}</strong>;
            return <span key={j}>{nodo}</span>;
          })}
          {i < lineas.length - 1 && <br />}
        </span>
      ))}
    </>
  );
}

/** Vista tipo chat de WhatsApp con una burbuja saliente verde clara. */
export function BurbujaWhatsApp({ texto, hora = "10:24", etiqueta }: { texto: string; hora?: string; etiqueta?: string }) {
  return (
    <div className="rounded-2xl p-3 md:p-4" style={{ background: "#ECE5DD" }} aria-label={etiqueta ?? "Vista previa del mensaje en WhatsApp"}>
      <div
        className="ml-auto max-w-[92%] rounded-xl rounded-tr-sm px-3 pt-2 pb-1 shadow-sm text-[14.5px] leading-[21px] break-words"
        style={{ background: "#D9FDD3", color: "#111B21" }}
      >
        {texto ? <TextoWhatsApp texto={texto} /> : <span className="italic">(mensaje vacío)</span>}
        <span className="block text-right text-[11px] mt-1" style={{ color: "#4A5A63" }}>
          {hora} ✓✓
        </span>
      </div>
    </div>
  );
}
