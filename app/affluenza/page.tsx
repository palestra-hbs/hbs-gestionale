
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Users,
  CalendarDays,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  BarChart3,
  Trophy,
  Filter,
  X,
  LayoutDashboard,
  FileSpreadsheet,
  FileText,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import "./affluenza.css";

type Categoria =
  | "amministrazione"
  | "pulizie"
  | "beauty_farm"
  | "piscina"
  | "sala_attrezzi"
  | "fitness";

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

type Lezione = {
  id: string;
  disciplina_id: string;
  istruttore_id: string;
  nome_corso: string | null;
  data: string;
  ora_inizio: string;
  ora_fine: string;
  stato: string;
};

type PresenzaCliente = {
  lezione_id: string;
  numero_partecipanti: number | null;
};

type LezioneAffluenza = Lezione & {
  numero_partecipanti: number;
};

type MeseConfronto = {
  chiave: string;
  mese: number;
  anno: number;
  totale: number;
  lezioni: number;
  media: number;
};

type IstruttoreConfronto = {
  id: string;
  nome: string;
  partecipanti: number;
  lezioni: number;
  media: number;
};

const CATEGORIE: { value: Categoria; label: string }[] = [
  { value: "amministrazione", label: "Amministrazione" },
  { value: "pulizie", label: "Pulizie" },
  { value: "beauty_farm", label: "Beauty farm" },
  { value: "piscina", label: "Piscina" },
  { value: "sala_attrezzi", label: "Sala attrezzi" },
  { value: "fitness", label: "Fitness" },
];

const MESI = [
  "Gennaio",
  "Febbraio",
  "Marzo",
  "Aprile",
  "Maggio",
  "Giugno",
  "Luglio",
  "Agosto",
  "Settembre",
  "Ottobre",
  "Novembre",
  "Dicembre",
];

function formattaNumero(value: number) {
  return new Intl.NumberFormat("it-IT", {
    maximumFractionDigits: 1,
  }).format(value);
}

function chiaveMese(anno: number, mese: number) {
  return `${anno}-${String(mese + 1).padStart(2, "0")}`;
}

