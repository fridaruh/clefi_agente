"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Cliente del navegador. Solo para vistas que necesiten refresco en vivo (PRD 6.2). */
export function crearClienteNavegador() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
