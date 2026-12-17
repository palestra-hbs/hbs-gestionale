
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarDays,
  Clock,
  Users,
  UserRound,
  X,
  Pencil,
  Check,
  Ban,
  RefreshCw,
  LoaderCircle,
  Euro,
  Save,
  LayoutDashboard,
  FileSpreadsheet,
  FileText,
  Trash2,
} from "lucide-react";

import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { createClient } from "@/lib/supabase/client";
import { ricalcolaCompensiMese } from "@/lib/compensi";
import "./calendario.css";

type Categoria =
  | "amministrazione"
  | "bar"
  | "beauty_farm"
  | "fitness"
  | "nuoto"
  | "pulizie"
  | "sala_attrezzi";

type CategoriaCalendario = Categoria | "da_assegnare";

type TipologiaNuoto =
  | "assistenza_bagnanti"
  | "corso_nuoto"
  | "lezioni_private"
  | "uno_a_uno_corso"
  | "pallanuoto"
  | "gara_agonistica_mezza_giornata"
  | "gara_agonistica_giornata_intera";

type TipologiaGara =
  | "gara_agonistica_mezza_giornata"
  | "gara_agonistica_giornata_intera";

type TipologiaOre = "ore_totali" | TipologiaNuoto;

type Lezione = {
  id: string;
  corso_id: string | null;
  istruttore_id: string;
  disciplina_id: string;
  nome_corso: string;
  data: string;
  ora_inizio: string;
  ora_fine: string;
  stato: "programmata" | "completata" | "annullata";
  note: string | null;
};

type Corso = {
  id: string;
  nome: string;
  disciplina_id: string;
  istruttore_id: string;
  giorno_settimana: number;
  ora_inizio: string;
  ora_fine: string;
  data_inizio_validita: string;
  data_fine_validita: string | null;
  attivo: boolean;
  archiviato: boolean;
};

type Disciplina = {
  id: string;
  nome: string;
  categoria: Categoria | null;
  attiva: boolean;
};

type Istruttore = {
  id: string;
  nome: string;
  cognome: string;
  attivo: boolean;
};

