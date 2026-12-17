
type Regola = {
  id: string;
  istruttore_id: string;
  disciplina_id: string | null;
  categoria: string | null;
  tipo_compenso: string;
  unita_calcolo: string | null;
  importo: number | null;
  percentuale: number | null;
  tariffa_pallanuoto: number | null;
  tariffa_assistenza_bagnanti: number | null;
  tariffa_corso_nuoto: number | null;
  tariffa_lezioni_private: number | null;
  tariffa_1_1_corso: number | null;
  tariffa_gara_agonistica_mezza_giornata: number | null;
  tariffa_gara_agonistica_giornata_intera: number | null;
  data_inizio: string;
  data_fine: string | null;
  attiva: boolean;
};

type Fascia = {
  id: string;
  regola_compenso_id: string;
  min_presenti: number;
  max_presenti: number | null;
  importo: number;
};

type Lezione = {
  id: string;
  istruttore_id: string;
  disciplina_id: string;
  nome_corso: string;
  data: string;
  ora_inizio: string;
  ora_fine: string;
  stato: string;
};

type PresenzaCliente = {
  lezione_id: string;
  numero_partecipanti: number;
};

type PresenzaStaff = {
  lezione_id: string;
  stato: string;
  ore_lavorate: number;
};

type Abbonamento = {
  id: string;
  istruttore_id: string;
  disciplina_id: string;
  data_vendita: string;
  importo: number;
  stato: string;
  tipologia: string | null;
  nome_cliente: string | null;
  cognome_cliente: string | null;
  numero_ricevuta: string | null;
  data_scadenza: string | null;
};

type OreMensiliCategoria = {
  id: string;
  istruttore_id: string;
  categoria: string;
  tipologia: string;
  mese: number;
  anno: number;
  ore: number;
  regola_compenso_id: string;
};

type Istruttore = {
  id: string;
  nome: string;
  cognome: string;
  attivo: boolean;
  archiviato: boolean;
};

type CompensoMensile = {
  id: string;
  istruttore_id: string;
  mese: number;
  anno: number;
  totale_maturato: number;
  totale_pagato: number;
  totale_acconti: number;
  residuo: number;
  stato: string;
  chiuso: boolean;
};

type PagamentoIstruttore = {
  importo: number;
  tipo_pagamento: "acconto" | "saldo";
};

type VoceEsistente = {
  id: string;
  compenso_mensile_id: string;
  tipo: string;
};

type VoceTotale = {
  compenso_mensile_id: string;
  importo: number;
};

const nomiMesi = [
  "Gennaio", "Febbraio", "Marzo", "Aprile",
  "Maggio", "Giugno", "Luglio", "Agosto",
  "Settembre", "Ottobre", "Novembre", "Dicembre",
];

function arrotonda(importo: number) {
  return Math.round((importo + Number.EPSILON) * 100) / 100;
}

function dataItaliana(data: string) {
  return new Date(`${data}T12:00:00`).toLocaleDateString("it-IT");
}

function ultimoGiornoDelMese(anno: number, mese: number) {
  const giorno = new Date(anno, mese, 0).getDate();

  return `${anno}-${String(mese).padStart(2, "0")}-${String(giorno).padStart(2, "0")}`;
}

/**
 * Restituisce la data odierna nel fuso orario locale.
 * Il formato è YYYY-MM-DD.
 */
function dataOggiLocale() {
  const oggi = new Date();

  const anno = oggi.getFullYear();
  const mese = String(oggi.getMonth() + 1).padStart(2, "0");
  const giorno = String(oggi.getDate()).padStart(2, "0");

  return `${anno}-${mese}-${giorno}`;
}

function dataNelPeriodo(
  data: string,
  inizio: string,
  fine: string | null
) {
  return data >= inizio && (!fine || data <= fine);
}

function regolaValidaNelMese(
  regola: Regola,
  primoGiorno: string,
  ultimoGiorno: string
) {
  return (
    regola.data_inizio <= ultimoGiorno &&
    (!regola.data_fine || regola.data_fine >= primoGiorno)
  );
}

function lezioneTerminata(lezione: Lezione) {
  if (lezione.stato === "annullata") return false;

  const fine = new Date(
    `${lezione.data}T${lezione.ora_fine.slice(0, 5)}:00`
  );

  return fine.getTime() <= Date.now();
}

