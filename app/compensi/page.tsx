
"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Wallet,
  CreditCard,
  TrendingUp,
  RefreshCw,
  Plus,
  ChevronDown,
  ChevronUp,
  Euro,
  Receipt,
  X,
  CheckCircle2,
  AlertCircle,
  Lock,
  Unlock,
  Clock3,
  Tags,
  FileText,
  ExternalLink,
  LayoutDashboard,
  Save,
  FileSpreadsheet,
  FileDown,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ricalcolaCompensiMese } from "@/lib/compensi";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import "./compensi.css";

type Categoria =
  | "amministrazione"
  | "bar"
  | "pulizie"
  | "beauty_farm"
  | "nuoto"
  | "piscina"
  | "sala_attrezzi"
  | "fitness";

type CategoriaGruppo = {
  id: Categoria | "da_assegnare";
  nome: string;
  compensi?: CompensoMensile[];
};

type Istruttore = {
  id: string;
  nome: string;
  cognome: string;
  attivo: boolean;
};

type Voce = {
  id: string;
  compenso_mensile_id: string;
  lezione_id: string | null;
  abbonamento_id: string | null;
  tipo: string;
  descrizione: string | null;
  quantita: number | null;
  tariffa_unitaria: number | null;
  percentuale_applicata: number | null;
  importo: number;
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
  data_chiusura: string | null;
};

type Pagamento = {
  id: string;
  compenso_mensile_id: string;
  data_pagamento: string;
  importo: number;
  tipo_pagamento: "acconto" | "saldo";
  metodo_pagamento: string | null;
  note: string | null;
  ricevuta_path: string | null;
};

type Lezione = {
  id: string;
  istruttore_id: string;
  disciplina_id: string;
  data: string;
  stato: string;
};

type PresenzaStaff = {
  id: string;
  lezione_id: string;
  stato: string;
  ore_lavorate: number;
};

type Disciplina = {
  id: string;
  nome: string;
  categoria: Categoria | null;
};

type RegolaCompenso = {
  id: string;
  istruttore_id: string;
  disciplina_id: string | null;
  categoria: string | null;
  tipo_compenso: string;
  unita_calcolo: string | null;
  importo: number | null;
  percentuale: number | null;
  data_inizio: string;
  data_fine: string | null;
  attiva: boolean;
};

type FasciaCompenso = {
  id: string;
  regola_compenso_id: string;
  min_presenti: number;
  max_presenti: number | null;
  importo: number;
};

type OreDisciplina = {
  disciplinaId: string;
  nome: string;
  ore: number;
};

type TipoRegistrazione = "acconto" | "saldo";

const DESCRIZIONE_COMPENSO_MANUALE = "Compenso manuale Da assegnare";
const DESCRIZIONE_GARE_SOCIALI = "Gare sociali";
const IMPORTO_GARE_SOCIALI = 50;

const mesi = [
  "Gennaio", "Febbraio", "Marzo", "Aprile",
  "Maggio", "Giugno", "Luglio", "Agosto",
  "Settembre", "Ottobre", "Novembre", "Dicembre",
];

const CATEGORIE_COMPENSI: CategoriaGruppo[] = [
  { id: "amministrazione", nome: "Amministrazione" },
  { id: "bar", nome: "Bar" },
  { id: "pulizie", nome: "Pulizie" },
  { id: "beauty_farm", nome: "Beauty farm" },
  { id: "piscina", nome: "Piscina" },
  { id: "sala_attrezzi", nome: "Sala attrezzi" },
  { id: "fitness", nome: "Fitness" },
  { id: "da_assegnare", nome: "Da assegnare" },
];

const euro = (value: number) =>
  new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(Number(value) || 0);

const dataItaliana = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString("it-IT");

function meseCorrente() {
  const oggi = new Date();

  return {
    mese: oggi.getMonth() + 1,
    anno: oggi.getFullYear(),
  };
}

function arrotonda(importo: number) {
  return Math.round((importo + Number.EPSILON) * 100) / 100;
}

function formattaOre(ore: number) {
  return `${Number(ore.toFixed(2)).toLocaleString("it-IT")} h`;
}

function descrizioneTipoRegola(regola: RegolaCompenso) {
  switch (regola.tipo_compenso) {
    case "disciplina":
      if (regola.unita_calcolo === "ora") return "Tariffa oraria fissa";
      if (regola.unita_calcolo === "lezione") return "Tariffa per lezione";
      if (regola.unita_calcolo === "giorno") return "Tariffa giornaliera";
      return "Tariffa disciplina";

    case "giornaliero":
      return "Tariffa in base ai partecipanti";

    case "fisso_mensile":
      return "Compenso fisso mensile";

    case "percentuale_abbonamenti":
      return "Percentuale sugli abbonamenti";

    default:
      return "Regola di compenso";
  }
}

/**
 * Converte gli errori Supabase in Error leggibili.
 */
function erroreQuery(nomeQuery: string, errore: unknown): Error {
  if (errore && typeof errore === "object") {
    const dettaglio = errore as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
      status?: unknown;
    };

    const informazioni = [
      typeof dettaglio.message === "string"
        ? dettaglio.message
        : "",
      typeof dettaglio.details === "string"
        ? `Dettagli: ${dettaglio.details}`
        : "",
      typeof dettaglio.hint === "string"
        ? `Suggerimento: ${dettaglio.hint}`
        : "",
      typeof dettaglio.code === "string"
        ? `Codice: ${dettaglio.code}`
        : "",
      typeof dettaglio.status === "number"
        ? `Stato HTTP: ${dettaglio.status}`
        : "",
    ].filter(Boolean);

    const testo =
      informazioni.length > 0
        ? informazioni.join(" | ")
        : JSON.stringify(errore);

    return new Error(`${nomeQuery}: ${testo || "Errore non specificato."}`);
  }

  return new Error(
    `${nomeQuery}: ${errore instanceof Error ? errore.message : String(errore)}`
  );
}