export default function AffluenzaPage() {
  const supabase = useMemo(() => createClient(), []);
  const oggi = new Date();

  const [mese, setMese] = useState(oggi.getMonth());
  const [anno, setAnno] = useState(oggi.getFullYear());

  const [lezioni, setLezioni] = useState<LezioneAffluenza[]>([]);
  const [discipline, setDiscipline] = useState<Disciplina[]>([]);
  const [istruttori, setIstruttori] = useState<Istruttore[]>([]);

  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [filtroDisciplina, setFiltroDisciplina] = useState("");
  const [filtroIstruttore, setFiltroIstruttore] = useState("");

  // Confronto storico dello stesso istruttore nella stessa disciplina
  const [confrontoIstruttore, setConfrontoIstruttore] = useState("");
  const [confrontoDisciplina, setConfrontoDisciplina] = useState("");
  const [meseGraficoSelezionato, setMeseGraficoSelezionato] =
    useState<string | null>(null);

  // Confronto tra istruttori della stessa disciplina
  const [confrontoIstruttoriMese, setConfrontoIstruttoriMese] =
    useState(oggi.getMonth());
  const [confrontoIstruttoriAnno, setConfrontoIstruttoriAnno] =
    useState(oggi.getFullYear());
  const [confrontoIstruttoriDisciplina, setConfrontoIstruttoriDisciplina] =
    useState("");
  const [istruttoreGraficoSelezionato, setIstruttoreGraficoSelezionato] =
    useState<string | null>(null);

  const [giornoSelezionato, setGiornoSelezionato] =
    useState<string | null>(null);

  const [caricamento, setCaricamento] = useState(true);
  const [errore, setErrore] = useState("");

  const primoGiorno = useMemo(
    () => `${anno}-${String(mese + 1).padStart(2, "0")}-01`,
    [anno, mese]
  );

  const ultimoGiorno = useMemo(
    () =>
      `${anno}-${String(mese + 1).padStart(2, "0")}-${String(
        new Date(anno, mese + 1, 0).getDate()
      ).padStart(2, "0")}`,
    [anno, mese]
  );

 
const caricaDati = useCallback(async () => {
  setCaricamento(true);
  setErrore("");

  try {
    const [lezioniResult, disciplineResult, istruttoriResult] =
      await Promise.all([
        supabase
          .from("lezioni")
          .select(
            "id, disciplina_id, istruttore_id, nome_corso, data, ora_inizio, ora_fine, stato"
          )
          .eq("stato", "completata")
          .order("data", { ascending: true })
          .order("ora_inizio", { ascending: true }),

        supabase
          .from("discipline")
          .select("id, nome, categoria, attiva")
          .order("nome"),

        supabase
          .from("istruttori")
          .select("id, nome, cognome, attivo")
          .order("cognome"),
      ]);

    if (lezioniResult.error) throw lezioniResult.error;
    if (disciplineResult.error) throw disciplineResult.error;
    if (istruttoriResult.error) throw istruttoriResult.error;

    const lezioniCaricate = (lezioniResult.data ?? []) as Lezione[];
    const disciplineCaricate = (disciplineResult.data ?? []) as Disciplina[];
    const istruttoriCaricati = (istruttoriResult.data ?? []) as Istruttore[];

    let presenzeCaricate: PresenzaCliente[] = [];

    if (lezioniCaricate.length > 0) {
      const idsLezioni = lezioniCaricate.map((lezione) => lezione.id);
      const dimensioneGruppo = 100;

      for (let i = 0; i < idsLezioni.length; i += dimensioneGruppo) {
        const gruppo = idsLezioni.slice(i, i + dimensioneGruppo);

        const presenzeResult = await supabase
          .from("presenze_clienti")
          .select("lezione_id, numero_partecipanti")
          .in("lezione_id", gruppo);

        if (presenzeResult.error) throw presenzeResult.error;

        presenzeCaricate.push(
          ...((presenzeResult.data ?? []) as PresenzaCliente[])
        );
      }
    }

    const partecipantiPerLezione = new Map<string, number>();

    presenzeCaricate.forEach((presenza) => {
      const attuale =
        partecipantiPerLezione.get(presenza.lezione_id) ?? 0;

      partecipantiPerLezione.set(
        presenza.lezione_id,
        attuale + Number(presenza.numero_partecipanti ?? 0)
      );
    });

    const lezioniConAffluenza: LezioneAffluenza[] =
      lezioniCaricate.map((lezione) => ({
        ...lezione,
        numero_partecipanti:
          partecipantiPerLezione.get(lezione.id) ?? 0,
      }));

    setLezioni(lezioniConAffluenza);
    setDiscipline(disciplineCaricate);
    setIstruttori(istruttoriCaricati);
  } catch (error) {
    console.error("Errore caricamento affluenza:", error);

    setErrore(
      error instanceof Error
        ? error.message
        : "Non è stato possibile caricare i dati dell'affluenza."
    );
  } finally {
    setCaricamento(false);
  }
}, [supabase]);

useEffect(() => {
  caricaDati();
}, [caricaDati]);

  // Le lezioni del mese selezionato per i riepiloghi generali
  const lezioniDelMese = useMemo(
    () =>
      lezioni.filter(
        (lezione) =>
          lezione.data >= primoGiorno && lezione.data <= ultimoGiorno
      ),
    [lezioni, primoGiorno, ultimoGiorno]
  );

  const disciplineFiltrate = useMemo(() => {
    if (!filtroCategoria) return discipline;

    return discipline.filter(
      (disciplina) => disciplina.categoria === filtroCategoria
    );
  }, [discipline, filtroCategoria]);

  // Discipline svolte dall'istruttore scelto nel confronto storico
  const disciplineConfronto = useMemo(() => {
    if (!confrontoIstruttore) return [];

    const idsDiscipline = new Set(
      lezioni
        .filter((lezione) => lezione.istruttore_id === confrontoIstruttore)
        .map((lezione) => lezione.disciplina_id)
    );

    return discipline.filter((disciplina) =>
      idsDiscipline.has(disciplina.id)
    );
  }, [lezioni, discipline, confrontoIstruttore]);

  // Filtri generali
  const lezioniFiltrate = useMemo(() => {
    return lezioniDelMese.filter((lezione) => {
      const disciplina = discipline.find(
        (item) => item.id === lezione.disciplina_id
      );

      if (filtroCategoria && disciplina?.categoria !== filtroCategoria) {
        return false;
      }

      if (
        filtroDisciplina &&
        lezione.disciplina_id !== filtroDisciplina
      ) {
        return false;
      }

      if (
        filtroIstruttore &&
        lezione.istruttore_id !== filtroIstruttore
      ) {
        return false;
      }

      return true;
    });
  }, [
    lezioniDelMese,
    discipline,
    filtroCategoria,
    filtroDisciplina,
    filtroIstruttore,
  ]);

  // Statistiche generali
  const statistiche = useMemo(() => {
    const partecipanti = lezioniFiltrate.reduce(
      (totale, lezione) => totale + lezione.numero_partecipanti,
      0
    );

    const numeroLezioni = lezioniFiltrate.length;
    const media = numeroLezioni > 0 ? partecipanti / numeroLezioni : 0;

    const disciplineConteggio = new Map<
      string,
      { nome: string; partecipanti: number; lezioni: number }
    >();

    const istruttoriConteggio = new Map<
      string,
      { nome: string; partecipanti: number; lezioni: number }
    >();

    lezioniFiltrate.forEach((lezione) => {
      const disciplina = discipline.find(
        (item) => item.id === lezione.disciplina_id
      );

      const istruttore = istruttori.find(
        (item) => item.id === lezione.istruttore_id
      );

      const nomeDisciplina =
        disciplina?.nome ?? lezione.nome_corso ?? "Disciplina non indicata";

      const nomeIstruttore = istruttore
        ? `${istruttore.nome} ${istruttore.cognome}`
        : "Istruttore non indicato";

      const disciplinaAttuale = disciplineConteggio.get(
        lezione.disciplina_id
      ) ?? {
        nome: nomeDisciplina,
        partecipanti: 0,
        lezioni: 0,
      };

      disciplinaAttuale.partecipanti += lezione.numero_partecipanti;
      disciplinaAttuale.lezioni += 1;
      disciplineConteggio.set(lezione.disciplina_id, disciplinaAttuale);

      const istruttoreAttuale = istruttoriConteggio.get(
        lezione.istruttore_id
      ) ?? {
        nome: nomeIstruttore,
        partecipanti: 0,
        lezioni: 0,
      };

      istruttoreAttuale.partecipanti += lezione.numero_partecipanti;
      istruttoreAttuale.lezioni += 1;
      istruttoriConteggio.set(lezione.istruttore_id, istruttoreAttuale);
    });

    const perDisciplina = Array.from(disciplineConteggio.values()).sort(
      (a, b) => b.partecipanti - a.partecipanti
    );

    const perIstruttore = Array.from(istruttoriConteggio.values()).sort(
      (a, b) => b.partecipanti - a.partecipanti
    );

    const giorniNelMese = new Date(anno, mese + 1, 0).getDate();

    const perGiorno = Array.from({ length: giorniNelMese }, (_, index) => {
      const giorno = index + 1;
      const data = `${anno}-${String(mese + 1).padStart(2, "0")}-${String(
        giorno
      ).padStart(2, "0")}`;

      const partecipantiGiorno = lezioniFiltrate
        .filter((lezione) => lezione.data === data)
        .reduce(
          (totale, lezione) => totale + lezione.numero_partecipanti,
          0
        );

      return {
        giorno,
        data,
        partecipanti: partecipantiGiorno,
      };
    });

    return {
      partecipanti,
      numeroLezioni,
      media,
      perDisciplina,
      perIstruttore,
      perGiorno,
      disciplinaPiuFrequentata: perDisciplina[0] ?? null,
    };
  }, [lezioniFiltrate, discipline, istruttori, anno, mese]);

  // Dettaglio delle discipline per il giorno selezionato
  const dettaglioGiorno = useMemo(() => {
    if (!giornoSelezionato) return null;

    const lezioniGiorno = lezioniFiltrate.filter(
      (lezione) => lezione.data === giornoSelezionato
    );

    if (lezioniGiorno.length === 0) return null;

    const raggruppamento = new Map<
      string,
      { nome: string; partecipanti: number; lezioni: number }
    >();

    lezioniGiorno.forEach((lezione) => {
      const disciplina = discipline.find(
        (item) => item.id === lezione.disciplina_id
      );

      const nome =
        disciplina?.nome ?? lezione.nome_corso ?? "Non specificata";

      const attuale = raggruppamento.get(lezione.disciplina_id) ?? {
        nome,
        partecipanti: 0,
        lezioni: 0,
      };

      attuale.partecipanti += lezione.numero_partecipanti;
      attuale.lezioni += 1;

      raggruppamento.set(lezione.disciplina_id, attuale);
    });

    const disciplineGiorno = Array.from(raggruppamento.values()).sort(
      (a, b) => b.partecipanti - a.partecipanti
    );

    return {
      totale: lezioniGiorno.reduce(
        (totale, lezione) => totale + lezione.numero_partecipanti,
        0
      ),
      numeroLezioni: lezioniGiorno.length,
      discipline: disciplineGiorno,
    };
  }, [giornoSelezionato, lezioniFiltrate, discipline]);

  // Confronto mensile dello stesso istruttore e della stessa disciplina
  const confrontoMensile = useMemo<MeseConfronto[]>(() => {
    if (!confrontoIstruttore || !confrontoDisciplina) return [];

    const lezioniConfronto = lezioni.filter(
      (lezione) =>
        lezione.istruttore_id === confrontoIstruttore &&
        lezione.disciplina_id === confrontoDisciplina
    );

    const raggruppamento = new Map<
      string,
      { anno: number; mese: number; totale: number; lezioni: number }
    >();

    lezioniConfronto.forEach((lezione) => {
      const data = new Date(`${lezione.data}T12:00:00`);
      const annoLezione = data.getFullYear();
      const meseLezione = data.getMonth();
      const chiave = chiaveMese(annoLezione, meseLezione);

      const gruppo = raggruppamento.get(chiave) ?? {
        anno: annoLezione,
        mese: meseLezione,
        totale: 0,
        lezioni: 0,
      };

      gruppo.totale += lezione.numero_partecipanti;
      gruppo.lezioni += 1;

      raggruppamento.set(chiave, gruppo);
    });

    return Array.from(raggruppamento.entries())
      .map(([chiave, gruppo]) => ({
        chiave,
        mese: gruppo.mese,
        anno: gruppo.anno,
        totale: gruppo.totale,
        lezioni: gruppo.lezioni,
        media: gruppo.lezioni > 0 ? gruppo.totale / gruppo.lezioni : 0,
      }))
      .sort((a, b) => b.anno - a.anno || b.mese - a.mese);
  }, [lezioni, confrontoIstruttore, confrontoDisciplina]);

  // Anni disponibili per il nuovo confronto
  const anniDisponibiliConfronto = useMemo(() => {
    const anni = new Set<number>([oggi.getFullYear()]);

    lezioni.forEach((lezione) => {
      const annoLezione = Number(lezione.data.slice(0, 4));
      if (Number.isFinite(annoLezione)) anni.add(annoLezione);
    });

    return Array.from(anni).sort((a, b) => b - a);
  }, [lezioni, oggi]);

  // Discipline effettivamente svolte nel mese e anno selezionati
  const disciplineConfrontoIstruttori = useMemo(() => {
    const inizio = `${confrontoIstruttoriAnno}-${String(
      confrontoIstruttoriMese + 1
    ).padStart(2, "0")}-01`;

    const fine = `${confrontoIstruttoriAnno}-${String(
      confrontoIstruttoriMese + 1
    ).padStart(2, "0")}-${String(
      new Date(
        confrontoIstruttoriAnno,
        confrontoIstruttoriMese + 1,
        0
      ).getDate()
    ).padStart(2, "0")}`;

    const idsDiscipline = new Set(
      lezioni
        .filter(
          (lezione) => lezione.data >= inizio && lezione.data <= fine
        )
        .map((lezione) => lezione.disciplina_id)
    );

    return discipline
      .filter((disciplina) => idsDiscipline.has(disciplina.id))
      .sort((a, b) => a.nome.localeCompare(b.nome, "it"));
  }, [
    lezioni,
    discipline,
    confrontoIstruttoriMese,
    confrontoIstruttoriAnno,
  ]);

  // Confronto tra tutti gli istruttori della disciplina selezionata
  const confrontoTraIstruttori = useMemo<IstruttoreConfronto[]>(() => {
    if (!confrontoIstruttoriDisciplina) return [];

    const inizio = `${confrontoIstruttoriAnno}-${String(
      confrontoIstruttoriMese + 1
    ).padStart(2, "0")}-01`;

    const fine = `${confrontoIstruttoriAnno}-${String(
      confrontoIstruttoriMese + 1
    ).padStart(2, "0")}-${String(
      new Date(
        confrontoIstruttoriAnno,
        confrontoIstruttoriMese + 1,
        0
      ).getDate()
    ).padStart(2, "0")}`;

    const raggruppamento = new Map<
      string,
      { partecipanti: number; lezioni: number }
    >();

    lezioni
      .filter(
        (lezione) =>
          lezione.disciplina_id === confrontoIstruttoriDisciplina &&
          lezione.data >= inizio &&
          lezione.data <= fine
      )
      .forEach((lezione) => {
        const attuale = raggruppamento.get(lezione.istruttore_id) ?? {
          partecipanti: 0,
          lezioni: 0,
        };

        attuale.partecipanti += lezione.numero_partecipanti;
        attuale.lezioni += 1;

        raggruppamento.set(lezione.istruttore_id, attuale);
      });

    return Array.from(raggruppamento.entries())
      .map(([id, dati]) => {
        const istruttore = istruttori.find((item) => item.id === id);

        return {
          id,
          nome: istruttore
            ? `${istruttore.nome} ${istruttore.cognome}`
            : "Istruttore non indicato",
          partecipanti: dati.partecipanti,
          lezioni: dati.lezioni,
          media:
            dati.lezioni > 0 ? dati.partecipanti / dati.lezioni : 0,
        };
      })
      .sort((a, b) => b.media - a.media);
  }, [
    lezioni,
    istruttori,
    confrontoIstruttoriDisciplina,
    confrontoIstruttoriMese,
    confrontoIstruttoriAnno,
  ]);

  // Il grafico usa la media, non il totale dei partecipanti
  const massimoConfrontoIstruttori = Math.max(
    1,
    ...confrontoTraIstruttori.map((item) => item.media)
  );

  const istruttoreSelezionato = confrontoTraIstruttori.find(
    (item) => item.id === istruttoreGraficoSelezionato
  );

  const massimoGiornaliero = Math.max(
    1,
    ...statistiche.perGiorno.map((giorno) => giorno.partecipanti)
  );

  const massimoDisciplina = Math.max(
    1,
    ...statistiche.perDisciplina.map((item) => item.partecipanti)
  );

  const massimoIstruttore = Math.max(
    1,
    ...statistiche.perIstruttore.map((item) => item.partecipanti)
  );

  const cambiaMese = (direzione: number) => {
    const nuovaData = new Date(anno, mese + direzione, 1);
    setMese(nuovaData.getMonth());
    setAnno(nuovaData.getFullYear());
    setGiornoSelezionato(null);
  };

  const resetFiltri = () => {
    setFiltroCategoria("");
    setFiltroDisciplina("");
    setFiltroIstruttore("");
    setGiornoSelezionato(null);
  };

  const cambiaIstruttoreConfronto = (id: string) => {
    setConfrontoIstruttore(id);
    setConfrontoDisciplina("");
    setMeseGraficoSelezionato(null);
  };

  const cambiaDisciplinaConfronto = (id: string) => {
    setConfrontoDisciplina(id);
    setMeseGraficoSelezionato(null);
  };

  const toggleMeseGrafico = (chiave: string) => {
    setMeseGraficoSelezionato((attuale) =>
      attuale === chiave ? null : chiave
    );
  };

  const meseSelezionato = confrontoMensile.find(
    (item) => item.chiave === meseGraficoSelezionato
  );

  const toggleGiorno = (data: string) => {
    setGiornoSelezionato((attuale) => (attuale === data ? null : data));
  };

  const cambiaMeseConfrontoIstruttori = (nuovoMese: number) => {
    setConfrontoIstruttoriMese(nuovoMese);
    setConfrontoIstruttoriDisciplina("");
    setIstruttoreGraficoSelezionato(null);
  };

  const cambiaAnnoConfrontoIstruttori = (nuovoAnno: number) => {
    setConfrontoIstruttoriAnno(nuovoAnno);
    setConfrontoIstruttoriDisciplina("");
    setIstruttoreGraficoSelezionato(null);
  };

  const cambiaDisciplinaConfrontoIstruttori = (id: string) => {
    setConfrontoIstruttoriDisciplina(id);
    setIstruttoreGraficoSelezionato(null);
  };

  const toggleIstruttoreGrafico = (id: string) => {
    setIstruttoreGraficoSelezionato((attuale) =>
      attuale === id ? null : id
    );
  };

  // DATI E FILTRI PER LE ESPORTAZIONI

  const nomeCategoriaEsportazione =
    CATEGORIE.find((item) => item.value === filtroCategoria)?.label ??
    "Tutte le categorie";

  const nomeDisciplinaFiltro =
    discipline.find((item) => item.id === filtroDisciplina)?.nome ??
    "Tutte le discipline";

  const nomeIstruttoreFiltro = filtroIstruttore
    ? (() => {
        const item = istruttori.find(
          (istruttore) => istruttore.id === filtroIstruttore
        );
        return item ? `${item.nome} ${item.cognome}` : "Istruttore";
      })()
    : "Tutti gli istruttori";

  const nomeIstruttoreStorico = istruttori.find(
    (item) => item.id === confrontoIstruttore
  );

  const nomeDisciplinaStorica = discipline.find(
    (item) => item.id === confrontoDisciplina
  );

  const nomeDisciplinaConfronto = discipline.find(
    (item) => item.id === confrontoIstruttoriDisciplina
  );

  function dataEsportazione() {
    return new Date().toISOString().slice(0, 10);
  }

  function nomeFileEsportazione(estensione: string) {
    return `HBS_Affluenza_${anno}_${String(mese + 1).padStart(
      2,
      "0"
    )}_${dataEsportazione()}.${estensione}`;
  }

  // ESPORTAZIONE EXCEL - TUTTA LA PAGINA

  function esportaExcel() {
    try {
      const workbook = XLSX.utils.book_new();

      // FOGLIO 1 - RIEPILOGO
      const righeRiepilogo = [
        ["HBS - HEART BEAT SPORT"],
        ["REPORT AFFLUENZA E STATISTICHE"],
        ["Periodo analizzato", `${MESI[mese]} ${anno}`],
        ["Categoria", nomeCategoriaEsportazione],
        ["Disciplina", nomeDisciplinaFiltro],
        ["Istruttore", nomeIstruttoreFiltro],
        [],
        ["RIEPILOGO GENERALE"],
        ["Partecipanti totali", statistiche.partecipanti],
        ["Lezioni completate", statistiche.numeroLezioni],
        ["Media partecipanti per lezione", Number(statistiche.media.toFixed(2))],
        [
          "Disciplina più frequentata",
          statistiche.disciplinaPiuFrequentata?.nome ?? "—",
        ],
        [
          "Partecipanti disciplina più frequentata",
          statistiche.disciplinaPiuFrequentata?.partecipanti ?? 0,
        ],
        [],
        ["CONFRONTO STORICO"],
        [
          "Istruttore",
          nomeIstruttoreStorico
            ? `${nomeIstruttoreStorico.nome} ${nomeIstruttoreStorico.cognome}`
            : "Non selezionato",
        ],
        ["Disciplina", nomeDisciplinaStorica?.nome ?? "Non selezionata"],
        ["Mesi disponibili", confrontoMensile.length],
        [],
        ["CONFRONTO TRA ISTRUTTORI"],
        [
          "Periodo",
          `${MESI[confrontoIstruttoriMese]} ${confrontoIstruttoriAnno}`,
        ],
        ["Disciplina", nomeDisciplinaConfronto?.nome ?? "Non selezionata"],
        ["Istruttori coinvolti", confrontoTraIstruttori.length],
      ];

      const foglioRiepilogo = XLSX.utils.aoa_to_sheet(righeRiepilogo);
      foglioRiepilogo["!cols"] = [
        { wch: 38 },
        { wch: 34 },
      ];

      XLSX.utils.book_append_sheet(
        workbook,
        foglioRiepilogo,
        "Riepilogo"
      );

      // FOGLIO 2 - AFFLUENZA GIORNALIERA
      const righeGiornaliere = [
        ["Giorno", "Data", "Partecipanti"],
        ...statistiche.perGiorno.map((item) => [
          item.giorno,
          item.data,
          item.partecipanti,
        ]),
      ];

      const foglioGiornaliero = XLSX.utils.aoa_to_sheet(righeGiornaliere);
      foglioGiornaliero["!cols"] = [
        { wch: 12 },
        { wch: 16 },
        { wch: 18 },
      ];

      XLSX.utils.book_append_sheet(
        workbook,
        foglioGiornaliero,
        "Affluenza giornaliera"
      );

      // FOGLIO 3 - AFFLUENZA PER DISCIPLINA
      const righeDiscipline = [
        ["Posizione", "Disciplina", "Partecipanti", "Lezioni", "Media"],
        ...statistiche.perDisciplina.map((item, index) => [
          index + 1,
          item.nome,
          item.partecipanti,
          item.lezioni,
          Number(
            (item.lezioni > 0
              ? item.partecipanti / item.lezioni
              : 0
            ).toFixed(2)
          ),
        ]),
      ];

      const foglioDiscipline = XLSX.utils.aoa_to_sheet(righeDiscipline);
      foglioDiscipline["!cols"] = [
        { wch: 12 },
        { wch: 30 },
        { wch: 18 },
        { wch: 14 },
        { wch: 14 },
      ];

      XLSX.utils.book_append_sheet(
        workbook,
        foglioDiscipline,
        "Per disciplina"
      );

      // FOGLIO 4 - AFFLUENZA PER ISTRUTTORE
      const righeIstruttori = [
        ["Posizione", "Istruttore", "Partecipanti", "Lezioni", "Media"],
        ...statistiche.perIstruttore.map((item, index) => [
          index + 1,
          item.nome,
          item.partecipanti,
          item.lezioni,
          Number(
            (item.lezioni > 0
              ? item.partecipanti / item.lezioni
              : 0
            ).toFixed(2)
          ),
        ]),
      ];

      const foglioIstruttori = XLSX.utils.aoa_to_sheet(righeIstruttori);
      foglioIstruttori["!cols"] = [
        { wch: 12 },
        { wch: 32 },
        { wch: 18 },
        { wch: 14 },
        { wch: 14 },
      ];

      XLSX.utils.book_append_sheet(
        workbook,
        foglioIstruttori,
        "Per istruttore"
      );

      // FOGLIO 5 - CONFRONTO STORICO
      const righeStorico = [
        ["CONFRONTO STORICO MENSILE"],
        [
          "Istruttore",
          nomeIstruttoreStorico
            ? `${nomeIstruttoreStorico.nome} ${nomeIstruttoreStorico.cognome}`
            : "Non selezionato",
        ],
        ["Disciplina", nomeDisciplinaStorica?.nome ?? "Non selezionata"],
        [],
        ["Mese", "Anno", "Partecipanti", "Lezioni", "Media per lezione"],
        ...(confrontoMensile.length > 0
          ? confrontoMensile
              .slice()
              .reverse()
              .map((item) => [
                MESI[item.mese],
                item.anno,
                item.totale,
                item.lezioni,
                Number(item.media.toFixed(2)),
              ])
          : [["Nessun confronto disponibile", "", "", "", ""]]),
      ];

      const foglioStorico = XLSX.utils.aoa_to_sheet(righeStorico);
      foglioStorico["!cols"] = [
        { wch: 28 },
        { wch: 14 },
        { wch: 18 },
        { wch: 14 },
        { wch: 22 },
      ];

      XLSX.utils.book_append_sheet(
        workbook,
        foglioStorico,
        "Confronto storico"
      );

      // FOGLIO 6 - CONFRONTO TRA ISTRUTTORI
      const righeConfrontoIstruttori = [
        ["CONFRONTO TRA ISTRUTTORI DELLA STESSA DISCIPLINA"],
        [
          "Periodo",
          `${MESI[confrontoIstruttoriMese]} ${confrontoIstruttoriAnno}`,
        ],
        ["Disciplina", nomeDisciplinaConfronto?.nome ?? "Non selezionata"],
        [],
        ["Posizione", "Istruttore", "Partecipanti", "Lezioni", "Media per lezione"],
        ...(confrontoTraIstruttori.length > 0
          ? confrontoTraIstruttori.map((item, index) => [
              index + 1,
              item.nome,
              item.partecipanti,
              item.lezioni,
              Number(item.media.toFixed(2)),
            ])
          : [["", "Nessun confronto disponibile", "", "", ""]]),
      ];

      const foglioConfrontoIstruttori = XLSX.utils.aoa_to_sheet(
        righeConfrontoIstruttori
      );

      foglioConfrontoIstruttori["!cols"] = [
        { wch: 12 },
        { wch: 32 },
        { wch: 18 },
        { wch: 14 },
        { wch: 22 },
      ];

      XLSX.utils.book_append_sheet(
        workbook,
        foglioConfrontoIstruttori,
        "Confronto istruttori"
      );

      XLSX.writeFile(workbook, nomeFileEsportazione("xlsx"));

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

  // ESPORTAZIONE PDF - TUTTA LA PAGINA

  function esportaPDF() {
    try {
      const documento = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      const larghezza = documento.internal.pageSize.getWidth();
      const altezza = documento.internal.pageSize.getHeight();

      documento.setFont("helvetica", "bold");
      documento.setFontSize(19);
      documento.setTextColor(32, 32, 32);
      documento.text("HBS - HEART BEAT SPORT", 14, 16);

      documento.setFontSize(13);
      documento.setTextColor(224, 0, 27);
      documento.text("Report affluenza e statistiche", 14, 24);

      documento.setFont("helvetica", "normal");
      documento.setFontSize(9);
      documento.setTextColor(80, 80, 80);
      documento.text(`Periodo: ${MESI[mese]} ${anno}`, 14, 31);
      documento.text(`Categoria: ${nomeCategoriaEsportazione}`, 14, 37);
      documento.text(`Disciplina: ${nomeDisciplinaFiltro}`, 14, 43);
      documento.text(`Istruttore: ${nomeIstruttoreFiltro}`, 14, 49);

      documento.setDrawColor(224, 0, 27);
      documento.setLineWidth(0.7);
      documento.line(14, 54, larghezza - 14, 54);

      documento.setFont("helvetica", "bold");
      documento.setFontSize(12);
      documento.setTextColor(32, 32, 32);
      documento.text("Riepilogo generale", 14, 63);

      autoTable(documento, {
        startY: 68,
        head: [["Indicatore", "Valore"]],
        body: [
          ["Partecipanti totali", formattaNumero(statistiche.partecipanti)],
          ["Lezioni completate", String(statistiche.numeroLezioni)],
          ["Media partecipanti per lezione", formattaNumero(statistiche.media)],
          [
            "Disciplina più frequentata",
            statistiche.disciplinaPiuFrequentata?.nome ?? "—",
          ],
          [
            "Partecipanti disciplina più frequentata",
            formattaNumero(
              statistiche.disciplinaPiuFrequentata?.partecipanti ?? 0
            ),
          ],
        ],
        theme: "grid",
        headStyles: {
          fillColor: [224, 0, 27],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },
        alternateRowStyles: {
          fillColor: [245, 245, 245],
        },
        styles: {
          font: "helvetica",
          fontSize: 9,
          cellPadding: 3,
        },
        margin: { left: 14, right: 14 },
      });

      let posizione = (
        documento as jsPDF & {
          lastAutoTable?: { finalY: number };
        }
      ).lastAutoTable?.finalY ?? 100;

      // AFFLUENZA GIORNALIERA
      documento.addPage();

      documento.setFont("helvetica", "bold");
      documento.setFontSize(13);
      documento.setTextColor(32, 32, 32);
      documento.text("Affluenza giornaliera", 14, 16);

      autoTable(documento, {
        startY: 22,
        head: [["Giorno", "Data", "Partecipanti"]],
        body: statistiche.perGiorno.map((item) => [
          String(item.giorno),
          item.data,
          formattaNumero(item.partecipanti),
        ]),
        theme: "grid",
        headStyles: {
          fillColor: [224, 0, 27],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },
        alternateRowStyles: {
          fillColor: [245, 245, 245],
        },
        styles: {
          font: "helvetica",
          fontSize: 8,
          cellPadding: 2.5,
        },
        margin: { left: 14, right: 14 },
      });

      // AFFLUENZA PER DISCIPLINA
      documento.addPage();

      documento.setFont("helvetica", "bold");
      documento.setFontSize(13);
      documento.setTextColor(32, 32, 32);
      documento.text("Affluenza per disciplina", 14, 16);

      autoTable(documento, {
        startY: 22,
        head: [[
          "Posizione",
          "Disciplina",
          "Partecipanti",
          "Lezioni",
          "Media per lezione",
        ]],
        body: statistiche.perDisciplina.map((item, index) => [
          String(index + 1),
          item.nome,
          formattaNumero(item.partecipanti),
          String(item.lezioni),
          formattaNumero(
            item.lezioni > 0 ? item.partecipanti / item.lezioni : 0
          ),
        ]),
        theme: "grid",
        headStyles: {
          fillColor: [224, 0, 27],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },
        alternateRowStyles: {
          fillColor: [245, 245, 245],
        },
        styles: {
          font: "helvetica",
          fontSize: 8,
          cellPadding: 3,
        },
        margin: { left: 14, right: 14 },
      });

      // AFFLUENZA PER ISTRUTTORE
      documento.addPage();

      documento.setFont("helvetica", "bold");
      documento.setFontSize(13);
      documento.setTextColor(32, 32, 32);
      documento.text("Affluenza per istruttore", 14, 16);

      autoTable(documento, {
        startY: 22,
        head: [[
          "Posizione",
          "Istruttore",
          "Partecipanti",
          "Lezioni",
          "Media per lezione",
        ]],
        body: statistiche.perIstruttore.map((item, index) => [
          String(index + 1),
          item.nome,
          formattaNumero(item.partecipanti),
          String(item.lezioni),
          formattaNumero(
            item.lezioni > 0 ? item.partecipanti / item.lezioni : 0
          ),
        ]),
        theme: "grid",
        headStyles: {
          fillColor: [224, 0, 27],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },
        alternateRowStyles: {
          fillColor: [245, 245, 245],
        },
        styles: {
          font: "helvetica",
          fontSize: 8,
          cellPadding: 3,
        },
        margin: { left: 14, right: 14 },
      });

      // CONFRONTO STORICO
      documento.addPage();

      documento.setFont("helvetica", "bold");
      documento.setFontSize(13);
      documento.setTextColor(32, 32, 32);
      documento.text("Confronto affluenza mensile", 14, 16);

      documento.setFont("helvetica", "normal");
      documento.setFontSize(9);
      documento.setTextColor(70, 70, 70);

      documento.text(
        `Istruttore: ${
          nomeIstruttoreStorico
            ? `${nomeIstruttoreStorico.nome} ${nomeIstruttoreStorico.cognome}`
            : "Non selezionato"
        }`,
        14,
        23
      );

      documento.text(
        `Disciplina: ${nomeDisciplinaStorica?.nome ?? "Non selezionata"}`,
        14,
        29
      );

      autoTable(documento, {
        startY: 35,
        head: [[
          "Mese",
          "Anno",
          "Partecipanti",
          "Lezioni",
          "Media per lezione",
        ]],
        body:
          confrontoMensile.length > 0
            ? confrontoMensile
                .slice()
                .reverse()
                .map((item) => [
                  MESI[item.mese],
                  String(item.anno),
                  formattaNumero(item.totale),
                  String(item.lezioni),
                  formattaNumero(item.media),
                ])
            : [["—", "—", "Nessun dato disponibile", "—", "—"]],
        theme: "grid",
        headStyles: {
          fillColor: [224, 0, 27],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },
        alternateRowStyles: {
          fillColor: [245, 245, 245],
        },
        styles: {
          font: "helvetica",
          fontSize: 8,
          cellPadding: 3,
        },
        margin: { left: 14, right: 14 },
      });

      posizione = (
        documento as jsPDF & {
          lastAutoTable?: { finalY: number };
        }
      ).lastAutoTable?.finalY ?? 60;

      if (confrontoMensile.length > 0) {
        documento.setFont("helvetica", "bold");
        documento.setFontSize(9);
        documento.setTextColor(32, 32, 32);
        documento.text(
          `Totale storico partecipanti: ${formattaNumero(
            confrontoMensile.reduce(
              (totale, item) => totale + item.totale,
              0
            )
          )}`,
          14,
          Math.min(posizione + 9, altezza - 15)
        );
      }

      // CONFRONTO TRA ISTRUTTORI
      documento.addPage();

      documento.setFont("helvetica", "bold");
      documento.setFontSize(13);
      documento.setTextColor(32, 32, 32);
      documento.text(
        "Confronto tra istruttori della stessa disciplina",
        14,
        16
      );

      documento.setFont("helvetica", "normal");
      documento.setFontSize(9);
      documento.setTextColor(70, 70, 70);

      documento.text(
        `Periodo: ${MESI[confrontoIstruttoriMese]} ${confrontoIstruttoriAnno}`,
        14,
        23
      );

      documento.text(
        `Disciplina: ${nomeDisciplinaConfronto?.nome ?? "Non selezionata"}`,
        14,
        29
      );

      autoTable(documento, {
        startY: 35,
        head: [[
          "Posizione",
          "Istruttore",
          "Partecipanti",
          "Lezioni",
          "Media per lezione",
        ]],
        body:
          confrontoTraIstruttori.length > 0
            ? confrontoTraIstruttori.map((item, index) => [
                String(index + 1),
                item.nome,
                formattaNumero(item.partecipanti),
                String(item.lezioni),
                formattaNumero(item.media),
              ])
            : [["—", "Nessun dato disponibile", "—", "—", "—"]],
        theme: "grid",
        headStyles: {
          fillColor: [224, 0, 27],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },
        alternateRowStyles: {
          fillColor: [245, 245, 245],
        },
        styles: {
          font: "helvetica",
          fontSize: 8,
          cellPadding: 3,
        },
        margin: { left: 14, right: 14 },
      });

      // PIEDE DI PAGINA SU TUTTE LE PAGINE
      const numeroPagine = documento.getNumberOfPages();

      for (let pagina = 1; pagina <= numeroPagine; pagina++) {
        documento.setPage(pagina);

        documento.setDrawColor(220, 220, 220);
        documento.setLineWidth(0.3);
        documento.line(14, altezza - 12, larghezza - 14, altezza - 12);

        documento.setFont("helvetica", "normal");
        documento.setFontSize(8);
        documento.setTextColor(120, 120, 120);

        documento.text(
          `HBS - Affluenza ${MESI[mese]} ${anno}`,
          14,
          altezza - 7
        );

        documento.text(
          `Pagina ${pagina} di ${numeroPagine}`,
          larghezza - 14,
          altezza - 7,
          { align: "right" }
        );
      }

      documento.save(nomeFileEsportazione("pdf"));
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

  return (
    <main className="aff-page">
      <header className="aff-header">
        <div className="aff-header-left">
          <div className="aff-page-logo">
            <img src="/images/logo-hbs.png" alt="Logo HBS" />
          </div>

          <div className="aff-header-content">
            <span className="aff-eyebrow">ANALISI E REPORT</span>
            <h1>Affluenza e statistiche</h1>
            <p>
              Analizza la partecipazione alle lezioni e confronta i risultati
              di discipline e istruttori.
            </p>
          </div>
        </div>

        <div className="aff-header-actions">
          <Link href="/" className="aff-dashboard-btn">
            <LayoutDashboard size={16} />
            Dashboard
          </Link>

          <button
            type="button"
            className="aff-export-pdf-btn"
            onClick={esportaPDF}
            disabled={caricamento}
          >
            <FileText size={16} />
            Esporta PDF
          </button>

          <button
            type="button"
            className="aff-export-excel-btn"
            onClick={esportaExcel}
            disabled={caricamento}
          >
            <FileSpreadsheet size={16} />
            Esporta Excel
          </button>

          <button
            type="button"
            className="aff-refresh-btn"
            onClick={caricaDati}
            disabled={caricamento}
          >
            <RefreshCw
              size={16}
              className={caricamento ? "aff-spin" : ""}
            />
            Aggiorna dati
          </button>
        </div>
      </header>

      <section className="aff-periodo">
        <div className="aff-periodo-label">
          <CalendarDays size={18} />
          <span>Periodo di analisi</span>
        </div>

        <div className="aff-periodo-controls">
          <button
            type="button"
            onClick={() => cambiaMese(-1)}
            aria-label="Mese precedente"
          >
            <ChevronLeft size={19} />
          </button>

          <strong>
            {MESI[mese]} {anno}
          </strong>

          <button
            type="button"
            onClick={() => cambiaMese(1)}
            aria-label="Mese successivo"
          >
            <ChevronRight size={19} />
          </button>
        </div>
      </section>

      <section className="aff-filters">
        <div className="aff-filter-title">
          <Filter size={17} />
          <strong>Filtra i risultati</strong>
        </div>

        <div className="aff-filter-fields">
          <label>
            <span>Categoria</span>
            <select
              value={filtroCategoria}
              onChange={(event) => {
                setFiltroCategoria(event.target.value);
                setFiltroDisciplina("");
                setGiornoSelezionato(null);
              }}
            >
              <option value="">Tutte le categorie</option>
              {CATEGORIE.map((categoria) => (
                <option key={categoria.value} value={categoria.value}>
                  {categoria.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Disciplina</span>
            <select
              value={filtroDisciplina}
              onChange={(event) => {
                setFiltroDisciplina(event.target.value);
                setGiornoSelezionato(null);
              }}
            >
              <option value="">Tutte le discipline</option>
              {disciplineFiltrate.map((disciplina) => (
                <option key={disciplina.id} value={disciplina.id}>
                  {disciplina.nome}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Istruttore</span>
            <select
              value={filtroIstruttore}
              onChange={(event) => {
                setFiltroIstruttore(event.target.value);
                setGiornoSelezionato(null);
              }}
            >
              <option value="">Tutti gli istruttori</option>
              {istruttori
                .filter((istruttore) => istruttore.attivo)
                .map((istruttore) => (
                  <option key={istruttore.id} value={istruttore.id}>
                    {istruttore.nome} {istruttore.cognome}
                  </option>
                ))}
            </select>
          </label>

          {(filtroCategoria || filtroDisciplina || filtroIstruttore) && (
            <button
              type="button"
              className="aff-reset-btn"
              onClick={resetFiltri}
            >
              <X size={15} />
              Azzera filtri
            </button>
          )}
        </div>
      </section>

      {errore && (
        <div className="aff-alert-error">
          <Activity size={17} />
          <span>{errore}</span>
          <button type="button" onClick={caricaDati}>
            Riprova
          </button>
        </div>
      )}

      {caricamento ? (
        <div className="aff-loading">
          <RefreshCw size={22} className="aff-spin" />
          <span>Caricamento delle statistiche...</span>
        </div>
      ) : (
        <>
          <section className="aff-summary">
            <article className="aff-summary-card">
              <div className="aff-summary-icon blue">
                <Users size={21} />
              </div>
              <div>
                <span>Partecipanti totali</span>
                <strong>{formattaNumero(statistiche.partecipanti)}</strong>
                <small>Nel periodo selezionato</small>
              </div>
            </article>

            <article className="aff-summary-card">
              <div className="aff-summary-icon green">
                <CalendarDays size={21} />
              </div>
              <div>
                <span>Lezioni svolte</span>
                <strong>{formattaNumero(statistiche.numeroLezioni)}</strong>
                <small>Lezioni completate</small>
              </div>
            </article>

            <article className="aff-summary-card">
              <div className="aff-summary-icon orange">
                <TrendingUp size={21} />
              </div>
              <div>
                <span>Media partecipanti</span>
                <strong>{formattaNumero(statistiche.media)}</strong>
                <small>Per lezione completata</small>
              </div>
            </article>

            <article className="aff-summary-card">
              <div className="aff-summary-icon violet">
                <Trophy size={21} />
              </div>
              <div>
                <span>Disciplina più frequentata</span>
                <strong className="aff-summary-name">
                  {statistiche.disciplinaPiuFrequentata?.nome ?? "—"}
                </strong>
                <small>
                  {statistiche.disciplinaPiuFrequentata
                    ? `${formattaNumero(
                        statistiche.disciplinaPiuFrequentata.partecipanti
                      )} partecipanti`
                    : "Nessun dato disponibile"}
                </small>
              </div>
            </article>
          </section>

          {statistiche.numeroLezioni === 0 ? (
            <section className="aff-empty">
              <div className="aff-empty-icon">
                <BarChart3 size={27} />
              </div>
              <h2>Nessun dato disponibile</h2>
              <p>
                Non risultano lezioni completate nel periodo e con i filtri
                selezionati. Quando registrerai le presenze, qui compariranno
                le relative statistiche.
              </p>
            </section>
          ) : (
            <>
              <section className="aff-panel">
                <div className="aff-panel-heading">
                  <div>
                    <h2>Andamento dell'affluenza</h2>
                    <p>Partecipanti registrati per ogni giorno del mese</p>
                  </div>
                  <span className="aff-panel-badge">
                    {MESI[mese]} {anno}
                  </span>
                </div>

                <div className="aff-daily-chart">
                  {statistiche.perGiorno.map((giorno) => {
                    const altezza =
                      giorno.partecipanti > 0
                        ? Math.max(
                            4,
                            (giorno.partecipanti / massimoGiornaliero) * 100
                          )
                        : 0;

                    const selezionato = giornoSelezionato === giorno.data;

                    return (
                      <button
                        type="button"
                        className={`aff-day-column ${
                          selezionato ? "selected" : ""
                        }`}
                        key={giorno.data}
                        onClick={() => toggleGiorno(giorno.data)}
                        title={`${giorno.giorno} ${MESI[mese]}: ${giorno.partecipanti} partecipanti. Clicca per il dettaglio.`}
                        aria-pressed={selezionato}
                      >
                        <span className="aff-day-value">
                          {giorno.partecipanti > 0
                            ? giorno.partecipanti
                            : ""}
                        </span>

                        <span className="aff-day-bar-area">
                          <span
                            className={`aff-day-bar ${
                              giorno.partecipanti > 0 ? "active" : ""
                            }`}
                            style={{ height: `${altezza}%` }}
                          />
                        </span>

                        <span className="aff-day-label">
                          {giorno.giorno}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="aff-chart-legend">
                  <span />
                  Partecipanti registrati
                  <small>Clicca su un giorno per vedere le discipline</small>
                </div>

                {dettaglioGiorno && giornoSelezionato && (
                  <div className="aff-day-detail">
                    <div className="aff-day-detail-header">
                      <div>
                        <span>Dettaglio affluenza del</span>
                        <h3>
                          {new Date(
                            `${giornoSelezionato}T12:00:00`
                          ).toLocaleDateString("it-IT", {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                          })}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => setGiornoSelezionato(null)}
                        aria-label="Chiudi dettaglio"
                      >
                        <X size={17} />
                      </button>
                    </div>

                    <div className="aff-day-detail-summary">
                      <div>
                        <span>Partecipanti totali</span>
                        <strong>
                          {formattaNumero(dettaglioGiorno.totale)}
                        </strong>
                      </div>

                      <div>
                        <span>Lezioni svolte</span>
                        <strong>{dettaglioGiorno.numeroLezioni}</strong>
                      </div>

                      <div>
                        <span>Discipline</span>
                        <strong>{dettaglioGiorno.discipline.length}</strong>
                      </div>
                    </div>

                    <div className="aff-day-detail-list">
                      {dettaglioGiorno.discipline.map((item) => (
                        <div
                          className="aff-day-detail-item"
                          key={item.nome}
                        >
                          <div className="aff-day-detail-name">
                            <strong>{item.nome}</strong>
                            <span>
                              {item.lezioni}{" "}
                              {item.lezioni === 1 ? "lezione" : "lezioni"}
                            </span>
                          </div>

                          <div className="aff-day-detail-value">
                            <strong>
                              {formattaNumero(item.partecipanti)}
                            </strong>
                            <span>partecipanti</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <div className="aff-charts-grid">
                <section className="aff-panel">
                  <div className="aff-panel-heading">
                    <div>
                      <h2>Affluenza per disciplina</h2>
                      <p>Totale partecipanti per disciplina</p>
                    </div>
                    <span className="aff-count">
                      {statistiche.perDisciplina.length} discipline
                    </span>
                  </div>

                  {statistiche.perDisciplina.length === 0 ? (
                    <p className="aff-no-data">Nessun dato disponibile.</p>
                  ) : (
                    <div className="aff-ranking-list">
                      {statistiche.perDisciplina.map((item, index) => (
                        <div className="aff-ranking-item" key={item.nome}>
                          <div className="aff-ranking-top">
                            <div className="aff-ranking-name">
                              <span className="aff-ranking-position">
                                {index + 1}
                              </span>
                              <strong>{item.nome}</strong>
                            </div>
                            <div className="aff-ranking-value">
                              <strong>
                                {formattaNumero(item.partecipanti)}
                              </strong>
                              <small>{item.lezioni} lezioni</small>
                            </div>
                          </div>
                          <div className="aff-progress-track">
                            <div
                              className="aff-progress-fill blue"
                              style={{
                                width: `${
                                  (item.partecipanti / massimoDisciplina) * 100
                                }%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="aff-panel">
                  <div className="aff-panel-heading">
                    <div>
                      <h2>Affluenza per istruttore</h2>
                      <p>Totale partecipanti alle lezioni svolte</p>
                    </div>
                    <span className="aff-count">
                      {statistiche.perIstruttore.length} istruttori
                    </span>
                  </div>

                  {statistiche.perIstruttore.length === 0 ? (
                    <p className="aff-no-data">Nessun dato disponibile.</p>
                  ) : (
                    <div className="aff-ranking-list">
                      {statistiche.perIstruttore.map((item, index) => (
                        <div className="aff-ranking-item" key={item.nome}>
                          <div className="aff-ranking-top">
                            <div className="aff-ranking-name">
                              <span className="aff-ranking-position">
                                {index + 1}
                              </span>
                              <strong>{item.nome}</strong>
                            </div>
                            <div className="aff-ranking-value">
                              <strong>
                                {formattaNumero(item.partecipanti)}
                              </strong>
                              <small>{item.lezioni} lezioni</small>
                            </div>
                          </div>
                          <div className="aff-progress-track">
                            <div
                              className="aff-progress-fill violet"
                              style={{
                                width: `${
                                  (item.partecipanti / massimoIstruttore) * 100
                                }%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {/* CONFRONTO AFFLUENZA MENSILE */}

          <section className="aff-panel aff-comparison-panel">
            <div className="aff-panel-heading">
              <div>
                <h2>Confronto affluenza mensile</h2>
                <p>
                  Confronta nel tempo i risultati dello stesso istruttore
                  nella stessa disciplina.
                </p>
              </div>
              <span className="aff-panel-badge">Confronto storico</span>
            </div>

            <div className="aff-comparison-filters">
              <label>
                <span>Seleziona istruttore</span>
                <select
                  value={confrontoIstruttore}
                  onChange={(event) =>
                    cambiaIstruttoreConfronto(event.target.value)
                  }
                >
                  <option value="">Seleziona un istruttore</option>
                  {istruttori
                    .filter((istruttore) => istruttore.attivo)
                    .map((istruttore) => (
                      <option key={istruttore.id} value={istruttore.id}>
                        {istruttore.nome} {istruttore.cognome}
                      </option>
                    ))}
                </select>
              </label>

              <label>
                <span>Seleziona disciplina</span>
                <select
                  value={confrontoDisciplina}
                  onChange={(event) =>
                    cambiaDisciplinaConfronto(event.target.value)
                  }
                  disabled={!confrontoIstruttore}
                >
                  <option value="">
                    {confrontoIstruttore
                      ? "Seleziona una disciplina"
                      : "Seleziona prima un istruttore"}
                  </option>
                  {disciplineConfronto.map((disciplina) => (
                    <option key={disciplina.id} value={disciplina.id}>
                      {disciplina.nome}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {!confrontoIstruttore ? (
              <div className="aff-comparison-empty">
                <Users size={25} />
                <strong>Seleziona un istruttore</strong>
                <p>
                  Scegli un istruttore per visualizzare le discipline che
                  ha svolto e confrontare la sua affluenza nei vari mesi.
                </p>
              </div>
            ) : !confrontoDisciplina ? (
              <div className="aff-comparison-empty">
                <BarChart3 size={25} />
                <strong>Seleziona una disciplina</strong>
                <p>
                  Sono disponibili {disciplineConfronto.length} discipline
                  associate alle lezioni completate di questo istruttore.
                </p>
              </div>
            ) : confrontoMensile.length === 0 ? (
              <div className="aff-comparison-empty">
                <CalendarDays size={25} />
                <strong>Nessun dato disponibile</strong>
                <p>
                  Non risultano lezioni completate per la combinazione
                  selezionata.
                </p>
              </div>
            ) : (
              <>
                <div className="aff-comparison-description">
                  <div>
                    <span>Istruttore</span>
                    <strong>
                      {istruttori.find(
                        (item) => item.id === confrontoIstruttore
                      )?.nome}{" "}
                      {istruttori.find(
                        (item) => item.id === confrontoIstruttore
                      )?.cognome}
                    </strong>
                  </div>

                  <div>
                    <span>Disciplina</span>
                    <strong>
                      {
                        discipline.find(
                          (item) => item.id === confrontoDisciplina
                        )?.nome
                      }
                    </strong>
                  </div>

                  <div>
                    <span>Mesi disponibili</span>
                    <strong>{confrontoMensile.length}</strong>
                  </div>
                </div>

                <div className="aff-comparison-instruction">
                  <Activity size={16} />
                  Clicca su una colonna per visualizzare la media dei
                  partecipanti per lezione e il numero di lezioni del mese.
                </div>

                <div className="aff-monthly-chart">
                  {(() => {
                    const massimo = Math.max(
                      1,
                      ...confrontoMensile.map((item) => item.totale)
                    );

                    return confrontoMensile
                      .slice()
                      .reverse()
                      .map((item) => {
                        const selezionato =
                          meseGraficoSelezionato === item.chiave;

                        const altezza = Math.max(
                          3,
                          (item.totale / massimo) * 100
                        );

                        return (
                          <button
                            type="button"
                            key={item.chiave}
                            className={`aff-month-column ${
                              selezionato ? "selected" : ""
                            }`}
                            onClick={() => toggleMeseGrafico(item.chiave)}
                            title={`${MESI[item.mese]} ${item.anno}: ${item.totale} partecipanti`}
                            aria-pressed={selezionato}
                          >
                            <strong className="aff-month-column-value">
                              {formattaNumero(item.totale)}
                            </strong>

                            <div className="aff-month-column-track">
                              <div
                                className="aff-month-column-bar"
                                style={{ height: `${altezza}%` }}
                              />
                            </div>

                            <span className="aff-month-column-label">
                              {MESI[item.mese].slice(0, 3)} {item.anno}
                            </span>
                          </button>
                        );
                      });
                  })()}
                </div>

                {meseSelezionato && (
                  <div className="aff-month-detail">
                    <div>
                      <span>Mese selezionato</span>
                      <strong>
                        {MESI[meseSelezionato.mese]}{" "}
                        {meseSelezionato.anno}
                      </strong>
                    </div>

                    <div>
                      <span>Partecipanti totali</span>
                      <strong>
                        {formattaNumero(meseSelezionato.totale)}
                      </strong>
                    </div>

                    <div>
                      <span>Lezioni completate</span>
                      <strong>{meseSelezionato.lezioni}</strong>
                    </div>

                    <div>
                      <span>Media per lezione</span>
                      <strong className="aff-month-detail-average">
                        {formattaNumero(meseSelezionato.media)}
                      </strong>
                    </div>
                  </div>
                )}

                <div className="aff-comparison-footer">
                  <span>Totale storico dei partecipanti:</span>
                  <strong>
                    {formattaNumero(
                      confrontoMensile.reduce(
                        (totale, item) => totale + item.totale,
                        0
                      )
                    )}
                  </strong>
                </div>
              </>
            )}
          </section>

          {/* CONFRONTO TRA ISTRUTTORI DELLA STESSA DISCIPLINA */}

          <section className="aff-panel aff-instructors-comparison">
            <div className="aff-panel-heading">
              <div>
                <h2>Confronto tra istruttori della stessa disciplina</h2>
                <p>
                  Confronta la media dei partecipanti per lezione degli
                  istruttori che hanno svolto la stessa disciplina nel mese
                  selezionato.
                </p>
              </div>
              <span className="aff-panel-badge">Confronto istruttori</span>
            </div>

            <div className="aff-comparison-filters aff-instructors-filters">
              <label>
                <span>Mese</span>
                <select
                  value={confrontoIstruttoriMese}
                  onChange={(event) =>
                    cambiaMeseConfrontoIstruttori(Number(event.target.value))
                  }
                >
                  {MESI.map((nomeMese, index) => (
                    <option key={index} value={index}>
                      {nomeMese}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>Anno</span>
                <select
                  value={confrontoIstruttoriAnno}
                  onChange={(event) =>
                    cambiaAnnoConfrontoIstruttori(Number(event.target.value))
                  }
                >
                  {anniDisponibiliConfronto.map((annoDisponibile) => (
                    <option key={annoDisponibile} value={annoDisponibile}>
                      {annoDisponibile}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>Disciplina</span>
                <select
                  value={confrontoIstruttoriDisciplina}
                  onChange={(event) =>
                    cambiaDisciplinaConfrontoIstruttori(event.target.value)
                  }
                >
                  <option value="">Seleziona una disciplina</option>
                  {disciplineConfrontoIstruttori.map((disciplina) => (
                    <option key={disciplina.id} value={disciplina.id}>
                      {disciplina.nome}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {!confrontoIstruttoriDisciplina ? (
              <div className="aff-comparison-empty">
                <Users size={25} />
                <strong>Seleziona una disciplina</strong>
                <p>
                  Scegli il mese, l'anno e una disciplina per confrontare
                  tutti gli istruttori che l'hanno svolta nel periodo.
                  {disciplineConfrontoIstruttori.length === 0
                    ? " Non risultano discipline svolte nel periodo selezionato."
                    : ` Nel periodo selezionato sono disponibili ${disciplineConfrontoIstruttori.length} discipline.`}
                </p>
              </div>
            ) : confrontoTraIstruttori.length === 0 ? (
              <div className="aff-comparison-empty">
                <CalendarDays size={25} />
                <strong>Nessun istruttore disponibile</strong>
                <p>
                  Non risultano lezioni completate per questa disciplina
                  nel mese selezionato.
                </p>
              </div>
            ) : (
              <>
                <div className="aff-comparison-description aff-instructors-description">
                  <div>
                    <span>Periodo</span>
                    <strong>
                      {MESI[confrontoIstruttoriMese]}{" "}
                      {confrontoIstruttoriAnno}
                    </strong>
                  </div>

                  <div>
                    <span>Disciplina</span>
                    <strong>
                      {
                        discipline.find(
                          (item) =>
                            item.id === confrontoIstruttoriDisciplina
                        )?.nome
                      }
                    </strong>
                  </div>

                  <div>
                    <span>Istruttori coinvolti</span>
                    <strong>{confrontoTraIstruttori.length}</strong>
                  </div>
                </div>

                <div className="aff-comparison-instruction">
                  <Activity size={16} />
                  Le colonne rappresentano la media dei partecipanti per
                  lezione. Clicca su una colonna per visualizzare partecipanti
                  totali e lezioni completate.
                </div>

                <div className="aff-instructors-chart">
                  {confrontoTraIstruttori.map((item) => {
                    const selezionato =
                      istruttoreGraficoSelezionato === item.id;

                    const altezza = Math.max(
                      3,
                      (item.media / massimoConfrontoIstruttori) * 100
                    );

                    return (
                      <button
                        type="button"
                        key={item.id}
                        className={`aff-instructor-column ${
                          selezionato ? "selected" : ""
                        }`}
                        onClick={() => toggleIstruttoreGrafico(item.id)}
                        title={`${item.nome}: media ${formattaNumero(
                          item.media
                        )} partecipanti per lezione`}
                        aria-pressed={selezionato}
                      >
                        <strong className="aff-instructor-column-value">
                          {formattaNumero(item.media)}
                        </strong>

                        <div className="aff-instructor-column-track">
                          <div
                            className="aff-instructor-column-bar"
                            style={{ height: `${altezza}%` }}
                          />
                        </div>

                        <span className="aff-instructor-column-label">
                          {item.nome}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {istruttoreSelezionato && (
                  <div className="aff-instructor-detail">
                    <div className="aff-instructor-detail-heading">
                      <div>
                        <span>Dettaglio istruttore selezionato</span>
                        <h3>{istruttoreSelezionato.nome}</h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIstruttoreGraficoSelezionato(null)}
                        aria-label="Chiudi dettaglio"
                      >
                        <X size={17} />
                      </button>
                    </div>

                    <div className="aff-instructor-detail-grid">
                      <div>
                        <span>Partecipanti totali</span>
                        <strong>
                          {formattaNumero(
                            istruttoreSelezionato.partecipanti
                          )}
                        </strong>
                      </div>

                      <div>
                        <span>Lezioni completate</span>
                        <strong>{istruttoreSelezionato.lezioni}</strong>
                      </div>
                    </div>
                  </div>
                )}

                <div className="aff-comparison-footer">
                  <span>Partecipanti complessivi della disciplina:</span>
                  <strong>
                    {formattaNumero(
                      confrontoTraIstruttori.reduce(
                        (totale, item) => totale + item.partecipanti,
                        0
                      )
                    )}
                  </strong>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </main>
  );
}