function creaVoce(
  compensoId: string,
  tipo: string,
  descrizione: string,
  importo: number,
  dati: {
    lezione_id?: string | null;
    abbonamento_id?: string | null;
    quantita?: number | null;
    tariffa_unitaria?: number | null;
    percentuale_applicata?: number | null;
  } = {}
) {
  return {
    compenso_mensile_id: compensoId,
    lezione_id: dati.lezione_id ?? null,
    abbonamento_id: dati.abbonamento_id ?? null,
    tipo,
    descrizione,
    quantita: dati.quantita ?? 1,
    tariffa_unitaria: dati.tariffa_unitaria ?? importo,
    percentuale_applicata: dati.percentuale_applicata ?? null,
    importo: arrotonda(importo),
  };
}

function trovaRegola(
  regole: Regola[],
  istruttoreId: string,
  disciplinaId: string,
  data: string,
  tipo: string
) {
  const valide = regole.filter(
    (regola) =>
      regola.attiva &&
      regola.istruttore_id === istruttoreId &&
      regola.tipo_compenso === tipo &&
      dataNelPeriodo(data, regola.data_inizio, regola.data_fine) &&
      (regola.disciplina_id === disciplinaId ||
        regola.disciplina_id === null)
  );

  return (
    valide.find((regola) => regola.disciplina_id === disciplinaId) ||
    valide.find((regola) => regola.disciplina_id === null) ||
    null
  );
}

/**
 * Restituisce la tariffa Nuoto in base alla tipologia.
 *
 * Neonatale è esclusa dalla gestione dei compensi.
 * Le altre tipologie Nuoto restano invariate.
 *
 * Le gare agonistiche vengono gestite come quantità
 * inserite in ore_mensili_categorie.
 */
function tariffaNuoto(
  regola: Regola,
  tipologia: string
): number {
  const tariffe: Record<string, number | null> = {
    assistenza_bagnanti: regola.tariffa_assistenza_bagnanti,
    corso_nuoto: regola.tariffa_corso_nuoto,
    lezioni_private: regola.tariffa_lezioni_private,
    uno_a_uno_corso: regola.tariffa_1_1_corso,
    pallanuoto: regola.tariffa_pallanuoto,
    gara_agonistica_mezza_giornata:
      regola.tariffa_gara_agonistica_mezza_giornata,
    gara_agonistica_giornata_intera:
      regola.tariffa_gara_agonistica_giornata_intera,
  };

  return Number(tariffe[tipologia] ?? 0);
}

/**
 * Crea una descrizione leggibile per la voce percentuale.
 */
function descrizioneRegistrazione(
  registrazione: Abbonamento
) {
  const tipologia = registrazione.tipologia || "Abbonamento";

  const nomeCliente = [
    registrazione.nome_cliente,
    registrazione.cognome_cliente,
  ]
    .filter(Boolean)
    .join(" ")
    .trim();

  const dettagli = [
    tipologia,
    nomeCliente || null,
    `del ${dataItaliana(registrazione.data_vendita)}`,
    registrazione.numero_ricevuta
      ? `Ricevuta n. ${registrazione.numero_ricevuta}`
      : null,
  ].filter(Boolean);

  return dettagli.join(" - ");
}

/**
 * Ricalcola i compensi di un mese.
 *
 * Se viene passato istruttoreId, il ricalcolo riguarda
 * esclusivamente quell'istruttore.
 *
 * Se istruttoreId viene omesso, il ricalcolo riguarda
 * tutti gli istruttori non archiviati.
 *
 * Gli istruttori disattivati continuano a essere gestiti.
 * Gli istruttori archiviati vengono esclusi.
 *
 * Le rettifiche manuali vengono sempre conservate.
 * I compensi mensili chiusi non vengono modificati.
 *
 * La tipologia Neonatale viene esclusa dai compensi.
 */
