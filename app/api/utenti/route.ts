
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RUOLI_CONSENTITI = ["responsabile", "segretario"] as const;
const DIMENSIONE_MAX_BODY = 10 * 1024;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

type RuoloConsentito = (typeof RUOLI_CONSENTITI)[number];

type VerificaAmministratore =
  | {
      autorizzato: false;
      status: number;
      errore: string;
    }
  | {
      autorizzato: true;
      user: { id: string };
    };

type Body = Record<string, unknown>;

function risposta(
  dati: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(dati, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

function isBodyValido(value: unknown): value is Body {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isRuoloConsentito(
  ruolo: unknown
): ruolo is RuoloConsentito {
  return (
    typeof ruolo === "string" &&
    RUOLI_CONSENTITI.includes(ruolo as RuoloConsentito)
  );
}

async function verificaAmministratore(): Promise<VerificaAmministratore> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      autorizzato: false,
      status: 401,
      errore: "Devi effettuare l'accesso.",
    };
  }

  const { data: profilo, error: profiloError } = await supabase
    .from("profili_utente")
    .select("ruolo, attivo")
    .eq("id", user.id)
    .maybeSingle();

  if (profiloError || !profilo) {
    return {
      autorizzato: false,
      status: 403,
      errore: "Profilo utente non valido.",
    };
  }

  if (
    profilo.attivo !== true ||
    profilo.ruolo !== "amministratore"
  ) {
    return {
      autorizzato: false,
      status: 403,
      errore: "Non hai i permessi di amministratore.",
    };
  }

  return {
    autorizzato: true,
    user: { id: user.id },
  };
}

function passwordValida(password: string): boolean {
  return (
    password.length >= PASSWORD_MIN &&
    password.length <= PASSWORD_MAX
  );
}

async function leggiBody(
  request: NextRequest
): Promise<Body | null> {
  const contentType = request.headers.get("content-type") ?? "";

  if (!contentType.toLowerCase().includes("application/json")) {
    return null;
  }

  const contentLength = request.headers.get("content-length");

  if (
    contentLength &&
    Number(contentLength) > DIMENSIONE_MAX_BODY
  ) {
    return null;
  }

  try {
    const testo = await request.text();

    if (
      new TextEncoder().encode(testo).byteLength >
      DIMENSIONE_MAX_BODY
    ) {
      return null;
    }

    const body: unknown = JSON.parse(testo);

    return isBodyValido(body) ? body : null;
  } catch {
    return null;
  }
}

// CREAZIONE UTENTE
export async function POST(request: NextRequest) {
  try {
    const verifica = await verificaAmministratore();

    if (!verifica.autorizzato) {
      return risposta(
        { errore: verifica.errore },
        verifica.status
      );
    }

    const body = await leggiBody(request);

    if (!body) {
      return risposta(
        { errore: "Richiesta non valida." },
        400
      );
    }

    const nome =
      typeof body.nome === "string" ? body.nome.trim() : "";

    const cognome =
      typeof body.cognome === "string" ? body.cognome.trim() : "";

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body.password === "string" ? body.password : "";

    const ruolo = body.ruolo;

    if (!nome || !cognome || !email || !password || !ruolo) {
      return risposta(
        { errore: "Compila tutti i campi obbligatori." },
        400
      );
    }

    if (nome.length > 100 || cognome.length > 100) {
      return risposta(
        { errore: "Nome o cognome troppo lunghi." },
        400
      );
    }

    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return risposta(
        { errore: "Inserisci un indirizzo email valido." },
        400
      );
    }

    if (!passwordValida(password)) {
      return risposta(
        {
          errore:
            "La password deve contenere almeno 8 e massimo 128 caratteri.",
        },
        400
      );
    }

    if (!isRuoloConsentito(ruolo)) {
      return risposta(
        { errore: "Ruolo non consentito." },
        400
      );
    }

    const admin = createAdminClient();

    const { data: nuovoUtente, error: creazioneError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { nome, cognome },
      });

    if (creazioneError || !nuovoUtente.user) {
      return risposta(
        {
          errore:
            "Impossibile creare il nuovo account. Verifica che l'email non sia già utilizzata.",
        },
        400
      );
    }

    const { error: inserimentoError } = await admin
      .from("profili_utente")
      .insert({
        id: nuovoUtente.user.id,
        nome,
        cognome,
        ruolo,
        attivo: true,
      });

    if (inserimentoError) {
      const { error: eliminazioneError } =
        await admin.auth.admin.deleteUser(nuovoUtente.user.id);

      if (eliminazioneError) {
        console.error(
          "Errore eliminazione account incompleto:",
          eliminazioneError
        );
      }

      console.error(
        "Errore inserimento profilo:",
        inserimentoError
      );

      return risposta(
        {
          errore:
            "Impossibile completare la creazione dell'utente.",
        },
        500
      );
    }

    return risposta(
      {
        messaggio: "Utente creato correttamente.",
        utente: {
          id: nuovoUtente.user.id,
          nome,
          cognome,
          email,
          ruolo,
          attivo: true,
        },
      },
      201
    );
  } catch (error) {
    console.error("Errore API creazione utente:", error);

    return risposta(
      {
        errore:
          "Errore interno durante la creazione dell'utente.",
      },
      500
    );
  }
}

