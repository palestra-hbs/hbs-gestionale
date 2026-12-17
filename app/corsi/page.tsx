
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Pencil,
  Power,
  Trash2,
  X,
  LoaderCircle,
  CalendarDays,
  Users,
  LayoutDashboard,
  FileSpreadsheet,
  FileText,
} from "lucide-react";

import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { createClient } from "@/lib/supabase/client";
import "./corsi.css";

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
};

type Disciplina = {
  id: string;
  nome: string;
  attiva: boolean;
};

type Istruttore = {
  id: string;
  nome: string;
  cognome: string;
  attivo: boolean;
};

type FormData = {
  nome: string;
  disciplina_id: string;
  istruttore_id: string;
  giorno_settimana: string;
  ora_inizio: string;
  ora_fine: string;
  data_inizio_validita: string;
  data_fine_validita: string;
};

const giorni = [
  { valore: 0, nome: "Domenica" },
  { valore: 1, nome: "Lunedì" },
  { valore: 2, nome: "Martedì" },
  { valore: 3, nome: "Mercoledì" },
  { valore: 4, nome: "Giovedì" },
  { valore: 5, nome: "Venerdì" },
  { valore: 6, nome: "Sabato" },
];

function dataOggi() {
  const oggi = new Date();
  const anno = oggi.getFullYear();
  const mese = String(oggi.getMonth() + 1).padStart(2, "0");
  const giorno = String(oggi.getDate()).padStart(2, "0");

  return `${anno}-${mese}-${giorno}`;
}

const formIniziale: FormData = {
  nome: "",
  disciplina_id: "",
  istruttore_id: "",
  giorno_settimana: "1",
  ora_inizio: "09:00",
  ora_fine: "10:00",
  data_inizio_validita: dataOggi(),
  data_fine_validita: "",
};

function formattaData(data: string | null) {
  if (!data) return "In corso";

  const [anno, mese, giorno] = data.split("-");
  return `${giorno}/${mese}/${anno}`;
}

function formattaOra(ora: string) {
  return ora.slice(0, 5);
}

function chiaveIstruttore(istruttore: Istruttore) {
  return `${istruttore.cognome.trim()} ${istruttore.nome.trim()}`
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("it");
}

function nomeGiorno(valore: number) {
  return giorni.find((giorno) => giorno.valore === valore)?.nome ?? "";
}

