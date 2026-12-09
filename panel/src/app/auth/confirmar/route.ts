import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Página de retorno del enlace mágico. Acepta el flujo PKCE (?code=) y el de token_hash. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = (url.searchParams.get("type") ?? "magiclink") as EmailOtpType;
  const supabase = await crearClienteServidor();

  let ok = false;
  if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  else if (tokenHash) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo })).error;

  const destino = url.clone();
  destino.search = "";
  destino.pathname = ok ? "/embudo" : "/ingresar";
  if (!ok) destino.searchParams.set("error", "enlace");
  return NextResponse.redirect(destino);
}
