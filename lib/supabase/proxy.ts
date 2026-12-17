
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const pathname = request.nextUrl.pathname;
  const isLoginPage = pathname === "/login";

  const isProtectedPage =
    pathname === "/" ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/istruttori") ||
    pathname.startsWith("/discipline") ||
    pathname.startsWith("/corsi") ||
    pathname.startsWith("/presenze") ||
    pathname.startsWith("/calendario") ||
    pathname.startsWith("/compensi") ||
    pathname.startsWith("/pagamenti") ||
    pathname.startsWith("/statistiche") ||
    pathname.startsWith("/affluenza") ||
    pathname.startsWith("/impostazioni") ||
    pathname.startsWith("/utenti") ||
    pathname.startsWith("/cambia-password");

  if (!url || !key) {
    if (isProtectedPage) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/login";
      redirectUrl.search = "";
      redirectUrl.searchParams.set("errore", "configurazione");

      return NextResponse.redirect(redirectUrl);
    }

    return supabaseResponse;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },

      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        supabaseResponse = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && isProtectedPage) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.search = "";
    redirectUrl.searchParams.set("next", pathname);

    return NextResponse.redirect(redirectUrl);
  }

  let profiloValido = false;
  let ruoloUtente: string | null = null;

  if (user) {
    const { data: profilo, error } = await supabase
      .from("profili_utente")
      .select("nome, cognome, ruolo, attivo")
      .eq("id", user.id)
      .maybeSingle();

    profiloValido =
      !error &&
      profilo !== null &&
      profilo.attivo === true &&
      ["amministratore", "responsabile", "segretario"].includes(
        profilo.ruolo
      );

    if (profiloValido && profilo) {
      ruoloUtente = profilo.ruolo;
    }
  }

  // Utente autenticato ma senza un profilo autorizzato.
  if (user && !profiloValido) {
    if (isProtectedPage) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/login";
      redirectUrl.search = "";
      redirectUrl.searchParams.set(
        "errore",
        "profilo_non_autorizzato"
      );

      return NextResponse.redirect(redirectUrl);
    }

    return supabaseResponse;
  }

  // Gestione utenti riservata all'amministratore.
  if (
    user &&
    ruoloUtente !== "amministratore" &&
    pathname.startsWith("/utenti")
  ) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/dashboard";
    redirectUrl.search = "";

    return NextResponse.redirect(redirectUrl);
  }

  // Utente autorizzato che apre la pagina login.
  if (user && profiloValido && isLoginPage) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/dashboard";
    redirectUrl.search = "";

    return NextResponse.redirect(redirectUrl);
  }

  return supabaseResponse;
}