export default function CorsiPage() {
  const supabase = useMemo(() => createClient(), []);

  const [corsi, setCorsi] = useState<Corso[]>([]);
  const [discipline, setDiscipline] = useState<Disciplina[]>([]);
  const [istruttori, setIstruttori] = useState<Istruttore[]>([]);

  const [ricerca, setRicerca] = useState("");

  const [filtro, setFiltro] = useState<"tutti" | "attivi" | "non_attivi">(
    "tutti"
  );

  const [filtroDisciplina, setFiltroDisciplina] = useState("tutte");
  const [filtroIstruttore, setFiltroIstruttore] = useState("tutti");

  const [caricamento, setCaricamento] = useState(true);
  const [salvataggio, setSalvataggio] = useState(false);

  const [modaleAperto, setModaleAperto] = useState(false);
  const [corsoModifica, setCorsoModifica] = useState<Corso | null>(null);

  const [form, setForm] = useState<FormData>(formIniziale);
  const [messaggio, setMessaggio] = useState("");
  const [errore, setErrore] = useState("");

  async function caricaDati() {
    setCaricamento(true);
    setErrore("");

    const [risultatoCorsi, risultatoDiscipline, risultatoIstruttori] =
      await Promise.all([
        supabase
          .from("corsi")
          .select(
            "id, nome, disciplina_id, istruttore_id, giorno_settimana, ora_inizio, ora_fine, data_inizio_validita, data_fine_validita, attivo"
          )
          // Esclude dall'elenco i corsi archiviati tramite il tasto Elimina.
          .eq("archiviato", false)
          .order("nome", { ascending: true }),

        supabase
          .from("discipline")
          .select("id, nome, attiva")
          .order("nome", { ascending: true }),

        supabase
          .from("istruttori")
          .select("id, nome, cognome, attivo")
          .eq("archiviato", false)
          .order("cognome", { ascending: true }),
      ]);

    const errori = [
      risultatoCorsi.error,
      risultatoDiscipline.error,
      risultatoIstruttori.error,
    ].filter(Boolean);

    if (errori.length > 0) {
      setErrore(
        `Errore nel caricamento dei dati: ${errori
          .map((e) => e?.message)
          .join(" - ")}`
      );
    } else {
      setCorsi((risultatoCorsi.data ?? []) as Corso[]);
      setDiscipline((risultatoDiscipline.data ?? []) as Disciplina[]);
      setIstruttori((risultatoIstruttori.data ?? []) as Istruttore[]);
    }

    setCaricamento(false);
  }

  useEffect(() => {
    void caricaDati();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const disciplineFiltro = useMemo(() => {
    return [...discipline].sort((a, b) =>
      a.nome.localeCompare(b.nome, "it", {
        sensitivity: "base",
        numeric: true,
      })
    );
  }, [discipline]);

  // Raggruppa gli istruttori per cognome e nome.
  const istruttoriFiltro = useMemo(() => {
    const istruttoriUnici = new Map<string, Istruttore>();

    istruttori.forEach((istruttore) => {
      const chiave = chiaveIstruttore(istruttore);

      if (!istruttoriUnici.has(chiave)) {
        istruttoriUnici.set(chiave, istruttore);
      }
    });

    return Array.from(istruttoriUnici.values()).sort((a, b) => {
      const confrontoCognome = a.cognome.localeCompare(b.cognome, "it", {
        sensitivity: "base",
        numeric: true,
      });

      if (confrontoCognome !== 0) return confrontoCognome;

      return a.nome.localeCompare(b.nome, "it", {
        sensitivity: "base",
        numeric: true,
      });
    });
  }, [istruttori]);

  // Nel filtro compaiono solo gli istruttori con almeno un corso
  // attivo e valido alla data odierna.
  const istruttoriConCorsiAttivi = useMemo(() => {
    const oggi = dataOggi();

    const idIstruttoriConCorsiAttivi = new Set(
      corsi
        .filter(
          (corso) =>
            corso.attivo &&
            corso.data_inizio_validita <= oggi &&
            (!corso.data_fine_validita ||
              corso.data_fine_validita >= oggi)
        )
        .map((corso) => corso.istruttore_id)
    );

    return istruttoriFiltro.filter((istruttore) => {
      const chiave = chiaveIstruttore(istruttore);

      return istruttori.some(
        (elemento) =>
          chiaveIstruttore(elemento) === chiave &&
          idIstruttoriConCorsiAttivi.has(elemento.id)
      );
    });
  }, [corsi, istruttori, istruttoriFiltro]);

  const corsiFiltrati = useMemo(() => {
    const istruttoreSelezionato =
      filtroIstruttore === "tutti"
        ? null
        : istruttoriFiltro.find(
            (istruttore) => istruttore.id === filtroIstruttore
          );

    const chiaveSelezionata = istruttoreSelezionato
      ? chiaveIstruttore(istruttoreSelezionato)
      : null;

    const idIstruttoriSelezionati = new Set(
      chiaveSelezionata
        ? istruttori
            .filter(
              (istruttore) =>
                chiaveIstruttore(istruttore) === chiaveSelezionata
            )
            .map((istruttore) => istruttore.id)
        : []
    );

    return corsi.filter((corso) => {
      const disciplina = discipline.find(
        (d) => d.id === corso.disciplina_id
      );

      const istruttore = istruttori.find(
        (i) => i.id === corso.istruttore_id
      );

      const testo = ricerca.toLowerCase().trim();

      const nomeIstruttore = istruttore
        ? `${istruttore.cognome} ${istruttore.nome}`
        : "";

      const corrispondeRicerca =
        `${corso.nome} ${disciplina?.nome ?? ""} ${nomeIstruttore}`
          .toLowerCase()
          .includes(testo);

      const corrispondeFiltro =
        filtro === "tutti" ||
        (filtro === "attivi" && corso.attivo) ||
        (filtro === "non_attivi" && !corso.attivo);

      const corrispondeDisciplina =
        filtroIstruttore !== "tutti" ||
        filtroDisciplina === "tutte" ||
        corso.disciplina_id === filtroDisciplina;

      const corrispondeIstruttore =
        filtroIstruttore === "tutti" ||
        idIstruttoriSelezionati.has(corso.istruttore_id);

      return (
        corrispondeRicerca &&
        corrispondeFiltro &&
        corrispondeDisciplina &&
        corrispondeIstruttore
      );
    });
  }, [
    corsi,
    discipline,
    istruttori,
    istruttoriFiltro,
    ricerca,
    filtro,
    filtroDisciplina,
    filtroIstruttore,
  ]);

  // Per l'esportazione vengono considerati soltanto i corsi attivi
  // tra quelli attualmente visualizzati in base a ricerca e filtri.
  const corsiDaEsportare = useMemo(
    () => corsiFiltrati.filter((corso) => corso.attivo),
    [corsiFiltrati]
  );

  function datiEsportazione() {
    return corsiDaEsportare.map((corso) => {
      const disciplina = discipline.find(
        (elemento) => elemento.id === corso.disciplina_id
      );

      const istruttore = istruttori.find(
        (elemento) => elemento.id === corso.istruttore_id
      );

      return {
        Corso: corso.nome,
        Disciplina: disciplina?.nome ?? "Non disponibile",
        Istruttore: istruttore
          ? `${istruttore.cognome} ${istruttore.nome}`
          : "Non disponibile",
        Giorno: nomeGiorno(corso.giorno_settimana),
        "Ora inizio": formattaOra(corso.ora_inizio),
        "Ora fine": formattaOra(corso.ora_fine),
        "Data inizio": formattaData(corso.data_inizio_validita),
        "Data fine": formattaData(corso.data_fine_validita),
        Stato: "Attivo",
      };
    });
  }

  function esportaExcel() {
    setErrore("");
    setMessaggio("");

    const dati = datiEsportazione();

    if (dati.length === 0) {
      setErrore(
        "Non ci sono corsi attivi da esportare con i filtri selezionati."
      );
      return;
    }

    const foglio = XLSX.utils.json_to_sheet(dati);

    foglio["!cols"] = [
      { wch: 25 },
      { wch: 22 },
      { wch: 25 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 16 },
      { wch: 12 },
    ];

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, foglio, "Corsi attivi");

    const dataFile = dataOggi();

    XLSX.writeFile(
      workbook,
      `HBS_Corsi_Attivi_${dataFile}.xlsx`
    );

    setMessaggio(
      `Esportazione Excel completata: ${dati.length} corsi attivi esportati.`
    );
  }

  function esportaPDF() {
    setErrore("");
    setMessaggio("");

    const dati = datiEsportazione();

    if (dati.length === 0) {
      setErrore(
        "Non ci sono corsi attivi da esportare con i filtri selezionati."
      );
      return;
    }

    const documento = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    documento.setFont("helvetica", "bold");
    documento.setFontSize(18);
    documento.setTextColor(224, 0, 27);
    documento.text("HBS - HEART BEAT SPORT", 14, 16);

    documento.setFont("helvetica", "normal");
    documento.setFontSize(11);
    documento.setTextColor(40, 40, 40);
    documento.text("Elenco corsi attivi", 14, 24);

    documento.setFontSize(9);
    documento.setTextColor(100, 100, 100);
    documento.text(
      `Data esportazione: ${formattaData(dataOggi())} - Totale corsi: ${dati.length}`,
      14,
      30
    );

    autoTable(documento, {
      startY: 36,
      head: [
        [
          "Corso",
          "Disciplina",
          "Istruttore",
          "Giorno",
          "Inizio",
          "Fine",
          "Dal",
          "Al",
        ],
      ],
      body: dati.map((riga) => [
        riga.Corso,
        riga.Disciplina,
        riga.Istruttore,
        riga.Giorno,
        riga["Ora inizio"],
        riga["Ora fine"],
        riga["Data inizio"],
        riga["Data fine"],
      ]),
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 3,
        textColor: [40, 40, 40],
        lineColor: [220, 220, 220],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [224, 0, 27],
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      alternateRowStyles: {
        fillColor: [247, 247, 247],
      },
      margin: {
        top: 36,
        right: 14,
        bottom: 18,
        left: 14,
      },
      didDrawPage: () => {
        const altezzaPagina = documento.internal.pageSize.getHeight();
        const larghezzaPagina = documento.internal.pageSize.getWidth();

        documento.setFontSize(8);
        documento.setTextColor(120, 120, 120);

        documento.text(
          "HBS - Sistema gestionale palestra",
          14,
          altezzaPagina - 8
        );

        documento.text(
          `Pagina ${documento.getNumberOfPages()}`,
          larghezzaPagina - 14,
          altezzaPagina - 8,
          { align: "right" }
        );
      },
    });

    documento.save(`HBS_Corsi_Attivi_${dataOggi()}.pdf`);

    setMessaggio(
      `Esportazione PDF completata: ${dati.length} corsi attivi esportati.`
    );
  }

  const giorniOrdinati = [1, 2, 3, 4, 5, 6, 0];

  const corsiPerGiorno = giorniOrdinati
    .map((valore) => {
      const giorno = giorni.find((g) => g.valore === valore);

      const elenco = corsiFiltrati
        .filter((corso) => corso.giorno_settimana === valore)
        .sort((a, b) =>
          a.nome.localeCompare(b.nome, "it", {
            sensitivity: "base",
            numeric: true,
          })
        );

      return {
        valore,
        nome: giorno?.nome ?? "Giorno non specificato",
        corsi: elenco,
      };
    })
    .filter((gruppo) => gruppo.corsi.length > 0);

  const totaleAttivi = corsi.filter((c) => c.attivo).length;
  const totaleNonAttivi = corsi.length - totaleAttivi;

  function aggiornaCampo(campo: keyof FormData, valore: string) {
    setForm((precedente) => ({
      ...precedente,
      [campo]: valore,
    }));
  }

  function apriNuovo() {
    setCorsoModifica(null);

    setForm({
      ...formIniziale,
      data_inizio_validita: dataOggi(),
    });

    setErrore("");
    setMessaggio("");
    setModaleAperto(true);
  }

  function apriModifica(corso: Corso) {
    setCorsoModifica(corso);

    setForm({
      nome: corso.nome,
      disciplina_id: corso.disciplina_id,
      istruttore_id: corso.istruttore_id,
      giorno_settimana: String(corso.giorno_settimana),
      ora_inizio: formattaOra(corso.ora_inizio),
      ora_fine: formattaOra(corso.ora_fine),
      data_inizio_validita: corso.data_inizio_validita,
      data_fine_validita: corso.data_fine_validita ?? "",
    });

    setErrore("");
    setMessaggio("");
    setModaleAperto(true);
  }

  function chiudiModale() {
    if (salvataggio) return;

    setModaleAperto(false);
    setCorsoModifica(null);
    setForm(formIniziale);
    setErrore("");
  }

  async function salvaCorso(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrore("");
    setMessaggio("");

    const nome = form.nome.trim();

    if (!nome) {
      setErrore("Inserisci il nome del corso.");
      return;
    }

    if (!form.disciplina_id || !form.istruttore_id) {
      setErrore("Seleziona una disciplina e un istruttore.");
      return;
    }

    if (form.ora_fine <= form.ora_inizio) {
      setErrore(
        "L'orario di fine deve essere successivo all'orario di inizio."
      );
      return;
    }

    if (
      form.data_fine_validita &&
      form.data_fine_validita < form.data_inizio_validita
    ) {
      setErrore("La data di fine non può precedere la data di inizio.");
      return;
    }

    setSalvataggio(true);

    const dati = {
      nome,
      disciplina_id: form.disciplina_id,
      istruttore_id: form.istruttore_id,
      giorno_settimana: Number(form.giorno_settimana),
      ora_inizio: form.ora_inizio,
      ora_fine: form.ora_fine,
      data_inizio_validita: form.data_inizio_validita,
      data_fine_validita: form.data_fine_validita || null,
    };

    let risultato;

    if (corsoModifica) {
      risultato = await supabase
        .from("corsi")
        .update(dati)
        .eq("id", corsoModifica.id);
    } else {
      risultato = await supabase.from("corsi").insert(dati);
    }

    if (risultato.error) {
      setErrore(`Errore durante il salvataggio: ${risultato.error.message}`);
      setSalvataggio(false);
      return;
    }

    setModaleAperto(false);
    setCorsoModifica(null);
    setForm(formIniziale);

    setMessaggio(
      corsoModifica
        ? "Corso modificato correttamente."
        : "Corso inserito correttamente."
    );

    await caricaDati();
    setSalvataggio(false);
  }

  // DISATTIVA / RIATTIVA:
  // modifica esclusivamente il campo attivo.
  // Il corso rimane nell'elenco e mantiene il suo storico.
  async function cambiaStato(corso: Corso) {
    const nuovoStato = !corso.attivo;

    const conferma = window.confirm(
      nuovoStato
        ? `Vuoi riattivare il corso "${corso.nome}"?`
        : `Vuoi disattivare il corso "${corso.nome}"?`
    );

    if (!conferma) return;

    setErrore("");
    setMessaggio("");

    const { error } = await supabase
      .from("corsi")
      .update({ attivo: nuovoStato })
      .eq("id", corso.id);

    if (error) {
      setErrore(`Errore durante la modifica: ${error.message}`);
      return;
    }

    setMessaggio(
      nuovoStato
        ? "Corso riattivato correttamente."
        : "Corso disattivato correttamente."
    );

    await caricaDati();
  }

  // ELIMINA:
  // annulla le lezioni future e archivia il corso.
  // Il record non viene cancellato fisicamente dal database.
  async function eliminaCorso(corso: Corso) {
    const conferma = window.confirm(
      `Vuoi eliminare il corso "${corso.nome}"?\n\n` +
        "Il corso scomparirà dall'elenco. Le lezioni precedenti resteranno nel calendario; quelle future già programmate verranno annullate. Presenze e compensi saranno conservati."
    );

    if (!conferma) return;

    setErrore("");
    setMessaggio("");
    setSalvataggio(true);

    const oggi = dataOggi();

    const ieriDate = new Date();
    ieriDate.setDate(ieriDate.getDate() - 1);

    const ieri = `${ieriDate.getFullYear()}-${String(
      ieriDate.getMonth() + 1
    ).padStart(2, "0")}-${String(ieriDate.getDate()).padStart(2, "0")}`;

    const adesso = new Date();

    const oraAdesso = `${String(adesso.getHours()).padStart(2, "0")}:${String(
      adesso.getMinutes()
    ).padStart(2, "0")}:00`;

    // Prima annulla le lezioni future ancora programmate.
    const { data: lezioniAggiornate, error: erroreLezioni } = await supabase
      .from("lezioni")
      .update({ stato: "annullata" })
      .eq("corso_id", corso.id)
      .eq("stato", "programmata")
      .or(`data.gt.${oggi},and(data.eq.${oggi},ora_inizio.gte.${oraAdesso})`)
      .select("id");

    if (erroreLezioni) {
      setErrore(
        `Impossibile annullare le lezioni future: ${erroreLezioni.message}`
      );
      setSalvataggio(false);
      return;
    }

    const dataFine =
      corso.data_fine_validita && corso.data_fine_validita < ieri
        ? corso.data_fine_validita
        : ieri;

    // Archivia il corso invece di eliminarlo fisicamente.
    // Il filtro archiviato=false lo farà scomparire dalla schermata.
    const { error: erroreCorso } = await supabase
      .from("corsi")
      .update({
        attivo: false,
        data_fine_validita: dataFine,
        archiviato: true,
      })
      .eq("id", corso.id);

    if (erroreCorso) {
      const ids = (lezioniAggiornate ?? []).map((lezione) => lezione.id);
      let erroreRipristino = "";

      // Se l'archiviazione fallisce, prova a ripristinare
      // le lezioni che erano state annullate.
      if (ids.length > 0) {
        const { error } = await supabase
          .from("lezioni")
          .update({ stato: "programmata" })
          .in("id", ids);

        if (error) erroreRipristino = error.message;
      }

      setErrore(
        `Errore durante l'eliminazione del corso: ${erroreCorso.message}` +
          (erroreRipristino
            ? ` Inoltre non è stato possibile ripristinare lo stato delle lezioni: ${erroreRipristino}`
            : " Le lezioni future sono state ripristinate.")
      );

      setSalvataggio(false);
      return;
    }

    setMessaggio(
      `Corso "${corso.nome}" eliminato dall'elenco. Le lezioni precedenti sono state conservate e ${
        lezioniAggiornate?.length ?? 0
      } lezioni future sono state annullate.`
    );

    await caricaDati();
    setSalvataggio(false);
  }

  const disciplineAttive = discipline.filter((d) => d.attiva);

  // Nel modale restano disponibili tutti gli istruttori attivi
  // non archiviati, anche se non hanno ancora corsi assegnati.
  const istruttoriAttivi = istruttoriFiltro.filter((istruttore) =>
    istruttori.some(
      (elemento) =>
        chiaveIstruttore(elemento) === chiaveIstruttore(istruttore) &&
        elemento.attivo
    )
  );

  return (
    <div className="corsi-page">
      <div className="corsi-header">
        <div className="corsi-header-main">
          <div className="corsi-brand">
            <img src="/images/logo-hbs.png" alt="Logo HBS" />
          </div>

          <div className="corsi-header-text">
            <p className="page-kicker">ORGANIZZAZIONE PALESTRA</p>
            <h2>Corsi e orari</h2>
            <p className="page-description">
              Organizza i corsi, assegna gli istruttori e gestisci gli orari
              settimanali.
            </p>
          </div>
        </div>

        <div className="corsi-header-actions">
          <Link href="/" className="corsi-dashboard-button">
            <LayoutDashboard size={18} />
            Dashboard
          </Link>

          <button
            type="button"
            className="corsi-dashboard-button"
            onClick={esportaExcel}
            disabled={caricamento || corsiDaEsportare.length === 0}
            title="Esporta i corsi attivi in Excel"
          >
            <FileSpreadsheet size={18} />
            Excel
          </button>

          <button
            type="button"
            className="corsi-dashboard-button"
            onClick={esportaPDF}
            disabled={caricamento || corsiDaEsportare.length === 0}
            title="Esporta i corsi attivi in PDF"
          >
            <FileText size={18} />
            PDF
          </button>

          <button className="corsi-primary-button" onClick={apriNuovo}>
            <Plus size={19} />
            Nuovo corso
          </button>
        </div>
      </div>

      <section className="corsi-summary">
        <div className="corsi-summary-card">
          <div className="corsi-summary-icon">
            <CalendarDays size={21} />
          </div>
          <div>
            <span>Totale corsi</span>
            <strong>{corsi.length}</strong>
          </div>
        </div>

        <div className="corsi-summary-card">
          <div className="corsi-summary-icon attivi">
            <CalendarDays size={21} />
          </div>
          <div>
            <span>Corsi attivi</span>
            <strong>{totaleAttivi}</strong>
          </div>
        </div>

        <div className="corsi-summary-card">
          <div className="corsi-summary-icon non-attivi">
            <CalendarDays size={21} />
          </div>
          <div>
            <span>Non attivi</span>
            <strong>{totaleNonAttivi}</strong>
          </div>
        </div>
      </section>

      {messaggio && (
        <div className="corsi-message success">
          {messaggio}
          <button onClick={() => setMessaggio("")} aria-label="Chiudi">
            <X size={16} />
          </button>
        </div>
      )}

      {errore && (
        <div className="corsi-message error">
          {errore}
          <button onClick={() => setErrore("")} aria-label="Chiudi">
            <X size={16} />
          </button>
        </div>
      )}

      <section className="corsi-content">
        <div className="corsi-toolbar">
          <div className="corsi-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Cerca corso, disciplina o istruttore..."
              value={ricerca}
              onChange={(e) => setRicerca(e.target.value)}
            />
          </div>

          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value as typeof filtro)}
            aria-label="Filtra corsi per stato"
          >
            <option value="tutti">Tutti gli stati</option>
            <option value="attivi">Solo attivi</option>
            <option value="non_attivi">Solo non attivi</option>
          </select>

          <select
            value={filtroDisciplina}
            onChange={(e) => setFiltroDisciplina(e.target.value)}
            aria-label="Filtra per disciplina"
          >
            <option value="tutte">Tutte le discipline</option>

            {disciplineFiltro.map((disciplina) => (
              <option key={disciplina.id} value={disciplina.id}>
                {disciplina.nome}
              </option>
            ))}
          </select>

          <select
            value={filtroIstruttore}
            onChange={(e) => {
              setFiltroIstruttore(e.target.value);
              setFiltroDisciplina("tutte");
            }}
            aria-label="Filtra per istruttore"
          >
            <option value="tutti">Tutti gli istruttori</option>

            {istruttoriConCorsiAttivi.map((istruttore) => (
              <option key={istruttore.id} value={istruttore.id}>
                {istruttore.cognome} {istruttore.nome}
              </option>
            ))}
          </select>
        </div>

        {caricamento ? (
          <div className="corsi-empty">
            <LoaderCircle className="corsi-loader" size={30} />
            <p>Caricamento corsi...</p>
          </div>
        ) : corsiFiltrati.length === 0 ? (
          <div className="corsi-empty">
            <CalendarDays size={35} />
            <h3>
              {corsi.length === 0
                ? "Nessun corso presente"
                : "Nessun risultato trovato"}
            </h3>
            <p>
              {corsi.length === 0
                ? "Inserisci il primo corso per iniziare a organizzare le attività."
                : "Prova a modificare la ricerca o i filtri selezionati."}
            </p>

            {corsi.length === 0 && (
              <button className="corsi-primary-button" onClick={apriNuovo}>
                <Plus size={18} />
                Inserisci corso
              </button>
            )}
          </div>
        ) : (
          <div className="corsi-giorni-groups">
            {corsiPerGiorno.map((gruppo) => (
              <section className="corsi-giorno-group" key={gruppo.valore}>
                <div className="corsi-giorno-heading">
                  <div className="corsi-giorno-title">
                    <CalendarDays size={20} />
                    <h3>{gruppo.nome}</h3>
                  </div>

                  <span className="corsi-giorno-count">
                    {gruppo.corsi.length}{" "}
                    {gruppo.corsi.length === 1 ? "corso" : "corsi"}
                  </span>
                </div>

                <div className="corsi-table-wrapper">
                  <table className="corsi-table">
                    <thead>
                      <tr>
                        <th>CORSO</th>
                        <th>DISCIPLINA</th>
                        <th>ISTRUTTORE</th>
                        <th>ORARIO</th>
                        <th>VALIDITÀ</th>
                        <th>STATO</th>
                        <th>AZIONI</th>
                      </tr>
                    </thead>

                    <tbody>
                      {gruppo.corsi.map((corso) => {
                        const disciplina = discipline.find(
                          (d) => d.id === corso.disciplina_id
                        );

                        const istruttore = istruttori.find(
                          (i) => i.id === corso.istruttore_id
                        );

                        return (
                          <tr key={corso.id}>
                            <td>
                              <strong className="corso-nome">
                                {corso.nome}
                              </strong>
                            </td>

                            <td>{disciplina?.nome ?? "Non disponibile"}</td>

                            <td>
                              {istruttore
                                ? `${istruttore.cognome} ${istruttore.nome}`
                                : "Non disponibile"}
                            </td>

                            <td>
                              <div className="corso-orario">
                                <strong>
                                  {formattaOra(corso.ora_inizio)} –{" "}
                                  {formattaOra(corso.ora_fine)}
                                </strong>
                              </div>
                            </td>

                            <td>
                              <div className="corso-validita">
                                <span>
                                  Dal {formattaData(corso.data_inizio_validita)}
                                </span>
                                <span>
                                  Al {formattaData(corso.data_fine_validita)}
                                </span>
                              </div>
                            </td>

                            <td>
                              <span
                                className={`corso-status ${
                                  corso.attivo ? "active" : "inactive"
                                }`}
                              >
                                {corso.attivo ? "Attivo" : "Non attivo"}
                              </span>
                            </td>

                            <td>
                              <div className="corso-actions">
                                <button
                                  className="corso-action edit"
                                  onClick={() => apriModifica(corso)}
                                  title="Modifica corso"
                                  aria-label="Modifica corso"
                                >
                                  <Pencil size={17} />
                                </button>

                                <button
                                  className="corso-action delete"
                                  onClick={() => eliminaCorso(corso)}
                                  disabled={salvataggio}
                                  title="Elimina corso mantenendo lo storico"
                                  aria-label="Elimina corso mantenendo lo storico"
                                >
                                  <Trash2 size={17} />
                                </button>

                                <button
                                  className={`corso-action ${
                                    corso.attivo ? "disable" : "enable"
                                  }`}
                                  onClick={() => cambiaStato(corso)}
                                  title={
                                    corso.attivo
                                      ? "Disattiva corso"
                                      : "Riattiva corso"
                                  }
                                  aria-label={
                                    corso.attivo
                                      ? "Disattiva corso"
                                      : "Riattiva corso"
                                  }
                                >
                                  <Power size={17} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      {modaleAperto && (
        <div
          className="corsi-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) chiudiModale();
          }}
        >
          <div className="corsi-modal">
            <div className="corsi-modal-header">
              <div>
                <p className="page-kicker">ORGANIZZAZIONE PALESTRA</p>
                <h3>{corsoModifica ? "Modifica corso" : "Nuovo corso"}</h3>
              </div>

              <button
                className="corsi-modal-close"
                onClick={chiudiModale}
                disabled={salvataggio}
                aria-label="Chiudi finestra"
              >
                <X size={21} />
              </button>
            </div>

            {disciplineAttive.length === 0 || istruttoriAttivi.length === 0 ? (
              <div className="corsi-prerequisiti">
                <Users size={25} />
                <h4>Completa prima gli archivi</h4>
                <p>
                  Per creare un corso devi avere almeno una disciplina attiva
                  e un istruttore attivo.
                </p>
                <p>
                  Discipline attive: <strong>{disciplineAttive.length}</strong>
                  {" · "}
                  Istruttori attivi: <strong>{istruttoriAttivi.length}</strong>
                </p>
                <button
                  type="button"
                  className="corsi-secondary-button"
                  onClick={chiudiModale}
                >
                  Chiudi
                </button>
              </div>
            ) : (
              <form onSubmit={salvaCorso}>
                <div className="corsi-form-grid">
                  <label className="full-width">
                    Nome del corso *
                    <input
                      type="text"
                      value={form.nome}
                      onChange={(e) => aggiornaCampo("nome", e.target.value)}
                      placeholder="Es. Pilates mattina"
                      required
                    />
                  </label>

                  <label>
                    Disciplina *
                    <select
                      value={form.disciplina_id}
                      onChange={(e) =>
                        aggiornaCampo("disciplina_id", e.target.value)
                      }
                      required
                    >
                      <option value="">Seleziona disciplina</option>
                      {disciplineAttive.map((disciplina) => (
                        <option key={disciplina.id} value={disciplina.id}>
                          {disciplina.nome}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Istruttore *
                    <select
                      value={form.istruttore_id}
                      onChange={(e) =>
                        aggiornaCampo("istruttore_id", e.target.value)
                      }
                      required
                    >
                      <option value="">Seleziona istruttore</option>

                      {istruttoriAttivi.map((istruttore) => (
                        <option key={istruttore.id} value={istruttore.id}>
                          {istruttore.cognome} {istruttore.nome}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Giorno della settimana *
                    <select
                      value={form.giorno_settimana}
                      onChange={(e) =>
                        aggiornaCampo("giorno_settimana", e.target.value)
                      }
                      required
                    >
                      {giorni.map((giorno) => (
                        <option key={giorno.valore} value={giorno.valore}>
                          {giorno.nome}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="corsi-time-group">
                    <label>
                      Ora inizio *
                      <input
                        type="time"
                        value={form.ora_inizio}
                        onChange={(e) =>
                          aggiornaCampo("ora_inizio", e.target.value)
                        }
                        required
                      />
                    </label>

                    <label>
                      Ora fine *
                      <input
                        type="time"
                        value={form.ora_fine}
                        onChange={(e) =>
                          aggiornaCampo("ora_fine", e.target.value)
                        }
                        required
                      />
                    </label>
                  </div>

                  <label>
                    Data inizio validità *
                    <input
                      type="date"
                      value={form.data_inizio_validita}
                      onChange={(e) =>
                        aggiornaCampo("data_inizio_validita", e.target.value)
                      }
                      required
                    />
                  </label>

                  <label>
                    Data fine validità
                    <input
                      type="date"
                      value={form.data_fine_validita}
                      onChange={(e) =>
                        aggiornaCampo("data_fine_validita", e.target.value)
                      }
                    />
                    <span className="corsi-field-hint">
                      Lascia vuoto se il corso non ha una scadenza.
                    </span>
                  </label>
                </div>

                {errore && (
                  <div className="corsi-message error">{errore}</div>
                )}

                <div className="corsi-modal-footer">
                  <button
                    type="button"
                    className="corsi-secondary-button"
                    onClick={chiudiModale}
                    disabled={salvataggio}
                  >
                    Annulla
                  </button>

                  <button
                    type="submit"
                    className="corsi-primary-button"
                    disabled={salvataggio}
                  >
                    {salvataggio ? (
                      <>
                        <LoaderCircle size={17} className="corsi-loader" />
                        Salvataggio...
                      </>
                    ) : corsoModifica ? (
                      "Salva modifiche"
                    ) : (
                      "Inserisci corso"
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