export async function ricalcolaCompensiMese(
  supabase: any,
  mese: number,
  anno: number,
  istruttoreId?: string
) {
  if (!Number.isInteger(mese) || mese < 1 || mese > 12) {
    throw new Error("Il mese indicato non è valido.");
  }

  if (!Number.isInteger(anno) || anno < 2000) {
    throw new Error("L'anno indicato non è valido.");
  }

  if (istruttoreId !== undefined && !istruttoreId.trim()) {
    throw new Error("L'identificativo dell'istruttore non è valido.");
  }

  const primoGiorno =
    `${anno}-${String(mese).padStart(2, "0")}-01`;

  const ultimoGiorno = ultimoGiornoDelMese(anno, mese);
  const oggi = dataOggiLocale();
  const ultimoGiornoRaggiunto = oggi >= ultimoGiorno;

  const ricalcoloMirato = Boolean(istruttoreId);

  // ---------------------------------------------------------
  // 1. LETTURA DEI DATI PRINCIPALI
  // ---------------------------------------------------------

  let queryIstruttori = supabase
    .from("istruttori")
    .select("id,nome,cognome,attivo,archiviato")
    .eq("archiviato", false)
    .order("cognome");

  let queryRegole = supabase
    .from("regole_compenso")
    .select(
      "id,istruttore_id,disciplina_id,categoria,tipo_compenso,unita_calcolo,importo,percentuale,tariffa_pallanuoto,tariffa_assistenza_bagnanti,tariffa_corso_nuoto,tariffa_lezioni_private,tariffa_1_1_corso,tariffa_gara_agonistica_mezza_giornata,tariffa_gara_agonistica_giornata_intera,data_inizio,data_fine,attiva"
    )
    .eq("attiva", true)
    .lte("data_inizio", ultimoGiorno)
    .or(`data_fine.is.null,data_fine.gte.${primoGiorno}`);

  let queryLezioni = supabase
    .from("lezioni")
    .select(
      "id,istruttore_id,disciplina_id,nome_corso,data,ora_inizio,ora_fine,stato"
    )
    .gte("data", primoGiorno)
    .lte("data", ultimoGiorno)
    .order("data")
    .order("ora_inizio");

  let queryAbbonamenti = supabase
    .from("abbonamenti")
    .select(
      "id,istruttore_id,disciplina_id,data_vendita,importo,stato,tipologia,nome_cliente,cognome_cliente,numero_ricevuta,data_scadenza"
    )
    .gte("data_vendita", primoGiorno)
    .lte("data_vendita", ultimoGiorno);

  let queryCompensi = supabase
    .from("compensi_mensili")
    .select(
      "id,istruttore_id,mese,anno,totale_maturato,totale_pagato,totale_acconti,residuo,stato,chiuso"
    )
    .eq("mese", mese)
    .eq("anno", anno);

  let queryOreCategorie = supabase
    .from("ore_mensili_categorie")
    .select(
      "id,istruttore_id,categoria,tipologia,mese,anno,ore,regola_compenso_id"
    )
    .eq("mese", mese)
    .eq("anno", anno);

  if (istruttoreId) {
    queryIstruttori = queryIstruttori.eq("id", istruttoreId);
    queryRegole = queryRegole.eq("istruttore_id", istruttoreId);
    queryLezioni = queryLezioni.eq("istruttore_id", istruttoreId);
    queryAbbonamenti = queryAbbonamenti.eq("istruttore_id", istruttoreId);
    queryCompensi = queryCompensi.eq("istruttore_id", istruttoreId);
    queryOreCategorie = queryOreCategorie.eq("istruttore_id", istruttoreId);
  }

  const [
    istruttoriRes,
    regoleRes,
    lezioniRes,
    abbonamentiRes,
    compensiRes,
    oreCategorieRes,
  ] = await Promise.all([
    queryIstruttori,
    queryRegole,
    queryLezioni,
    queryAbbonamenti,
    queryCompensi,
    queryOreCategorie,
  ]);

  const risultatiPrincipali = [
    istruttoriRes,
    regoleRes,
    lezioniRes,
    abbonamentiRes,
    compensiRes,
    oreCategorieRes,
  ];

  const erroreLettura = risultatiPrincipali.find(
    (risultato) => risultato.error
  )?.error;

  if (erroreLettura) {
    throw erroreLettura;
  }

  const istruttori = (istruttoriRes.data || []) as Istruttore[];
  const regole = (regoleRes.data || []) as Regola[];
  const lezioni = (lezioniRes.data || []) as Lezione[];
  const abbonamenti = (abbonamentiRes.data || []) as Abbonamento[];

  // Le righe Neonatale vengono escluse già in fase di
  // preparazione dei dati per il calcolo economico.
  const oreCategorie =
    ((oreCategorieRes.data || []) as OreMensiliCategoria[])
      .filter(
        (voce) =>
          voce.tipologia !== "neonatale"
      );

  // ---------------------------------------------------------
  // 2. LETTURA MIRATA DELLE PRESENZE E DELLE FASCE
  // ---------------------------------------------------------

  const idsLezioni = lezioni.map((lezione) => lezione.id);
  const idsRegole = regole.map((regola) => regola.id);

  // Ogni richiesta contiene al massimo 100 ID.
  // Vengono elaborati al massimo 3 gruppi contemporaneamente.
  const DIMENSIONE_GRUPPO = 100;
  const GRUPPI_PARALLELI = 3;

  const presenze: PresenzaCliente[] = [];
  const presenzeStaff: PresenzaStaff[] = [];
  const fasce: Fascia[] = [];

  // Suddivide gli ID in gruppi.
  const creaGruppi = (ids: string[]) => {
    const gruppi: string[][] = [];

    for (let i = 0; i < ids.length; i += DIMENSIONE_GRUPPO) {
      gruppi.push(ids.slice(i, i + DIMENSIONE_GRUPPO));
    }

    return gruppi;
  };

  // ---------------------------------------------------------
  // 2A. LETTURA PRESENZE CLIENTI E STAFF
  // ---------------------------------------------------------

  const gruppiLezioni = creaGruppi(idsLezioni);

  for (
    let i = 0;
    i < gruppiLezioni.length;
    i += GRUPPI_PARALLELI
  ) {
    const gruppiCorrenti = gruppiLezioni.slice(
      i,
      i + GRUPPI_PARALLELI
    );

    const risultati = await Promise.all(
      gruppiCorrenti.map(async (gruppoIds) => {
        const [presenzeRes, presenzeStaffRes] = await Promise.all([
          supabase
            .from("presenze_clienti")
            .select("lezione_id,numero_partecipanti")
            .in("lezione_id", gruppoIds),

          supabase
            .from("presenze_staff")
            .select("lezione_id,stato,ore_lavorate")
            .in("lezione_id", gruppoIds),
        ]);

        if (presenzeRes.error) throw presenzeRes.error;
        if (presenzeStaffRes.error) throw presenzeStaffRes.error;

        return {
          presenze: (presenzeRes.data || []) as PresenzaCliente[],
          presenzeStaff: (presenzeStaffRes.data || []) as PresenzaStaff[],
        };
      })
    );

    for (const risultato of risultati) {
      presenze.push(...risultato.presenze);
      presenzeStaff.push(...risultato.presenzeStaff);
    }
  }

  // ---------------------------------------------------------
  // 2B. LETTURA FASCE COMPENSO
  // ---------------------------------------------------------

  const gruppiRegole = creaGruppi(idsRegole);

  for (
    let i = 0;
    i < gruppiRegole.length;
    i += GRUPPI_PARALLELI
  ) {
    const gruppiCorrenti = gruppiRegole.slice(
      i,
      i + GRUPPI_PARALLELI
    );

    const risultati = await Promise.all(
      gruppiCorrenti.map(async (gruppoIds) => {
        const { data, error } = await supabase
          .from("fasce_compenso")
          .select(
            "id,regola_compenso_id,min_presenti,max_presenti,importo"
          )
          .in("regola_compenso_id", gruppoIds);

        if (error) throw error;

        return (data || []) as Fascia[];
      })
    );

    for (const risultato of risultati) {
      fasce.push(...risultato);
    }
  }

  // Le presenze vengono indicizzate per lezione:
  // non è più necessario usare .find() per ogni lezione.
  const presenzePerLezione = new Map(
    presenze.map((presenza) => [
      presenza.lezione_id,
      presenza,
    ])
  );

  const presenzeStaffPerLezione = new Map(
    presenzeStaff.map((presenza) => [
      presenza.lezione_id,
      presenza,
    ])
  );

  // Indicizziamo le fasce per regola.
  const fascePerRegola = new Map<string, Fascia[]>();

  for (const fascia of fasce) {
    const elenco =
      fascePerRegola.get(fascia.regola_compenso_id) || [];

    elenco.push(fascia);
    fascePerRegola.set(fascia.regola_compenso_id, elenco);
  }

  for (const elenco of fascePerRegola.values()) {
    elenco.sort((a, b) => a.min_presenti - b.min_presenti);
  }

  // Indicizziamo le regole per ID.
  const regolePerId = new Map(
    regole.map((regola) => [regola.id, regola])
  );

  // ---------------------------------------------------------
  // 3. CONTROLLO DEI RIEPILOGHI ESISTENTI
  // ---------------------------------------------------------

  const idsIstruttori = new Set(
    istruttori.map((istruttore) => istruttore.id)
  );

  const compensiEsistenti = (
    (compensiRes.data || []) as CompensoMensile[]
  ).filter((compenso) =>
    idsIstruttori.has(compenso.istruttore_id)
  );

  // Nel ricalcolo mirato, se il compenso dell'istruttore
  // è chiuso, non deve essere modificato.
  if (
    compensiEsistenti.length > 0 &&
    compensiEsistenti.every((compenso) => compenso.chiuso)
  ) {
    return {
      aggiornato: false,
      meseChiuso: true,
      messaggio: ricalcoloMirato
        ? "Il compenso di questo istruttore è chiuso e non può essere ricalcolato."
        : "Il mese è chiuso e non può essere ricalcolato.",
    };
  }

  const compensiPerIstruttore = new Map(
    compensiEsistenti.map((compenso) => [
      compenso.istruttore_id,
      compenso,
    ])
  );

  // ---------------------------------------------------------
  // 4. CREAZIONE DEI RIEPILOGHI MENSILI MANCANTI
  // ---------------------------------------------------------

  for (const istruttore of istruttori) {
    if (compensiPerIstruttore.has(istruttore.id)) {
      continue;
    }

    const { data: creato, error } = await supabase
      .from("compensi_mensili")
      .insert({
        istruttore_id: istruttore.id,
        mese,
        anno,
        totale_maturato: 0,
        totale_pagato: 0,
        totale_acconti: 0,
        residuo: 0,
        stato: "da_pagare",
        chiuso: false,
      })
      .select(
        "id,istruttore_id,mese,anno,totale_maturato,totale_pagato,totale_acconti,residuo,stato,chiuso"
      )
      .single();

    if (error) {
      if (error.code === "23505") {
        const { data: recuperato, error: erroreRecupero } =
          await supabase
            .from("compensi_mensili")
            .select(
              "id,istruttore_id,mese,anno,totale_maturato,totale_pagato,totale_acconti,residuo,stato,chiuso"
            )
            .eq("istruttore_id", istruttore.id)
            .eq("mese", mese)
            .eq("anno", anno)
            .single();

        if (erroreRecupero) throw erroreRecupero;

        compensiPerIstruttore.set(
          istruttore.id,
          recuperato as CompensoMensile
        );

        continue;
      }

      throw error;
    }

    compensiPerIstruttore.set(
      istruttore.id,
      creato as CompensoMensile
    );
  }

  // ---------------------------------------------------------
  // 5. LETTURA UNICA DELLE VOCI ESISTENTI
  // ---------------------------------------------------------

  const compensiDaElaborare = istruttori
    .map((istruttore) =>
      compensiPerIstruttore.get(istruttore.id)
    )
    .filter(
      (compenso): compenso is CompensoMensile =>
        Boolean(compenso) && !compenso!.chiuso
    );

  const idsCompensiDaElaborare = compensiDaElaborare.map(
    (compenso) => compenso.id
  );

  let vociEsistenti: VoceEsistente[] = [];

  if (idsCompensiDaElaborare.length > 0) {
    const { data, error } = await supabase
      .from("voci_compenso")
      .select("id,compenso_mensile_id,tipo")
      .in("compenso_mensile_id", idsCompensiDaElaborare);

    if (error) throw error;

    vociEsistenti = (data || []) as VoceEsistente[];
  }

  // Eliminiamo soltanto le voci automatiche.
  // Le rettifiche manuali vengono conservate.
  //
  // Questo elimina anche le precedenti voci automatiche
  // relative a Neonatale, che non verranno più rigenerate.
  const idsVociDaEliminare = vociEsistenti
    .filter((voce) => voce.tipo !== "rettifica")
    .map((voce) => voce.id);

  if (idsVociDaEliminare.length > 0) {
    const { error } = await supabase
      .from("voci_compenso")
      .delete()
      .in("id", idsVociDaEliminare);

    if (error) throw error;
  }

  // ---------------------------------------------------------
  // 6. PREPARAZIONE DEI DATI PER ISTRUTTORE
  // ---------------------------------------------------------

  const lezioniPerIstruttore = new Map<string, Lezione[]>();
  const abbonamentiPerIstruttore = new Map<string, Abbonamento[]>();
  const orePerIstruttore = new Map<string, OreMensiliCategoria[]>();
  const regolePerIstruttore = new Map<string, Regola[]>();

  for (const lezione of lezioni) {
    const elenco =
      lezioniPerIstruttore.get(lezione.istruttore_id) || [];

    elenco.push(lezione);
    lezioniPerIstruttore.set(lezione.istruttore_id, elenco);
  }

  for (const abbonamento of abbonamenti) {
    const elenco =
      abbonamentiPerIstruttore.get(abbonamento.istruttore_id) || [];

    elenco.push(abbonamento);
    abbonamentiPerIstruttore.set(
      abbonamento.istruttore_id,
      elenco
    );
  }

  for (const voce of oreCategorie) {
    const elenco =
      orePerIstruttore.get(voce.istruttore_id) || [];

    elenco.push(voce);
    orePerIstruttore.set(voce.istruttore_id, elenco);
  }

  for (const regola of regole) {
    const elenco =
      regolePerIstruttore.get(regola.istruttore_id) || [];

    elenco.push(regola);
    regolePerIstruttore.set(regola.istruttore_id, elenco);
  }

  const nuoveVoci: any[] = [];

  // ---------------------------------------------------------
  // 7. CALCOLO DEI COMPENSI
  // ---------------------------------------------------------

  for (const istruttore of istruttori) {
    const compenso = compensiPerIstruttore.get(istruttore.id);

    if (!compenso || compenso.chiuso) continue;

    const compensoId = compenso.id;

    const regoleIstruttore =
      regolePerIstruttore.get(istruttore.id) || [];

    const lezioniIstruttore =
      lezioniPerIstruttore.get(istruttore.id) || [];

    const abbonamentiIstruttore =
      abbonamentiPerIstruttore.get(istruttore.id) || [];

    const oreIstruttore =
      orePerIstruttore.get(istruttore.id) || [];

    const vociIstruttore: any[] = [];

    const lezioniTerminate = lezioniIstruttore.filter(
      lezioneTerminata
    );

    const giorniGiaConteggiati = new Set<string>();

    // -------------------------------------------------------
    // 7A. COMPENSI DELLE LEZIONI FITNESS
    // -------------------------------------------------------

    for (const lezione of lezioniTerminate) {
      const presenzaStaff = presenzeStaffPerLezione.get(
        lezione.id
      );

      if (
        !presenzaStaff ||
        presenzaStaff.stato !== "presente"
      ) {
        continue;
      }

      const oreLavorate = Math.max(
        0,
        Number(presenzaStaff.ore_lavorate || 0)
      );

      const presenzaCliente = presenzePerLezione.get(
        lezione.id
      );

      const partecipanti = Number(
        presenzaCliente?.numero_partecipanti || 0
      );

      // TARIFFA IN BASE AI PARTECIPANTI
      const regolaGiornaliera = trovaRegola(
        regoleIstruttore,
        istruttore.id,
        lezione.disciplina_id,
        lezione.data,
        "giornaliero"
      );

      if (regolaGiornaliera) {
        const fasceRegola =
          fascePerRegola.get(regolaGiornaliera.id) || [];

        const fascia = fasceRegola.find(
          (elemento) =>
            partecipanti >= elemento.min_presenti &&
            (elemento.max_presenti === null ||
              partecipanti <= elemento.max_presenti)
        );

        if (fascia) {
          vociIstruttore.push(
            creaVoce(
              compensoId,
              "giornaliero",
              `${dataItaliana(lezione.data)} - ${lezione.nome_corso} (${partecipanti} partecipanti)`,
              Number(fascia.importo),
              {
                lezione_id: lezione.id,
                quantita: 1,
                tariffa_unitaria: Number(fascia.importo),
              }
            )
          );
        }
      }

      // TARIFFA FISSA PER DISCIPLINA
      const regolaDisciplina = trovaRegola(
        regoleIstruttore,
        istruttore.id,
        lezione.disciplina_id,
        lezione.data,
        "disciplina"
      );

      if (
        regolaDisciplina &&
        regolaDisciplina.importo !== null
      ) {
        const tariffa = Number(regolaDisciplina.importo);
        const unita = regolaDisciplina.unita_calcolo;

        let quantita = 1;
        let importo = tariffa;
        let creaVoceDisciplina = true;

        if (unita === "ora") {
          quantita = oreLavorate;
          importo = tariffa * quantita;
        } else if (unita === "lezione") {
          quantita = 1;
          importo = tariffa;
        } else if (unita === "giorno") {
          const chiave =
            `${lezione.disciplina_id}-${lezione.data}`;

          if (giorniGiaConteggiati.has(chiave)) {
            creaVoceDisciplina = false;
          } else {
            giorniGiaConteggiati.add(chiave);
            quantita = 1;
            importo = tariffa;
          }
        }

        if (creaVoceDisciplina && importo > 0) {
          vociIstruttore.push(
            creaVoce(
              compensoId,
              "disciplina",
              `${dataItaliana(lezione.data)} - ${lezione.nome_corso}`,
              importo,
              {
                lezione_id: lezione.id,
                quantita,
                tariffa_unitaria: tariffa,
              }
            )
          );
        }
      }
    }

    // -------------------------------------------------------
    // 7B. ORE MENSILI DELLE ALTRE MACRO-CATEGORIE
    // -------------------------------------------------------

    for (const voceOre of oreIstruttore) {
      // Esclusione esplicita di Neonatale.
      // Le eventuali registrazioni storiche restano nel database,
      // ma non producono più alcun compenso.
      if (voceOre.tipologia === "neonatale") {
        continue;
      }

      const regola = regolePerId.get(
        voceOre.regola_compenso_id
      );

      if (
        !regola ||
        regola.istruttore_id !== istruttore.id ||
        regola.categoria !== voceOre.categoria ||
        regola.tipo_compenso !== "disciplina" ||
        !regola.attiva ||
        !regolaValidaNelMese(
          regola,
          primoGiorno,
          ultimoGiorno
        )
      ) {
        continue;
      }

      // Per le tipologie ordinarie rappresenta le ore.
      // Per le gare agonistiche rappresenta il numero di gare.
      const quantita = Math.max(
        0,
        Number(voceOre.ore || 0)
      );

      if (quantita <= 0) continue;

      let tariffa = 0;
      let descrizioneTipologia = "";

      if (voceOre.categoria === "nuoto") {
        tariffa = tariffaNuoto(regola, voceOre.tipologia);

        const nomiTipologie: Record<string, string> = {
          assistenza_bagnanti: "Assistenza bagnanti",
          corso_nuoto: "Corso nuoto",
          lezioni_private: "Lezioni private",
          uno_a_uno_corso: "1:1 nel corso",
          pallanuoto: "Pallanuoto",
          gara_agonistica_mezza_giornata:
            "Gara agonistica - mezza giornata",
          gara_agonistica_giornata_intera:
            "Gara agonistica - giornata intera",
        };

        descrizioneTipologia =
          nomiTipologie[voceOre.tipologia] || voceOre.tipologia;
      } else {
        tariffa = Number(regola.importo || 0);
        descrizioneTipologia = "Ore lavorate";
      }

      if (tariffa <= 0) continue;

      const importo = arrotonda(quantita * tariffa);

      vociIstruttore.push(
        creaVoce(
          compensoId,
          "disciplina",
          `${voceOre.categoria === "nuoto" ? "Nuoto - " : ""}${descrizioneTipologia} - ${nomiMesi[mese - 1]} ${anno}`,
          importo,
          {
            quantita,
            tariffa_unitaria: tariffa,
          }
        )
      );
    }

    // -------------------------------------------------------
    // 7C. PERCENTUALE SU ABBONAMENTI E INGRESSI SINGOLI
    // -------------------------------------------------------

    for (const abbonamento of abbonamentiIstruttore) {
      if (abbonamento.stato !== "valido") continue;

      const regolaPercentuale = trovaRegola(
        regoleIstruttore,
        istruttore.id,
        abbonamento.disciplina_id,
        abbonamento.data_vendita,
        "percentuale_abbonamenti"
      );

      if (
        !regolaPercentuale ||
        regolaPercentuale.percentuale === null
      ) {
        continue;
      }

      const percentuale = Number(
        regolaPercentuale.percentuale
      );

      const importo =
        Number(abbonamento.importo) * percentuale / 100;

      const descrizione = descrizioneRegistrazione(abbonamento);

      vociIstruttore.push(
        creaVoce(
          compensoId,
          "percentuale_abbonamento",
          descrizione,
          importo,
          {
            abbonamento_id: abbonamento.id,
            quantita: Number(abbonamento.importo),
            tariffa_unitaria: Number(abbonamento.importo),
            percentuale_applicata: percentuale,
          }
        )
      );
    }

    // -------------------------------------------------------
    // 7D. FISSO MENSILE
    // -------------------------------------------------------

    // Il fisso viene inserito soltanto nell'ultimo giorno
    // del mese di riferimento.
    if (ultimoGiornoRaggiunto) {
      const giorniMese = new Date(anno, mese, 0).getDate();

      const regoleFisse = regoleIstruttore.filter(
        (regola) =>
          regola.attiva &&
          regola.tipo_compenso === "fisso_mensile" &&
          regola.importo !== null &&
          regola.data_inizio <= ultimoGiorno &&
          (!regola.data_fine ||
            regola.data_fine >= primoGiorno)
      );

      for (const regola of regoleFisse) {
        const inizioValido =
          regola.data_inizio > primoGiorno
            ? regola.data_inizio
            : primoGiorno;

        const fineValida =
          regola.data_fine && regola.data_fine < ultimoGiorno
            ? regola.data_fine
            : ultimoGiorno;

        const dataInizio = new Date(`${inizioValido}T12:00:00`);
        const dataFine = new Date(`${fineValida}T12:00:00`);

        const giorniValidi =
          Math.round(
            (dataFine.getTime() - dataInizio.getTime()) /
              86400000
          ) + 1;

        if (giorniValidi <= 0) continue;

        const tariffa = Number(regola.importo);

        const importo =
          tariffa * giorniValidi / giorniMese;

        vociIstruttore.push(
          creaVoce(
            compensoId,
            "fisso_mensile",
            `Compenso fisso - ${nomiMesi[mese - 1]} ${anno} (${giorniValidi}/${giorniMese} giorni)`,
            importo,
            {
              quantita: giorniValidi / giorniMese,
              tariffa_unitaria: tariffa,
            }
          )
        );
      }
    }

    nuoveVoci.push(...vociIstruttore);
  }

  // ---------------------------------------------------------
  // 8. INSERIMENTO UNICO DELLE NUOVE VOCI
  // ---------------------------------------------------------

  if (nuoveVoci.length > 0) {
    const { error } = await supabase
      .from("voci_compenso")
      .insert(nuoveVoci);

    if (error) throw error;
  }

  // ---------------------------------------------------------
  // 9. AGGIORNAMENTO DEI TOTALI MENSILI
  // ---------------------------------------------------------

  const compensiDaAggiornare = compensiDaElaborare.filter(
    (compenso) => !compenso.chiuso
  );

  const idsCompensi = compensiDaAggiornare.map(
    (compenso) => compenso.id
  );

  if (idsCompensi.length > 0) {
    const [vociRes, pagamentiRes] = await Promise.all([
      supabase
        .from("voci_compenso")
        .select("compenso_mensile_id,importo")
        .in("compenso_mensile_id", idsCompensi),

      supabase
        .from("pagamenti_istruttori")
        .select(
          "compenso_mensile_id,importo,tipo_pagamento"
        )
        .in("compenso_mensile_id", idsCompensi),
    ]);

    if (vociRes.error) throw vociRes.error;
    if (pagamentiRes.error) throw pagamentiRes.error;

    const vociPerCompenso = new Map<string, number>();
    const pagamentiPerCompenso = new Map<
      string,
      PagamentoIstruttore[]
    >();

    for (const voce of (vociRes.data || []) as VoceTotale[]) {
      const totale =
        vociPerCompenso.get(voce.compenso_mensile_id) || 0;

      vociPerCompenso.set(
        voce.compenso_mensile_id,
        totale + Number(voce.importo || 0)
      );
    }

    for (const pagamento of (pagamentiRes.data || []) as (
      PagamentoIstruttore & { compenso_mensile_id: string }
    )[]) {
      const elenco =
        pagamentiPerCompenso.get(
          pagamento.compenso_mensile_id
        ) || [];

      elenco.push(pagamento);
      pagamentiPerCompenso.set(
        pagamento.compenso_mensile_id,
        elenco
      );
    }

    // Tutti gli aggiornamenti dei riepiloghi vengono eseguiti
    // in parallelo, senza una query sequenziale per istruttore.
    const aggiornamenti = compensiDaAggiornare.map(
      async (compenso) => {
        const maturato = arrotonda(
          vociPerCompenso.get(compenso.id) || 0
        );

        const pagamenti =
          pagamentiPerCompenso.get(compenso.id) || [];

        const pagato = arrotonda(
          pagamenti.reduce(
            (somma, pagamento) =>
              somma + Number(pagamento.importo || 0),
            0
          )
        );

        const totaleAcconti = arrotonda(
          pagamenti
            .filter(
              (pagamento) =>
                pagamento.tipo_pagamento === "acconto"
            )
            .reduce(
              (somma, pagamento) =>
                somma + Number(pagamento.importo || 0),
              0
            )
        );

        const residuo = arrotonda(maturato - pagato);

        const stato =
          residuo <= 0
            ? "pagato"
            : pagato > 0
              ? "parzialmente_pagato"
              : "da_pagare";

        const { error } = await supabase
          .from("compensi_mensili")
          .update({
            totale_maturato: maturato,
            totale_pagato: pagato,
            totale_acconti: totaleAcconti,
            residuo,
            stato,
          })
          .eq("id", compenso.id)
          .eq("chiuso", false);

        if (error) throw error;
      }
    );

    await Promise.all(aggiornamenti);
  }

  const nomePeriodo = `${nomiMesi[mese - 1]} ${anno}`;

  return {
    aggiornato: true,
    meseChiuso: false,
    istruttoreId: istruttoreId ?? null,
    messaggio: ultimoGiornoRaggiunto
      ? `Compensi di ${nomePeriodo} aggiornati correttamente.`
      : `Compensi di ${nomePeriodo} aggiornati. I fissi mensili saranno maturati il ${dataItaliana(ultimoGiorno)}.`,
  };
}