export default function CompensiPage() {
  const supabase = useMemo(() => createClient(), []);
  const iniziale = meseCorrente();

  const [mese, setMese] = useState(iniziale.mese);
  const [anno, setAnno] = useState(iniziale.anno);

  const [istruttori, setIstruttori] = useState<Istruttore[]>([]);
  const [voci, setVoci] = useState<Voce[]>([]);
  const [compensi, setCompensi] = useState<CompensoMensile[]>([]);
  const [pagamenti, setPagamenti] = useState<Pagamento[]>([]);

  const [lezioni, setLezioni] = useState<Lezione[]>([]);
  const [presenzeStaff, setPresenzeStaff] = useState<PresenzaStaff[]>([]);
  const [discipline, setDiscipline] = useState<Disciplina[]>([]);
  const [regole, setRegole] = useState<RegolaCompenso[]>([]);
  const [fasce, setFasce] = useState<FasciaCompenso[]>([]);

  const [caricamento, setCaricamento] = useState(true);
  const [calcolando, setCalcolando] = useState(false);
  const [chiudendoMese, setChiudendoMese] = useState(false);
  const [errore, setErrore] = useState("");
  const [messaggio, setMessaggio] = useState("");

  const [aperto, setAperto] = useState<string | null>(null);
  const [oreAperte, setOreAperte] = useState<string | null>(null);
  const [tariffeAperte, setTariffeAperte] = useState<string | null>(null);

  const [oreManuali, setOreManuali] = useState<Record<string, string>>({});
  const [compensiManuali, setCompensiManuali] = useState<Record<string, string>>({});
  const [salvataggiManuali, setSalvataggiManuali] = useState<Record<string, boolean>>({});

  // Tiene traccia degli istruttori per cui è in corso il salvataggio
  // della maggiorazione Gare sociali.
  const [salvataggiGareSociali, setSalvataggiGareSociali] =
    useState<Record<string, boolean>>({});

  const [modalePagamento, setModalePagamento] = useState(false);
  const [tipoRegistrazione, setTipoRegistrazione] =
    useState<TipoRegistrazione>("saldo");

  const [compensoSelezionato, setCompensoSelezionato] =
    useState<CompensoMensile | null>(null);

  const [dataPagamento, setDataPagamento] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [importoPagamento, setImportoPagamento] = useState("");
  const [metodoPagamento, setMetodoPagamento] = useState("Bonifico");
  const [notePagamento, setNotePagamento] = useState("");
  const [ricevutaFile, setRicevutaFile] = useState<File | null>(null);
  const [salvandoPagamento, setSalvandoPagamento] = useState(false);
  const [aperturaRicevutaId, setAperturaRicevutaId] = useState<string | null>(null);

  const calcoloInCorsoRef = useRef(false);
  const realtimeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const primoGiorno =
    `${anno}-${String(mese).padStart(2, "0")}-01`;

  const ultimoGiorno = (() => {
    const giorno = new Date(anno, mese, 0).getDate();

    return `${anno}-${String(mese).padStart(2, "0")}-${String(giorno).padStart(2, "0")}`;
  })();

  const meseChiuso =
    compensi.length > 0 && compensi.every((c) => c.chiuso);

  const caricaDati = useCallback(
    async (eseguiRicalcolo = true, silenzioso = false) => {
      if (!silenzioso) setCaricamento(true);

      setErrore("");

      if (eseguiRicalcolo && !calcoloInCorsoRef.current) {
        calcoloInCorsoRef.current = true;
        setCalcolando(true);

        try {
          const risultato = await ricalcolaCompensiMese(
            supabase,
            mese,
            anno
          );

          if (risultato.aggiornato && !silenzioso && !risultato.meseChiuso) {
            setMessaggio(
              risultato.messaggio ||
              "Compensi del mese aggiornati correttamente."
            );
          }
        } catch (error: unknown) {
          console.group("DIAGNOSTICA RICALCOLO COMPENSI");

          console.error("Errore originale:", error);
          console.log("Tipo:", typeof error);
          console.log("Stringa:", String(error));

          let messaggioErrore = "Errore durante il ricalcolo dei compensi.";

          if (error && typeof error === "object") {
            console.log(
              "Proprietà disponibili:",
              Object.getOwnPropertyNames(error)
            );

            try {
              console.log(
                "Errore completo:",
                JSON.stringify(
                  error,
                  Object.getOwnPropertyNames(error),
                  2
                )
              );
            } catch (erroreSerializzazione) {
              console.log(
                "Impossibile serializzare l'errore:",
                String(erroreSerializzazione)
              );
            }

            const dettaglio = error as {
              message?: unknown;
              details?: unknown;
              hint?: unknown;
              code?: unknown;
              status?: unknown;
              stack?: unknown;
            };

            console.log("Message:", dettaglio.message);
            console.log("Details:", dettaglio.details);
            console.log("Hint:", dettaglio.hint);
            console.log("Code:", dettaglio.code);
            console.log("Status:", dettaglio.status);
            console.log("Stack:", dettaglio.stack);

            const informazioni = [
              typeof dettaglio.message === "string"
                ? dettaglio.message
                : "",
              typeof dettaglio.details === "string"
                ? `Dettagli: ${dettaglio.details}`
                : "",
              typeof dettaglio.hint === "string"
                ? `Suggerimento: ${dettaglio.hint}`
                : "",
              typeof dettaglio.code === "string"
                ? `Codice: ${dettaglio.code}`
                : "",
              typeof dettaglio.status === "number"
                ? `Stato HTTP: ${dettaglio.status}`
                : "",
            ].filter(Boolean);

            if (informazioni.length > 0) {
              messaggioErrore = informazioni.join(" | ");
            } else {
              messaggioErrore = erroreQuery(
                "Ricalcolo compensi",
                error
              ).message;
            }
          } else {
            messaggioErrore =
              error instanceof Error
                ? error.message
                : String(error);
          }

          console.groupEnd();

          setErrore(
            `Errore nel calcolo dei compensi: ${messaggioErrore}`
          );
        } finally {
          calcoloInCorsoRef.current = false;
          setCalcolando(false);
        }
      }

      try {
        const [
          istruttoriRes,
          compensiRes,
          disciplineRes,
          regoleRes,
          lezioniRes,
        ] = await Promise.all([
          supabase
            .from("istruttori")
            .select("id,nome,cognome,attivo")
            .eq("archiviato", false)
            .order("cognome", { ascending: true })
            .order("nome", { ascending: true }),

          supabase
            .from("compensi_mensili")
            .select("*")
            .eq("mese", mese)
            .eq("anno", anno),

          supabase
            .from("discipline")
            .select("id,nome,categoria")
            .order("nome"),

          supabase
            .from("regole_compenso")
            .select("id,istruttore_id,disciplina_id,categoria,tipo_compenso,unita_calcolo,importo,percentuale,data_inizio,data_fine,attiva")
            .eq("attiva", true)
            .lte("data_inizio", ultimoGiorno)
            .or(`data_fine.is.null,data_fine.gte.${primoGiorno}`),

          supabase
            .from("lezioni")
            .select("id,istruttore_id,disciplina_id,data,stato")
            .gte("data", primoGiorno)
            .lte("data", ultimoGiorno),
        ]);

        if (istruttoriRes.error) {
          throw erroreQuery("Query istruttori", istruttoriRes.error);
        }

        if (compensiRes.error) {
          throw erroreQuery("Query compensi_mensili", compensiRes.error);
        }

        if (disciplineRes.error) {
          throw erroreQuery("Query discipline", disciplineRes.error);
        }

        if (regoleRes.error) {
          throw erroreQuery("Query regole_compenso", regoleRes.error);
        }

        if (lezioniRes.error) {
          throw erroreQuery("Query lezioni", lezioniRes.error);
        }

        const istruttoriData = (istruttoriRes.data || []) as Istruttore[];

        const idsIstruttoriVisibili = new Set(
          istruttoriData.map((istruttore) => istruttore.id)
        );

        const compensiData = (
          (compensiRes.data || []) as CompensoMensile[]
        ).filter((compenso) =>
          idsIstruttoriVisibili.has(compenso.istruttore_id)
        );

        const disciplineData = (disciplineRes.data || []) as Disciplina[];
        const regoleData = (regoleRes.data || []) as RegolaCompenso[];
        const lezioniData = (lezioniRes.data || []) as Lezione[];

        setIstruttori(istruttoriData);
        setCompensi(compensiData);
        setDiscipline(disciplineData);
        setRegole(regoleData);
        setLezioni(lezioniData);

        const idsCompensi = compensiData.map((c) => c.id);
        const idsLezioni = lezioniData.map((l) => l.id);
        const idsRegole = regoleData.map((r) => r.id);

        const richieste: Promise<void>[] = [];

        if (idsCompensi.length > 0) {
          richieste.push(
            (async () => {
              const [vociRes, pagamentiRes] = await Promise.all([
                supabase
                  .from("voci_compenso")
                  .select("*")
                  .in("compenso_mensile_id", idsCompensi)
                  .order("created_at"),

                supabase
                  .from("pagamenti_istruttori")
                  .select("*")
                  .in("compenso_mensile_id", idsCompensi)
                  .order("data_pagamento", { ascending: false }),
              ]);

              if (vociRes.error) {
                throw erroreQuery("Query voci_compenso", vociRes.error);
              }

              if (pagamentiRes.error) {
                throw erroreQuery(
                  "Query pagamenti_istruttori",
                  pagamentiRes.error
                );
              }

              const vociData = (vociRes.data || []) as Voce[];

              setVoci(vociData);
              setPagamenti((pagamentiRes.data || []) as Pagamento[]);

              const oreCaricate: Record<string, string> = {};
              const compensiCaricati: Record<string, string> = {};

              vociData
                .filter(
                  (voce) =>
                    voce.tipo === "rettifica" &&
                    voce.descrizione === DESCRIZIONE_COMPENSO_MANUALE
                )
                .forEach((voce) => {
                  oreCaricate[voce.compenso_mensile_id] =
                    voce.quantita === null ? "" : String(voce.quantita);

                  compensiCaricati[voce.compenso_mensile_id] =
                    Number(voce.importo || 0) === 0
                      ? ""
                      : String(voce.importo);
                });

              setOreManuali(oreCaricate);
              setCompensiManuali(compensiCaricati);
            })()
          );
        } else {
          setVoci([]);
          setPagamenti([]);
          setOreManuali({});
          setCompensiManuali({});
        }

        if (idsLezioni.length > 0) {
          richieste.push(
            (async () => {
              const dimensioneBlocco = 50;
              const presenzeCaricate: PresenzaStaff[] = [];

              for (
                let i = 0;
                i < idsLezioni.length;
                i += dimensioneBlocco
              ) {
                const idsBlocco = idsLezioni.slice(
                  i,
                  i + dimensioneBlocco
                );

                const { data, error } = await supabase
                  .from("presenze_staff")
                  .select("id, lezione_id, stato, ore_lavorate")
                  .in("lezione_id", idsBlocco);

                if (error) {
                  throw new Error(
                    `Query presenze_staff (blocco ${
                      Math.floor(i / dimensioneBlocco) + 1
                    }): ${error.message}`
                  );
                }

                presenzeCaricate.push(
                  ...((data || []) as PresenzaStaff[])
                );
              }

              setPresenzeStaff(presenzeCaricate);
            })()
          );
        } else {
          setPresenzeStaff([]);
        }

        if (idsRegole.length > 0) {
          richieste.push(
            (async () => {
              const { data, error } = await supabase
                .from("fasce_compenso")
                .select("id, regola_compenso_id, min_presenti, max_presenti, importo")
                .in("regola_compenso_id", idsRegole)
                .order("min_presenti");

              if (error) {
                throw erroreQuery("Query fasce_compenso", error);
              }

              setFasce((data || []) as FasciaCompenso[]);
            })()
          );
        } else {
          setFasce([]);
        }

        await Promise.all(richieste);
      } catch (error) {
        console.group("DIAGNOSTICA CARICAMENTO COMPENSI");

        console.error("Errore originale:", error);
        console.log("Tipo:", typeof error);
        console.log("Stringa:", String(error));

        if (error && typeof error === "object") {
          console.log(
            "Proprietà disponibili:",
            Object.getOwnPropertyNames(error)
          );

          try {
            console.log(
              "Errore completo:",
              JSON.stringify(
                error,
                Object.getOwnPropertyNames(error),
                2
              )
            );
          } catch (erroreSerializzazione) {
            console.log(
              "Impossibile serializzare l'errore:",
              String(erroreSerializzazione)
            );
          }

          const dettaglio = error as {
            message?: unknown;
            details?: unknown;
            hint?: unknown;
            code?: unknown;
            status?: unknown;
            stack?: unknown;
          };

          console.log("Message:", dettaglio.message);
          console.log("Details:", dettaglio.details);
          console.log("Hint:", dettaglio.hint);
          console.log("Code:", dettaglio.code);
          console.log("Status:", dettaglio.status);
          console.log("Stack:", dettaglio.stack);

          setErrore(
            typeof dettaglio.message === "string"
              ? dettaglio.message
              : "Errore durante il caricamento dei compensi. Consulta la diagnostica nella Console."
          );
        } else {
          console.log("Valore errore:", String(error));
          setErrore(String(error));
        }

        console.groupEnd();
      } finally {
        setCaricamento(false);
      }
    },
    [supabase, mese, anno, primoGiorno, ultimoGiorno]
  );

  useEffect(() => {
    void caricaDati(true, false);
  }, [caricaDati]);

  useEffect(() => {
    const tabelle = [
      "lezioni",
      "presenze_clienti",
      "presenze_staff",
      "regole_compenso",
      "fasce_compenso",
      "abbonamenti",
      "istruttori",
      "discipline",
    ];

    const channel = supabase.channel(`compensi-origine-${mese}-${anno}`);

    tabelle.forEach((tabella) => {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: tabella,
        },
        () => {
          if (realtimeTimerRef.current) {
            clearTimeout(realtimeTimerRef.current);
          }

          realtimeTimerRef.current = setTimeout(() => {
            void caricaDati(true, true);
          }, 500);
        }
      );
    });

    channel.subscribe();

    return () => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
      }

      void supabase.removeChannel(channel);
    };
  }, [supabase, mese, anno, caricaDati]);

  useEffect(() => {
    const channel = supabase
      .channel(`compensi-risultati-${mese}-${anno}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "compensi_mensili",
        },
        () => void caricaDati(false, true)
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "voci_compenso",
        },
        () => void caricaDati(false, true)
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pagamenti_istruttori",
        },
        () => void caricaDati(false, true)
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, mese, anno, caricaDati]);

  async function aggiornaCompensi() {
    if (meseChiuso) {
      setErrore("Il mese è chiuso e non può essere ricalcolato.");
      return;
    }

    setMessaggio("");
    await caricaDati(true, false);
  }

  const compensoPerIstruttore = (id: string) =>
    compensi.find((c) => c.istruttore_id === id);

  const vociPerCompenso = (id: string) =>
    voci.filter((v) => v.compenso_mensile_id === id);

  const pagamentiPerCompenso = (id: string) =>
    pagamenti.filter((p) => p.compenso_mensile_id === id);

  /**
   * Verifica se sul compenso mensile è presente la maggiorazione
   * Gare sociali da 50 euro.
   */
  const gareSocialiAttive = (compensoMensileId: string) =>
    voci.some(
      (voce) =>
        voce.compenso_mensile_id === compensoMensileId &&
        voce.tipo === "rettifica" &&
        voce.descrizione === DESCRIZIONE_GARE_SOCIALI
    );

  const totaleMaturato = compensi.reduce(
    (somma, c) => somma + Number(c.totale_maturato || 0),
    0
  );

  const totalePagato = compensi.reduce(
    (somma, c) => somma + Number(c.totale_pagato || 0),
    0
  );

  const totaleAcconti = compensi.reduce(
    (somma, c) => somma + Number(c.totale_acconti || 0),
    0
  );

  const totaleSaldi = arrotonda(totalePagato - totaleAcconti);

  const totaleResiduo = compensi.reduce(
    (somma, c) => somma + Number(c.residuo || 0),
    0
  );

  /**
   * Converte le categorie del database nei nomi usati dalla pagina.
   */
  function normalizzaCategoria(
    categoria: string | null | undefined
  ): Categoria | null {
    if (!categoria) return null;

    const valore = categoria
      .toLowerCase()
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\s-]+/g, "_");

    switch (valore) {
      case "amministrazione":
        return "amministrazione";

      case "bar":
        return "bar";

      case "pulizie":
        return "pulizie";

      case "beauty_farm":
      case "beautyfarm":
        return "beauty_farm";

      case "nuoto":
      case "piscina":
        return "piscina";

      case "sala_attrezzi":
      case "salaattrezzi":
        return "sala_attrezzi";

      case "fitness":
        return "fitness";

      default:
        return null;
    }
  }

  const compensiRaggruppati = useMemo(() => {
    const categoriePerIstruttore = new Map<string, Set<Categoria>>();

    regole.forEach((regola) => {
      if (!regola.attiva) return;

      let categoria = normalizzaCategoria(regola.categoria);

      if (!categoria && regola.disciplina_id) {
        const disciplina = discipline.find(
          (elemento) => elemento.id === regola.disciplina_id
        );

        categoria = normalizzaCategoria(disciplina?.categoria);
      }

      if (!categoria) return;

      const categorie =
        categoriePerIstruttore.get(regola.istruttore_id) ||
        new Set<Categoria>();

      categorie.add(categoria);

      categoriePerIstruttore.set(
        regola.istruttore_id,
        categorie
      );
    });

    const istruttoriPerId = new Map(
      istruttori.map((istruttore) => [istruttore.id, istruttore])
    );

    const confrontaCompensiPerNominativo = (
      a: CompensoMensile,
      b: CompensoMensile
    ) => {
      const istruttoreA = istruttoriPerId.get(a.istruttore_id);
      const istruttoreB = istruttoriPerId.get(b.istruttore_id);

      const confrontoCognome = (istruttoreA?.cognome || "").localeCompare(
        istruttoreB?.cognome || "",
        "it",
        { sensitivity: "base" }
      );

      if (confrontoCognome !== 0) return confrontoCognome;

      return (istruttoreA?.nome || "").localeCompare(
        istruttoreB?.nome || "",
        "it",
        { sensitivity: "base" }
      );
    };

    return CATEGORIE_COMPENSI.map((categoria) => {
      const compensiCategoria =
        categoria.id === "da_assegnare"
          ? compensi.filter((compenso) => {
              const categorie =
                categoriePerIstruttore.get(compenso.istruttore_id);

              return !categorie || categorie.size === 0;
            })
          : compensi.filter((compenso) =>
              categoriePerIstruttore
                .get(compenso.istruttore_id)
                ?.has(categoria.id as Categoria)
            );

      compensiCategoria.sort(confrontaCompensiPerNominativo);

      return {
        ...categoria,
        compensi: compensiCategoria,
      };
    });
  }, [compensi, regole, discipline, istruttori]);

  function orePerIstruttore(istruttoreId: string): OreDisciplina[] {
    const lezioniIstruttore = lezioni.filter(
      (lezione) =>
        lezione.istruttore_id === istruttoreId &&
        lezione.stato !== "annullata"
    );

    const mappa = new Map<string, number>();

    lezioniIstruttore.forEach((lezione) => {
      const presenza = presenzeStaff.find(
        (p) => p.lezione_id === lezione.id
      );

      if (!presenza || presenza.stato !== "presente") return;

      const ore = Number(presenza.ore_lavorate || 0);
      if (ore <= 0) return;

      mappa.set(
        lezione.disciplina_id,
        (mappa.get(lezione.disciplina_id) || 0) + ore
      );
    });

    return Array.from(mappa.entries())
      .map(([disciplinaId, ore]) => ({
        disciplinaId,
        nome:
          discipline.find((d) => d.id === disciplinaId)?.nome ||
          "Disciplina non trovata",
        ore: arrotonda(ore),
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "it"));
  }

  function totaleOreIstruttore(istruttoreId: string) {
    return orePerIstruttore(istruttoreId).reduce(
      (totale, elemento) => totale + elemento.ore,
      0
    );
  }

  function regolePerIstruttore(istruttoreId: string) {
    return regole
      .filter((regola) => regola.istruttore_id === istruttoreId)
      .sort((a, b) => {
        const nomeA = discipline.find((d) => d.id === a.disciplina_id)?.nome || "";
        const nomeB = discipline.find((d) => d.id === b.disciplina_id)?.nome || "";
        return nomeA.localeCompare(nomeB, "it");
      });
  }

  function nomeDisciplinaRegola(regola: RegolaCompenso) {
    if (!regola.disciplina_id) return "Tutte le discipline";

    return (
      discipline.find((d) => d.id === regola.disciplina_id)?.nome ||
      "Disciplina non trovata"
    );
  }

  function descrizioneTariffa(regola: RegolaCompenso) {
    if (regola.tipo_compenso === "disciplina") {
      const importo = Number(regola.importo || 0);

      if (regola.unita_calcolo === "ora") {
        return `${euro(importo)} / ora`;
      }

      if (regola.unita_calcolo === "lezione") {
        return `${euro(importo)} / lezione`;
      }

      if (regola.unita_calcolo === "giorno") {
        return `${euro(importo)} / giorno`;
      }

      return euro(importo);
    }

    if (regola.tipo_compenso === "giornaliero") {
      const fasceRegola = fasce
        .filter((f) => f.regola_compenso_id === regola.id)
        .sort((a, b) => a.min_presenti - b.min_presenti);

      if (fasceRegola.length === 0) {
        return "Fasce non configurate";
      }

      return fasceRegola
        .map((fascia) => {
          const limite =
            fascia.max_presenti === null
              ? "e oltre"
              : `– ${fascia.max_presenti}`;

          return `${fascia.min_presenti} ${limite}: ${euro(Number(fascia.importo))}`;
        })
        .join(" | ");
    }

    if (regola.tipo_compenso === "fisso_mensile") {
      return `${euro(Number(regola.importo || 0))} / mese`;
    }

    if (regola.tipo_compenso === "percentuale_abbonamenti") {
      return `${Number(regola.percentuale || 0)}% sugli abbonamenti`;
    }

    return "Modalità non riconosciuta";
  }

  /**
   * Prepara le righe utilizzate da entrambe le esportazioni.
   * I valori economici provengono dai riepiloghi già calcolati e salvati.
   */
  function preparaDatiEsportazione() {
    return compensiRaggruppati.flatMap((categoria) =>
      (categoria.compensi || []).map((compenso) => {
        const istruttore = istruttori.find(
          (elemento) => elemento.id === compenso.istruttore_id
        );

        const manuale = categoria.id === "da_assegnare";

        const ore = manuale
          ? Number(oreManuali[compenso.id] || 0)
          : totaleOreIstruttore(compenso.istruttore_id);

        const tariffa = manuale
          ? (compensiManuali[compenso.id] || "")
          : regolePerIstruttore(compenso.istruttore_id)
              .map((regola) => {
                const disciplina = nomeDisciplinaRegola(regola);
                return `${disciplina}: ${descrizioneTariffa(regola)}`;
              })
              .join(" | ");

        const gareSociali = gareSocialiAttive(compenso.id);

        const acconti = Number(compenso.totale_acconti || 0);
        const pagato = Number(compenso.totale_pagato || 0);
        const saldo = arrotonda(pagato - acconti);

        const stato =
          compenso.stato === "pagato"
            ? "Pagato"
            : compenso.stato === "parzialmente_pagato"
              ? "Parzialmente pagato"
              : "Da pagare";

        return {
          categoria: categoria.nome,
          istruttore: istruttore
            ? `${istruttore.cognome} ${istruttore.nome}`
            : "Istruttore non trovato",
          ore,
          tariffa,
          gareSociali,
          bonusGareSociali: gareSociali ? IMPORTO_GARE_SOCIALI : 0,
          maturato: Number(compenso.totale_maturato || 0),
          acconti,
          saldo,
          pagato,
          residuo: Number(compenso.residuo || 0),
          stato,
          chiuso: compenso.chiuso ? "Sì" : "No",
        };
      })
    );
  }

  function esportaExcel() {
    if (compensi.length === 0) {
      setErrore("Non ci sono compensi da esportare per il periodo selezionato.");
      return;
    }

    try {
      const righe = preparaDatiEsportazione();

      // FOGLIO 1: RIEPILOGO GENERALE
      const riepilogo = [
        ["HBS - HEART BEAT SPORT"],
        ["Riepilogo compensi mensili"],
        ["Periodo", `${mesi[mese - 1]} ${anno}`],
        ["Stato mese", meseChiuso ? "Chiuso" : "Aperto"],
        [],
        ["Totale maturato", arrotonda(totaleMaturato)],
        ["Totale acconti", arrotonda(totaleAcconti)],
        ["Totale saldi", arrotonda(totaleSaldi)],
        ["Totale versato", arrotonda(totalePagato)],
        ["Residuo da pagare", arrotonda(totaleResiduo)],
        ["Numero istruttori", compensi.length],
      ];

      // FOGLIO 2: RIEPILOGO PER ISTRUTTORE
      const dettaglio = [
        [
          "Categoria",
          "Istruttore",
          "Ore totali",
          "Tariffa / Compenso manuale",
          "Gare sociali",
          "Maturato (€)",
          "Acconti (€)",
          "Saldi (€)",
          "Totale pagato (€)",
          "Residuo (€)",
          "Stato",
          "Mese chiuso",
        ],
        ...righe.map((riga) => [
          riga.categoria,
          riga.istruttore,
          riga.ore,
          riga.tariffa,
          riga.gareSociali ? `Sì (+${euro(riga.bonusGareSociali)})` : "No",
          riga.maturato,
          riga.acconti,
          riga.saldo,
          riga.pagato,
          riga.residuo,
          riga.stato,
          riga.chiuso,
        ]),
      ];

      // FOGLIO 3: TUTTE LE SINGOLE VOCI DI COMPENSO
      const righeVoci: (string | number)[][] = [
        [
          "Categoria",
          "Istruttore",
          "Tipologia voce",
          "Descrizione",
          "Quantità",
          "Tariffa unitaria (€)",
          "Percentuale applicata (%)",
          "Importo voce (€)",
          "ID lezione",
          "ID abbonamento",
        ],
      ];

      compensiRaggruppati.forEach((categoria) => {
        (categoria.compensi || []).forEach((compenso) => {
          const istruttore = istruttori.find(
            (elemento) => elemento.id === compenso.istruttore_id
          );

          const nominativo = istruttore
            ? `${istruttore.cognome} ${istruttore.nome}`
            : "Istruttore non trovato";

          const vociIstruttore = vociPerCompenso(compenso.id);

          if (vociIstruttore.length === 0) {
            righeVoci.push([
              categoria.nome,
              nominativo,
              "Nessuna voce",
              "Nessuna voce di compenso registrata",
              "",
              "",
              "",
              0,
              "",
              "",
            ]);

            return;
          }

          vociIstruttore.forEach((voce) => {
            const tipologia = (() => {
              switch (voce.tipo) {
                case "disciplina":
                  return "Compenso disciplina";

                case "giornaliero":
                  return "Compenso per partecipanti";

                case "fisso_mensile":
                  return "Fisso mensile";

                case "percentuale_abbonamento":
                  return "Percentuale abbonamento";

                case "rettifica":
                  return "Rettifica manuale";

                default:
                  return voce.tipo || "Altro";
              }
            })();

            righeVoci.push([
              categoria.nome,
              nominativo,
              tipologia,
              voce.descrizione || "Voce di compenso",
              voce.quantita === null
                ? ""
                : Number(voce.quantita),
              voce.tariffa_unitaria === null
                ? ""
                : Number(voce.tariffa_unitaria),
              voce.percentuale_applicata === null
                ? ""
                : Number(voce.percentuale_applicata),
              Number(voce.importo || 0),
              voce.lezione_id || "",
              voce.abbonamento_id || "",
            ]);
          });

          // Riga riepilogativa per il singolo istruttore
          righeVoci.push([
            "",
            `TOTALE ${nominativo}`,
            "",
            "",
            "",
            "",
            "",
            arrotonda(
              vociIstruttore.reduce(
                (somma, voce) =>
                  somma + Number(voce.importo || 0),
                0
              )
            ),
            "",
            "",
          ]);

          // Riga vuota per separare gli istruttori
          righeVoci.push([]);
        });
      });

      // CREAZIONE DEI FOGLI
      const foglioRiepilogo = XLSX.utils.aoa_to_sheet(riepilogo);
      const foglioDettaglio = XLSX.utils.aoa_to_sheet(dettaglio);
      const foglioVoci = XLSX.utils.aoa_to_sheet(righeVoci);

      // LARGHEZZA COLONNE RIEPILOGO
      foglioRiepilogo["!cols"] = [
        { wch: 28 },
        { wch: 25 },
      ];

      // LARGHEZZA COLONNE DETTAGLIO ISTRUTTORI
      foglioDettaglio["!cols"] = [
        { wch: 20 },
        { wch: 28 },
        { wch: 13 },
        { wch: 55 },
        { wch: 22 },
        { wch: 16 },
        { wch: 15 },
        { wch: 15 },
        { wch: 18 },
        { wch: 15 },
        { wch: 23 },
        { wch: 14 },
      ];

      // LARGHEZZA COLONNE DETTAGLIO VOCI
      foglioVoci["!cols"] = [
        { wch: 20 },
        { wch: 30 },
        { wch: 28 },
        { wch: 65 },
        { wch: 14 },
        { wch: 22 },
        { wch: 24 },
        { wch: 20 },
        { wch: 38 },
        { wch: 38 },
      ];

      // BLOCCO INTESTAZIONI E ATTIVA FILTRI
      foglioDettaglio["!autofilter"] = {
        ref: XLSX.utils.encode_range({
          s: { r: 0, c: 0 },
          e: { r: dettaglio.length - 1, c: 11 },
        }),
      };

      foglioVoci["!autofilter"] = {
        ref: XLSX.utils.encode_range({
          s: { r: 0, c: 0 },
          e: { r: righeVoci.length - 1, c: 9 },
        }),
      };

      // CREAZIONE FILE EXCEL
      const workbook = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(
        workbook,
        foglioRiepilogo,
        "Riepilogo"
      );

      XLSX.utils.book_append_sheet(
        workbook,
        foglioDettaglio,
        "Dettaglio istruttori"
      );

      XLSX.utils.book_append_sheet(
        workbook,
        foglioVoci,
        "Dettaglio voci"
      );

      const nomeFile = `HBS_Compensi_${anno}_${String(mese).padStart(2, "0")}.xlsx`;

      XLSX.writeFile(workbook, nomeFile);

      setMessaggio(
        "File Excel esportato correttamente con riepilogo, dettaglio istruttori e tutte le singole voci di compenso."
      );

      setErrore("");
    } catch (error) {
      console.error("Errore esportazione Excel:", error);

      setErrore(
        error instanceof Error
          ? `Errore durante l'esportazione Excel: ${error.message}`
          : "Non è stato possibile esportare il file Excel."
      );
    }
  }

  function esportaPDF() {
    if (compensi.length === 0) {
      setErrore("Non ci sono compensi da esportare per il periodo selezionato.");
      return;
    }

    try {
      const righe = preparaDatiEsportazione();
      const documento = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      documento.setFont("helvetica", "bold");
      documento.setFontSize(18);
      documento.setTextColor(32, 32, 32);
      documento.text("HBS - HEART BEAT SPORT", 14, 16);

      documento.setFontSize(13);
      documento.setTextColor(224, 0, 27);
      documento.text("Riepilogo compensi mensili", 14, 24);

      documento.setFont("helvetica", "normal");
      documento.setFontSize(10);
      documento.setTextColor(70, 70, 70);
      documento.text(
        `Periodo: ${mesi[mese - 1]} ${anno}`,
        14,
        31
      );

      documento.text(
        `Stato mese: ${meseChiuso ? "Chiuso" : "Aperto"}`,
        14,
        37
      );

      const riepilogo = [
        ["Totale maturato", euro(totaleMaturato)],
        ["Acconti", euro(totaleAcconti)],
        ["Saldi", euro(totaleSaldi)],
        ["Totale versato", euro(totalePagato)],
        ["Residuo", euro(totaleResiduo)],
      ];

      autoTable(documento, {
        startY: 43,
        head: [["Riepilogo", "Importo"]],
        body: riepilogo,
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: 9,
          cellPadding: 2,
        },
        headStyles: {
          fillColor: [224, 0, 27],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },
        margin: {
          left: 14,
          right: 14,
        },
        tableWidth: 90,
      });

      autoTable(documento, {
        startY: (documento as any).lastAutoTable.finalY + 8,
        head: [[
          "Categoria",
          "Istruttore",
          "Ore",
          "Tariffa / Compenso",
          "Gare sociali",
          "Maturato",
          "Acconti",
          "Saldi",
          "Pagato",
          "Residuo",
          "Stato",
        ]],
        body: righe.map((riga) => [
          riga.categoria,
          riga.istruttore,
          `${Number(riga.ore.toFixed(2)).toLocaleString("it-IT")} h`,
          riga.tariffa || "—",
          riga.gareSociali ? `Sì (+${euro(riga.bonusGareSociali)})` : "No",
          euro(riga.maturato),
          euro(riga.acconti),
          euro(riga.saldo),
          euro(riga.pagato),
          euro(riga.residuo),
          riga.stato,
        ]),
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: 6.5,
          cellPadding: 1.7,
          overflow: "linebreak",
          valign: "middle",
        },
        headStyles: {
          fillColor: [32, 32, 32],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },
        alternateRowStyles: {
          fillColor: [245, 245, 245],
        },
        columnStyles: {
          0: { cellWidth: 20 },
          1: { cellWidth: 27 },
          2: { cellWidth: 10 },
          3: { cellWidth: 42 },
          4: { cellWidth: 23 },
          5: { cellWidth: 18 },
          6: { cellWidth: 16 },
          7: { cellWidth: 16 },
          8: { cellWidth: 17 },
          9: { cellWidth: 17 },
          10: { cellWidth: 23 },
        },
        margin: {
          left: 10,
          right: 10,
        },
        didDrawPage: () => {
          const pagina = documento.getNumberOfPages();
          const altezza = documento.internal.pageSize.getHeight();
          const larghezza = documento.internal.pageSize.getWidth();

          documento.setFontSize(8);
          documento.setTextColor(120, 120, 120);
          documento.text(
            `HBS - Compensi ${mesi[mese - 1]} ${anno}`,
            10,
            altezza - 7
          );

          documento.text(
            `Pagina ${pagina}`,
            larghezza - 25,
            altezza - 7
          );
        },
      });

      const nomeFile = `HBS_Compensi_${anno}_${String(mese).padStart(2, "0")}.pdf`;

      documento.save(nomeFile);

      setMessaggio("File PDF dei compensi esportato correttamente.");
      setErrore("");
    } catch (error) {
      console.error("Errore esportazione PDF:", error);
      setErrore(
        error instanceof Error
          ? `Errore durante l'esportazione PDF: ${error.message}`
          : "Non è stato possibile esportare il file PDF."
      );
    }
  }

  async function salvaGareSociali(compenso: CompensoMensile, attivo: boolean) {
    if (compenso.chiuso) {
      setErrore("Il mese è chiuso: non puoi modificare le Gare sociali.");
      return;
    }

    setSalvataggiGareSociali((correnti) => ({
      ...correnti,
      [compenso.id]: true,
    }));

    setErrore("");
    setMessaggio("");

    try {
      // Verifica che il mese non sia stato chiuso nel frattempo.
      const { data: verifica, error: erroreVerifica } = await supabase
        .from("compensi_mensili")
        .select("id,chiuso")
        .eq("id", compenso.id)
        .single();

      if (erroreVerifica) {
        throw erroreQuery("Verifica mese Gare sociali", erroreVerifica);
      }

      if (verifica.chiuso) {
        throw new Error(
          "Il mese è stato chiuso. Modifica non consentita."
        );
      }

      // Cerca l'eventuale voce Gare sociali già registrata.
      const { data: voceEsistente, error: erroreVoce } = await supabase
        .from("voci_compenso")
        .select("id")
        .eq("compenso_mensile_id", compenso.id)
        .eq("tipo", "rettifica")
        .eq("descrizione", DESCRIZIONE_GARE_SOCIALI)
        .maybeSingle();

      if (erroreVoce) {
        throw erroreQuery("Ricerca voce Gare sociali", erroreVoce);
      }

      if (attivo) {
        // Inserisce i 50 € solamente se la voce non esiste già.
        if (!voceEsistente?.id) {
          const { error } = await supabase
            .from("voci_compenso")
            .insert({
              compenso_mensile_id: compenso.id,
              lezione_id: null,
              abbonamento_id: null,
              tipo: "rettifica",
              descrizione: DESCRIZIONE_GARE_SOCIALI,
              quantita: 1,
              tariffa_unitaria: 50,
              percentuale_applicata: null,
              importo: 50,
            });

          if (error) {
            throw erroreQuery("Inserimento bonus Gare sociali", error);
          }
        }
      } else {
        // Rimuove esclusivamente la voce Gare sociali.
        if (voceEsistente?.id) {
          const { error } = await supabase
            .from("voci_compenso")
            .delete()
            .eq("id", voceEsistente.id);

          if (error) {
            throw erroreQuery("Rimozione bonus Gare sociali", error);
          }
        }
      }

      // Ricalcola il maturato considerando tutte le voci presenti.
      const { data: tutteLeVoci, error: erroreVoci } = await supabase
        .from("voci_compenso")
        .select("importo")
        .eq("compenso_mensile_id", compenso.id);

      if (erroreVoci) {
        throw erroreQuery("Ricalcolo totale voci compenso", erroreVoci);
      }

      const totaleMaturatoAggiornato = arrotonda(
        (tutteLeVoci || []).reduce(
          (somma, voce) => somma + Number(voce.importo || 0),
          0
        )
      );

      // Legge tutti i pagamenti già registrati.
      const { data: pagamentiEsistenti, error: errorePagamenti } =
        await supabase
          .from("pagamenti_istruttori")
          .select("importo,tipo_pagamento")
          .eq("compenso_mensile_id", compenso.id);

      if (errorePagamenti) {
        throw erroreQuery(
          "Lettura pagamenti per Gare sociali",
          errorePagamenti
        );
      }

      const totalePagatoAggiornato = arrotonda(
        (pagamentiEsistenti || []).reduce(
          (somma, pagamento) =>
            somma + Number(pagamento.importo || 0),
          0
        )
      );

      const totaleAccontiAggiornato = arrotonda(
        (pagamentiEsistenti || [])
          .filter(
            (pagamento) => pagamento.tipo_pagamento === "acconto"
          )
          .reduce(
            (somma, pagamento) =>
              somma + Number(pagamento.importo || 0),
            0
          )
      );

      const residuoAggiornato = arrotonda(
        totaleMaturatoAggiornato - totalePagatoAggiornato
      );

      // Aggiorna il riepilogo solamente se il mese è ancora aperto.
      const { error: erroreAggiornamento } = await supabase
        .from("compensi_mensili")
        .update({
          totale_maturato: totaleMaturatoAggiornato,
          totale_pagato: totalePagatoAggiornato,
          totale_acconti: totaleAccontiAggiornato,
          residuo: residuoAggiornato,
          stato:
            residuoAggiornato <= 0
              ? "pagato"
              : totalePagatoAggiornato > 0
                ? "parzialmente_pagato"
                : "da_pagare",
        })
        .eq("id", compenso.id)
        .eq("chiuso", false);

      if (erroreAggiornamento) {
        throw erroreQuery(
          "Aggiornamento riepilogo Gare sociali",
          erroreAggiornamento
        );
      }

      setMessaggio(
        attivo
          ? "Bonus Gare sociali di 50 € aggiunto correttamente."
          : "Bonus Gare sociali rimosso correttamente."
      );

      await caricaDati(false, false);
    } catch (error) {
      console.error(
        "Errore durante l'aggiornamento delle Gare sociali:",
        error
      );

      setErrore(
        error instanceof Error
          ? error.message
          : "Errore durante l'aggiornamento delle Gare sociali."
      );
    } finally {
      setSalvataggiGareSociali((correnti) => ({
        ...correnti,
        [compenso.id]: false,
      }));
    }
  }

  async function salvaCompensoManuale(compenso: CompensoMensile) {
    if (compenso.chiuso) {
      setErrore("Il mese è chiuso: non puoi modificare i compensi manuali.");
      return;
    }

    const oreTesto = (oreManuali[compenso.id] || "").trim().replace(",", ".");
    const compensoTesto = (compensiManuali[compenso.id] || "").trim().replace(",", ".");

    const ore = oreTesto === "" ? null : Number(oreTesto);
    const importo = compensoTesto === "" ? null : Number(compensoTesto);

    if (ore !== null && (!Number.isFinite(ore) || ore < 0)) {
      setErrore("Inserisci un numero di ore valido e non negativo.");
      return;
    }

    if (importo !== null && (!Number.isFinite(importo) || importo < 0)) {
      setErrore("Inserisci un compenso valido e non negativo.");
      return;
    }

    setSalvataggiManuali((correnti) => ({
      ...correnti,
      [compenso.id]: true,
    }));
    setErrore("");
    setMessaggio("");

    try {
      const { data: verifica, error: erroreVerifica } = await supabase
        .from("compensi_mensili")
        .select("id,chiuso")
        .eq("id", compenso.id)
        .single();

      if (erroreVerifica) {
        throw erroreQuery("Verifica mese compenso", erroreVerifica);
      }

      if (verifica.chiuso) {
        throw new Error("Il mese è stato chiuso. Modifica non consentita.");
      }

      const { data: voceEsistente, error: erroreVoce } = await supabase
        .from("voci_compenso")
        .select("id")
        .eq("compenso_mensile_id", compenso.id)
        .eq("tipo", "rettifica")
        .eq("descrizione", DESCRIZIONE_COMPENSO_MANUALE)
        .maybeSingle();

      if (erroreVoce) {
        throw erroreQuery("Ricerca compenso manuale", erroreVoce);
      }

      if (ore === null && importo === null) {
        if (voceEsistente?.id) {
          const { error } = await supabase
            .from("voci_compenso")
            .delete()
            .eq("id", voceEsistente.id);

          if (error) {
            throw erroreQuery("Eliminazione compenso manuale", error);
          }
        }
      } else {
        const datiVoce = {
          compenso_mensile_id: compenso.id,
          lezione_id: null,
          abbonamento_id: null,
          tipo: "rettifica",
          descrizione: DESCRIZIONE_COMPENSO_MANUALE,
          quantita: ore,
          tariffa_unitaria: 0,
          percentuale_applicata: null,
          importo: arrotonda(importo ?? 0),
        };

        if (voceEsistente?.id) {
          const { error } = await supabase
            .from("voci_compenso")
            .update(datiVoce)
            .eq("id", voceEsistente.id);

          if (error) {
            throw erroreQuery("Aggiornamento compenso manuale", error);
          }
        } else {
          const { error } = await supabase
            .from("voci_compenso")
            .insert(datiVoce);

          if (error) {
            throw erroreQuery("Inserimento compenso manuale", error);
          }
        }
      }

      const { data: tutteLeVoci, error: erroreVoci } = await supabase
        .from("voci_compenso")
        .select("importo")
        .eq("compenso_mensile_id", compenso.id);

      if (erroreVoci) {
        throw erroreQuery("Ricalcolo totale voci compenso", erroreVoci);
      }

      const totaleMaturatoAggiornato = arrotonda(
        (tutteLeVoci || []).reduce(
          (somma, voce) => somma + Number(voce.importo || 0),
          0
        )
      );

      const { data: pagamentiEsistenti, error: errorePagamenti } =
        await supabase
          .from("pagamenti_istruttori")
          .select("importo,tipo_pagamento")
          .eq("compenso_mensile_id", compenso.id);

      if (errorePagamenti) {
        throw erroreQuery("Lettura pagamenti compenso manuale", errorePagamenti);
      }

      const totalePagatoAggiornato = arrotonda(
        (pagamentiEsistenti || []).reduce(
          (somma, pagamento) => somma + Number(pagamento.importo || 0),
          0
        )
      );

      const totaleAccontiAggiornato = arrotonda(
        (pagamentiEsistenti || [])
          .filter((pagamento) => pagamento.tipo_pagamento === "acconto")
          .reduce(
            (somma, pagamento) => somma + Number(pagamento.importo || 0),
            0
          )
      );

      const residuoAggiornato = arrotonda(
        totaleMaturatoAggiornato - totalePagatoAggiornato
      );

      const { error: erroreAggiornamento } = await supabase
        .from("compensi_mensili")
        .update({
          totale_maturato: totaleMaturatoAggiornato,
          totale_pagato: totalePagatoAggiornato,
          totale_acconti: totaleAccontiAggiornato,
          residuo: residuoAggiornato,
          stato:
            residuoAggiornato <= 0
              ? "pagato"
              : totalePagatoAggiornato > 0
                ? "parzialmente_pagato"
                : "da_pagare",
        })
        .eq("id", compenso.id)
        .eq("chiuso", false);

      if (erroreAggiornamento) {
        throw erroreQuery(
          "Aggiornamento riepilogo compenso manuale",
          erroreAggiornamento
        );
      }

      setMessaggio(
        ore === null && importo === null
          ? "Compenso manuale rimosso correttamente."
          : "Ore e compenso manuale salvati correttamente."
      );

      await caricaDati(false, false);
    } catch (error) {
      console.error("Errore nel salvataggio del compenso manuale:", error);

      setErrore(
        error instanceof Error
          ? error.message
          : "Errore durante il salvataggio del compenso manuale."
      );
    } finally {
      setSalvataggiManuali((correnti) => ({
        ...correnti,
        [compenso.id]: false,
      }));
    }
  }

  async function chiudiMese() {
    const idsCompensiDaChiudere = compensi.map((compenso) => compenso.id);

    if (idsCompensiDaChiudere.length === 0) {
      setErrore("Non ci sono compensi da chiudere per questo mese.");
      return;
    }

    if (meseChiuso) {
      setErrore("Il mese risulta già chiuso.");
      return;
    }

    const conferma = window.confirm(
      `Confermi la chiusura di ${mesi[mese - 1]} ${anno}?\n\n` +
      "Dopo la chiusura i compensi non verranno più ricalcolati " +
      "e non sarà possibile registrare nuovi acconti o pagamenti."
    );

    if (!conferma) return;

    setChiudendoMese(true);
    setErrore("");

    try {
      const { error } = await supabase
        .from("compensi_mensili")
        .update({
          chiuso: true,
          data_chiusura: new Date().toISOString(),
        })
        .in("id", idsCompensiDaChiudere)
        .eq("chiuso", false);

      if (error) {
        throw erroreQuery("Chiusura mese compensi", error);
      }

      setMessaggio(
        `${mesi[mese - 1]} ${anno} è stato chiuso correttamente.`
      );

      await caricaDati(false, false);
    } catch (error) {
      console.error("Errore durante la chiusura del mese:", error);

      setErrore(
        error instanceof Error
          ? error.message
          : "Errore durante la chiusura del mese."
      );
    } finally {
      setChiudendoMese(false);
    }
  }

  function apriPagamento(
    compenso: CompensoMensile,
    tipo: TipoRegistrazione
  ) {
    if (compenso.chiuso) {
      setErrore("Non puoi registrare operazioni in un mese chiuso.");
      return;
    }

    setCompensoSelezionato(compenso);
    setTipoRegistrazione(tipo);
    setImportoPagamento("");
    setDataPagamento(new Date().toISOString().slice(0, 10));
    setMetodoPagamento("Bonifico");
    setNotePagamento("");
    setRicevutaFile(null);
    setErrore("");
    setModalePagamento(true);
  }

  function selezionaRicevuta(file: File | null) {
    setErrore("");

    if (!file) {
      setRicevutaFile(null);
      return;
    }

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setRicevutaFile(null);
      setErrore("Puoi allegare solamente file in formato PDF.");
      return;
    }

    if (file.type && file.type !== "application/pdf") {
      setRicevutaFile(null);
      setErrore("Il file selezionato non risulta essere un PDF valido.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setRicevutaFile(null);
      setErrore("La ricevuta PDF non può superare i 10 MB.");
      return;
    }

    setRicevutaFile(file);
  }

  async function salvaPagamento() {
    if (!compensoSelezionato) return;

    if (compensoSelezionato.chiuso) {
      setErrore("Il mese è chiuso: operazione non consentita.");
      return;
    }

    const importo = Number(importoPagamento);

    if (!importo || importo <= 0) {
      setErrore("Inserisci un importo valido.");
      return;
    }

    setSalvandoPagamento(true);
    setErrore("");

    let percorsoRicevuta: string | null = null;
    let registrazioneInserita = false;

    try {
      const { data: verifica, error: erroreVerifica } =
        await supabase
          .from("compensi_mensili")
          .select("chiuso,totale_maturato")
          .eq("id", compensoSelezionato.id)
          .single();

      if (erroreVerifica) {
        throw erroreQuery("Verifica mese prima del pagamento", erroreVerifica);
      }

      if (verifica.chiuso) {
        throw new Error(
          "Il mese è stato chiuso. Operazione non consentita."
        );
      }

      const { data: pagamentiEsistenti, error: errorePagamenti } =
        await supabase
          .from("pagamenti_istruttori")
          .select("importo,tipo_pagamento")
          .eq("compenso_mensile_id", compensoSelezionato.id);

      if (errorePagamenti) {
        throw erroreQuery("Lettura pagamenti prima del nuovo pagamento", errorePagamenti);
      }

      const pagatoPrecedente = (pagamentiEsistenti || []).reduce(
        (s, p) => s + Number(p.importo || 0),
        0
      );

      const residuoAttuale = arrotonda(
        Number(verifica.totale_maturato) - pagatoPrecedente
      );

      if (importo > residuoAttuale) {
        throw new Error(
          "L'importo supera il residuo ancora da versare. Aggiorna la pagina e riprova."
        );
      }

      if (ricevutaFile) {
        const nomeSicuro = ricevutaFile.name.replace(
          /[^a-zA-Z0-9._-]/g,
          "_"
        );

        percorsoRicevuta =
          `${compensoSelezionato.id}/${crypto.randomUUID()}-${nomeSicuro}`;

        const { error: erroreUpload } = await supabase.storage
          .from("ricevute-pagamenti")
          .upload(percorsoRicevuta, ricevutaFile, {
            contentType: "application/pdf",
            upsert: false,
          });

        if (erroreUpload) {
          throw erroreQuery("Caricamento ricevuta PDF", erroreUpload);
        }
      }

      const { error } = await supabase
        .from("pagamenti_istruttori")
        .insert({
          compenso_mensile_id: compensoSelezionato.id,
          data_pagamento: dataPagamento,
          importo,
          tipo_pagamento: tipoRegistrazione,
          metodo_pagamento: metodoPagamento || null,
          note: notePagamento.trim() || null,
          ricevuta_path: percorsoRicevuta,
        });

      if (error) {
        throw erroreQuery("Inserimento pagamento istruttore", error);
      }

      registrazioneInserita = true;

      const pagato = arrotonda(pagatoPrecedente + importo);

      const accontiPrecedenti = (pagamentiEsistenti || [])
        .filter((p) => p.tipo_pagamento === "acconto")
        .reduce((s, p) => s + Number(p.importo || 0), 0);

      const totaleAcconti = arrotonda(
        accontiPrecedenti +
        (tipoRegistrazione === "acconto" ? importo : 0)
      );

      const residuo = arrotonda(
        Number(verifica.totale_maturato) - pagato
      );

      const { error: erroreUpdate } = await supabase
        .from("compensi_mensili")
        .update({
          totale_pagato: pagato,
          totale_acconti: totaleAcconti,
          residuo,
          stato:
            residuo <= 0
              ? "pagato"
              : pagato > 0
                ? "parzialmente_pagato"
                : "da_pagare",
        })
        .eq("id", compensoSelezionato.id)
        .eq("chiuso", false);

      if (erroreUpdate) {
        throw new Error(
          `Registrazione salvata, ma non è stato possibile aggiornare il riepilogo: ${erroreUpdate.message}. Aggiorna la pagina per verificare i dati.`
        );
      }

      setModalePagamento(false);
      setCompensoSelezionato(null);
      setRicevutaFile(null);

      setMessaggio(
        tipoRegistrazione === "acconto"
          ? "Acconto registrato correttamente."
          : "Pagamento registrato correttamente."
      );

      await caricaDati(false, false);
    } catch (error) {
      console.error("Errore durante il salvataggio del pagamento:", error);

      if (percorsoRicevuta && !registrazioneInserita) {
        const { error: erroreRimozione } = await supabase.storage
          .from("ricevute-pagamenti")
          .remove([percorsoRicevuta]);

        if (erroreRimozione) {
          console.error(
            "Errore durante la rimozione della ricevuta:",
            erroreRimozione
          );
        }
      }

      setErrore(
        error instanceof Error
          ? error.message
          : "Errore durante il salvataggio dell'operazione."
      );
    } finally {
      setSalvandoPagamento(false);
    }
  }

  async function visualizzaRicevuta(pagamento: Pagamento) {
    if (!pagamento.ricevuta_path) {
      setErrore("Nessuna ricevuta PDF associata a questa operazione.");
      return;
    }

    setAperturaRicevutaId(pagamento.id);
    setErrore("");

    try {
      const { data, error } = await supabase.storage
        .from("ricevute-pagamenti")
        .createSignedUrl(pagamento.ricevuta_path, 60);

      if (error) {
        throw erroreQuery("Generazione link ricevuta PDF", error);
      }

      if (!data?.signedUrl) {
        throw new Error("Non è stato possibile generare il link della ricevuta.");
      }

      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      console.error("Errore durante l'apertura della ricevuta:", error);

      setErrore(
        error instanceof Error
          ? `Errore nell'apertura della ricevuta: ${error.message}`
          : "Non è stato possibile aprire la ricevuta PDF."
      );
    } finally {
      setAperturaRicevutaId(null);
    }
  }

  function cambiaMese(valore: number) {
    if (valore < 1) {
      setMese(12);
      setAnno((a) => a - 1);
    } else if (valore > 12) {
      setMese(1);
      setAnno((a) => a + 1);
    } else {
      setMese(valore);
    }

    setAperto(null);
    setOreAperte(null);
    setTariffeAperte(null);
    setMessaggio("");
  }

  return (
    <main className="comp-page">
      <div className="comp-page-header">
        <div className="comp-page-brand">
          <img
            src="/images/logo-hbs.png"
            alt="Logo HBS"
          />

          <div>
            <span className="comp-eyebrow">GESTIONE ECONOMICA</span>
            <h1>Compensi mensili</h1>
            <p>
              Consulta i compensi maturati dagli istruttori e registra acconti e pagamenti.
            </p>
          </div>
        </div>

        <div className="comp-header-actions">
          <Link href="/" className="comp-btn comp-btn-secondary">
            <LayoutDashboard size={17} />
            <span>Dashboard</span>
          </Link>

          <button
            type="button"
            className="comp-btn comp-btn-secondary"
            onClick={esportaExcel}
            disabled={caricamento || compensi.length === 0}
          >
            <FileSpreadsheet size={17} />
            <span>Esporta Excel</span>
          </button>

          <button
            type="button"
            className="comp-btn comp-btn-secondary"
            onClick={esportaPDF}
            disabled={caricamento || compensi.length === 0}
          >
            <FileDown size={17} />
            <span>Esporta PDF</span>
          </button>

          {!meseChiuso && (
            <button
              type="button"
              className="comp-btn comp-btn-primary"
              onClick={aggiornaCompensi}
              disabled={calcolando || caricamento}
            >
              <RefreshCw
                size={17}
                className={calcolando ? "comp-spin" : ""}
              />
              {calcolando ? "Calcolo in corso..." : "Aggiorna compensi"}
            </button>
          )}

          {compensi.length > 0 && (
            <button
              type="button"
              className="comp-btn comp-btn-secondary"
              onClick={chiudiMese}
              disabled={chiudendoMese || meseChiuso || caricamento}
            >
              {meseChiuso ? <Lock size={17} /> : <Unlock size={17} />}
              {chiudendoMese
                ? "Chiusura..."
                : meseChiuso
                  ? "Mese chiuso"
                  : "Chiudi mese"}
            </button>
          )}
        </div>
      </div>

      <div className="comp-periodo">
        <div className="comp-periodo-label">
          <CalendarDays size={19} />
          <span>Periodo di riferimento</span>
        </div>

        <div className="comp-periodo-controls">
          <button
            onClick={() => cambiaMese(mese - 1)}
            aria-label="Mese precedente"
          >
            ‹
          </button>

          <strong>{mesi[mese - 1]} {anno}</strong>

          <button
            onClick={() => cambiaMese(mese + 1)}
            aria-label="Mese successivo"
          >
            ›
          </button>
        </div>
      </div>

      {meseChiuso && (
        <div className="comp-alert comp-alert-success">
          <Lock size={18} />
          <span>
            Mese chiuso: i compensi sono conservati e non verranno ricalcolati.
          </span>
        </div>
      )}

      {errore && (
        <div className="comp-alert comp-alert-error">
          <AlertCircle size={18} />
          <span>{errore}</span>
          <button onClick={() => setErrore("")}>
            <X size={16} />
          </button>
        </div>
      )}

      {messaggio && (
        <div className="comp-alert comp-alert-success">
          <CheckCircle2 size={18} />
          <span>{messaggio}</span>
          <button onClick={() => setMessaggio("")}>
            <X size={16} />
          </button>
        </div>
      )}

      <section className="comp-summary">
        <div className="comp-summary-card">
          <div className="comp-summary-icon blue">
            <TrendingUp size={21} />
          </div>
          <div>
            <span>Totale maturato</span>
            <strong>{euro(totaleMaturato)}</strong>
            <small>Compensi del mese</small>
          </div>
        </div>

        <div className="comp-summary-card">
          <div className="comp-summary-icon green">
            <CreditCard size={21} />
          </div>
          <div>
            <span>Totale versato</span>
            <strong>{euro(totalePagato)}</strong>
            <small>Acconti e saldi effettuati</small>
          </div>
        </div>

        <div className="comp-summary-card">
          <div className="comp-summary-icon orange">
            <Wallet size={21} />
          </div>
          <div>
            <span>Residuo da pagare</span>
            <strong>{euro(totaleResiduo)}</strong>
            <small>Importo ancora dovuto</small>
          </div>
        </div>

        <div className="comp-summary-card">
          <div className="comp-summary-icon violet">
            <UsersIcon />
          </div>
          <div>
            <span>Istruttori</span>
            <strong>{compensi.length}</strong>
            <small>Con riepilogo mensile</small>
          </div>
        </div>
      </section>

      <section className="comp-content">
        <div className="comp-section-heading">
          <div>
            <h2>Riepilogo istruttori</h2>
            <p>
              Ore lavorate, tariffe applicate, compensi, acconti e pagamenti del periodo.
            </p>
          </div>

          <span className="comp-count">
            {compensi.length} registrazioni
          </span>
        </div>

        {caricamento ? (
          <div className="comp-loading">
            <RefreshCw size={22} className="comp-spin" />
            <span>Caricamento compensi...</span>
          </div>
        ) : compensi.length === 0 ? (
          <div className="comp-empty">
            <div className="comp-empty-icon">
              <Receipt size={27} />
            </div>
            <h3>Nessun compenso calcolato</h3>
            <p>
              Non ci sono ancora riepiloghi per questo mese.
              I compensi verranno elaborati automaticamente.
            </p>
          </div>
        ) : (
          <div className="comp-category-groups">
            {compensiRaggruppati.map((categoria) => (
              <section
                className="comp-category-section"
                key={categoria.id}
              >
                <div className="comp-category-heading">
                  <div>
                    <h3>{categoria.nome}</h3>
                    <span>
                      {categoria.compensi?.length || 0}{" "}
                      {(categoria.compensi?.length || 0) === 1
                        ? "istruttore"
                        : "istruttori"}
                    </span>
                  </div>
                </div>

                {!categoria.compensi || categoria.compensi.length === 0 ? (
                  <div className="comp-category-empty">
                    Nessun istruttore presente in questa categoria.
                  </div>
                ) : (
                  <div className="comp-table-wrap">
                    <table className="comp-table">
                      <thead>
                        <tr>
                          <th>Istruttore</th>
                          <th>Ore totali</th>
                          {categoria.id === "da_assegnare" ? (
                            <th>Compenso</th>
                          ) : (
                            <th>Tariffa</th>
                          )}
                          <th>Gare sociali</th>
                          <th>Maturato</th>
                          <th>Acconto</th>
                          <th>Pagato</th>
                          <th>Residuo</th>
                          <th>Stato</th>
                          <th></th>
                        </tr>
                      </thead>

                      <tbody>
                        {categoria.compensi.map((compenso) => {
                          const istruttore = istruttori.find(
                            (i) => i.id === compenso.istruttore_id
                          );

                          const dettagli = vociPerCompenso(compenso.id);
                          const pagamentiIstruttore =
                            pagamentiPerCompenso(compenso.id);

                          const espanso = aperto === compenso.id;
                          const oreEspanse = oreAperte === compenso.id;
                          const tariffeEspanse = tariffeAperte === compenso.id;

                          const oreDettaglio = orePerIstruttore(
                            compenso.istruttore_id
                          );

                          const totaleOre = totaleOreIstruttore(
                            compenso.istruttore_id
                          );

                          const tariffeDettaglio = regolePerIstruttore(
                            compenso.istruttore_id
                          );

                          const accontoIstruttore = Number(
                            compenso.totale_acconti || 0
                          );

                          const saldoIstruttore = arrotonda(
                            Number(compenso.totale_pagato || 0) -
                            accontoIstruttore
                          );

                          const manuale = categoria.id === "da_assegnare";
                          const oreManualiValore = oreManuali[compenso.id] ?? "";
                          const compensoManualeValore = compensiManuali[compenso.id] ?? "";
                          const salvataggioManuale = !!salvataggiManuali[compenso.id];

                          const gareSocialiAttive = dettagli.some(
                            (voce) =>
                              voce.tipo === "rettifica" &&
                              voce.descrizione === DESCRIZIONE_GARE_SOCIALI
                          );

                          const salvataggioGareSociali =
                            !!salvataggiGareSociali[compenso.id];

                          return (
                            <Fragment key={`${categoria.id}-${compenso.id}`}>
                              <tr className="comp-main-row">
                                <td>
                                  <div className="comp-person">
                                    <div className="comp-avatar">
                                      {(istruttore?.cognome?.[0] || "?") +
                                        (istruttore?.nome?.[0] || "")}
                                    </div>

                                    <div>
                                      <strong>
                                        {istruttore
                                          ? `${istruttore.cognome} ${istruttore.nome}`
                                          : "Istruttore non trovato"}
                                      </strong>

                                      <small>
                                        {dettagli.length} voci di compenso
                                      </small>
                                    </div>
                                  </div>
                                </td>

                                <td>
                                  {manuale ? (
                                    <input
                                      className="comp-manual-input"
                                      type="number"
                                      min="0"
                                      step="0.25"
                                      placeholder="Ore"
                                      value={oreManualiValore}
                                      onChange={(e) =>
                                        setOreManuali((correnti) => ({
                                          ...correnti,
                                          [compenso.id]: e.target.value,
                                        }))
                                      }
                                      disabled={compenso.chiuso || salvataggioManuale}
                                      aria-label={`Ore totali manuali per ${istruttore?.cognome || ""} ${istruttore?.nome || "istruttore"}`}
                                    />
                                  ) : (
                                    <button
                                      className="comp-info-button"
                                      onClick={() =>
                                        setOreAperte(
                                          oreEspanse ? null : compenso.id
                                        )
                                      }
                                      title="Mostra ore per disciplina"
                                    >
                                      <Clock3 size={15} />
                                      <strong>{formattaOre(totaleOre)}</strong>
                                      {oreEspanse
                                        ? <ChevronUp size={15} />
                                        : <ChevronDown size={15} />}
                                    </button>
                                  )}
                                </td>

                                <td>
                                  {manuale ? (
                                    <input
                                      className="comp-manual-input"
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      placeholder="Importo €"
                                      value={compensoManualeValore}
                                      onChange={(e) =>
                                        setCompensiManuali((correnti) => ({
                                          ...correnti,
                                          [compenso.id]: e.target.value,
                                        }))
                                      }
                                      disabled={compenso.chiuso || salvataggioManuale}
                                      aria-label={`Compenso manuale per ${istruttore?.cognome || ""} ${istruttore?.nome || "istruttore"}`}
                                    />
                                  ) : (
                                    <button
                                      className="comp-info-button"
                                      onClick={() =>
                                        setTariffeAperte(
                                          tariffeEspanse ? null : compenso.id
                                        )
                                      }
                                      title="Mostra tariffe per disciplina"
                                    >
                                      <Tags size={15} />
                                      <strong>
                                        {tariffeDettaglio.length} regole
                                      </strong>
                                      {tariffeEspanse
                                        ? <ChevronUp size={15} />
                                        : <ChevronDown size={15} />}
                                    </button>
                                  )}
                                </td>

                                <td className="comp-gare-sociali-cell">
                                  <label className="comp-gare-sociali-control">
                                    <input
                                      type="checkbox"
                                      checked={gareSocialiAttive}
                                      onChange={(e) =>
                                        salvaGareSociali(compenso, e.target.checked)
                                      }
                                      disabled={
                                        compenso.chiuso ||
                                        salvataggioGareSociali
                                      }
                                      aria-label={`Aggiungi o rimuovi bonus Gare sociali per ${istruttore?.cognome || ""} ${istruttore?.nome || "istruttore"}`}
                                    />

                                    {salvataggioGareSociali ? (
                                      <RefreshCw
                                        size={14}
                                        className="comp-spin"
                                      />
                                    ) : (
                                      <span>+50 €</span>
                                    )}
                                  </label>
                                </td>

                                <td className="comp-money">
                                  {euro(Number(compenso.totale_maturato))}
                                </td>

                                <td className="comp-money comp-orange">
                                  {euro(accontoIstruttore)}
                                </td>

                                <td className="comp-money comp-green">
                                  {euro(saldoIstruttore)}
                                </td>

                                <td className="comp-money comp-orange">
                                  {euro(Number(compenso.residuo))}
                                </td>

                                <td>
                                  <span className={`comp-status ${compenso.stato}`}>
                                    {compenso.stato === "pagato"
                                      ? "Pagato"
                                      : compenso.stato === "parzialmente_pagato"
                                        ? "Parzialmente pagato"
                                        : "Da pagare"}
                                  </span>
                                </td>

                                <td>
                                  <div className="comp-row-actions">
                                    {manuale && (
                                      <button
                                        type="button"
                                        className="comp-pay-btn"
                                        onClick={() => salvaCompensoManuale(compenso)}
                                        disabled={
                                          compenso.chiuso ||
                                          salvataggioManuale
                                        }
                                        title="Salva ore e compenso manuale"
                                      >
                                        {salvataggioManuale ? (
                                          <RefreshCw size={14} className="comp-spin" />
                                        ) : (
                                          <Save size={14} />
                                        )}
                                        {salvataggioManuale ? "Salvo..." : "Salva"}
                                      </button>
                                    )}

                                    {!compenso.chiuso &&
                                      Number(compenso.residuo) > 0 && (
                                        <>
                                          <button
                                            className="comp-pay-btn"
                                            onClick={() =>
                                              apriPagamento(compenso, "acconto")
                                            }
                                          >
                                            <Plus size={15} /> Acconto
                                          </button>

                                          <button
                                            className="comp-pay-btn"
                                            onClick={() =>
                                              apriPagamento(compenso, "saldo")
                                            }
                                          >
                                            <Plus size={15} /> Paga
                                          </button>
                                        </>
                                      )}

                                    <button
                                      className="comp-expand-btn"
                                      onClick={() =>
                                        setAperto(
                                          espanso ? null : compenso.id
                                        )
                                      }
                                      aria-label="Mostra dettaglio compensi e pagamenti"
                                    >
                                      {espanso
                                        ? <ChevronUp size={19} />
                                        : <ChevronDown size={19} />}
                                    </button>
                                  </div>
                                </td>
                              </tr>

                              {oreEspanse && !manuale && (
                                <tr>
                                  <td colSpan={10} className="comp-detail-cell">
                                    <div className="comp-detail comp-extra-detail">
                                      <div className="comp-detail-heading">
                                        <h3>Ore lavorate per disciplina</h3>
                                        <span>
                                          {mesi[mese - 1]} {anno}
                                        </span>
                                      </div>

                                      {oreDettaglio.length === 0 ? (
                                        <p className="comp-no-detail">
                                          Non risultano ore lavorate con presenza
                                          registrata per questo istruttore nel mese.
                                        </p>
                                      ) : (
                                        <div className="comp-detail-list">
                                          {oreDettaglio.map((elemento) => (
                                            <div
                                              className="comp-detail-row"
                                              key={elemento.disciplinaId}
                                            >
                                              <div>
                                                <strong>{elemento.nome}</strong>
                                                <small>
                                                  Ore effettivamente lavorate
                                                </small>
                                              </div>

                                              <strong className="comp-hours-value">
                                                {formattaOre(elemento.ore)}
                                              </strong>
                                            </div>
                                          ))}

                                          <div className="comp-detail-row comp-detail-total">
                                            <strong>Totale ore del mese</strong>
                                            <strong>
                                              {formattaOre(totaleOre)}
                                            </strong>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}

                              {tariffeEspanse && !manuale && (
                                <tr>
                                  <td colSpan={10} className="comp-detail-cell">
                                    <div className="comp-detail comp-extra-detail">
                                      <div className="comp-detail-heading">
                                        <h3>Tariffe configurate per disciplina</h3>
                                        <span>
                                          Regole valide nel periodo selezionato
                                        </span>
                                      </div>

                                      {tariffeDettaglio.length === 0 ? (
                                        <p className="comp-no-detail">
                                          Nessuna regola tariffaria trovata per
                                          questo istruttore nel mese selezionato.
                                        </p>
                                      ) : (
                                        <div className="comp-detail-list">
                                          {tariffeDettaglio.map((regola) => {
                                            const fasceRegola = fasce
                                              .filter(
                                                (f) =>
                                                  f.regola_compenso_id === regola.id
                                              )
                                              .sort(
                                                (a, b) =>
                                                  a.min_presenti - b.min_presenti
                                              );

                                            return (
                                              <div
                                                className="comp-tariffa-item"
                                                key={regola.id}
                                              >
                                                <div className="comp-tariffa-header">
                                                  <div>
                                                    <strong>
                                                      {nomeDisciplinaRegola(regola)}
                                                    </strong>
                                                    <small>
                                                      {descrizioneTipoRegola(regola)}
                                                    </small>
                                                  </div>

                                                  <span className="comp-tariffa-periodo">
                                                    Dal {dataItaliana(regola.data_inizio)}
                                                    {regola.data_fine
                                                      ? ` al ${dataItaliana(regola.data_fine)}`
                                                      : " · Senza scadenza"}
                                                  </span>
                                                </div>

                                                <div className="comp-tariffa-valore">
                                                  {regola.tipo_compenso === "giornaliero" ? (
                                                    fasceRegola.length > 0 ? (
                                                      fasceRegola.map((fascia) => (
                                                        <div
                                                          className="comp-tariffa-fascia"
                                                          key={fascia.id}
                                                        >
                                                          <span>
                                                            {fascia.max_presenti === null
                                                              ? `Da ${fascia.min_presenti} partecipanti in su`
                                                              : `${fascia.min_presenti}–${fascia.max_presenti} partecipanti`}
                                                          </span>
                                                          <strong>
                                                            {euro(Number(fascia.importo))}
                                                          </strong>
                                                        </div>
                                                      ))
                                                    ) : (
                                                      <span>
                                                        Nessuna fascia configurata
                                                      </span>
                                                    )
                                                  ) : (
                                                    <strong>
                                                      {descrizioneTariffa(regola)}
                                                    </strong>
                                                  )}
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}

                              {espanso && (
                                <tr>
                                  <td colSpan={10} className="comp-detail-cell">
                                    <div className="comp-detail">
                                      <div className="comp-detail-heading">
                                        <h3>Dettaglio compensi</h3>
                                        <span>
                                          {mesi[mese - 1]} {anno}
                                        </span>
                                      </div>

                                      {dettagli.length === 0 ? (
                                        <p className="comp-no-detail">
                                          Nessuna voce di compenso registrata.
                                        </p>
                                      ) : (
                                        <div className="comp-detail-list">
                                          {dettagli.map((voce) => (
                                            <div
                                              className="comp-detail-row"
                                              key={voce.id}
                                            >
                                              <div>
                                                <strong>
                                                  {voce.descrizione ||
                                                    "Voce di compenso"}
                                                </strong>

                                                <small>
                                                  {voce.tipo === "giornaliero"
                                                    ? "Compenso per lezione - tariffa a fasce"
                                                    : voce.tipo === "disciplina"
                                                      ? "Compenso disciplina"
                                                      : voce.tipo === "percentuale_abbonamento"
                                                        ? `${voce.percentuale_applicata || 0}% su abbonamento`
                                                        : voce.tipo === "fisso_mensile"
                                                          ? "Compenso fisso mensile"
                                                          : voce.descrizione === DESCRIZIONE_COMPENSO_MANUALE
                                                            ? "Ore e compenso inseriti manualmente"
                                                            : voce.descrizione === DESCRIZIONE_GARE_SOCIALI
                                                              ? "Bonus Gare sociali"
                                                              : "Rettifica manuale"}
                                                </small>
                                              </div>

                                              <strong>
                                                {euro(Number(voce.importo))}
                                              </strong>
                                            </div>
                                          ))}
                                        </div>
                                      )}

                                      <div className="comp-detail-heading comp-payments-heading">
                                        <h3>Acconti e pagamenti effettuati</h3>
                                        <span>
                                          {pagamentiIstruttore.length} registrazioni
                                        </span>
                                      </div>

                                      {pagamentiIstruttore.length === 0 ? (
                                        <p className="comp-no-detail">
                                          Nessun acconto o pagamento registrato.
                                        </p>
                                      ) : (
                                        <div className="comp-detail-list">
                                          {pagamentiIstruttore.map((pagamento) => (
                                            <div
                                              className="comp-detail-row"
                                              key={pagamento.id}
                                            >
                                              <div>
                                                <strong>
                                                  {pagamento.tipo_pagamento === "acconto"
                                                    ? "Acconto"
                                                    : "Pagamento"}
                                                  {" · "}
                                                  {dataItaliana(
                                                    pagamento.data_pagamento
                                                  )}
                                                </strong>

                                                <small>
                                                  {pagamento.metodo_pagamento ||
                                                    "Metodo non specificato"}
                                                  {pagamento.note
                                                    ? ` · ${pagamento.note}`
                                                    : ""}
                                                </small>

                                                {pagamento.ricevuta_path && (
                                                  <button
                                                    type="button"
                                                    className="comp-info-button comp-ricevuta-button"
                                                    onClick={() =>
                                                      visualizzaRicevuta(pagamento)
                                                    }
                                                    disabled={
                                                      aperturaRicevutaId === pagamento.id
                                                    }
                                                  >
                                                    {aperturaRicevutaId === pagamento.id ? (
                                                      <RefreshCw size={14} className="comp-spin" />
                                                    ) : (
                                                      <FileText size={14} />
                                                    )}
                                                    {aperturaRicevutaId === pagamento.id
                                                      ? "Apertura..."
                                                      : "Visualizza PDF"}
                                                    <ExternalLink size={13} />
                                                  </button>
                                                )}
                                              </div>

                                              <strong
                                                className={
                                                  pagamento.tipo_pagamento === "acconto"
                                                    ? "comp-orange"
                                                    : "comp-green"
                                                }
                                              >
                                                {euro(Number(pagamento.importo))}
                                              </strong>
                                            </div>
                                          ))}
                                        </div>
                                      )}

                                      {!compenso.chiuso &&
                                        Number(compenso.residuo) > 0 && (
                                          <div className="comp-detail-actions">
                                            <button
                                              className="comp-btn comp-btn-secondary"
                                              onClick={() =>
                                                apriPagamento(compenso, "acconto")
                                              }
                                            >
                                              <Plus size={16} /> Registra un acconto
                                            </button>

                                            <button
                                              className="comp-btn comp-btn-primary comp-detail-pay"
                                              onClick={() =>
                                                apriPagamento(compenso, "saldo")
                                              }
                                            >
                                              <Plus size={16} /> Registra un pagamento
                                            </button>
                                          </div>
                                        )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </section>

      <div className="comp-note">
        <AlertCircle size={17} />
        <p>
          Le ore totali degli istruttori con regole di compenso sono calcolate
          sommando le ore effettivamente lavorate nelle presenze dello staff
          registrate come presenti. Per gli istruttori "Da assegnare", ore e
          compenso possono essere inseriti manualmente. Le tariffe mostrano le
          regole configurate e valide nel periodo selezionato. Il bonus Gare
          sociali aggiunge 50 € al compenso maturato quando viene selezionato.
          Il totale versato comprende acconti e pagamenti ordinari. Il residuo
          viene calcolato sottraendo entrambi dal compenso maturato. I mesi
          chiusi conservano i valori registrati.
        </p>
      </div>

      {modalePagamento && compensoSelezionato && (
        <div
          className="comp-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !salvandoPagamento) {
              setModalePagamento(false);
            }
          }}
        >
          <div className="comp-modal">
            <div className="comp-modal-header">
              <div>
                <span>
                  {tipoRegistrazione === "acconto"
                    ? "NUOVO ACCONTO"
                    : "NUOVO PAGAMENTO"}
                </span>
                <h2>
                  {tipoRegistrazione === "acconto"
                    ? "Registra acconto"
                    : "Registra pagamento"}
                </h2>
              </div>

              <button
                onClick={() => setModalePagamento(false)}
                disabled={salvandoPagamento}
              >
                <X size={20} />
              </button>
            </div>

            <div className="comp-modal-summary">
              <span>Residuo da versare</span>
              <strong>
                {euro(Number(compensoSelezionato.residuo))}
              </strong>
            </div>

            <div className="comp-form">
              <label>
                {tipoRegistrazione === "acconto"
                  ? "Data acconto"
                  : "Data pagamento"}
              </label>
              <input
                type="date"
                value={dataPagamento}
                onChange={(e) => setDataPagamento(e.target.value)}
                disabled={salvandoPagamento}
              />

              <label>Importo (€)</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                max={compensoSelezionato.residuo}
                placeholder="Es. 150"
                value={importoPagamento}
                onChange={(e) => setImportoPagamento(e.target.value)}
                disabled={salvandoPagamento}
              />

              <label>Metodo di pagamento</label>
              <select
                value={metodoPagamento}
                onChange={(e) => setMetodoPagamento(e.target.value)}
                disabled={salvandoPagamento}
              >
                <option>Bonifico</option>
                <option>Contanti</option>
                <option>Assegno</option>
                <option>Altro</option>
              </select>

              <label>Note (facoltative)</label>
              <textarea
                rows={3}
                value={notePagamento}
                onChange={(e) => setNotePagamento(e.target.value)}
                placeholder="Eventuali annotazioni..."
                disabled={salvandoPagamento}
              />

              <label>
                Ricevuta bancaria PDF (facoltativa)
              </label>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) =>
                  selezionaRicevuta(e.target.files?.[0] || null)
                }
                disabled={salvandoPagamento}
              />

              <small className="comp-file-hint">
                Formato consentito: PDF. Dimensione massima: 10 MB.
              </small>

              {ricevutaFile && (
                <div className="comp-file-selected">
                  <FileText size={17} />
                  <span>{ricevutaFile.name}</span>
                  <button
                    type="button"
                    onClick={() => setRicevutaFile(null)}
                    disabled={salvandoPagamento}
                    aria-label="Rimuovi ricevuta selezionata"
                  >
                    <X size={16} />
                  </button>
                </div>
              )}

              <div className="comp-modal-actions">
                <button
                  className="comp-btn comp-btn-secondary"
                  onClick={() => setModalePagamento(false)}
                  disabled={salvandoPagamento}
                >
                  Annulla
                </button>

                <button
                  className="comp-btn comp-btn-primary"
                  onClick={salvaPagamento}
                  disabled={salvandoPagamento}
                >
                  {salvandoPagamento
                    ? "Salvataggio..."
                    : tipoRegistrazione === "acconto"
                      ? "Conferma acconto"
                      : "Conferma pagamento"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function UsersIcon() {
  return <Euro size={21} />;
}
