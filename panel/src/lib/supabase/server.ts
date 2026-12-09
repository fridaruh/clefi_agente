import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Cliente para componentes de servidor, acciones y rutas. Usa la sesión de la persona (nunca la llave secreta). */
export async function crearClienteServidor() {
  const almacen = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => almacen.getAll(),
        setAll: (lista) => {
          try {
            lista.forEach(({ name, value, options }) => almacen.set(name, value, options));
          } catch {
            // Llamado desde un componente de servidor: el middleware refresca la sesión.
          }
        },
      },
    },
  );
}