type RegolaCompenso = {
  id: string;
  istruttore_id: string;
  disciplina_id: string | null;
  categoria: Categoria | null;
  tipo_compenso: string;
  unita_calcolo: string | null;
  importo: number | null;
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

type OreMensili = {
  id: string;
  istruttore_id: string;
  categoria: string;
  tipologia: string;
  mese: number;
  anno: number;
  ore: number;
  regola_compenso_id: string;
};

type PresenzaCliente = {
  id: string;
  lezione_id: string;
  numero_partecipanti: number;
  note: string | null;
};

type PresenzaStaff = {
  id: string;
  lezione_id: string;
  stato: string;
  ore_lavorate: number;
  tariffa_applicata: number | null;
  tipo_compenso_applicato: string | null;
  compenso_calcolato: number | null;
};

type VoceCompenso = {
  id: string;
  lezione_id: string | null;
  tipo: string;
  importo: number;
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

type TipoRegistrazione = "abbonamento" | "ingresso";

type FormRegistrazione = {
  tipologia: string;
  data_vendita: string;
  nome_cliente: string;
  cognome_cliente: string;
  numero_ricevuta: string;
};

type FormLezione = {
  nome_corso: string;
  disciplina_id: string;
  istruttore_id: string;
  data: string;
  ora_inizio: string;
  ora_fine: string;
  note: string;
};

const mesi = [
  "Gennaio", "Febbraio", "Marzo", "Aprile",
  "Maggio", "Giugno", "Luglio", "Agosto",
  "Settembre", "Ottobre", "Novembre", "Dicembre",
];

const giorniBrevi = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

const categorieCalendario: {
  id: CategoriaCalendario;
  nome: string;
}[] = [
  { id: "amministrazione", nome: "Amministrazione" },
  { id: "bar", nome: "Bar" },
  { id: "beauty_farm", nome: "Beauty farm" },
  { id: "fitness", nome: "Fitness" },
  { id: "nuoto", nome: "Nuoto" },
  { id: "pulizie", nome: "Pulizie" },
  { id: "sala_attrezzi", nome: "Sala attrezzi" },
  { id: "da_assegnare", nome: "Da assegnare" },
];

const tipologieNuoto: {
  id: TipologiaNuoto;
  nome: string;
}[] = [
  { id: "assistenza_bagnanti", nome: "Assistenza bagnanti" },
  { id: "corso_nuoto", nome: "Corso nuoto" },
  { id: "lezioni_private", nome: "Lezioni private" },
  { id: "uno_a_uno_corso", nome: "1:1 nel corso" },
  { id: "pallanuoto", nome: "Pallanuoto" },
  {
    id: "gara_agonistica_mezza_giornata",
    nome: "Gara agonistica - mezza giornata",
  },
  {
    id: "gara_agonistica_giornata_intera",
    nome: "Gara agonistica - giornata intera",
  },
];

const tipologieGara: TipologiaGara[] = [
  "gara_agonistica_mezza_giornata",
  "gara_agonistica_giornata_intera",
];

function isTipologiaGara(tipologia: string): tipologia is TipologiaGara {
  return tipologieGara.includes(tipologia as TipologiaGara);
}

const categorieOreMensili: Categoria[] = [
  "amministrazione",
  "bar",
  "beauty_farm",
  "nuoto",
  "pulizie",
];

const ISTRUTTORI_PERCENTUALE = {
  VALENTINA: "ce02927d-ab07-41a3-a0fc-cf4ab4f2d356",
  VINCENZO: "301a5242-0996-466c-82b6-021888895f55",
};

const DISCIPLINE_PERCENTUALE = {
  DANZA_AEREA: "41f5df3e-82df-4a43-8ced-a3f1c1b2210c",
  WINGTSUN: "3f7cb1bd-6dfb-4841-be87-a8af8c352bf4",
};

const TIPOLOGIE_VALENTINA = [
  { id: "ingresso_singolo", nome: "Ingresso singolo", importo: 10 },
  {
    id: "abbonamento_bisettimanale_danza_aerea",
    nome: "Abbonamento Bisettimanale Danza Aerea",
    importo: 60,
  },
  {
    id: "abbonamento_mono_settimanale_danza_aerea",
    nome: "Abbonamento Mono settimanale Danza Aerea",
    importo: 40,
  },
];

const TIPOLOGIE_VINCENZO = [
  { id: "ingresso_singolo", nome: "Ingresso singolo", importo: 10 },
  {
    id: "abbonamento_mensile_wingtsun",
    nome: "Abbonamento mensile Wingtsun",
    importo: 50,
  },
];

function dataISO(data: Date) {
  const anno = data.getFullYear();
  const mese = String(data.getMonth() + 1).padStart(2, "0");
  const giorno = String(data.getDate()).padStart(2, "0");
  return `${anno}-${mese}-${giorno}`;
}

function oraBreve(ora: string) {
  return ora.slice(0, 5);
}

function formattaData(data: string) {
  const [anno, mese, giorno] = data.split("-");
  return `${giorno}/${mese}/${anno}`;
}

function formattaEuro(importo: number) {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(importo);
}

function formattaNumero(numero: number) {
  return new Intl.NumberFormat("it-IT", {
    maximumFractionDigits: 2,
  }).format(numero);
}

function calcolaOraFineVisualizzata(oraInizio: string) {
  const [ore, minuti] = oraBreve(oraInizio).split(":").map(Number);
  const fine = (ore + 1) % 24;

  return `${String(fine).padStart(2, "0")}:${String(minuti).padStart(2, "0")}`;
}

function giorniDelMese(anno: number, mese: number) {
  const primoGiorno = new Date(anno, mese, 1);
  const numeroGiorni = new Date(anno, mese + 1, 0).getDate();
  const spaziIniziali = (primoGiorno.getDay() + 6) % 7;

  return [
    ...Array(spaziIniziali).fill(null),
    ...Array.from({ length: numeroGiorni }, (_, i) => i + 1),
  ];
}

function giornoSettimana(data: Date) {
  return data.getDay();
}

function lezioneTerminata(lezione: Lezione) {
  return lezione.stato === "completata";
}

function durataOre(lezione: Lezione) {
  const [inizioOre, inizioMinuti] = oraBreve(lezione.ora_inizio)
    .split(":")
    .map(Number);

  const [fineOre, fineMinuti] = oraBreve(lezione.ora_fine)
    .split(":")
    .map(Number);

  const inizio = inizioOre * 60 + inizioMinuti;
  let fine = fineOre * 60 + fineMinuti;

  if (fine <= inizio) {
    fine += 24 * 60;
  }

  return (fine - inizio) / 60;
}

function chiaveOre(regolaId: string, tipologia: string) {
  return `${regolaId}_${tipologia}`;
}

function nomeCategoria(categoria: CategoriaCalendario | ""): string {
  if (!categoria) return "";

  return (
    categorieCalendario.find((c) => c.id === categoria)?.nome ??
    categoria
  );
}

function tariffaNuoto(
  regola: RegolaCompenso,
  tipologia: TipologiaNuoto
) {
  switch (tipologia) {
    case "assistenza_bagnanti":
      return Number(regola.tariffa_assistenza_bagnanti ?? 0);

    case "corso_nuoto":
      return Number(regola.tariffa_corso_nuoto ?? 0);

    case "lezioni_private":
      return Number(regola.tariffa_lezioni_private ?? 0);

    case "uno_a_uno_corso":
      return Number(regola.tariffa_1_1_corso ?? 0);

    case "pallanuoto":
      return Number(regola.tariffa_pallanuoto ?? 0);

    case "gara_agonistica_mezza_giornata":
      return Number(
        regola.tariffa_gara_agonistica_mezza_giornata ?? 0
      );

    case "gara_agonistica_giornata_intera":
      return Number(
        regola.tariffa_gara_agonistica_giornata_intera ?? 0
      );
  }
}

export default function CalendarioPage() {
  const supabase = useMemo(() => createClient(), []);

  const ricalcoloInCorso = useRef(false);
  const timeoutRealtime = useRef<number | null>(null);

  const oggi = new Date();

  const [anno, setAnno] = useState(oggi.getFullYear());
  const [mese, setMese] = useState(oggi.getMonth());

  const [lezioni, setLezioni] = useState<Lezione[]>([]);
  const [corsi, setCorsi] = useState<Corso[]>([]);
  const [discipline, setDiscipline] = useState<Disciplina[]>([]);
  const [istruttori, setIstruttori] = useState<Istruttore[]>([]);
  const [regoleCompenso, setRegoleCompenso] = useState<RegolaCompenso[]>([]);
  const [oreMensili, setOreMensili] = useState<OreMensili[]>([]);

  const [abbonamenti, setAbbonamenti] = useState<Abbonamento[]>([]);
  const [modaleRegistrazione, setModaleRegistrazione] = useState(false);

  const [tipoRegistrazione, setTipoRegistrazione] =
    useState<TipoRegistrazione>("abbonamento");

  const [formRegistrazione, setFormRegistrazione] =
    useState<FormRegistrazione>({
      tipologia: "",
      data_vendita: dataISO(oggi),
      nome_cliente: "",
      cognome_cliente: "",
      numero_ricevuta: "",
    });

  const [compensiPerLezione, setCompensiPerLezione] = useState<
    Record<string, number>
  >({});

  const [compensiDisponibili, setCompensiDisponibili] = useState(false);
  const [erroreCompensi, setErroreCompensi] = useState("");

  const [filtroIstruttore, setFiltroIstruttore] = useState("");
  const [filtroDisciplina, setFiltroDisciplina] = useState("");

  const [caricamento, setCaricamento] = useState(true);
  const [operazione, setOperazione] = useState(false);
  const [errore, setErrore] = useState("");
  const [messaggio, setMessaggio] = useState("");

  const [oreModificate, setOreModificate] = useState<
    Record<string, string>
  >({});
  const [salvataggioOre, setSalvataggioOre] = useState(false);

  const [modaleLezione, setModaleLezione] = useState(false);
  const [lezioneModifica, setLezioneModifica] = useState<Lezione | null>(null);

  const [formLezione, setFormLezione] = useState<FormLezione>({
    nome_corso: "",
    disciplina_id: "",
    istruttore_id: "",
    data: dataISO(oggi),
    ora_inizio: "09:00",
    ora_fine: "10:00",
    note: "",
  });

  const [lezionePresenze, setLezionePresenze] = useState<Lezione | null>(null);
  const [presenzaCliente, setPresenzaCliente] =
    useState<PresenzaCliente | null>(null);
  const [presenzaStaff, setPresenzaStaff] =
    useState<PresenzaStaff | null>(null);

  const [numeroPartecipanti, setNumeroPartecipanti] = useState("0");
  const [notePartecipanti, setNotePartecipanti] = useState("");
  const [statoStaff, setStatoStaff] = useState("presente");
  const [oreLavorate, setOreLavorate] = useState("1");

  const primoGiorno =
    `${anno}-${String(mese + 1).padStart(2, "0")}-01`;

  const ultimoGiorno = dataISO(new Date(anno, mese + 1, 0));

  const caricaDati = useCallback(
    async (silenzioso = false, ricalcola = true) => {
      if (!silenzioso) {
        setCaricamento(true);
      }

      setErrore("");
      setErroreCompensi("");

      if (ricalcola && !ricalcoloInCorso.current) {
        ricalcoloInCorso.current = true;

        try {
          await ricalcolaCompensiMese(supabase, mese + 1, anno);
        } catch (error) {
          setErroreCompensi(
            error instanceof Error
              ? `Errore nel calcolo automatico dei compensi: ${error.message}`
              : "Errore nel calcolo automatico dei compensi."
          );
        } finally {
          ricalcoloInCorso.current = false;
        }
      }

      let queryLezioni = supabase
        .from("lezioni")
        .select(
          "id, corso_id, istruttore_id, disciplina_id, nome_corso, data, ora_inizio, ora_fine, stato, note"
        )
        .gte("data", primoGiorno)
        .lte("data", ultimoGiorno)
        .order("data")
        .order("ora_inizio");

      if (filtroIstruttore) {
        queryLezioni = queryLezioni.eq(
          "istruttore_id",
          filtroIstruttore
        );
      }

      let queryCorsi = supabase
        .from("corsi")
        .select(
          "id, nome, disciplina_id, istruttore_id, giorno_settimana, ora_inizio, ora_fine, data_inizio_validita, data_fine_validita, attivo, archiviato"
        )
        .eq("attivo", true)
        .eq("archiviato", false);

      if (filtroIstruttore) {
        queryCorsi = queryCorsi.eq(
          "istruttore_id",
          filtroIstruttore
        );
      }

      let queryCompensiMensili = supabase
        .from("compensi_mensili")
        .select("id")
        .eq("mese", mese + 1)
        .eq("anno", anno);

      if (filtroIstruttore) {
        queryCompensiMensili = queryCompensiMensili.eq(
          "istruttore_id",
          filtroIstruttore
        );
      }

      let queryOreMensili = supabase
        .from("ore_mensili_categorie")
        .select(
          "id, istruttore_id, categoria, tipologia, mese, anno, ore, regola_compenso_id"
        )
        .eq("mese", mese + 1)
        .eq("anno", anno);

      if (filtroIstruttore) {
        queryOreMensili = queryOreMensili.eq(
          "istruttore_id",
          filtroIstruttore
        );
      }

      let queryAbbonamenti = supabase
        .from("abbonamenti")
        .select(
          "id, istruttore_id, disciplina_id, data_vendita, importo, stato, tipologia, nome_cliente, cognome_cliente, numero_ricevuta, data_scadenza"
        )
        .gte("data_vendita", primoGiorno)
        .lte("data_vendita", ultimoGiorno)
        .order("data_vendita");

      if (filtroIstruttore) {
        queryAbbonamenti = queryAbbonamenti.eq(
          "istruttore_id",
          filtroIstruttore
        );
      }

      const [
        risLezioni,
        risCorsi,
        risDiscipline,
        risIstruttori,
        risRegole,
        risCompensiMensili,
        risOreMensili,
        risAbbonamenti,
      ] = await Promise.all([
        queryLezioni,
        queryCorsi,

        supabase
          .from("discipline")
          .select("id, nome, categoria, attiva")
          .order("nome"),

        supabase
          .from("istruttori")
          .select("id, nome, cognome, attivo")
          .order("cognome"),

        supabase
          .from("regole_compenso")
          .select(
            "id, istruttore_id, disciplina_id, categoria, tipo_compenso, unita_calcolo, importo, tariffa_pallanuoto, tariffa_assistenza_bagnanti, tariffa_corso_nuoto, tariffa_lezioni_private, tariffa_1_1_corso, tariffa_gara_agonistica_mezza_giornata, tariffa_gara_agonistica_giornata_intera, data_inizio, data_fine, attiva"
          )
          .eq("attiva", true)
          .lte("data_inizio", ultimoGiorno)
          .or(`data_fine.is.null,data_fine.gte.${primoGiorno}`),

        queryCompensiMensili,
        queryOreMensili,
        queryAbbonamenti,
      ]);

      const errori = [
        risLezioni.error,
        risCorsi.error,
        risDiscipline.error,
        risIstruttori.error,
        risRegole.error,
        risOreMensili.error,
        risAbbonamenti.error,
      ].filter(Boolean);

      if (errori.length) {
        setErrore(
          `Errore nel caricamento: ${errori
            .map((e) => e?.message)
            .join(" - ")}`
        );

        setCaricamento(false);
        return;
      }

      const corsiValidi = (risCorsi.data ?? []) as Corso[];

      const idsCorsiValidi = new Set(
        corsiValidi.map((corso) => corso.id)
      );

      const lezioniVisibili = (
        (risLezioni.data ?? []) as Lezione[]
      ).filter(
        (lezione) =>
          lezione.corso_id === null ||
          idsCorsiValidi.has(lezione.corso_id)
      );

      setLezioni(lezioniVisibili);
      setCorsi(corsiValidi);
      setDiscipline((risDiscipline.data ?? []) as Disciplina[]);
      setIstruttori((risIstruttori.data ?? []) as Istruttore[]);
      setRegoleCompenso((risRegole.data ?? []) as RegolaCompenso[]);

      // Escludiamo le eventuali vecchie registrazioni Neonatale:
      // non devono più comparire tra le ore mensili del Calendario.
      const oreMensiliFiltrate = (
        (risOreMensili.data ?? []) as OreMensili[]
      ).filter(
        (voce) =>
          !(
            voce.categoria === "nuoto" &&
            voce.tipologia === "neonatale"
          )
      );

      setOreMensili(oreMensiliFiltrate);
      setAbbonamenti((risAbbonamenti.data ?? []) as Abbonamento[]);

      if (risCompensiMensili.error) {
        setErroreCompensi(
          `Non è stato possibile recuperare gli identificativi dei compensi: ${risCompensiMensili.error.message}`
        );

        setCompensiPerLezione({});
        setCompensiDisponibili(false);
        setCaricamento(false);
        return;
      }

      const idsCompensi = (risCompensiMensili.data ?? []).map(
        (compenso) => compenso.id
      );

      if (idsCompensi.length > 0) {
        const { data: voci, error: erroreVoci } = await supabase
          .from("voci_compenso")
          .select("id, lezione_id, tipo, importo")
          .in("compenso_mensile_id", idsCompensi)
          .in("tipo", ["giornaliero", "disciplina"])
          .not("lezione_id", "is", null);

        if (erroreVoci) {
          setErroreCompensi(
            `Errore nel caricamento degli importi delle lezioni: ${erroreVoci.message}`
          );

          setCompensiPerLezione({});
          setCompensiDisponibili(false);
        } else {
          const importi: Record<string, number> = {};

          for (const voce of (voci ?? []) as VoceCompenso[]) {
            if (!voce.lezione_id) continue;

            importi[voce.lezione_id] =
              (importi[voce.lezione_id] ?? 0) +
              Number(voce.importo ?? 0);
          }

          setCompensiPerLezione(importi);
          setCompensiDisponibili(true);
        }
      } else {
        setCompensiPerLezione({});
        setCompensiDisponibili(false);
      }

      setCaricamento(false);
    },
    [
      supabase,
      primoGiorno,
      ultimoGiorno,
      mese,
      anno,
      filtroIstruttore,
    ]
  );

  useEffect(() => {
    void caricaDati(false, true);
  }, [caricaDati]);

  useEffect(() => {
    const intervallo = window.setInterval(() => {
      void caricaDati(true, false);
    }, 30000);

    return () => {
      window.clearInterval(intervallo);
    };
  }, [caricaDati]);

  useEffect(() => {
    const aggiornaDatiRealtime = () => {
      if (timeoutRealtime.current !== null) {
        window.clearTimeout(timeoutRealtime.current);
      }

      timeoutRealtime.current = window.setTimeout(() => {
        timeoutRealtime.current = null;
        void caricaDati(true, false);
      }, 400);
    };

    const canale = supabase
      .channel("calendario-compensi")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "voci_compenso",
        },
        aggiornaDatiRealtime
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "compensi_mensili",
        },
        aggiornaDatiRealtime
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "ore_mensili_categorie",
        },
        aggiornaDatiRealtime
      )
      .subscribe();

    return () => {
      if (timeoutRealtime.current !== null) {
        window.clearTimeout(timeoutRealtime.current);
        timeoutRealtime.current = null;
      }

      void supabase.removeChannel(canale);
    };
  }, [supabase, caricaDati]);

  function cambiaMese(direzione: number) {
    const nuovaData = new Date(anno, mese + direzione, 1);
    setAnno(nuovaData.getFullYear());
    setMese(nuovaData.getMonth());
  }

  function aggiornaForm(campo: keyof FormLezione, valore: string) {
    setFormLezione((precedente) => ({
      ...precedente,
      [campo]: valore,
    }));
  }

  function apriNuovaLezione(data?: string) {
    setLezioneModifica(null);

    setFormLezione({
      nome_corso: "",
      disciplina_id: "",
      istruttore_id: filtroIstruttore,
      data: data ?? dataISO(new Date(anno, mese, 1)),
      ora_inizio: "09:00",
      ora_fine: "10:00",
      note: "",
    });

    setErrore("");
    setModaleLezione(true);
  }

  function apriModificaLezione(lezione: Lezione) {
    setLezioneModifica(lezione);

    setFormLezione({
      nome_corso: lezione.nome_corso,
      disciplina_id: lezione.disciplina_id,
      istruttore_id: lezione.istruttore_id,
      data: lezione.data,
      ora_inizio: oraBreve(lezione.ora_inizio),
      ora_fine: oraBreve(lezione.ora_fine),
      note: lezione.note ?? "",
    });

    setErrore("");
    setModaleLezione(true);
  }

  async function salvaLezione(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrore("");
    setMessaggio("");

    if (!formLezione.nome_corso.trim()) {
      setErrore("Inserisci il nome della lezione.");
      return;
    }

    if (!formLezione.disciplina_id || !formLezione.istruttore_id) {
      setErrore("Seleziona una disciplina e un istruttore.");
      return;
    }

    const istruttoreAutorizzato = istruttoriCalendario.some(
      (istruttore) => istruttore.id === formLezione.istruttore_id
    );

    if (!istruttoreAutorizzato) {
      setErrore(
        "L'istruttore selezionato non ha una regola di compenso attiva e valida nel mese. Non è possibile inserirlo nel calendario."
      );
      return;
    }

    if (formLezione.ora_fine <= formLezione.ora_inizio) {
      setErrore("L'orario di fine deve essere successivo all'inizio.");
      return;
    }

    setOperazione(true);

    const dati = {
      corso_id: lezioneModifica?.corso_id ?? null,
      nome_corso: formLezione.nome_corso.trim(),
      disciplina_id: formLezione.disciplina_id,
      istruttore_id: formLezione.istruttore_id,
      data: formLezione.data,
      ora_inizio: formLezione.ora_inizio,
      ora_fine: formLezione.ora_fine,
      note: formLezione.note.trim() || null,
    };

    const risultato = lezioneModifica
      ? await supabase
          .from("lezioni")
          .update(dati)
          .eq("id", lezioneModifica.id)
      : await supabase.from("lezioni").insert(dati);

    if (risultato.error) {
      setErrore(`Errore nel salvataggio: ${risultato.error.message}`);
      setOperazione(false);
      return;
    }

    setModaleLezione(false);
    setLezioneModifica(null);

    setMessaggio(
      lezioneModifica
        ? "Lezione modificata correttamente."
        : "Lezione inserita correttamente."
    );

    await caricaDati(true, true);
    setOperazione(false);
  }

  async function generaLezioniMese() {
    setErrore("");
    setMessaggio("");

    const conferma = window.confirm(
      `Vuoi generare le lezioni dai corsi settimanali per ${mesi[mese]} ${anno}? Le lezioni già presenti non verranno duplicate.`
    );

    if (!conferma) return;

    setOperazione(true);

    try {
      const istruttoriAutorizzati = new Set(
        istruttoriCalendario.map((istruttore) => istruttore.id)
      );

      const corsiAutorizzati = corsi.filter((corso) =>
        istruttoriAutorizzati.has(corso.istruttore_id)
      );

      const esistenti = new Set(
        lezioni
          .filter((l) => l.corso_id)
          .map((l) => `${l.corso_id}_${l.data}`)
      );

      const nuoveLezioni: {
        corso_id: string;
        istruttore_id: string;
        disciplina_id: string;
        nome_corso: string;
        data: string;
        ora_inizio: string;
        ora_fine: string;
        stato: string;
      }[] = [];

      const numeroGiorni = new Date(
        anno,
        mese + 1,
        0
      ).getDate();

      for (const corso of corsiAutorizzati) {
        const giornoProgrammato = Number(corso.giorno_settimana);

        for (let giorno = 1; giorno <= numeroGiorni; giorno++) {
          const data = new Date(anno, mese, giorno);
          const giornoEffettivo = data.getDay();

          if (giornoEffettivo !== giornoProgrammato) continue;

          const dataCorrente = [
            anno,
            String(mese + 1).padStart(2, "0"),
            String(giorno).padStart(2, "0"),
          ].join("-");

          if (dataCorrente < corso.data_inizio_validita) continue;

          if (
            corso.data_fine_validita &&
            dataCorrente > corso.data_fine_validita
          ) {
            continue;
          }

          const chiave = `${corso.id}_${dataCorrente}`;

          if (esistenti.has(chiave)) continue;

          nuoveLezioni.push({
            corso_id: corso.id,
            istruttore_id: corso.istruttore_id,
            disciplina_id: corso.disciplina_id,
            nome_corso: corso.nome,
            data: dataCorrente,
            ora_inizio: corso.ora_inizio,
            ora_fine: corso.ora_fine,
            stato: "programmata",
          });

          esistenti.add(chiave);
        }
      }

      if (nuoveLezioni.length === 0) {
        setMessaggio(
          corsiAutorizzati.length === 0
            ? "Non ci sono corsi associati a istruttori con regole di compenso attive e valide nel mese."
            : "Non ci sono nuove lezioni da generare per questo mese."
        );
        return;
      }

      const { error } = await supabase
        .from("lezioni")
        .insert(nuoveLezioni);

      if (error) {
        setErrore(
          `Errore nella generazione delle lezioni: ${error.message}`
        );
        return;
      }

      setMessaggio(
        `Generate correttamente ${nuoveLezioni.length} lezioni.`
      );

      await caricaDati(true, true);
    } catch (error) {
      setErrore(
        error instanceof Error
          ? `Errore nella generazione delle lezioni: ${error.message}`
          : "Si è verificato un errore nella generazione delle lezioni."
      );
    } finally {
      setOperazione(false);
    }
  }

  async function cambiaStatoLezione(
    lezione: Lezione,
    nuovoStato: "programmata" | "completata" | "annullata"
  ) {
    const descrizioni = {
      programmata: "ripristinare",
      completata: "completare",
      annullata: "annullare",
    };

    if (
      !window.confirm(
        `Vuoi ${descrizioni[nuovoStato]} la lezione "${lezione.nome_corso}"?`
      )
    ) {
      return;
    }

    setErrore("");
    setMessaggio("");
    setOperazione(true);

    const { error } = await supabase
      .from("lezioni")
      .update({ stato: nuovoStato })
      .eq("id", lezione.id);

    if (error) {
      setErrore(`Errore: ${error.message}`);
      setOperazione(false);
      return;
    }

    setLezioni((precedenti) =>
      precedenti.map((elemento) =>
        elemento.id === lezione.id
          ? { ...elemento, stato: nuovoStato }
          : elemento
      )
    );

    const messaggi = {
      programmata: "Lezione ripristinata correttamente.",
      completata: "Lezione contrassegnata come completata.",
      annullata: "Lezione annullata.",
    };

    setMessaggio(messaggi[nuovoStato]);

    try {
      if (!ricalcoloInCorso.current) {
        ricalcoloInCorso.current = true;

        try {
          await ricalcolaCompensiMese(supabase, mese + 1, anno);
        } finally {
          ricalcoloInCorso.current = false;
        }
      }

      await caricaDati(true, false);
    } catch (error) {
      setErroreCompensi(
        error instanceof Error
          ? `Lezione aggiornata, ma errore nel ricalcolo dei compensi: ${error.message}`
          : "Lezione aggiornata, ma errore nel ricalcolo dei compensi."
      );
    } finally {
      setOperazione(false);
    }
  }

  async function eliminaLezione(lezione: Lezione) {
    setErrore("");
    setMessaggio("");

    const [annoLezione, meseLezione] = lezione.data
      .split("-")
      .map(Number);

    const conferma = window.confirm(
      `Vuoi eliminare definitivamente questa lezione?\n\n` +
        `${lezione.nome_corso}\n` +
        `Data: ${formattaData(lezione.data)}\n` +
        `Orario: ${oraBreve(lezione.ora_inizio)} - ${oraBreve(
          lezione.ora_fine
        )}\n\n` +
        `Verranno eliminate anche le presenze e le voci di compenso collegate.`
    );

    if (!conferma) return;

    try {
      setOperazione(true);

      const { data: compensoMensile, error: erroreVerifica } =
        await supabase
          .from("compensi_mensili")
          .select("id, chiuso")
          .eq("istruttore_id", lezione.istruttore_id)
          .eq("mese", meseLezione)
          .eq("anno", annoLezione)
          .maybeSingle();

      if (erroreVerifica) {
        throw new Error(
          `Impossibile verificare lo stato del compenso: ${erroreVerifica.message}`
        );
      }

      if (compensoMensile?.chiuso) {
        throw new Error(
          "Non è possibile eliminare questa lezione perché il compenso del mese è già stato chiuso."
        );
      }

      const { error: erroreVociCompenso } = await supabase
        .from("voci_compenso")
        .delete()
        .eq("lezione_id", lezione.id);

      if (erroreVociCompenso) {
        throw new Error(
          `Errore durante l'eliminazione delle voci di compenso: ${erroreVociCompenso.message}`
        );
      }

      const { error: errorePresenzeClienti } = await supabase
        .from("presenze_clienti")
        .delete()
        .eq("lezione_id", lezione.id);

      if (errorePresenzeClienti) {
        throw new Error(
          `Errore durante l'eliminazione delle presenze dei partecipanti: ${errorePresenzeClienti.message}`
        );
      }

      const { error: errorePresenzeStaff } = await supabase
        .from("presenze_staff")
        .delete()
        .eq("lezione_id", lezione.id);

      if (errorePresenzeStaff) {
        throw new Error(
          `Errore durante l'eliminazione delle presenze dell'istruttore: ${errorePresenzeStaff.message}`
        );
      }

      const { error: erroreEliminazione } = await supabase
        .from("lezioni")
        .delete()
        .eq("id", lezione.id);

      if (erroreEliminazione) {
        throw new Error(
          `Errore durante l'eliminazione della lezione: ${erroreEliminazione.message}`
        );
      }

      await ricalcolaCompensiMese(
        supabase,
        meseLezione,
        annoLezione
      );

      await caricaDati(true, false);

      setMessaggio(
        "Lezione eliminata correttamente. I compensi sono stati aggiornati."
      );
    } catch (error) {
      setErrore(
        error instanceof Error
          ? error.message
          : "Errore durante l'eliminazione della lezione."
      );
    } finally {
      setOperazione(false);
    }
  }

  async function apriPresenze(lezione: Lezione) {
    setErrore("");
    setMessaggio("");

    setLezionePresenze(lezione);
    setPresenzaCliente(null);
    setPresenzaStaff(null);
    setNumeroPartecipanti("0");
    setNotePartecipanti("");
    setStatoStaff("presente");

    // Sala attrezzi: la durata viene ricavata direttamente
    // dall'orario effettivo di inizio e fine della lezione.
    // Per tutte le altre categorie resta il valore predefinito.
    const salaAttrezzi =
      categoriaDellaDisciplina(lezione.disciplina_id) ===
      "sala_attrezzi";

    const oreAutomatiche = durataOre(lezione);

    setOreLavorate(
      salaAttrezzi ? String(oreAutomatiche) : "1"
    );

    const [risClienti, risStaff] = await Promise.all([
      supabase
        .from("presenze_clienti")
        .select("id, lezione_id, numero_partecipanti, note")
        .eq("lezione_id", lezione.id)
        .limit(1),

      supabase
        .from("presenze_staff")
        .select(
          "id, lezione_id, stato, ore_lavorate, tariffa_applicata, tipo_compenso_applicato, compenso_calcolato"
        )
        .eq("lezione_id", lezione.id)
        .limit(1),
    ]);

    if (risClienti.error || risStaff.error) {
      setErrore(
        `Errore nel caricamento delle presenze: ${
          risClienti.error?.message ?? ""
        } ${risStaff.error?.message ?? ""}`
      );

      setLezionePresenze(null);
      return;
    }

    const cliente = (risClienti.data?.[0] ?? null) as PresenzaCliente | null;
    const staff = (risStaff.data?.[0] ?? null) as PresenzaStaff | null;

    setPresenzaCliente(cliente);
    setPresenzaStaff(staff);

    if (cliente) {
      setNumeroPartecipanti(String(cliente.numero_partecipanti));
      setNotePartecipanti(cliente.note ?? "");
    }

    if (staff) {
      setStatoStaff(staff.stato);

      // Per Sala attrezzi non recuperiamo le eventuali vecchie
      // ore manuali: prevale sempre la durata effettiva della lezione.
      // Per Fitness e le altre categorie resta il comportamento attuale.
      setOreLavorate(
        salaAttrezzi
          ? String(oreAutomatiche)
          : String(staff.ore_lavorate)
      );
    }
  }

  async function salvaPresenze() {
    if (!lezionePresenze) return;

    const numero = Number(numeroPartecipanti);
    const ore = Number(oreLavorate);

    if (!Number.isInteger(numero) || numero < 0) {
      setErrore("Inserisci un numero di partecipanti valido.");
      return;
    }

    const salaAttrezzi =
      categoriaDellaDisciplina(lezionePresenze.disciplina_id) ===
      "sala_attrezzi";

    // Per Sala attrezzi le ore sono sempre automatiche.
    // Per Fitness e le altre categorie viene mantenuto il valore manuale.
    const oreEffettive = salaAttrezzi
      ? durataOre(lezionePresenze)
      : ore;

    if (
      !salaAttrezzi &&
      (!Number.isFinite(ore) || ore < 0)
    ) {
      setErrore("Inserisci un numero di ore valido.");
      return;
    }

    setOperazione(true);
    setErrore("");
    setErroreCompensi("");

    const datiClienti = {
      lezione_id: lezionePresenze.id,
      numero_partecipanti: numero,
      note: notePartecipanti.trim() || null,
    };

    const datiStaff = {
      lezione_id: lezionePresenze.id,
      stato: statoStaff,
      ore_lavorate:
        statoStaff === "presente" ? oreEffettive : 0,
    };

    const [risultatoClienti, risultatoStaff] = await Promise.all([
      presenzaCliente
        ? supabase
            .from("presenze_clienti")
            .update(datiClienti)
            .eq("id", presenzaCliente.id)
        : supabase
            .from("presenze_clienti")
            .insert(datiClienti),

      presenzaStaff
        ? supabase
            .from("presenze_staff")
            .update(datiStaff)
            .eq("id", presenzaStaff.id)
        : supabase
            .from("presenze_staff")
            .insert(datiStaff),
    ]);

    if (risultatoClienti.error || risultatoStaff.error) {
      if (risultatoClienti.error && risultatoStaff.error) {
        setErrore(
          `Errore nel salvataggio delle presenze: ${risultatoClienti.error.message} - ${risultatoStaff.error.message}`
        );
      } else if (risultatoClienti.error) {
        setErrore(
          `Errore nel salvataggio dei partecipanti: ${risultatoClienti.error.message}`
        );
      } else {
        setErrore(
          `Presenze partecipanti salvate, ma errore nelle presenze istruttore: ${risultatoStaff.error?.message}`
        );
      }

      setOperazione(false);
      return;
    }

    setMessaggio("Presenze registrate correttamente.");
    setLezionePresenze(null);

    try {
      if (!ricalcoloInCorso.current) {
        ricalcoloInCorso.current = true;

        try {
          await ricalcolaCompensiMese(supabase, mese + 1, anno);
        } finally {
          ricalcoloInCorso.current = false;
        }
      }

      await caricaDati(true, false);
    } catch (error) {
      setErroreCompensi(
        error instanceof Error
          ? `Presenze salvate, ma errore nell'aggiornamento dei compensi: ${error.message}`
          : "Presenze salvate, ma errore nell'aggiornamento dei compensi."
      );
    } finally {
      setOperazione(false);
    }
  }

  function istruttoreSpeciale(id: string) {
    return (
      id === ISTRUTTORI_PERCENTUALE.VALENTINA ||
      id === ISTRUTTORI_PERCENTUALE.VINCENZO
    );
  }

  function tipologieIstruttoreSelezionato() {
    if (filtroIstruttore === ISTRUTTORI_PERCENTUALE.VALENTINA) {
      return TIPOLOGIE_VALENTINA;
    }

    if (filtroIstruttore === ISTRUTTORI_PERCENTUALE.VINCENZO) {
      return TIPOLOGIE_VINCENZO;
    }

    return [];
  }

  const istruttorePercentualeSelezionato =
    istruttoreSpeciale(filtroIstruttore);

  const tipologieRegistrazione = tipologieIstruttoreSelezionato();

  const tipologiaSelezionata = tipologieRegistrazione.find(
    (tipologia) => tipologia.id === formRegistrazione.tipologia
  );

  function calcolaScadenzaAbbonamento(dataVendita: string) {
    const [annoVendita, meseVendita, giornoVendita] =
      dataVendita.split("-").map(Number);

    const meseDestinazione = meseVendita;
    const ultimoGiornoDestinazione = new Date(
      annoVendita,
      meseDestinazione + 1,
      0
    ).getDate();

    const giornoDestinazione = Math.min(
      giornoVendita,
      ultimoGiornoDestinazione
    );

    return dataISO(
      new Date(
        annoVendita,
        meseDestinazione,
        giornoDestinazione
      )
    );
  }

  function apriNuovaRegistrazione(tipo: TipoRegistrazione) {
    if (!istruttoreSpeciale(filtroIstruttore)) return;

    const tipologie = tipologieIstruttoreSelezionato();

    const tipologiaPredefinita =
      tipo === "ingresso"
        ? "ingresso_singolo"
        : tipologie.find((item) => item.id !== "ingresso_singolo")?.id ?? "";

    setTipoRegistrazione(tipo);
    setFormRegistrazione({
      tipologia: tipologiaPredefinita,
      data_vendita: dataISO(new Date(anno, mese, new Date().getDate())),
      nome_cliente: "",
      cognome_cliente: "",
      numero_ricevuta: "",
    });

    setErrore("");
    setMessaggio("");
    setModaleRegistrazione(true);
  }

  async function salvaRegistrazione(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setErrore("");
    setMessaggio("");

    if (!istruttoreSpeciale(filtroIstruttore)) {
      setErrore("Seleziona un istruttore abilitato a questa registrazione.");
      return;
    }

    const tipologia = tipologieIstruttoreSelezionato().find(
      (item) => item.id === formRegistrazione.tipologia
    );

    if (!tipologia) {
      setErrore("Seleziona una tipologia valida.");
      return;
    }

    const ingressoSingolo = tipologia.id === "ingresso_singolo";

    if (
      tipoRegistrazione === "ingresso" &&
      !ingressoSingolo
    ) {
      setErrore("Per un ingresso singolo devi selezionare la relativa tipologia.");
      return;
    }

    if (
      tipoRegistrazione === "abbonamento" &&
      ingressoSingolo
    ) {
      setErrore("Per un abbonamento seleziona una tipologia di abbonamento.");
      return;
    }

    if (!formRegistrazione.data_vendita) {
      setErrore("Inserisci la data di sottoscrizione.");
      return;
    }

    if (!formRegistrazione.nome_cliente.trim()) {
      setErrore("Inserisci il nome del cliente.");
      return;
    }

    if (!formRegistrazione.cognome_cliente.trim()) {
      setErrore("Inserisci il cognome del cliente.");
      return;
    }

    if (!formRegistrazione.numero_ricevuta.trim()) {
      setErrore("Inserisci il numero della ricevuta.");
      return;
    }

    const disciplinaId =
      filtroIstruttore === ISTRUTTORI_PERCENTUALE.VALENTINA
        ? DISCIPLINE_PERCENTUALE.DANZA_AEREA
        : DISCIPLINE_PERCENTUALE.WINGTSUN;

    const dataScadenza = ingressoSingolo
      ? null
      : calcolaScadenzaAbbonamento(formRegistrazione.data_vendita);

    setOperazione(true);

    const { error } = await supabase
      .from("abbonamenti")
      .insert({
        corso_id: null,
        istruttore_id: filtroIstruttore,
        disciplina_id: disciplinaId,
        data_vendita: formRegistrazione.data_vendita,
        importo: tipologia.importo,
        stato: "valido",
        tipologia: tipologia.nome,
        nome_cliente: formRegistrazione.nome_cliente.trim(),
        cognome_cliente: formRegistrazione.cognome_cliente.trim(),
        numero_ricevuta: formRegistrazione.numero_ricevuta.trim(),
        data_scadenza: dataScadenza,
      });

    if (error) {
      setErrore(
        `Errore nel salvataggio della registrazione: ${error.message}`
      );
      setOperazione(false);
      return;
    }

    setModaleRegistrazione(false);

    setMessaggio(
      ingressoSingolo
        ? "Ingresso singolo registrato correttamente."
        : "Abbonamento registrato correttamente."
    );

    try {
      await ricalcolaCompensiMese(
        supabase,
        Number(formRegistrazione.data_vendita.slice(5, 7)),
        Number(formRegistrazione.data_vendita.slice(0, 4))
      );
    } catch (error) {
      setErroreCompensi(
        error instanceof Error
          ? `Registrazione salvata, ma errore nel ricalcolo dei compensi: ${error.message}`
          : "Registrazione salvata, ma errore nel ricalcolo dei compensi."
      );
    }

    await caricaDati(true, false);
    setOperazione(false);
  }

  async function eliminaRegistrazione(registrazione: Abbonamento) {
    setErrore("");
    setMessaggio("");

    const meseRegistrazione = Number(
      registrazione.data_vendita.slice(5, 7)
    );
    const annoRegistrazione = Number(
      registrazione.data_vendita.slice(0, 4)
    );

    try {
      setOperazione(true);

      const { data: compensoMensile, error: erroreVerifica } =
        await supabase
          .from("compensi_mensili")
          .select("id, chiuso")
          .eq("istruttore_id", registrazione.istruttore_id)
          .eq("mese", meseRegistrazione)
          .eq("anno", annoRegistrazione)
          .maybeSingle();

      if (erroreVerifica) {
        throw new Error(
          `Impossibile verificare lo stato del compenso: ${erroreVerifica.message}`
        );
      }

      if (compensoMensile?.chiuso) {
        setErrore(
          "Non è possibile eliminare questa registrazione perché il compenso del mese è già stato chiuso."
        );
        return;
      }

      const nomeCliente =
        `${registrazione.nome_cliente ?? ""} ${registrazione.cognome_cliente ?? ""}`.trim();

      const conferma = window.confirm(
        `Vuoi eliminare definitivamente questa registrazione?\n\n` +
        `${registrazione.tipologia ?? "Registrazione"}\n` +
        `Cliente: ${nomeCliente || "—"}\n` +
        `Importo: ${formattaEuro(Number(registrazione.importo ?? 0))}\n\n` +
        `Il compenso percentuale del mese verrà ricalcolato.`
      );

      if (!conferma) return;

      const { error: erroreVoceCompenso } = await supabase
        .from("voci_compenso")
        .delete()
        .eq("abbonamento_id", registrazione.id);

      if (erroreVoceCompenso) {
        throw new Error(
          `Errore durante l'eliminazione della voce di compenso: ${erroreVoceCompenso.message}`
        );
      }

      const { error: erroreEliminazione } = await supabase
        .from("abbonamenti")
        .delete()
        .eq("id", registrazione.id);

      if (erroreEliminazione) {
        throw new Error(
          `Errore durante l'eliminazione: ${erroreEliminazione.message}`
        );
      }

      await ricalcolaCompensiMese(
        supabase,
        meseRegistrazione,
        annoRegistrazione,
        registrazione.istruttore_id
      );

      await caricaDati(true, false);

      setMessaggio(
        "Registrazione eliminata correttamente. I compensi sono stati aggiornati."
      );
    } catch (error) {
      setErrore(
        error instanceof Error
          ? error.message
          : "Errore durante l'eliminazione della registrazione."
      );
    } finally {
      setOperazione(false);
    }
  }

  // ---------------------------------------------------------
  // RISOLUZIONE CATEGORIE
  // ---------------------------------------------------------

  // La categoria della disciplina collegata è il riferimento
  // principale per classificare i corsi e le relative lezioni.
  // La categoria della regola viene usata come ripiego quando
  // la disciplina non è disponibile o non ha una categoria.
  function categoriaDellaRegola(
    regola: RegolaCompenso
  ): Categoria | null {
    if (regola.disciplina_id) {
      const categoriaDisciplina = discipline.find(
        (disciplina) => disciplina.id === regola.disciplina_id
      )?.categoria;

      if (categoriaDisciplina) {
        return categoriaDisciplina;
      }
    }

    return regola.categoria ?? null;
  }

  function categoriaDellaDisciplina(
    disciplinaId: string
  ): Categoria | null {
    return (
      discipline.find((disciplina) => disciplina.id === disciplinaId)
        ?.categoria ?? null
    );
  }

  // ---------------------------------------------------------
  // MAPPE DI SUPPORTO
  // ---------------------------------------------------------

  const disciplinePerId = useMemo(
    () => new Map(discipline.map((disciplina) => [disciplina.id, disciplina])),
    [discipline]
  );

  const istruttoriPerId = useMemo(
    () => new Map(istruttori.map((istruttore) => [istruttore.id, istruttore])),
    [istruttori]
  );

  const unitaTipologiaNuoto = (tipologia: string) =>
    isTipologiaGara(tipologia) ? "gare" : "ore";

  const regoleIstruttore = useMemo(() => {
    if (!filtroIstruttore) return [];

    return regoleCompenso.filter(
      (regola) =>
        regola.istruttore_id === filtroIstruttore &&
        regola.attiva &&
        regola.data_inizio <= ultimoGiorno &&
        (!regola.data_fine || regola.data_fine >= primoGiorno)
    );
  }, [
    filtroIstruttore,
    regoleCompenso,
    primoGiorno,
    ultimoGiorno,
  ]);

  const istruttoriCalendario = useMemo(() => {
    const idsAbilitati = new Set(
      regoleCompenso
        .filter(
          (regola) =>
            regola.attiva &&
            regola.data_inizio <= ultimoGiorno &&
            (!regola.data_fine || regola.data_fine >= primoGiorno)
        )
        .map((regola) => regola.istruttore_id)
    );

    return istruttori
      .filter(
        (istruttore) =>
          istruttore.attivo && idsAbilitati.has(istruttore.id)
      )
      .sort((a, b) => {
        const cognome = a.cognome.localeCompare(b.cognome, "it", {
          sensitivity: "base",
        });

        return cognome !== 0
          ? cognome
          : a.nome.localeCompare(b.nome, "it", {
              sensitivity: "base",
            });
      });
  }, [istruttori, regoleCompenso, primoGiorno, ultimoGiorno]);
  // ---------------------------------------------------------
  // DISCIPLINE DELL'ISTRUTTORE
  // ---------------------------------------------------------

  const disciplineIstruttore = useMemo(() => {
    if (!filtroIstruttore) return [];

    const idsDiscipline = new Set<string>();

    for (const regola of regoleIstruttore) {
      if (regola.disciplina_id) {
        idsDiscipline.add(regola.disciplina_id);
      }
    }

    for (const corso of corsi) {
      if (
        corso.istruttore_id === filtroIstruttore &&
        corso.disciplina_id
      ) {
        idsDiscipline.add(corso.disciplina_id);
      }
    }

    return discipline
      .filter((disciplina) => idsDiscipline.has(disciplina.id))
      .sort((a, b) =>
        a.nome.localeCompare(b.nome, "it", {
          sensitivity: "base",
        })
      );
  }, [discipline, regoleIstruttore, corsi, filtroIstruttore]);

  // ---------------------------------------------------------
  // CATEGORIE VISIBILI NEL CALENDARIO
  // ---------------------------------------------------------

  const categorieVisibili = useMemo(() => {
    if (!filtroIstruttore) return [];

    const categorie = new Set<CategoriaCalendario>();

    for (const regola of regoleIstruttore) {
      const categoria = categoriaDellaRegola(regola);

      if (categoria) {
        categorie.add(categoria);
      }
    }

    for (const corso of corsi) {
      if (corso.istruttore_id !== filtroIstruttore) continue;

      const categoria = categoriaDellaDisciplina(
        corso.disciplina_id
      );

      if (categoria) {
        categorie.add(categoria);
      }
    }

    for (const lezione of lezioni) {
      if (lezione.istruttore_id !== filtroIstruttore) continue;

      const categoria = categoriaDellaDisciplina(
        lezione.disciplina_id
      );

      if (categoria) {
        categorie.add(categoria);
      }
    }

    return categorieCalendario.filter((item) =>
      categorie.has(item.id)
    );
  }, [
    filtroIstruttore,
    regoleIstruttore,
    corsi,
    lezioni,
    discipline,
  ]);

  const calendarioGenericoVisibile =
    Boolean(filtroIstruttore) &&
    regoleIstruttore.length > 0 &&
    categorieVisibili.length === 0;

  const lezioniFiltrate = useMemo(() => {
    if (!filtroIstruttore) return [];

    return lezioni.filter((lezione) => {
      const corrispondeIstruttore =
        lezione.istruttore_id === filtroIstruttore;

      const corrispondeDisciplina =
        !filtroDisciplina ||
        lezione.disciplina_id === filtroDisciplina;

      return corrispondeIstruttore && corrispondeDisciplina;
    });
  }, [lezioni, filtroIstruttore, filtroDisciplina]);

  const abbonamentiFiltrati = useMemo(() => {
    if (!istruttorePercentualeSelezionato) return [];

    return abbonamenti
      .filter(
        (item) =>
          item.istruttore_id === filtroIstruttore &&
          item.data_vendita >= primoGiorno &&
          item.data_vendita <= ultimoGiorno
      )
      .sort((a, b) =>
        a.data_vendita.localeCompare(b.data_vendita)
      );
  }, [
    abbonamenti,
    filtroIstruttore,
    istruttorePercentualeSelezionato,
    primoGiorno,
    ultimoGiorno,
  ]);

  // ---------------------------------------------------------
  // RAGGRUPPAMENTO LEZIONI PER CATEGORIA E GIORNO
  // ---------------------------------------------------------

  const lezioniPerCategoria = useMemo(() => {
    const gruppi: Record<string, Lezione[]> = {};

    for (const categoria of categorieCalendario) {
      gruppi[categoria.id] = [];
    }

    for (const lezione of lezioniFiltrate) {
      const categoria =
        categoriaDellaDisciplina(lezione.disciplina_id) ??
        "da_assegnare";

      if (!gruppi[categoria]) {
        gruppi.da_assegnare.push(lezione);
      } else {
        gruppi[categoria].push(lezione);
      }
    }

    return gruppi;
  }, [lezioniFiltrate, discipline]);

  const lezioniPerCategoriaEGiorno = useMemo(() => {
    const gruppi: Record<string, Record<string, Lezione[]>> = {};

    for (const categoria of categorieCalendario) {
      gruppi[categoria.id] = {};
    }

    gruppi.da_assegnare ??= {};

    for (const lezione of lezioniFiltrate) {
      const categoria =
        categoriaDellaDisciplina(lezione.disciplina_id) ??
        "da_assegnare";

      const categoriaFinale = gruppi[categoria]
        ? categoria
        : "da_assegnare";

      if (!gruppi[categoriaFinale][lezione.data]) {
        gruppi[categoriaFinale][lezione.data] = [];
      }

      gruppi[categoriaFinale][lezione.data].push(lezione);
    }

    return gruppi;
  }, [lezioniFiltrate, discipline]);

  const abbonamentiPerGiorno = useMemo(() => {
    const gruppi: Record<string, typeof abbonamentiFiltrati> = {};

    for (const abbonamento of abbonamentiFiltrati) {
      if (!gruppi[abbonamento.data_vendita]) {
        gruppi[abbonamento.data_vendita] = [];
      }

      gruppi[abbonamento.data_vendita].push(abbonamento);
    }

    return gruppi;
  }, [abbonamentiFiltrati]);

  // ---------------------------------------------------------
  // COMPENSI DELLE SINGOLE LEZIONI
  // ---------------------------------------------------------

  const lezioniConCompenso = useMemo(
    () =>
      lezioniFiltrate.filter(
        (lezione) =>
          lezioneTerminata(lezione) &&
          Object.prototype.hasOwnProperty.call(
            compensiPerLezione,
            lezione.id
          )
      ),
    [lezioniFiltrate, compensiPerLezione]
  );

  // ---------------------------------------------------------
  // ORE E REGOLE MENSILI
  // ---------------------------------------------------------

  const regoleOreMensili = useMemo(() => {
    return regoleIstruttore
      .filter((regola) => {
        const categoria = categoriaDellaRegola(regola);

        return (
          categoria !== null &&
          categorieOreMensili.includes(categoria) &&
          ["disciplina", "fisso_mensile"].includes(regola.tipo_compenso)
        );
      })
      .sort((a, b) => {
        const categoriaA = categoriaDellaRegola(a) ?? "";
        const categoriaB = categoriaDellaRegola(b) ?? "";

        const confrontoCategoria = nomeCategoria(categoriaA).localeCompare(
          nomeCategoria(categoriaB),
          "it",
          { sensitivity: "base" }
        );

        if (confrontoCategoria !== 0) return confrontoCategoria;

        return a.data_inizio.localeCompare(b.data_inizio);
      });
  }, [regoleIstruttore, discipline]);

  const orePerChiave = useMemo(() => {
    const risultato: Record<string, number> = {};

    for (const riga of oreMensili) {
      if (riga.istruttore_id !== filtroIstruttore) continue;

      // Esclude le eventuali vecchie registrazioni Neonatale.
      if (
        riga.categoria === "nuoto" &&
        riga.tipologia === "neonatale"
      ) {
        continue;
      }

      risultato[chiaveOre(riga.regola_compenso_id, riga.tipologia)] =
        Number(riga.ore ?? 0);
    }

    return risultato;
  }, [oreMensili, filtroIstruttore]);

  function valoreOre(
    regolaId: string,
    tipologia: TipologiaOre
  ) {
    const chiave = chiaveOre(regolaId, tipologia);

    if (oreModificate[chiave] !== undefined) {
      return oreModificate[chiave];
    }

    return String(orePerChiave[chiave] ?? 0);
  }

  function aggiornaOre(
    regolaId: string,
    tipologia: TipologiaOre,
    valore: string
  ) {
    setOreModificate((precedente) => ({
      ...precedente,
      [chiaveOre(regolaId, tipologia)]: valore,
    }));
  }

  function oreRegistrate(
    regolaId: string,
    tipologia: TipologiaOre
  ) {
    const valore = valoreOre(regolaId, tipologia);
    const numero = Number(valore);

    return Number.isFinite(numero) && numero >= 0 ? numero : 0;
  }

  function compensoOreRegola(regola: RegolaCompenso) {
    const categoria = categoriaDellaRegola(regola);

    if (!categoria) return 0;

    if (categoria === "nuoto") {
      return tipologieNuoto.reduce((totale, tipologia) => {
        const quantita = oreRegistrate(regola.id, tipologia.id);
        const tariffa = tariffaNuoto(regola, tipologia.id);

        return totale + quantita * tariffa;
      }, 0);
    }

    if (regola.tipo_compenso === "fisso_mensile") {
      return Number(regola.importo ?? 0);
    }

    if (regola.tipo_compenso === "disciplina") {
      return (
        oreRegistrate(regola.id, "ore_totali") *
        Number(regola.importo ?? 0)
      );
    }

    return 0;
  }

  function compensoNuotoTipologia(
    regola: RegolaCompenso,
    tipologia: TipologiaNuoto
  ) {
    const quantita = oreRegistrate(regola.id, tipologia);
    const tariffa = tariffaNuoto(regola, tipologia);

    return quantita * tariffa;
  }

  const totaleOreMensili = useMemo(
    () =>
      regoleOreMensili.reduce(
        (totale, regola) => {
          const categoria = categoriaDellaRegola(regola);

          if (categoria === "nuoto") {
            return (
              totale +
              tipologieNuoto.reduce(
                (somma, tipologia) => {
                  if (isTipologiaGara(tipologia.id)) {
                    return somma;
                  }

                  return (
                    somma +
                    oreRegistrate(regola.id, tipologia.id)
                  );
                },
                0
              )
            );
          }

          return totale + oreRegistrate(regola.id, "ore_totali");
        },
        0
      ),
    [regoleOreMensili, oreModificate, orePerChiave, discipline]
  );

  const totaleGareMensili = useMemo(
    () =>
      regoleOreMensili.reduce(
        (totale, regola) => {
          if (categoriaDellaRegola(regola) !== "nuoto") {
            return totale;
          }

          return (
            totale +
            tipologieGara.reduce(
              (somma, tipologia) =>
                somma + oreRegistrate(regola.id, tipologia),
              0
            )
          );
        },
        0
      ),
    [regoleOreMensili, oreModificate, orePerChiave, discipline]
  );

  const totaleCompensiOreMensili = useMemo(
    () =>
      regoleOreMensili.reduce(
        (totale, regola) =>
          totale + compensoOreRegola(regola),
        0
      ),
    [regoleOreMensili, oreModificate, orePerChiave, discipline]
  );

  // ---------------------------------------------------------
  // SALVATAGGIO ORE MENSILI
  // ---------------------------------------------------------

  async function salvaOreMensili() {
    if (!filtroIstruttore) {
      setErrore("Seleziona prima un istruttore.");
      return;
    }

    const modifiche = Object.entries(oreModificate);

    if (modifiche.length === 0) {
      setMessaggio("Non ci sono modifiche da salvare.");
      return;
    }

    const righeDaSalvare: {
      istruttore_id: string;
      categoria: string;
      tipologia: string;
      mese: number;
      anno: number;
      ore: number;
      regola_compenso_id: string;
    }[] = [];

    for (const [chiave, valore] of modifiche) {
      const regola = regoleOreMensili.find((r) =>
        chiave.startsWith(`${r.id}_`)
      );

      if (!regola) {
        setErrore(
          "Una delle regole tariffarie non è più disponibile. Ricarica la pagina."
        );
        return;
      }

      const prefisso = `${regola.id}_`;
      const tipologia = chiave.slice(prefisso.length);

      const quantita = Number(valore);

      if (!Number.isFinite(quantita) || quantita < 0) {
        setErrore(
          "Inserisci una quantità valida e non negativa."
        );
        return;
      }

      const categoria = categoriaDellaRegola(regola);

      if (!categoria || categoria === "fitness" || categoria === "sala_attrezzi") {
        setErrore(
          "Categoria non valida per la registrazione delle ore."
        );
        return;
      }

      const tipologiaValida =
        categoria === "nuoto"
          ? tipologieNuoto.some((t) => t.id === tipologia)
          : tipologia === "ore_totali";

      if (!tipologiaValida) {
        setErrore("Tipologia di registrazione non valida.");
        return;
      }

      if (isTipologiaGara(tipologia) && !Number.isInteger(quantita)) {
        setErrore(
          "Per le gare agonistiche inserisci un numero intero di gare."
        );
        return;
      }

      righeDaSalvare.push({
        istruttore_id: filtroIstruttore,
        categoria,
        tipologia,
        mese: mese + 1,
        anno,
        ore: quantita,
        regola_compenso_id: regola.id,
      });
    }

    setSalvataggioOre(true);
    setErrore("");
    setErroreCompensi("");
    setMessaggio("");

    try {
      const { error } = await supabase
        .from("ore_mensili_categorie")
        .upsert(righeDaSalvare, {
          onConflict:
            "istruttore_id,categoria,tipologia,mese,anno,regola_compenso_id",
        });

      if (error) {
        throw new Error(
          `Errore nel salvataggio delle registrazioni mensili: ${error.message}`
        );
      }

      setMessaggio("Registrazioni mensili salvate correttamente.");
      setOreModificate({});

      try {
        await ricalcolaCompensiMese(
          supabase,
          mese + 1,
          anno,
          filtroIstruttore
        );
      } catch (error) {
        setErroreCompensi(
          error instanceof Error
            ? `Registrazioni salvate, ma si è verificato un errore nel ricalcolo dei compensi: ${error.message}`
            : "Registrazioni salvate, ma si è verificato un errore nel ricalcolo dei compensi."
        );
      }

      try {
        await caricaDati(true, false);
      } catch (error) {
        setErrore(
          error instanceof Error
            ? `Registrazioni salvate, ma non è stato possibile aggiornare i dati visualizzati: ${error.message}`
            : "Registrazioni salvate, ma non è stato possibile aggiornare i dati visualizzati."
        );
      }
    } catch (error) {
      setErrore(
        error instanceof Error
          ? error.message
          : "Si è verificato un errore durante il salvataggio delle registrazioni mensili."
      );
    } finally {
      setSalvataggioOre(false);
    }
  }

  const calendario = giorniDelMese(anno, mese);

  const lezioniIstruttoreMese = useMemo(
    () =>
      filtroIstruttore
        ? lezioni.filter(
            (lezione) => lezione.istruttore_id === filtroIstruttore
          )
        : [],
    [lezioni, filtroIstruttore]
  );

  const oreLezioniMese = useMemo(
    () =>
      lezioniIstruttoreMese.reduce(
        (totale, lezione) => totale + durataOre(lezione),
        0
      ),
    [lezioniIstruttoreMese]
  );

  const oreOggi = useMemo(
    () =>
      lezioniIstruttoreMese
        .filter((lezione) => lezione.data === dataISO(new Date()))
        .reduce(
          (totale, lezione) => totale + durataOre(lezione),
          0
        ),
    [lezioniIstruttoreMese]
  );

  const oreCompletate = useMemo(
    () =>
      lezioniIstruttoreMese
        .filter((lezione) => lezione.stato === "completata")
        .reduce(
          (totale, lezione) => totale + durataOre(lezione),
          0
        ),
    [lezioniIstruttoreMese]
  );

  const oreAnnullate = useMemo(
    () =>
      lezioniIstruttoreMese
        .filter((lezione) => lezione.stato === "annullata")
        .reduce(
          (totale, lezione) => totale + durataOre(lezione),
          0
        ),
    [lezioniIstruttoreMese]
  );

  const oreDaCompletare = useMemo(
    () =>
      lezioniIstruttoreMese
        .filter((lezione) => lezione.stato === "programmata")
        .reduce(
          (totale, lezione) => totale + durataOre(lezione),
          0
        ),
    [lezioniIstruttoreMese]
  );

  const oreCategorieMensili = useMemo(
    () =>
      oreMensili
        .filter(
          (riga) =>
            riga.istruttore_id === filtroIstruttore &&
            !isTipologiaGara(riga.tipologia) &&
            !(
              riga.categoria === "nuoto" &&
              riga.tipologia === "neonatale"
            )
        )
        .reduce(
          (totale, riga) => totale + Number(riga.ore ?? 0),
          0
        ),
    [oreMensili, filtroIstruttore]
  );

  const totaleOreNelMese = oreLezioniMese + oreCategorieMensili;

  const filtriSelezionati = Boolean(filtroIstruttore);

  const categorieMensiliVisibili = categorieVisibili.filter(
    (categoria) =>
      categoria.id !== "fitness" &&
      categoria.id !== "sala_attrezzi" &&
      categoria.id !== "da_assegnare"
  );

  const categoriaFitnessVisibile = categorieVisibili.some(
    (categoria) => categoria.id === "fitness"
  );

  const categoriaSalaAttrezziVisibile = categorieVisibili.some(
    (categoria) => categoria.id === "sala_attrezzi"
  );

  /*
   * Un istruttore può avere contemporaneamente:
   * - una regola percentuale per abbonamenti e ingressi;
   * - una regola Fitness o Sala attrezzi per le lezioni.
   *
   * In questo caso devono essere disponibili entrambi i planning.
   * Il planning esclusivamente percentuale viene utilizzato soltanto
   * quando non esistono categorie con calendario lezioni.
   */
  const soloRegistrazioniPercentuale =
    istruttorePercentualeSelezionato &&
    !categoriaFitnessVisibile &&
    !categoriaSalaAttrezziVisibile;

  const categorieCalendarioLezioni = categorieVisibili.filter(
    (categoria) =>
      categoria.id === "fitness" ||
      categoria.id === "sala_attrezzi"
  );

  const calendarioLezioniVisibile =
    !soloRegistrazioniPercentuale &&
    categorieCalendarioLezioni.length > 0;

  const totaleRegistrazioniMese = useMemo(
    () =>
      abbonamentiFiltrati.reduce(
        (totale, item) => totale + Number(item.importo ?? 0),
        0
      ),
    [abbonamentiFiltrati]
  );

  const totaleGareNuoto = (regolaId: string) =>
    tipologieNuoto
      .filter((tipologia) => isTipologiaGara(tipologia.id))
      .reduce(
        (totale, tipologia) =>
          totale + oreRegistrate(regolaId, tipologia.id),
        0
      );

  const totaleOreNuoto = (regolaId: string) =>
    tipologieNuoto
      .filter((tipologia) => !isTipologiaGara(tipologia.id))
      .reduce(
        (totale, tipologia) =>
          totale + oreRegistrate(regolaId, tipologia.id),
        0
      );

  // ---------------------------------------------------------
  // ESPORTAZIONE PDF ED EXCEL
  // ---------------------------------------------------------

  function nomeFileEsportazione(estensione: "pdf" | "xlsx") {
    const istruttore = istruttoriPerId.get(filtroIstruttore);

    const nomeIstruttore = istruttore
      ? `${istruttore.cognome}_${istruttore.nome}`
          .replace(/\s+/g, "_")
          .replace(/[^a-zA-Z0-9_À-ÿ-]/g, "")
      : "Tutti";

    return `HBS_Calendario_${mesi[mese]}_${anno}_${nomeIstruttore}.${estensione}`;
  }

  async function caricaPresenzeEsportazione(
    lezioniDaEsportare: Lezione[]
  ) {
    const idsLezioni = lezioniDaEsportare.map(
      (lezione) => lezione.id
    );

    if (idsLezioni.length === 0) {
      return {
        clienti: [] as PresenzaCliente[],
        staff: [] as PresenzaStaff[],
      };
    }

    const DIMENSIONE_GRUPPO = 100;

    const clienti: PresenzaCliente[] = [];
    const staff: PresenzaStaff[] = [];

    for (
      let i = 0;
      i < idsLezioni.length;
      i += DIMENSIONE_GRUPPO
    ) {
      const gruppoIds = idsLezioni.slice(
        i,
        i + DIMENSIONE_GRUPPO
      );

      const [risClienti, risStaff] = await Promise.all([
        supabase
          .from("presenze_clienti")
          .select("id, lezione_id, numero_partecipanti, note")
          .in("lezione_id", gruppoIds),

        supabase
          .from("presenze_staff")
          .select(
            "id, lezione_id, stato, ore_lavorate, tariffa_applicata, tipo_compenso_applicato, compenso_calcolato"
          )
          .in("lezione_id", gruppoIds),
      ]);

      if (risClienti.error) {
        throw new Error(
          `Errore nel recupero delle presenze dei clienti: ${risClienti.error.message}`
        );
      }

      if (risStaff.error) {
        throw new Error(
          `Errore nel recupero delle presenze degli istruttori: ${risStaff.error.message}`
        );
      }

      clienti.push(
        ...((risClienti.data ?? []) as PresenzaCliente[])
      );

      staff.push(
        ...((risStaff.data ?? []) as PresenzaStaff[])
      );
    }

    return {
      clienti,
      staff,
    };
  }
    async function esportaExcel() {
    if (!filtroIstruttore) {
      setErrore(
        "Seleziona un istruttore prima di esportare il calendario."
      );
      return;
    }

    setErrore("");
    setMessaggio("");
    setOperazione(true);

    try {
      const istruttore = istruttoriPerId.get(filtroIstruttore);

      const lezioniDaEsportare = soloRegistrazioniPercentuale
        ? []
        : lezioniFiltrate.filter(
            (lezione) => lezione.istruttore_id === filtroIstruttore
          );

      const { clienti, staff } =
        await caricaPresenzeEsportazione(lezioniDaEsportare);

      const clientiPerLezione = new Map(
        clienti.map((presenza) => [
          presenza.lezione_id,
          presenza,
        ])
      );

      const staffPerLezione = new Map(
        staff.map((presenza) => [
          presenza.lezione_id,
          presenza,
        ])
      );

      const totalePartecipanti = clienti.reduce(
        (totale, presenza) =>
          totale + Number(presenza.numero_partecipanti ?? 0),
        0
      );

      const totaleOreLezioni = lezioniDaEsportare.reduce(
        (totale, lezione) => totale + durataOre(lezione),
        0
      );

      const righeLezioni = lezioniDaEsportare.map((lezione) => {
        const disciplina = disciplinePerId.get(
          lezione.disciplina_id
        );

        const presenzaCliente = clientiPerLezione.get(lezione.id);
        const presenzaIstruttore = staffPerLezione.get(lezione.id);

        const salaAttrezzi =
          categoriaDellaDisciplina(lezione.disciplina_id) ===
          "sala_attrezzi";

        const oreLavorate = salaAttrezzi
          ? (
              presenzaIstruttore?.stato === "presente"
                ? durataOre(lezione)
                : 0
            )
          : Number(presenzaIstruttore?.ore_lavorate ?? 0);

        return {
          Data: formattaData(lezione.data),
          "Ora inizio": oraBreve(lezione.ora_inizio),
          "Ora fine": oraBreve(lezione.ora_fine),
          Lezione: lezione.nome_corso,
          Disciplina: disciplina?.nome ?? "—",
          Stato: lezione.stato,
          Partecipanti: presenzaCliente?.numero_partecipanti ?? 0,
          "Note partecipanti": presenzaCliente?.note ?? "",
          "Stato istruttore": presenzaIstruttore?.stato ?? "—",
          "Ore lavorate": oreLavorate,
          "Compenso lezione": compensiPerLezione[lezione.id] ?? 0,
          Note: lezione.note ?? "",
        };
      });

      const registrazioniIstruttore = abbonamentiFiltrati.filter(
        (registrazione) =>
          registrazione.istruttore_id === filtroIstruttore
      );

      const righeRegistrazioni = registrazioniIstruttore.map(
        (registrazione) => ({
          Data: formattaData(registrazione.data_vendita),
          Tipologia: registrazione.tipologia ?? "—",
          Cliente:
            `${registrazione.nome_cliente ?? ""} ${registrazione.cognome_cliente ?? ""}`.trim(),
          "Numero ricevuta":
            registrazione.numero_ricevuta ?? "—",
          Importo: Number(registrazione.importo ?? 0),
          Stato: registrazione.stato,
          "Data scadenza": registrazione.data_scadenza
            ? formattaData(registrazione.data_scadenza)
            : "—",
        })
      );

      const oreMensiliIstruttore = oreMensili.filter(
        (riga) =>
          riga.istruttore_id === filtroIstruttore &&
          riga.categoria !== "fitness" &&
          riga.categoria !== "sala_attrezzi" &&
          riga.tipologia !== "neonatale"
      );

      const righeOreMensili = oreMensiliIstruttore.map((riga) => {
        const categoria = categorieCalendario.find(
          (item) => item.id === riga.categoria
        );

        const tipologia = tipologieNuoto.find(
          (item) => item.id === riga.tipologia
        );

        const unita = unitaTipologiaNuoto(riga.tipologia);

        return {
          Categoria: categoria?.nome ?? riga.categoria,
          Tipologia:
            tipologia?.nome ??
            (riga.tipologia === "ore_totali"
              ? "Ore totali"
              : riga.tipologia),
          Quantità: Number(riga.ore ?? 0),
          Unità: unita,
        };
      });

      const totaleGareRegistrate = oreMensiliIstruttore
        .filter((riga) => isTipologiaGara(riga.tipologia))
        .reduce(
          (totale, riga) =>
            totale + Number(riga.ore ?? 0),
          0
        );

      const totaleImportiIstruttore = registrazioniIstruttore.reduce(
        (totale, registrazione) =>
          totale + Number(registrazione.importo ?? 0),
        0
      );

      const totaleOreCategorieIstruttore = oreMensiliIstruttore.reduce(
        (totale, riga) =>
          totale +
          (isTipologiaGara(riga.tipologia)
            ? 0
            : Number(riga.ore ?? 0)),
        0
      );

      const workbook = XLSX.utils.book_new();

      const riepilogo = [
        ["HBS - HEART BEAT SPORT"],
        ["CALENDARIO PRESENZE"],
        ["Periodo", `${mesi[mese]} ${anno}`],
        [
          "Istruttore",
          istruttore
            ? `${istruttore.cognome} ${istruttore.nome}`
            : "—",
        ],
        [
          "Disciplina selezionata",
          filtroDisciplina
            ? disciplinePerId.get(filtroDisciplina)?.nome ?? "—"
            : "Tutte",
        ],
        [],
        ["RIEPILOGO"],
        ["Numero lezioni", lezioniDaEsportare.length],
        ["Ore complessive lezioni", totaleOreLezioni],
        [
          "Ore completate",
          lezioniDaEsportare
            .filter(
              (lezione) => lezione.stato === "completata"
            )
            .reduce(
              (totale, lezione) =>
                totale + durataOre(lezione),
              0
            ),
        ],
        [
          "Ore annullate",
          lezioniDaEsportare
            .filter(
              (lezione) => lezione.stato === "annullata"
            )
            .reduce(
              (totale, lezione) =>
                totale + durataOre(lezione),
              0
            ),
        ],
        [
          "Ore da completare",
          lezioniDaEsportare
            .filter(
              (lezione) => lezione.stato === "programmata"
            )
            .reduce(
              (totale, lezione) =>
                totale + durataOre(lezione),
              0
            ),
        ],
        ["Partecipanti complessivi", totalePartecipanti],
        [],
        ["REGISTRAZIONI"],
        ["Numero registrazioni", registrazioniIstruttore.length],
        ["Totale importi registrati", totaleImportiIstruttore],
        [],
        ["ORE E GARE MENSILI"],
        ["Totale ore categorie mensili", totaleOreCategorieIstruttore],
        ["Numero gare agonistiche registrate", totaleGareRegistrate],
      ];

      const foglioRiepilogo = XLSX.utils.aoa_to_sheet(riepilogo);

      foglioRiepilogo["!cols"] = [
        { wch: 38 },
        { wch: 34 },
      ];

      XLSX.utils.book_append_sheet(
        workbook,
        foglioRiepilogo,
        "Riepilogo"
      );

      const foglioLezioni = XLSX.utils.json_to_sheet(
        righeLezioni.length > 0
          ? righeLezioni
          : [
              {
                Informazione:
                  "Nessuna lezione presente nel periodo selezionato.",
              },
            ]
      );

      foglioLezioni["!cols"] = [
        { wch: 14 },
        { wch: 12 },
        { wch: 12 },
        { wch: 28 },
        { wch: 22 },
        { wch: 16 },
        { wch: 14 },
        { wch: 30 },
        { wch: 18 },
        { wch: 14 },
        { wch: 20 },
        { wch: 30 },
      ];

      XLSX.utils.book_append_sheet(
        workbook,
        foglioLezioni,
        "Lezioni e presenze"
      );

      if (istruttorePercentualeSelezionato) {
        const foglioRegistrazioni = XLSX.utils.json_to_sheet(
          righeRegistrazioni.length > 0
            ? righeRegistrazioni
            : [
                {
                  Informazione:
                    "Nessuna registrazione nel periodo selezionato.",
                },
              ]
        );

        foglioRegistrazioni["!cols"] = [
          { wch: 14 },
          { wch: 42 },
          { wch: 28 },
          { wch: 20 },
          { wch: 14 },
          { wch: 14 },
          { wch: 16 },
        ];

        XLSX.utils.book_append_sheet(
          workbook,
          foglioRegistrazioni,
          "Abbonamenti e ingressi"
        );
      }

      if (righeOreMensili.length > 0) {
        const foglioOre =
          XLSX.utils.json_to_sheet(righeOreMensili);

        foglioOre["!cols"] = [
          { wch: 24 },
          { wch: 34 },
          { wch: 14 },
          { wch: 12 },
        ];

        XLSX.utils.book_append_sheet(
          workbook,
          foglioOre,
          "Ore e gare mensili"
        );
      }

      XLSX.writeFile(
        workbook,
        nomeFileEsportazione("xlsx")
      );

      setMessaggio("File Excel esportato correttamente.");
    } catch (error) {
      setErrore(
        error instanceof Error
          ? `Errore durante l'esportazione Excel: ${error.message}`
          : "Errore durante l'esportazione Excel."
      );
    } finally {
      setOperazione(false);
    }
  }

  async function esportaPDF() {
    if (!filtroIstruttore) {
      setErrore(
        "Seleziona un istruttore prima di esportare il calendario."
      );
      return;
    }

    setErrore("");
    setMessaggio("");
    setOperazione(true);

    try {
      const istruttore = istruttoriPerId.get(filtroIstruttore);

      const lezioniDaEsportare = soloRegistrazioniPercentuale
        ? []
        : lezioniFiltrate.filter(
            (lezione) => lezione.istruttore_id === filtroIstruttore
          );

      const registrazioniIstruttore = abbonamentiFiltrati.filter(
        (registrazione) =>
          registrazione.istruttore_id === filtroIstruttore
      );

      const { clienti, staff } =
        await caricaPresenzeEsportazione(lezioniDaEsportare);

      const clientiPerLezione = new Map(
        clienti.map((presenza) => [
          presenza.lezione_id,
          presenza,
        ])
      );

      const staffPerLezione = new Map(
        staff.map((presenza) => [
          presenza.lezione_id,
          presenza,
        ])
      );

      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      const nomeIstruttore = istruttore
        ? `${istruttore.cognome} ${istruttore.nome}`
        : "—";

      doc.setFontSize(18);
      doc.text("HBS - HEART BEAT SPORT", 14, 16);

      doc.setFontSize(13);
      doc.text("Calendario presenze", 14, 24);

      doc.setFontSize(10);
      doc.text(`Periodo: ${mesi[mese]} ${anno}`, 14, 32);
      doc.text(`Istruttore: ${nomeIstruttore}`, 105, 32);

      const nomeDisciplina = filtroDisciplina
        ? disciplinePerId.get(filtroDisciplina)?.nome ?? "—"
        : "Tutte";

      doc.text(`Disciplina: ${nomeDisciplina}`, 205, 32);

      let posizioneY = 40;

      if (lezioniDaEsportare.length > 0) {
        doc.setFontSize(12);
        doc.text("Lezioni e presenze", 14, posizioneY);

        autoTable(doc, {
          startY: posizioneY + 4,
          head: [[
            "Data",
            "Orario",
            "Lezione",
            "Disciplina",
            "Stato",
            "Partecipanti",
            "Pres. istruttore",
            "Ore",
            "Compenso",
          ]],
          body: lezioniDaEsportare.map((lezione) => {
            const disciplina = disciplinePerId.get(
              lezione.disciplina_id
            );

            const presenzaCliente =
              clientiPerLezione.get(lezione.id);

            const presenzaIstruttore =
              staffPerLezione.get(lezione.id);

            const salaAttrezzi =
              categoriaDellaDisciplina(lezione.disciplina_id) ===
              "sala_attrezzi";

            const oreLavorate = salaAttrezzi
              ? (
                  presenzaIstruttore?.stato === "presente"
                    ? durataOre(lezione)
                    : 0
                )
              : Number(presenzaIstruttore?.ore_lavorate ?? 0);

            return [
              formattaData(lezione.data),
              `${oraBreve(lezione.ora_inizio)} - ${oraBreve(lezione.ora_fine)}`,
              lezione.nome_corso,
              disciplina?.nome ?? "—",
              lezione.stato,
              String(
                presenzaCliente?.numero_partecipanti ?? 0
              ),
              presenzaIstruttore?.stato ?? "—",
              formattaNumero(oreLavorate),
              formattaEuro(
                compensiPerLezione[lezione.id] ?? 0
              ),
            ];
          }),
          styles: {
            fontSize: 8,
            cellPadding: 2,
          },
          headStyles: {
            fontSize: 8,
          },
          theme: "grid",
        });

        posizioneY =
          (
            (doc as jsPDF & {
              lastAutoTable?: { finalY: number };
            }).lastAutoTable?.finalY ?? posizioneY + 20
          ) + 10;
      }

      if (istruttorePercentualeSelezionato) {
        doc.setFontSize(12);
        doc.text(
          "Abbonamenti e ingressi singoli",
          14,
          posizioneY
        );

        autoTable(doc, {
          startY: posizioneY + 4,
          head: [[
            "Data",
            "Tipologia",
            "Cliente",
            "Ricevuta",
            "Importo",
            "Scadenza",
            "Stato",
          ]],
          body: registrazioniIstruttore.map((registrazione) => [
            formattaData(registrazione.data_vendita),
            registrazione.tipologia ?? "—",
            `${registrazione.nome_cliente ?? ""} ${registrazione.cognome_cliente ?? ""}`.trim(),
            registrazione.numero_ricevuta ?? "—",
            formattaEuro(
              Number(registrazione.importo ?? 0)
            ),
            registrazione.data_scadenza
              ? formattaData(registrazione.data_scadenza)
              : "—",
            registrazione.stato,
          ]),
          styles: {
            fontSize: 8,
            cellPadding: 2,
          },
          headStyles: {
            fontSize: 8,
          },
          theme: "grid",
        });

        posizioneY =
          (
            (doc as jsPDF & {
              lastAutoTable?: { finalY: number };
            }).lastAutoTable?.finalY ?? posizioneY + 20
          ) + 10;
      }

      const oreMensiliIstruttore = oreMensili.filter(
        (riga) =>
          riga.istruttore_id === filtroIstruttore &&
          riga.categoria !== "fitness" &&
          riga.categoria !== "sala_attrezzi" &&
          riga.tipologia !== "neonatale"
      );

      const righeOreMensili = oreMensiliIstruttore
        .map((riga) => {
          const categoria = categorieCalendario.find(
            (item) => item.id === riga.categoria
          );

          const tipologia = tipologieNuoto.find(
            (item) => item.id === riga.tipologia
          );

          return {
            Categoria: categoria?.nome ?? riga.categoria,
            Tipologia:
              tipologia?.nome ??
              (riga.tipologia === "ore_totali"
                ? "Ore totali"
                : riga.tipologia),
            Quantita: Number(riga.ore ?? 0),
            Unita: unitaTipologiaNuoto(riga.tipologia),
          };
        })
        .filter((riga) => riga.Quantita > 0);

      if (righeOreMensili.length > 0) {
        doc.setFontSize(12);
        doc.text(
          "Ore e gare mensili per categoria",
          14,
          posizioneY
        );

        autoTable(doc, {
          startY: posizioneY + 4,
          head: [["Categoria", "Tipologia", "Quantità", "Unità"]],
          body: righeOreMensili.map((riga) => [
            riga.Categoria,
            riga.Tipologia,
            formattaNumero(riga.Quantita),
            riga.Unita,
          ]),
          styles: {
            fontSize: 8,
            cellPadding: 2,
          },
          theme: "grid",
        });

        posizioneY =
          (
            (doc as jsPDF & {
              lastAutoTable?: { finalY: number };
            }).lastAutoTable?.finalY ?? posizioneY + 20
          ) + 10;
      }

      if (
        lezioniDaEsportare.length === 0 &&
        soloRegistrazioniPercentuale
      ) {
        doc.setFontSize(10);
        doc.text(
          "Non sono presenti lezioni per i filtri selezionati.",
          14,
          posizioneY
        );
        posizioneY += 10;
      }

      if (
        istruttorePercentualeSelezionato &&
        registrazioniIstruttore.length === 0
      ) {
        doc.setFontSize(10);
        doc.text(
          "Non sono presenti abbonamenti o ingressi nel periodo selezionato.",
          14,
          posizioneY
        );
        posizioneY += 10;
      }

      if (posizioneY > 170) {
        doc.addPage();
        posizioneY = 20;
      }

      const totaleGarePDF = oreMensiliIstruttore
        .filter((riga) => isTipologiaGara(riga.tipologia))
        .reduce(
          (totale, riga) =>
            totale + Number(riga.ore ?? 0),
          0
        );

      const totalePartecipanti = clienti.reduce(
        (totale, presenza) =>
          totale +
          Number(presenza.numero_partecipanti ?? 0),
        0
      );

      const totaleImportiIstruttore = registrazioniIstruttore.reduce(
        (totale, registrazione) =>
          totale + Number(registrazione.importo ?? 0),
        0
      );

      const totaleOreCategorieIstruttore = oreMensiliIstruttore.reduce(
        (totale, riga) =>
          totale +
          (isTipologiaGara(riga.tipologia)
            ? 0
            : Number(riga.ore ?? 0)),
        0
      );

      doc.setFontSize(12);
      doc.text("Riepilogo mensile", 14, posizioneY);

      autoTable(doc, {
        startY: posizioneY + 4,
        head: [["Voce", "Totale"]],
        body: [
          [
            "Numero lezioni",
            String(lezioniDaEsportare.length),
          ],
          [
            "Ore complessive lezioni",
            `${formattaNumero(
              lezioniDaEsportare.reduce(
                (totale, lezione) =>
                  totale + durataOre(lezione),
                0
              )
            )} ore`,
          ],
          [
            "Partecipanti complessivi",
            String(totalePartecipanti),
          ],
          [
            "Numero abbonamenti e ingressi",
            String(registrazioniIstruttore.length),
          ],
          [
            "Totale importi registrati",
            formattaEuro(totaleImportiIstruttore),
          ],
          [
            "Ore categorie mensili",
            `${formattaNumero(totaleOreCategorieIstruttore)} ore`,
          ],
          [
            "Numero gare agonistiche",
            `${formattaNumero(totaleGarePDF)} gare`,
          ],
        ],
        styles: {
          fontSize: 9,
          cellPadding: 2,
        },
        theme: "grid",
      });

      doc.save(nomeFileEsportazione("pdf"));

      setMessaggio("File PDF esportato correttamente.");
    } catch (error) {
      setErrore(
        error instanceof Error
          ? `Errore durante l'esportazione PDF: ${error.message}`
          : "Errore durante l'esportazione PDF."
      );
    } finally {
      setOperazione(false);
    }
  }

  return (
    <div className="calendario-page">
      <div className="calendario-header">
        <div className="calendario-header-brand">
          <img
            src="/images/logo-hbs.png"
            alt="Logo HBS"
          />

          <div>
            <p className="calendario-kicker">
              ORGANIZZAZIONE PALESTRA
            </p>
            <h2>Calendario presenze</h2>
            <p>
              Gestisci le lezioni, le ore lavorate e i compensi.
            </p>
          </div>
        </div>

        <div className="calendario-header-actions">
          <Link href="/" className="cal-btn secondary">
            <LayoutDashboard size={17} />
            Dashboard
          </Link>

          <button
            className="cal-btn secondary"
            onClick={esportaPDF}
            disabled={
              !filtroIstruttore ||
              caricamento ||
              operazione ||
              salvataggioOre
            }
          >
            <FileText size={17} />
            Esporta PDF
          </button>

          <button
            className="cal-btn secondary"
            onClick={esportaExcel}
            disabled={
              !filtroIstruttore ||
              caricamento ||
              operazione ||
              salvataggioOre
            }
          >
            <FileSpreadsheet size={17} />
            Esporta Excel
          </button>

          {istruttorePercentualeSelezionato && (
            <>
              <button
                className="cal-btn secondary"
                onClick={() => apriNuovaRegistrazione("abbonamento")}
                disabled={operazione || caricamento}
              >
                <Plus size={17} />
                Nuovo abbonamento
              </button>

              <button
                className="cal-btn primary"
                onClick={() => apriNuovaRegistrazione("ingresso")}
                disabled={operazione || caricamento}
              >
                <Plus size={18} />
                Nuovo ingresso singolo
              </button>
            </>
          )}

          {calendarioLezioniVisibile && (
            <>
              <button
                className="cal-btn secondary"
                onClick={generaLezioniMese}
                disabled={operazione || caricamento}
              >
                <RefreshCw size={17} />
                Genera dai corsi
              </button>

              <button
                className="cal-btn primary"
                onClick={() => apriNuovaLezione()}
                disabled={operazione || caricamento}
              >
                <Plus size={18} />
                Nuova lezione
              </button>
            </>
          )}
        </div>
      </div>

      {messaggio && (
        <div className="cal-message success">
          {messaggio}
          <button
            onClick={() => setMessaggio("")}
            aria-label="Chiudi"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {errore && (
        <div className="cal-message error">
          {errore}
          <button
            onClick={() => setErrore("")}
            aria-label="Chiudi"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="cal-summary">
        <div className="cal-summary-card">
          <CalendarDays size={21} />
          <div>
            <span>
              {istruttorePercentualeSelezionato
                ? "Registrazioni nel mese"
                : "Ore nel mese"}
            </span>
            <strong>
              {!filtriSelezionati
                ? "—"
                : istruttorePercentualeSelezionato
                  ? String(abbonamentiFiltrati.length)
                  : `${formattaNumero(totaleOreNelMese)} ore`}
            </strong>
          </div>
        </div>

        <div className="cal-summary-card">
          <Clock size={21} />
          <div>
            <span>
              {istruttorePercentualeSelezionato
                ? "Incassi registrati"
                : "Ore di oggi"}
            </span>
            <strong>
              {!filtriSelezionati
                ? "—"
                : istruttorePercentualeSelezionato
                  ? formattaEuro(totaleRegistrazioniMese)
                  : `${formattaNumero(oreOggi)} ore`}
            </strong>
          </div>
        </div>

        <div className="cal-summary-card">
          <Check size={21} />
          <div>
            <span>Ore completate</span>
            <strong>
              {filtriSelezionati && !soloRegistrazioniPercentuale
                ? `${formattaNumero(oreCompletate)} ore`
                : "—"}
            </strong>
          </div>
        </div>

        <div className="cal-summary-card">
          <Ban size={21} />
          <div>
            <span>Ore annullate</span>
            <strong>
              {filtriSelezionati && !soloRegistrazioniPercentuale
                ? `${formattaNumero(oreAnnullate)} ore`
                : "—"}
            </strong>
          </div>
        </div>

        <div className="cal-summary-card">
          <RefreshCw size={21} />
          <div>
            <span>Ore da completare</span>
            <strong>
              {filtriSelezionati && !soloRegistrazioniPercentuale
                ? `${formattaNumero(oreDaCompletare)} ore`
                : "—"}
            </strong>
          </div>
        </div>

        <div className="cal-summary-card">
          <Euro size={21} />
          <div>
            <span>Compensi mensili</span>
            <strong>
              Consulta la sezione Compensi
            </strong>
          </div>
        </div>
      </div>

      <section className="calendario-content">
        <div className="calendario-toolbar">
          <div className="calendario-month">
            <button
              onClick={() => cambiaMese(-1)}
              aria-label="Mese precedente"
            >
              <ChevronLeft size={20} />
            </button>

            <h3>
              {mesi[mese]} {anno}
            </h3>

            <button
              onClick={() => cambiaMese(1)}
              aria-label="Mese successivo"
            >
              <ChevronRight size={20} />
            </button>
          </div>

          <div className="calendario-filters">
            <select
              value={filtroIstruttore}
              onChange={(e) => {
                setFiltroIstruttore(e.target.value);
                setFiltroDisciplina("");
                setOreModificate({});
              }}
            >
              <option value="">Seleziona istruttore</option>
              {istruttoriCalendario.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.cognome} {i.nome}
                </option>
              ))}
            </select>

            <select
              value={filtroDisciplina}
              onChange={(e) => setFiltroDisciplina(e.target.value)}
              disabled={
                !filtroIstruttore ||
                soloRegistrazioniPercentuale
              }
            >
              <option value="">Tutte le discipline</option>
              {disciplineIstruttore.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </select>
          </div>
        </div>

        {caricamento ? (
          <div className="cal-empty">
            <LoaderCircle
              className="cal-spinner"
              size={30}
            />
            <p>Caricamento calendario...</p>
          </div>
        ) : (
          <>
            {!filtroIstruttore && (
              <div className="cal-filter-hint">
                Seleziona un istruttore con una regola di compenso attiva
                per visualizzare il calendario e le relative registrazioni
                mensili.
              </div>
            )}

            {filtroIstruttore &&
              regoleIstruttore.length === 0 && (
                <div className="cal-filter-hint">
                  L'istruttore selezionato non dispone di regole di compenso
                  attive e valide nel mese selezionato.
                  Per questo motivo non è disponibile il calendario.
                </div>
              )}

            {filtroIstruttore &&
              regoleIstruttore.length > 0 &&
              categorieVisibili.length === 0 &&
              !istruttorePercentualeSelezionato && (
                <div className="cal-filter-hint">
                  L'istruttore ha una regola di compenso attiva, ma non
                  ha ancora una categoria assegnata. È disponibile il
                  calendario generale, senza suddivisione per categoria.
                </div>
              )}

            {filtroIstruttore &&
              categorieMensiliVisibili.length > 0 && (
                <div className="cal-category-groups">
                  {categorieMensiliVisibili.map((categoria) => {
                    const regoleCategoria = regoleOreMensili.filter(
                      (regola) =>
                        categoriaDellaRegola(regola) === categoria.id
                    );

                    return (
                      <section
                        className="cal-category-section"
                        key={categoria.id}
                      >
                        <div className="cal-category-heading">
                          <div>
                            <h3>{categoria.nome}</h3>
                            <span>
                              {categoria.id === "nuoto"
                                ? "Registrazione delle ore e delle gare per tipologia"
                                : "Registrazione delle ore lavorate nel mese"}
                            </span>
                          </div>
                        </div>

                        {regoleCategoria.length === 0 ? (
                          <div className="cal-filter-hint">
                            Non risultano regole tariffarie valide per
                            questa categoria nel mese selezionato.
                          </div>
                        ) : (
                          <div className="cal-monthly-hours-list">
                            {regoleCategoria.map((regola) => {
                              const nomeIstruttore =
                                istruttoriPerId.get(
                                  regola.istruttore_id
                                );

                              const disciplina = regola.disciplina_id
                                ? disciplinePerId.get(
                                    regola.disciplina_id
                                  )
                                : null;

                              const isFisso =
                                regola.tipo_compenso === "fisso_mensile";

                              return (
                                <div
                                  className="cal-monthly-rule"
                                  key={regola.id}
                                >
                                  <div className="cal-monthly-rule-header">
                                    <div>
                                      <strong>
                                        {nomeIstruttore
                                          ? `${nomeIstruttore.nome} ${nomeIstruttore.cognome}`
                                          : "Istruttore"}
                                      </strong>

                                      {disciplina && (
                                        <span>{disciplina.nome}</span>
                                      )}

                                      <small>
                                        Tariffa valida dal{" "}
                                        {formattaData(regola.data_inizio)}
                                        {regola.data_fine
                                          ? ` al ${formattaData(regola.data_fine)}`
                                          : ""}
                                      </small>
                                    </div>
                                  </div>

                                  {categoria.id === "nuoto" ? (
                                    <div className="cal-monthly-table-wrap">
                                      <table className="cal-monthly-table">
                                        <thead>
                                          <tr>
                                            <th>Tipologia</th>
                                            <th>Tariffa unitaria</th>
                                            <th>Quantità</th>
                                          </tr>
                                        </thead>

                                        <tbody>
                                          {tipologieNuoto.map((tipologia) => {
                                            const tariffa = tariffaNuoto(
                                              regola,
                                              tipologia.id
                                            );

                                            const isGara = isTipologiaGara(
                                              tipologia.id
                                            );

                                            const unita = isGara
                                              ? "gara"
                                              : "ora";

                                            return (
                                              <tr key={tipologia.id}>
                                                <td>{tipologia.nome}</td>

                                                <td>
                                                  {formattaEuro(tariffa)} / {unita}
                                                </td>

                                                <td>
                                                  <input
                                                    type="number"
                                                    min="0"
                                                    step={isGara ? "1" : "0.25"}
                                                    value={valoreOre(
                                                      regola.id,
                                                      tipologia.id
                                                    )}
                                                    onChange={(e) =>
                                                      aggiornaOre(
                                                        regola.id,
                                                        tipologia.id,
                                                        e.target.value
                                                      )
                                                    }
                                                    aria-label={
                                                      isGara
                                                        ? `Numero gare ${tipologia.nome}`
                                                        : `Ore ${tipologia.nome}`
                                                    }
                                                  />
                                                  <small className="cal-field-note">
                                                    {isGara ? "gare" : "ore"}
                                                  </small>
                                                </td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>

                                        <tfoot>
                                          <tr>
                                            <td colSpan={2}>Totale ore</td>
                                            <td>
                                              <strong>
                                                {formattaNumero(
                                                  totaleOreNuoto(regola.id)
                                                )}{" "}
                                                ore
                                              </strong>
                                            </td>
                                          </tr>

                                          <tr>
                                            <td colSpan={2}>
                                              Totale gare agonistiche
                                            </td>
                                            <td>
                                              <strong>
                                                {formattaNumero(
                                                  totaleGareNuoto(regola.id)
                                                )}{" "}
                                                gare
                                              </strong>
                                            </td>
                                          </tr>
                                        </tfoot>
                                      </table>
                                    </div>
                                  ) : (
                                    <div className="cal-monthly-table-wrap">
                                      <table className="cal-monthly-table">
                                        <thead>
                                          <tr>
                                            <th>Voce</th>
                                            <th>Tariffa</th>
                                            <th>Ore lavorate</th>
                                          </tr>
                                        </thead>

                                        <tbody>
                                          <tr>
                                            <td>Ore totali</td>
                                            <td>
                                              {isFisso
                                                ? "Fisso mensile"
                                                : `${formattaEuro(
                                                    Number(regola.importo ?? 0)
                                                  )} / ora`}
                                            </td>
                                            <td>
                                              <input
                                                type="number"
                                                min="0"
                                                step="0.25"
                                                value={valoreOre(
                                                  regola.id,
                                                  "ore_totali"
                                                )}
                                                onChange={(e) =>
                                                  aggiornaOre(
                                                    regola.id,
                                                    "ore_totali",
                                                    e.target.value
                                                  )
                                                }
                                                aria-label="Ore totali lavorate"
                                              />
                                            </td>
                                          </tr>
                                        </tbody>
                                      </table>

                                      {isFisso && (
                                        <p className="cal-field-note">
                                          Il compenso è fisso e non varia
                                          in base alle ore inserite.
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}

                  {regoleOreMensili.length > 0 && (
                    <div className="cal-monthly-summary">
                      <div>
                        <span>Totale ore registrate</span>
                        <strong>
                          {formattaNumero(totaleOreMensili)} ore
                        </strong>
                      </div>
                    </div>
                  )}

                  {regoleOreMensili.length > 0 && (
                    <div className="cal-monthly-save">
                      <button
                        className="cal-btn primary"
                        onClick={salvaOreMensili}
                        disabled={
                          salvataggioOre ||
                          operazione ||
                          Object.keys(oreModificate).length === 0
                        }
                      >
                        {salvataggioOre ? (
                          <>
                            <LoaderCircle
                              size={17}
                              className="cal-spinner"
                            />
                            Salvataggio...
                          </>
                        ) : (
                          <>
                            <Save size={17} />
                            Salva registrazioni mensili
                          </>
                        )}
                      </button>

                      {Object.keys(oreModificate).length > 0 && (
                        <span>
                          {Object.keys(oreModificate).length} modifiche
                          non ancora salvate
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

            {/* PLANNING MENSILE PER GLI ISTRUTTORI A PERCENTUALE */}
            {filtroIstruttore &&
              istruttorePercentualeSelezionato &&
              regoleIstruttore.length > 0 && (
                <section className="cal-category-section">
                  <div className="cal-category-heading">
                    <div>
                      <h3>Planning mensile</h3>
                      <span>
                        Abbonamenti e ingressi singoli registrati nel mese
                      </span>
                    </div>

                    <strong>
                      {formattaEuro(totaleRegistrazioniMese)}
                    </strong>
                  </div>

                  <div className="cal-grid">
                    {giorniBrevi.map((giorno) => (
                      <div
                        className="cal-weekday"
                        key={giorno}
                      >
                        {giorno}
                      </div>
                    ))}

                    {calendario.map((giorno, indice) => {
                      if (giorno === null) {
                        return (
                          <div
                            className="cal-day empty"
                            key={`empty-${indice}`}
                          />
                        );
                      }

                      const dataCorrente =
                        `${anno}-${String(mese + 1).padStart(2, "0")}-${String(giorno).padStart(2, "0")}`;

                      const registrazioniGiorno =
                        abbonamentiPerGiorno[dataCorrente] ?? [];

                      const isOggi =
                        dataCorrente === dataISO(new Date());

                      const totaleGiorno = registrazioniGiorno.reduce(
                        (totale, item) =>
                          totale + Number(item.importo ?? 0),
                        0
                      );

                      return (
                        <div className="cal-day" key={giorno}>
                          <div className="cal-day-heading">
                            <span className={isOggi ? "today-number" : ""}>
                              {giorno}
                            </span>

                            {registrazioniGiorno.length > 0 && (
                              <small>
                                {formattaEuro(totaleGiorno)}
                              </small>
                            )}
                          </div>

                          <div className="cal-day-lessons">
                            {registrazioniGiorno.map((registrazione) => {
                              const ingresso =
                                registrazione.tipologia === "Ingresso singolo";

                              return (
                                <div
                                  className={`cal-lesson ${ingresso ? "completata" : "programmata"}`}
                                  key={registrazione.id}
                                >
                                  <div className="cal-lesson-main">
                                    <strong>
                                      {ingresso
                                        ? "Ingresso singolo"
                                        : "Abbonamento"}
                                    </strong>

                                    <span>
                                      {registrazione.nome_cliente}{" "}
                                      {registrazione.cognome_cliente}
                                    </span>

                                    <small>
                                      {registrazione.tipologia}
                                    </small>

                                    <small>
                                      Importo:{" "}
                                      <strong>
                                        {formattaEuro(
                                          Number(registrazione.importo)
                                        )}
                                      </strong>
                                    </small>

                                    <small>
                                      Ricevuta:{" "}
                                      {registrazione.numero_ricevuta || "—"}
                                    </small>

                                    {!ingresso &&
                                      registrazione.data_scadenza && (
                                        <small>
                                          Scadenza:{" "}
                                          {formattaData(
                                            registrazione.data_scadenza
                                          )}
                                        </small>
                                      )}
                                  </div>

                                  <div className="cal-lesson-actions">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        eliminaRegistrazione(registrazione)
                                      }
                                      title="Elimina registrazione"
                                      aria-label="Elimina registrazione"
                                      disabled={operazione}
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}

                            {registrazioniGiorno.length === 0 && (
                              <span className="cal-no-lessons">
                                Nessuna registrazione
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    <div className="cal-day cal-month-total">
                      <div className="cal-day-heading">
                        <span>Totale mese</span>
                      </div>

                      <div className="cal-month-total-content">
                        <strong>
                          {formattaEuro(totaleRegistrazioniMese)}
                        </strong>
                        <small>
                          {abbonamentiFiltrati.length} registrazioni
                        </small>
                      </div>
                    </div>
                  </div>
                </section>
              )}

            {/* CALENDARIO LEZIONI FITNESS E SALA ATTREZZI */}
            {filtroIstruttore && calendarioLezioniVisibile && (
              <div className="cal-category-groups">
                {categorieCalendarioLezioni.map((categoria) => {
                  const appuntamentiCategoria =
                    categoria.id === "da_assegnare"
                      ? lezioniFiltrate
                      : lezioniPerCategoria[categoria.id] ?? [];

                  const numeroLezioni =
                    appuntamentiCategoria.length;

                  return (
                    <section
                      className="cal-category-section"
                      key={categoria.id}
                    >
                      <div className="cal-category-heading">
                        <div>
                          <h3>{categoria.nome}</h3>
                          <span>
                            {numeroLezioni}{" "}
                            {numeroLezioni === 1
                              ? "lezione"
                              : "lezioni"}
                          </span>
                        </div>
                      </div>

                      <div className="cal-grid">
                        {giorniBrevi.map((giorno) => (
                          <div
                            className="cal-weekday"
                            key={giorno}
                          >
                            {giorno}
                          </div>
                        ))}

                        {calendario.map((giorno, indice) => {
                          if (giorno === null) {
                            return (
                              <div
                                className="cal-day empty"
                                key={`empty-${indice}`}
                              />
                            );
                          }

                          const dataCorrente =
                            `${anno}-${String(mese + 1).padStart(2, "0")}-${String(giorno).padStart(2, "0")}`;

                          const appuntamenti =
                            lezioniPerCategoriaEGiorno[
                              categoria.id
                            ]?.[dataCorrente] ?? [];

                          const isOggi =
                            dataCorrente === dataISO(new Date());

                          return (
                            <div
                              className="cal-day"
                              key={giorno}
                            >
                              <div className="cal-day-heading">
                                <span
                                  className={
                                    isOggi ? "today-number" : ""
                                  }
                                >
                                  {giorno}
                                </span>

                                <button
                                  onClick={() =>
                                    apriNuovaLezione(dataCorrente)
                                  }
                                  title="Aggiungi lezione"
                                  aria-label={`Aggiungi lezione il ${giorno}`}
                                >
                                  <Plus size={15} />
                                </button>
                              </div>

                              <div className="cal-day-lessons">
                                {appuntamenti.map((lezione) => {
                                  const disciplina =
                                    disciplinePerId.get(
                                      lezione.disciplina_id
                                    );

                                  const istruttore =
                                    istruttoriPerId.get(
                                      lezione.istruttore_id
                                    );

                                  const haCompenso =
                                    lezioneTerminata(lezione) &&
                                    Object.prototype.hasOwnProperty.call(
                                      compensiPerLezione,
                                      lezione.id
                                    );

                                  const salaAttrezzi =
                                    categoriaDellaDisciplina(
                                      lezione.disciplina_id
                                    ) === "sala_attrezzi";

                                  return (
                                    <div
                                      key={lezione.id}
                                      className={`cal-lesson ${lezione.stato}`}
                                    >
                                      <button
                                        className="cal-lesson-main"
                                        onClick={() =>
                                          apriPresenze(lezione)
                                        }
                                        title="Apri presenze"
                                      >
                                        <strong>
                                          {oraBreve(
                                            lezione.ora_inizio
                                          )}{" "}
                                          –{" "}
                                          {oraBreve(
                                            lezione.ora_fine
                                          )}
                                        </strong>

                                        <span>
                                          {lezione.nome_corso}
                                        </span>

                                        <small>
                                          {istruttore
                                            ? `${istruttore.nome} ${istruttore.cognome}`
                                            : "Istruttore"}
                                        </small>

                                        <small>
                                          {disciplina?.nome ??
                                            "Disciplina"}
                                        </small>

                                        {salaAttrezzi && (
                                          <small>
                                            Durata:{" "}
                                            <strong>
                                              {formattaNumero(
                                                durataOre(lezione)
                                              )}{" "}
                                              ore
                                            </strong>
                                          </small>
                                        )}

                                        {haCompenso && (
                                          <small>
                                            Compenso:{" "}
                                            <strong>
                                              {formattaEuro(
                                                compensiPerLezione[
                                                  lezione.id
                                                ]
                                              )}
                                            </strong>
                                          </small>
                                        )}
                                      </button>

                                      <div className="cal-lesson-actions">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            apriModificaLezione(
                                              lezione
                                            )
                                          }
                                          title="Modifica lezione"
                                          aria-label="Modifica lezione"
                                          disabled={operazione}
                                        >
                                          <Pencil size={12} />
                                        </button>

                                        {lezione.stato ===
                                          "programmata" && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                cambiaStatoLezione(
                                                  lezione,
                                                  "completata"
                                                )
                                              }
                                              title="Completa lezione"
                                              aria-label="Completa lezione"
                                              disabled={operazione}
                                            >
                                              <Check size={12} />
                                            </button>

                                            <button
                                              type="button"
                                              onClick={() =>
                                                cambiaStatoLezione(
                                                  lezione,
                                                  "annullata"
                                                )
                                              }
                                              title="Annulla lezione"
                                              aria-label="Annulla lezione"
                                              disabled={operazione}
                                            >
                                              <Ban size={12} />
                                            </button>
                                          </>
                                        )}

                                        {lezione.stato ===
                                          "annullata" && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              cambiaStatoLezione(
                                                lezione,
                                                "programmata"
                                              )
                                            }
                                            title="Ripristina lezione"
                                            aria-label="Ripristina lezione"
                                            disabled={operazione}
                                          >
                                            <RefreshCw size={12} />
                                          </button>
                                        )}

                                        <button
                                          type="button"
                                          onClick={() =>
                                            eliminaLezione(lezione)
                                          }
                                          title="Elimina lezione"
                                          aria-label={`Elimina lezione ${lezione.nome_corso}`}
                                          disabled={operazione}
                                        >
                                          <Trash2 size={12} />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}

                                {appuntamenti.length === 0 && (
                                  <span className="cal-no-lessons">
                                    Nessuna lezione
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      {/* MODALE NUOVO ABBONAMENTO / INGRESSO */}
      {modaleRegistrazione && (
        <div className="cal-modal-overlay">
          <div className="cal-modal">
            <div className="cal-modal-header">
              <div>
                <span className="calendario-kicker">
                  REGISTRAZIONE CLIENTE
                </span>
                <h3>
                  {tipoRegistrazione === "abbonamento"
                    ? "Nuovo abbonamento"
                    : "Nuovo ingresso singolo"}
                </h3>
              </div>

              <button
                className="cal-close"
                onClick={() => setModaleRegistrazione(false)}
                aria-label="Chiudi"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={salvaRegistrazione}>
              <div className="cal-form-grid">
                <label className="full">
                  Tipologia *
                  <select
                    value={formRegistrazione.tipologia}
                    onChange={(e) =>
                      setFormRegistrazione((precedente) => ({
                        ...precedente,
                        tipologia: e.target.value,
                      }))
                    }
                    required
                  >
                    <option value="">Seleziona tipologia</option>
                    {tipologieRegistrazione
                      .filter((tipologia) =>
                        tipoRegistrazione === "ingresso"
                          ? tipologia.id === "ingresso_singolo"
                          : tipologia.id !== "ingresso_singolo"
                      )
                      .map((tipologia) => (
                        <option
                          key={tipologia.id}
                          value={tipologia.id}
                        >
                          {tipologia.nome}
                        </option>
                      ))}
                  </select>
                </label>

                <label>
                  Importo
                  <input
                    value={
                      tipologiaSelezionata
                        ? formattaEuro(tipologiaSelezionata.importo)
                        : ""
                    }
                    readOnly
                    placeholder="Seleziona una tipologia"
                  />
                </label>

                <label>
                  Data sottoscrizione *
                  <input
                    type="date"
                    value={formRegistrazione.data_vendita}
                    onChange={(e) =>
                      setFormRegistrazione((precedente) => ({
                        ...precedente,
                        data_vendita: e.target.value,
                      }))
                    }
                    required
                  />
                </label>

                {tipoRegistrazione === "abbonamento" && (
                  <label className="full">
                    Data scadenza
                    <input
                      value={
                        formRegistrazione.data_vendita
                          ? formattaData(
                              calcolaScadenzaAbbonamento(
                                formRegistrazione.data_vendita
                              )
                            )
                          : ""
                      }
                      readOnly
                    />
                    <small className="cal-field-note">
                      La scadenza viene calcolata automaticamente a un
                      mese dalla data di sottoscrizione.
                    </small>
                  </label>
                )}

                <label>
                  Nome cliente *
                  <input
                    value={formRegistrazione.nome_cliente}
                    onChange={(e) =>
                      setFormRegistrazione((precedente) => ({
                        ...precedente,
                        nome_cliente: e.target.value,
                      }))
                    }
                    required
                  />
                </label>

                <label>
                  Cognome cliente *
                  <input
                    value={formRegistrazione.cognome_cliente}
                    onChange={(e) =>
                      setFormRegistrazione((precedente) => ({
                        ...precedente,
                        cognome_cliente: e.target.value,
                      }))
                    }
                    required
                  />
                </label>

                <label className="full">
                  Numero ricevuta *
                  <input
                    value={formRegistrazione.numero_ricevuta}
                    onChange={(e) =>
                      setFormRegistrazione((precedente) => ({
                        ...precedente,
                        numero_ricevuta: e.target.value,
                      }))
                    }
                    required
                  />
                </label>
              </div>

              {errore && (
                <div className="cal-message error">
                  {errore}
                </div>
              )}

              <div className="cal-modal-footer">
                <button
                  type="button"
                  className="cal-btn secondary"
                  onClick={() => setModaleRegistrazione(false)}
                  disabled={operazione}
                >
                  Annulla
                </button>

                <button
                  type="submit"
                  className="cal-btn primary"
                  disabled={operazione || !tipologiaSelezionata}
                >
                  {operazione
                    ? "Salvataggio..."
                    : "Salva registrazione"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modaleLezione && !soloRegistrazioniPercentuale && (
        <div className="cal-modal-overlay">
          <div className="cal-modal">
            <div className="cal-modal-header">
              <div>
                <span className="calendario-kicker">CALENDARIO</span>
                <h3>
                  {lezioneModifica
                    ? "Modifica lezione"
                    : "Nuova lezione"}
                </h3>
              </div>

              <button
                className="cal-close"
                onClick={() => setModaleLezione(false)}
                aria-label="Chiudi"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={salvaLezione}>
              <div className="cal-form-grid">
                <label className="full">
                  Nome lezione *
                  <input
                    value={formLezione.nome_corso}
                    onChange={(e) =>
                      aggiornaForm("nome_corso", e.target.value)
                    }
                    placeholder="Es. Pilates"
                    required
                  />
                </label>

                <label>
                  Disciplina *
                  <select
                    value={formLezione.disciplina_id}
                    onChange={(e) =>
                      aggiornaForm("disciplina_id", e.target.value)
                    }
                    required
                  >
                    <option value="">Seleziona disciplina</option>
                    {discipline
                      .filter((d) => d.attiva)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nome}
                        </option>
                      ))}
                  </select>
                </label>

                <label>
                  Istruttore *
                  <select
                    value={formLezione.istruttore_id}
                    onChange={(e) =>
                      aggiornaForm("istruttore_id", e.target.value)
                    }
                    required
                  >
                    <option value="">Seleziona istruttore</option>
                    {istruttoriCalendario.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.cognome} {i.nome}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Data *
                  <input
                    type="date"
                    value={formLezione.data}
                    onChange={(e) =>
                      aggiornaForm("data", e.target.value)
                    }
                    required
                  />
                </label>

                <div className="cal-time-fields">
                  <label>
                    Ora inizio *
                    <input
                      type="time"
                      value={formLezione.ora_inizio}
                      onChange={(e) =>
                        aggiornaForm("ora_inizio", e.target.value)
                      }
                      required
                    />
                  </label>

                  <label>
                    Ora fine *
                    <input
                      type="time"
                      value={formLezione.ora_fine}
                      onChange={(e) =>
                        aggiornaForm("ora_fine", e.target.value)
                      }
                      required
                    />
                  </label>
                </div>

                <label className="full">
                  Note
                  <textarea
                    value={formLezione.note}
                    onChange={(e) =>
                      aggiornaForm("note", e.target.value)
                    }
                    rows={3}
                    placeholder="Eventuali annotazioni..."
                  />
                </label>
              </div>

              {errore && (
                <div className="cal-message error">
                  {errore}
                </div>
              )}

              <div className="cal-modal-footer">
                <button
                  type="button"
                  className="cal-btn secondary"
                  onClick={() => setModaleLezione(false)}
                  disabled={operazione}
                >
                  Annulla
                </button>

                <button
                  type="submit"
                  className="cal-btn primary"
                  disabled={operazione}
                >
                  {operazione
                    ? "Salvataggio..."
                    : "Salva lezione"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lezionePresenze && !soloRegistrazioniPercentuale && (
        <div className="cal-modal-overlay">
          <div className="cal-modal">
            <div className="cal-modal-header">
              <div>
                <span className="calendario-kicker">
                  REGISTRAZIONE PRESENZE
                </span>

                <h3>{lezionePresenze.nome_corso}</h3>

                <p>
                  {formattaData(lezionePresenze.data)} ·{" "}
                  {oraBreve(lezionePresenze.ora_inizio)} –{" "}
                  {oraBreve(lezionePresenze.ora_fine)}
                </p>
              </div>

              <button
                className="cal-close"
                onClick={() => setLezionePresenze(null)}
                aria-label="Chiudi"
              >
                <X size={20} />
              </button>
            </div>

            <div className="cal-attendance-section">
              <h4>
                <Users size={17} /> Partecipanti
              </h4>

              <label>
                Numero partecipanti
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={numeroPartecipanti}
                  onChange={(e) =>
                    setNumeroPartecipanti(e.target.value)
                  }
                />
              </label>

              <label>
                Note partecipanti
                <textarea
                  rows={2}
                  value={notePartecipanti}
                  onChange={(e) =>
                    setNotePartecipanti(e.target.value)
                  }
                  placeholder="Note facoltative..."
                />
              </label>
            </div>

            <div className="cal-attendance-section">
              <h4>
                <UserRound size={17} /> Presenza istruttore
              </h4>

              <label>
                Stato
                <select
                  value={statoStaff}
                  onChange={(e) => setStatoStaff(e.target.value)}
                >
                  <option value="presente">Presente</option>
                  <option value="assente">Assente</option>
                </select>
              </label>

              {categoriaDellaDisciplina(
                lezionePresenze.disciplina_id
              ) === "sala_attrezzi" ? (
                <>
                  <label>
                    Orario effettivo della lezione
                    <input
                      type="text"
                      value={`${oraBreve(lezionePresenze.ora_inizio)} – ${oraBreve(lezionePresenze.ora_fine)}`}
                      readOnly
                    />
                  </label>

                  <label>
                    Ore lavorate (calcolo automatico)
                    <input
                      type="text"
                      value={`${formattaNumero(durataOre(lezionePresenze))} ore`}
                      readOnly
                      disabled={statoStaff === "assente"}
                    />
                  </label>

                  <p className="cal-field-note">
                    Per Sala attrezzi le ore vengono calcolate
                    automaticamente in base all'orario della lezione.
                    Non è necessario inserirle manualmente.
                  </p>
                </>
              ) : (
                <label>
                  Ore lavorate
                  <input
                    type="number"
                    min="0"
                    step="0.25"
                    value={oreLavorate}
                    disabled={statoStaff === "assente"}
                    onChange={(e) =>
                      setOreLavorate(e.target.value)
                    }
                  />
                </label>
              )}

              <p className="cal-field-note">
                Il compenso della singola lezione viene calcolato
                automaticamente in base alle regole impostate per
                l'istruttore e ai dati della lezione.
              </p>
            </div>

            {errore && (
              <div className="cal-message error">
                {errore}
              </div>
            )}

            <div className="cal-modal-footer">
              <button
                className="cal-btn secondary"
                onClick={() => setLezionePresenze(null)}
                disabled={operazione}
              >
                Chiudi
              </button>

              <button
                className="cal-btn primary"
                onClick={salvaPresenze}
                disabled={operazione}
              >
                {operazione
                  ? "Salvataggio..."
                  : "Salva presenze"}
              </button>
            </div>
          </div>
        </div>
      )}

      {(operazione || salvataggioOre) && (
        <div className="cal-operation-indicator">
          <LoaderCircle
            size={16}
            className="cal-spinner"
          />
          Operazione in corso...
        </div>
      )}
    </div>
  );
}