// ELENCO UTENTI
export async function GET() {
  try {
    const verifica = await verificaAmministratore();

    if (!verifica.autorizzato) {
      return risposta(
        { errore: verifica.errore },
        verifica.status
      );
    }

    const admin = createAdminClient();

    const { data: profili, error: elencoError } = await admin
      .from("profili_utente")
      .select("id, nome, cognome, ruolo, attivo, created_at")
      .order("created_at", { ascending: false });

    if (elencoError) {
      throw elencoError;
    }

    const utentiAuth = [];
    let pagina = 1;
    const perPagina = 1000;

    while (true) {
      const { data, error } =
        await admin.auth.admin.listUsers({
          page: pagina,
          perPage: perPagina,
        });

      if (error) {
        throw error;
      }

      utentiAuth.push(...data.users);

      if (data.users.length < perPagina) {
        break;
      }

      pagina++;

      if (pagina > 100) {
        throw new Error(
          "Numero massimo di pagine utenti superato."
        );
      }
    }

    const mappaEmail = new Map(
      utentiAuth.map((utente) => [
        utente.id,
        utente.email ?? "",
      ])
    );

    const utenti = (profili ?? []).map((profilo) => ({
      ...profilo,
      email: mappaEmail.get(profilo.id) ?? "",
    }));

    return risposta({ utenti });
  } catch (error) {
    console.error("Errore lettura utenti:", error);

    return risposta(
      { errore: "Impossibile caricare gli utenti." },
      500
    );
  }
}

// MODIFICA PASSWORD E ATTIVAZIONE UTENTI
export async function PATCH(request: NextRequest) {
  try {
    const verifica = await verificaAmministratore();

    if (!verifica.autorizzato) {
      return risposta(
        { errore: verifica.errore },
        verifica.status
      );
    }

    const body = await leggiBody(request);

    if (!body) {
      return risposta(
        { errore: "Richiesta non valida." },
        400
      );
    }

    const id =
      typeof body.id === "string" ? body.id.trim() : "";

    if (!id) {
      return risposta(
        { errore: "ID utente mancante." },
        400
      );
    }

    const cambioPassword = body.azione === "password";
    const cambioStato = typeof body.attivo === "boolean";

    if (cambioPassword === cambioStato) {
      return risposta(
        { errore: "Operazione non riconosciuta." },
        400
      );
    }

    if (cambioStato && body.attivo === false &&
      id === verifica.user.id
    ) {
      return risposta(
        {
          errore:
            "Non puoi disattivare il tuo stesso account.",
        },
        400
      );
    }

    const admin = createAdminClient();

    const { data: profilo, error: profiloError } = await admin
      .from("profili_utente")
      .select("id, ruolo, attivo")
      .eq("id", id)
      .maybeSingle();

    if (profiloError) {
      console.error(
        "Errore verifica profilo:",
        profiloError
      );

      return risposta(
        { errore: "Impossibile verificare l'utente." },
        500
      );
    }

    if (!profilo) {
      return risposta(
        { errore: "Utente non trovato." },
        404
      );
    }

    if (!isRuoloConsentito(profilo.ruolo)) {
      return risposta(
        {
          errore:
            "Non è possibile modificare un account amministratore.",
        },
        403
      );
    }

    if (cambioPassword) {
      const nuovaPassword =
        typeof body.nuovaPassword === "string"
          ? body.nuovaPassword
          : "";

      if (!passwordValida(nuovaPassword)) {
        return risposta(
          {
            errore:
              "La nuova password deve contenere almeno 8 e massimo 128 caratteri.",
          },
          400
        );
      }

      const { error: modificaError } =
        await admin.auth.admin.updateUserById(id, {
          password: nuovaPassword,
        });

      if (modificaError) {
        console.error(
          "Errore cambio password:",
          modificaError
        );

        return risposta(
          {
            errore: "Impossibile aggiornare la password.",
          },
          400
        );
      }

      return risposta({
        messaggio: "Password aggiornata correttamente.",
      });
    }

    if (cambioStato) {
      const { error: aggiornamentoError } = await admin
        .from("profili_utente")
        .update({ attivo: body.attivo })
        .eq("id", id);

      if (aggiornamentoError) {
        console.error(
          "Errore aggiornamento stato utente:",
          aggiornamentoError
        );

        return risposta(
          {
            errore:
              "Impossibile aggiornare lo stato dell'utente.",
          },
          500
        );
      }

      return risposta({
        messaggio: body.attivo
          ? "Utente riattivato correttamente."
          : "Utente disattivato correttamente.",
      });
    }

    return risposta(
      { errore: "Operazione non riconosciuta." },
      400
    );
  } catch (error) {
    console.error("Errore modifica utente:", error);

    return risposta(
      {
        errore: "Errore durante la modifica dell'utente.",
      },
      500
    );
  }
}
