
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Users,
  Plus,
  Search,
  Pencil,
  Power,
  X,
  LoaderCircle,
  Wallet,
  CalendarDays,
  LayoutDashboard,
  Trash2,
  FileSpreadsheet,
  FileText,
} from "lucide-react";

import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { createClient } from "@/lib/supabase/client";
import "./istruttori.css";

type Istruttore = {
  id: string;
  nome: string;
  cognome: string;
  note: string | null;
  attivo: boolean;
};

type Categoria =
  | "amministrazione"
  | "pulizie"
  | "beauty_farm"
  | "bar"
  | "nuoto"
  | "sala_attrezzi"
  | "fitness";

type Disciplina = {
  id: string;
  nome: string;
  categoria: Categoria | null;
  attiva: boolean;
};

type Regola = {
  id: string;
  istruttore_id: string;
  categoria: Categoria | null;
  disciplina_id: string | null;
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

type FormData = {
  nome: string;
  cognome: string;
  note: string;
};

type TipoCompenso =
  | "oraria_fissa"
  | "partecipanti"
  | "mensile"
  | "percentuale";

type FormCompenso = {
  categoria: Categoria | "";
  disciplina_id: string;
  tipo: TipoCompenso;
  importo: string;
  percentuale: string;
  soglia: string;
  importoSotto: string;
  importoSopra: string;
  tariffa_pallanuoto: string;
  tariffa_assistenza_bagnanti: string;
  tariffa_corso_nuoto: string;
  tariffa_lezioni_private: string;
  tariffa_1_1_corso: string;
  tariffa_gara_agonistica_mezza_giornata: string;
  tariffa_gara_agonistica_giornata_intera: string;
  data_inizio: string;
};

const CATEGORIE: { valore: Categoria; etichetta: string }[] = [
  { valore: "amministrazione", etichetta: "Amministrazione" },
  { valore: "bar", etichetta: "Bar" },
  { valore: "beauty_farm", etichetta: "Beauty farm" },
  { valore: "fitness", etichetta: "Fitness" },
  { valore: "nuoto", etichetta: "Nuoto" },
  { valore: "pulizie", etichetta: "Pulizie" },
  { valore: "sala_attrezzi", etichetta: "Sala attrezzi" },
];

const CATEGORIE_SENZA_DISCIPLINA: Categoria[] = [
  "amministrazione",
  "bar",
  "beauty_farm",
  "nuoto",
  "pulizie",
  "sala_attrezzi",
];

const formIniziale: FormData = {
  nome: "",
  cognome: "",
  note: "",
};

const oggi = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const formCompensoIniziale = (): FormCompenso => ({
  categoria: "",
  disciplina_id: "",
  tipo: "oraria_fissa",
  importo: "",
  percentuale: "",
  soglia: "10",
  importoSotto: "",
  importoSopra: "",
  tariffa_pallanuoto: "",
  tariffa_assistenza_bagnanti: "",
  tariffa_corso_nuoto: "",
  tariffa_lezioni_private: "",
  tariffa_1_1_corso: "",
  tariffa_gara_agonistica_mezza_giornata: "",
  tariffa_gara_agonistica_giornata_intera: "",
  data_inizio: oggi(),
});

function euro(valore: number | null | undefined) {
  return `${Number(valore ?? 0).toFixed(2).replace(".", ",")} €`;
}

function nomeCategoria(categoria: Categoria | "") {
  return CATEGORIE.find((c) => c.valore === categoria)?.etichetta ?? "";
}

function nomeTipo(tipo: string) {
  if (tipo === "disciplina") return "Tariffa oraria fissa";
  if (tipo === "giornaliero") return "Tariffa in base ai partecipanti";
  if (tipo === "fisso_mensile") return "Fisso mensile";
  if (tipo === "percentuale_abbonamenti") return "Percentuale sugli abbonamenti";
  return tipo;
}

function tipiDisponibili(categoria: Categoria | ""): TipoCompenso[] {
  if (
    categoria === "amministrazione" ||
    categoria === "pulizie" ||
    categoria === "beauty_farm" ||
    categoria === "bar" ||
    categoria === "sala_attrezzi" ||
    categoria === "nuoto"
  ) {
    return [
      "oraria_fissa",
      ...(categoria === "nuoto" ? [] : ["mensile" as TipoCompenso]),
    ];
  }

  return ["oraria_fissa", "partecipanti", "mensile", "percentuale"];
}

function numeroValido(valore: string) {
  return valore.trim() !== "" && Number.isFinite(Number(valore)) && Number(valore) >= 0;
}

function confrontaTesti(a: string, b: string) {
  return a.localeCompare(b, "it", {
    sensitivity: "base",
    numeric: true,
  });
}

function confrontaIstruttori(a: Istruttore, b: Istruttore) {
  const confrontoCognome = confrontaTesti(
    a.cognome.trim(),
    b.cognome.trim()
  );

  if (confrontoCognome !== 0) return confrontoCognome;

  return confrontaTesti(a.nome.trim(), b.nome.trim());
}

function nomeCompletoIstruttore(istruttore: Istruttore) {
  return `${istruttore.cognome} ${istruttore.nome}`;
}

export default function IstruttoriPage() {
  const supabase = useMemo(() => createClient(), []);

  const [istruttori, setIstruttori] = useState<Istruttore[]>([]);
  const [discipline, setDiscipline] = useState<Disciplina[]>([]);
  const [regole, setRegole] = useState<Regola[]>([]);
  const [fasce, setFasce] = useState<Fascia[]>([]);

  const [ricerca, setRicerca] = useState("");
  const [filtro, setFiltro] = useState<"tutti" | "attivi" | "non_attivi">("tutti");

  const [caricamento, setCaricamento] = useState(true);
  const [salvataggio, setSalvataggio] = useState(false);
  const [eliminazioneId, setEliminazioneId] = useState<string | null>(null);

  const [modaleAperto, setModaleAperto] = useState(false);
  const [istruttoreModifica, setIstruttoreModifica] = useState<Istruttore | null>(null);
  const [form, setForm] = useState<FormData>(formIniziale);

  const [compensiAperti, setCompensiAperti] = useState(false);
  const [istruttoreCompensi, setIstruttoreCompensi] = useState<Istruttore | null>(null);
  const [modaleRegolaAperto, setModaleRegolaAperto] = useState(false);
  const [regolaModifica, setRegolaModifica] = useState<Regola | null>(null);
  const [formCompenso, setFormCompenso] = useState<FormCompenso>(formCompensoIniziale());

  const [messaggio, setMessaggio] = useState("");
  const [errore, setErrore] = useState("");

  async function caricaIstruttori() {
    setCaricamento(true);
    setErrore("");

    const { data, error } = await supabase
      .from("istruttori")
      .select("id, nome, cognome, note, attivo")
      .eq("archiviato", false)
      .order("cognome", { ascending: true })
      .order("nome", { ascending: true });

    if (error) {
      setErrore(`Errore nel caricamento: ${error.message}`);
      setIstruttori([]);
    } else {
      setIstruttori(
        ([...(data ?? [])] as Istruttore[]).sort(confrontaIstruttori)
      );
    }

    setCaricamento(false);
  }

  async function caricaDatiCompensi() {
    const [disciplineResult, regoleResult] = await Promise.all([
      supabase
        .from("discipline")
        .select("id, nome, categoria, attiva")
        .order("nome"),
      supabase
        .from("regole_compenso")
        .select(`
          id,
          istruttore_id,
          categoria,
          disciplina_id,
          tipo_compenso,
          unita_calcolo,
          importo,
          percentuale,
          tariffa_pallanuoto,
          tariffa_assistenza_bagnanti,
          tariffa_corso_nuoto,
          tariffa_lezioni_private,
          tariffa_1_1_corso,
          tariffa_gara_agonistica_mezza_giornata,
          tariffa_gara_agonistica_giornata_intera,
          data_inizio,
          data_fine,
          attiva
        `)
        .order("data_inizio", { ascending: false }),
    ]);

    if (disciplineResult.error) {
      setErrore(`Errore nel caricamento delle discipline: ${disciplineResult.error.message}`);
      return;
    }

    if (regoleResult.error) {
      setErrore(`Errore nel caricamento dei compensi: ${regoleResult.error.message}`);
      return;
    }

    setDiscipline((disciplineResult.data ?? []) as Disciplina[]);
    setRegole((regoleResult.data ?? []) as Regola[]);

    const regoleData = (regoleResult.data ?? []) as Regola[];

    if (regoleData.length > 0) {
      const { data, error } = await supabase
        .from("fasce_compenso")
        .select("id, regola_compenso_id, min_presenti, max_presenti, importo")
        .in("regola_compenso_id", regoleData.map((r) => r.id));

      if (error) {
        setErrore(`Errore nel caricamento delle fasce: ${error.message}`);
        return;
      }

      setFasce((data ?? []) as Fascia[]);
    } else {
      setFasce([]);
    }
  }

  useEffect(() => {
    void caricaIstruttori();
    void caricaDatiCompensi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const istruttoriFiltrati = istruttori
    .filter((istruttore) => {
      const testo = ricerca.toLowerCase().trim();

      const corrispondeRicerca =
        `${istruttore.nome} ${istruttore.cognome}`
          .toLowerCase()
          .includes(testo) ||
        `${istruttore.cognome} ${istruttore.nome}`
          .toLowerCase()
          .includes(testo);

      const corrispondeFiltro =
        filtro === "tutti" ||
        (filtro === "attivi" && istruttore.attivo) ||
        (filtro === "non_attivi" && !istruttore.attivo);

      return corrispondeRicerca && corrispondeFiltro;
    })
    .sort(confrontaIstruttori);

  const totaleAttivi = istruttori.filter((i) => i.attivo).length;
  const totaleNonAttivi = istruttori.length - totaleAttivi;

  function apriNuovo() {
    setIstruttoreModifica(null);
    setForm(formIniziale);
    setErrore("");
    setMessaggio("");
    setModaleAperto(true);
  }

  function apriModifica(istruttore: Istruttore) {
    setIstruttoreModifica(istruttore);
    setForm({
      nome: istruttore.nome,
      cognome: istruttore.cognome,
      note: istruttore.note ?? "",
    });
    setErrore("");
    setMessaggio("");
    setModaleAperto(true);
  }

  function chiudiModale() {
    if (salvataggio) return;
    setModaleAperto(false);
    setIstruttoreModifica(null);
    setForm(formIniziale);
    setErrore("");
  }

  function aggiornaCampo(campo: keyof FormData, valore: string) {
    setForm((precedente) => ({ ...precedente, [campo]: valore }));
  }

  async function salvaIstruttore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrore("");
    setMessaggio("");

    const nome = form.nome.trim();
    const cognome = form.cognome.trim();

    if (!nome || !cognome) {
      setErrore("Nome e cognome sono obbligatori.");
      return;
    }

    setSalvataggio(true);

    const dati = {
      nome,
      cognome,
      note: form.note.trim() || null,
    };

    const risultato = istruttoreModifica
      ? await supabase.from("istruttori").update(dati).eq("id", istruttoreModifica.id)
      : await supabase.from("istruttori").insert(dati);

    if (risultato.error) {
      setErrore(`Errore durante il salvataggio: ${risultato.error.message}`);
      setSalvataggio(false);
      return;
    }

    setModaleAperto(false);
    setIstruttoreModifica(null);
    setForm(formIniziale);
    setMessaggio(
      istruttoreModifica
        ? "Istruttore modificato correttamente."
        : "Istruttore inserito correttamente."
    );

    await caricaIstruttori();
    setSalvataggio(false);
  }

  async function cambiaStato(istruttore: Istruttore) {
    const nuovoStato = !istruttore.attivo;
    const nomeCompleto = nomeCompletoIstruttore(istruttore);

    const conferma = window.confirm(
      nuovoStato
        ? `Vuoi riattivare ${nomeCompleto}?`
        : `Vuoi disattivare ${nomeCompleto}?`
    );

    if (!conferma) return;

    setErrore("");
    setMessaggio("");

    const { error } = await supabase
      .from("istruttori")
      .update({ attivo: nuovoStato })
      .eq("id", istruttore.id);

    if (error) {
      setErrore(`Errore durante la modifica: ${error.message}`);
      return;
    }

    setMessaggio(
      nuovoStato
        ? "Istruttore riattivato correttamente."
        : "Istruttore disattivato correttamente."
    );

    await caricaIstruttori();
  }

  async function eliminaIstruttore(istruttore: Istruttore) {
    const nomeCompleto = nomeCompletoIstruttore(istruttore);

    const conferma = window.confirm(
      `ATTENZIONE: stai per eliminare ${nomeCompleto} dalla gestione operativa.\n\n` +
      "Verranno eliminati:\n" +
      "• Corsi e lezioni\n" +
      "• Presenze\n" +
      "• Abbonamenti collegati\n" +
      "• Regole e fasce di compenso\n" +
      "• Compensi dei mesi non chiusi\n\n" +
      "Saranno conservati i compensi dei mesi chiusi, i relativi pagamenti e lo storico delle ore.\n\n" +
      "L'operazione non può essere annullata. Vuoi continuare?"
    );

    if (!conferma) return;

    setErrore("");
    setMessaggio("");
    setEliminazioneId(istruttore.id);

    const { error } = await supabase.rpc(
      "elimina_istruttore_archiviando_storico",
      {
        p_istruttore_id: istruttore.id,
      }
    );

    if (error) {
      setErrore(
        `Errore durante l'eliminazione di ${nomeCompleto}: ${error.message}`
      );
      setEliminazioneId(null);
      return;
    }

    setMessaggio(
      `${nomeCompleto} è stato eliminato dalla gestione operativa. Lo storico dei mesi chiusi è stato conservato.`
    );

    await caricaIstruttori();
    await caricaDatiCompensi();

    setEliminazioneId(null);
  }

  function regoleIstruttore(id: string) {
    return regole.filter((r) => r.istruttore_id === id);
  }

  function regoleAttuali(id: string) {
    const dataOggi = oggi();
    return regoleIstruttore(id).filter(
      (r) =>
        r.attiva &&
        r.data_inizio <= dataOggi &&
        (!r.data_fine || r.data_fine >= dataOggi)
    );
  }

  function nomeDisciplina(id: string | null) {
    if (!id) return "";
    return discipline.find((d) => d.id === id)?.nome ?? "Disciplina";
  }

  function categoriaDisciplina(id: string | null): Categoria | "" {
    return discipline.find((d) => d.id === id)?.categoria ?? "";
  }

  function categoriaRegola(regola: Regola): Categoria | "" {
    if (regola.disciplina_id) {
      return categoriaDisciplina(regola.disciplina_id);
    }

    return regola.categoria ?? "";
  }

  function disciplinePerCategoria(istruttoreId: string, categoria: Categoria) {
    const idDiscipline = regoleAttuali(istruttoreId)
      .filter((regola) => categoriaRegola(regola) === categoria)
      .map((regola) => regola.disciplina_id)
      .filter((id): id is string => Boolean(id));

    return discipline
      .filter((disciplina) =>
        idDiscipline.includes(disciplina.id) &&
        disciplina.categoria === categoria
      )
      .map((disciplina) => disciplina.nome)
      .filter((nome, indice, elenco) => elenco.indexOf(nome) === indice)
      .sort(confrontaTesti);
  }

  function haCategoriaAssegnata(istruttoreId: string) {
    const regoleValide = regoleAttuali(istruttoreId);

    return CATEGORIE.some((categoria) => {
      if (categoria.valore === "fitness") {
        return disciplinePerCategoria(istruttoreId, categoria.valore).length > 0;
      }

      return regoleValide.some(
        (regola) => categoriaRegola(regola) === categoria.valore
      );
    });
  }

  function istruttoreHaCategoriaSenzaDisciplina(
    istruttoreId: string,
    categoria: Categoria
  ) {
    if (!CATEGORIE_SENZA_DISCIPLINA.includes(categoria)) {
      return false;
    }

    return regoleAttuali(istruttoreId).some(
      (regola) =>
        !regola.disciplina_id &&
        categoriaRegola(regola) === categoria
    );
  }

  function riepilogoCompetenzeIstruttore(istruttoreId: string) {
    const aree: string[] = [];
    const disciplineAssegnate: string[] = [];

    CATEGORIE.forEach((categoria) => {
      if (categoria.valore === "fitness") {
        const elenco = disciplinePerCategoria(istruttoreId, "fitness");

        if (elenco.length > 0) {
          aree.push(categoria.etichetta);
          disciplineAssegnate.push(...elenco);
        }

        return;
      }

      if (
        istruttoreHaCategoriaSenzaDisciplina(
          istruttoreId,
          categoria.valore
        )
      ) {
        aree.push(categoria.etichetta);
      }
    });

    return {
      aree: aree.join(", ") || "Da assegnare",
      discipline: [...new Set(disciplineAssegnate)].join(", ") || "—",
    };
  }

  function esportaExcel() {
    if (istruttoriFiltrati.length === 0) return;

    const dati = istruttoriFiltrati.map((istruttore) => {
      const competenze = riepilogoCompetenzeIstruttore(istruttore.id);

      return {
        Cognome: istruttore.cognome,
        Nome: istruttore.nome,
        Stato: istruttore.attivo ? "Attivo" : "Non attivo",
        "Aree di competenza": competenze.aree,
        Discipline: competenze.discipline,
        Note: istruttore.note ?? "",
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dati);

    worksheet["!cols"] = [
      { wch: 22 },
      { wch: 20 },
      { wch: 16 },
      { wch: 30 },
      { wch: 40 },
      { wch: 45 },
    ];

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Istruttori"
    );

    XLSX.writeFile(
      workbook,
      `HBS_Istruttori_${oggi()}.xlsx`
    );
  }

  function esportaPDF() {
    if (istruttoriFiltrati.length === 0) return;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const dataFile = oggi();

    doc.setFillColor(224, 0, 27);
    doc.rect(0, 0, 297, 32, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(19);
    doc.text("HBS - HEART BEAT SPORT", 14, 14);

    doc.setFontSize(12);
    doc.text("Elenco istruttori", 14, 23);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      `Esportazione del ${new Date(`${dataFile}T12:00:00`).toLocaleDateString("it-IT")}`,
      282,
      14,
      { align: "right" }
    );

    doc.setTextColor(40, 40, 40);
    doc.setFontSize(10);
    doc.text(
      `Totale istruttori: ${istruttoriFiltrati.length}`,
      14,
      41
    );

    const righe = istruttoriFiltrati.map((istruttore) => {
      const competenze = riepilogoCompetenzeIstruttore(istruttore.id);

      return [
        istruttore.cognome,
        istruttore.nome,
        istruttore.attivo ? "Attivo" : "Non attivo",
        competenze.aree,
        competenze.discipline,
        istruttore.note ?? "—",
      ];
    });

    autoTable(doc, {
      startY: 47,
      head: [[
        "Cognome",
        "Nome",
        "Stato",
        "Aree di competenza",
        "Discipline",
        "Note",
      ]],
      body: righe,
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 3,
        overflow: "linebreak",
        textColor: [40, 40, 40],
      },
      headStyles: {
        fillColor: [224, 0, 27],
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      alternateRowStyles: {
        fillColor: [245, 245, 245],
      },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 30 },
        2: { cellWidth: 25 },
        3: { cellWidth: 45 },
        4: { cellWidth: 55 },
        5: { cellWidth: "auto" },
      },
      margin: {
        left: 14,
        right: 14,
        bottom: 18,
      },
      didDrawPage: () => {
        doc.setFontSize(8);
        doc.setTextColor(120, 120, 120);

        doc.text(
          `HBS - Elenco istruttori | Pagina ${doc.getNumberOfPages()}`,
          282,
          202,
          { align: "right" }
        );
      },
    });

    doc.save(`HBS_Istruttori_${dataFile}.pdf`);
  }

  function apriCompensi(istruttore: Istruttore) {
    setErrore("");
    setMessaggio("");
    setIstruttoreCompensi(istruttore);
    setCompensiAperti(true);
  }

  function chiudiCompensi() {
    if (salvataggio) return;
    setCompensiAperti(false);
    setModaleRegolaAperto(false);
    setIstruttoreCompensi(null);
    setRegolaModifica(null);
    setErrore("");
  }

  function apriNuovaRegola() {
    if (!istruttoreCompensi) return;

    setErrore("");
    setRegolaModifica(null);
    setFormCompenso(formCompensoIniziale());
    setModaleRegolaAperto(true);
  }

  function apriModificaRegola(regola: Regola) {
    setErrore("");
    setRegolaModifica(regola);

    const fasciaRegola = fasce
      .filter((f) => f.regola_compenso_id === regola.id)
      .sort((a, b) => a.min_presenti - b.min_presenti);

    let tipo: TipoCompenso = "oraria_fissa";

    if (regola.tipo_compenso === "giornaliero") tipo = "partecipanti";
    if (regola.tipo_compenso === "fisso_mensile") tipo = "mensile";
    if (regola.tipo_compenso === "percentuale_abbonamenti") tipo = "percentuale";

    const categoria = categoriaRegola(regola);

    setFormCompenso({
      categoria,
      disciplina_id: regola.disciplina_id ?? "",
      tipo,
      importo: regola.importo?.toString() ?? "",
      percentuale: regola.percentuale?.toString() ?? "",
      soglia: fasciaRegola[0]?.max_presenti?.toString() ?? "10",
      importoSotto: fasciaRegola[0]?.importo?.toString() ?? "",
      importoSopra: fasciaRegola[1]?.importo?.toString() ?? "",
      tariffa_pallanuoto: regola.tariffa_pallanuoto?.toString() ?? "",
      tariffa_assistenza_bagnanti: regola.tariffa_assistenza_bagnanti?.toString() ?? "",
      tariffa_corso_nuoto: regola.tariffa_corso_nuoto?.toString() ?? "",
      tariffa_lezioni_private: regola.tariffa_lezioni_private?.toString() ?? "",
      tariffa_1_1_corso: regola.tariffa_1_1_corso?.toString() ?? "",
      tariffa_gara_agonistica_mezza_giornata:
        regola.tariffa_gara_agonistica_mezza_giornata?.toString() ?? "",
      tariffa_gara_agonistica_giornata_intera:
        regola.tariffa_gara_agonistica_giornata_intera?.toString() ?? "",
      data_inizio: regola.data_inizio,
    });

    setModaleRegolaAperto(true);
  }

  function aggiornaCampoCompenso(campo: keyof FormCompenso, valore: string) {
    setFormCompenso((precedente) => {
      const aggiornato = { ...precedente, [campo]: valore };

      if (campo === "categoria") {
        aggiornato.disciplina_id = "";
        const tipi = tipiDisponibili(valore as Categoria | "");
        aggiornato.tipo = tipi[0] ?? "oraria_fissa";
      }

      return aggiornato;
    });
  }

  async function salvaRegola(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!istruttoreCompensi) return;

    setErrore("");

    const f = formCompenso;
    const dataInizio = f.data_inizio;
    const importo = Number(f.importo);
    const percentuale = Number(f.percentuale);
    const soglia = Number(f.soglia);
    const importoSotto = Number(f.importoSotto);
    const importoSopra = Number(f.importoSopra);

    if (!f.categoria) {
      setErrore("Seleziona un'area di competenza.");
      return;
    }

    const richiedeDisciplina = f.categoria === "fitness";
    const disciplinaSelezionata = richiedeDisciplina
      ? discipline.find((d) => d.id === f.disciplina_id)
      : null;

    if (richiedeDisciplina && (!f.disciplina_id || !disciplinaSelezionata)) {
      setErrore("Seleziona una disciplina.");
      return;
    }

    if (
      richiedeDisciplina &&
      disciplinaSelezionata?.categoria !== f.categoria
    ) {
      setErrore("La disciplina selezionata non appartiene all'area di competenza scelta.");
      return;
    }

    if (!dataInizio) {
      setErrore("Inserisci la data di inizio validità.");
      return;
    }

    const tipiAmmessi = tipiDisponibili(f.categoria);

    if (!tipiAmmessi.includes(f.tipo)) {
      setErrore("La tipologia di compenso selezionata non è consentita per questa area di competenza.");
      return;
    }

    if (f.categoria === "nuoto") {
      const campiNuotoObbligatori = [
        { nome: "Assistenza bagnanti", valore: f.tariffa_assistenza_bagnanti },
        { nome: "Corso di nuoto", valore: f.tariffa_corso_nuoto },
        { nome: "Lezioni private", valore: f.tariffa_lezioni_private },
        { nome: "1:1 nel corso", valore: f.tariffa_1_1_corso },
      ];

      for (const campo of campiNuotoObbligatori) {
        if (!numeroValido(campo.valore)) {
          setErrore(`Inserisci una tariffa valida per: ${campo.nome}.`);
          return;
        }
      }

      const campiNuotoFacoltativi = [
        { nome: "Pallanuoto", valore: f.tariffa_pallanuoto },
        {
          nome: "Gara agonistica mezza giornata",
          valore: f.tariffa_gara_agonistica_mezza_giornata,
        },
        {
          nome: "Gara agonistica giornata intera",
          valore: f.tariffa_gara_agonistica_giornata_intera,
        },
      ];

      for (const campo of campiNuotoFacoltativi) {
        if (campo.valore !== "" && !numeroValido(campo.valore)) {
          setErrore(`Inserisci una tariffa valida per: ${campo.nome}, oppure lascia il campo vuoto.`);
          return;
        }
      }
    } else if (
      f.tipo === "oraria_fissa" &&
      !numeroValido(f.importo)
    ) {
      setErrore("Inserisci un importo orario valido.");
      return;
    }

    if (f.tipo === "mensile" && !numeroValido(f.importo)) {
      setErrore("Inserisci un importo mensile valido.");
      return;
    }

    if (
      f.tipo === "percentuale" &&
      (!f.percentuale ||
        !Number.isFinite(percentuale) ||
        percentuale < 0 ||
        percentuale > 100)
    ) {
      setErrore("Inserisci una percentuale valida, compresa tra 0 e 100.");
      return;
    }

    if (
      f.tipo === "partecipanti" &&
      (
        !Number.isInteger(soglia) ||
        soglia < 0 ||
        !numeroValido(f.importoSotto) ||
        !numeroValido(f.importoSopra)
      )
    ) {
      setErrore("Controlla la soglia e i due importi delle fasce.");
      return;
    }

    setSalvataggio(true);

    const tipoDatabase =
      f.tipo === "oraria_fissa"
        ? "disciplina"
        : f.tipo === "partecipanti"
          ? "giornaliero"
          : f.tipo === "mensile"
            ? "fisso_mensile"
            : "percentuale_abbonamenti";

    const isNuoto = f.categoria === "nuoto";

    const datiRegola = {
      istruttore_id: istruttoreCompensi.id,
      categoria: f.categoria,
      disciplina_id: richiedeDisciplina ? f.disciplina_id : null,
      tipo_compenso: tipoDatabase,
      unita_calcolo: f.tipo === "oraria_fissa" ? "ora" : null,
      importo:
        !isNuoto && (f.tipo === "oraria_fissa" || f.tipo === "mensile")
          ? importo
          : null,
      percentuale: f.tipo === "percentuale" ? percentuale : null,

      // La tariffa Neonatale è stata eliminata:
      // azzeriamo l'eventuale valore precedente nel database.
      tariffa_neonatale: null,

      tariffa_pallanuoto: isNuoto && f.tariffa_pallanuoto !== ""
        ? Number(f.tariffa_pallanuoto)
        : null,
      tariffa_assistenza_bagnanti: isNuoto
        ? Number(f.tariffa_assistenza_bagnanti)
        : null,
      tariffa_corso_nuoto: isNuoto
        ? Number(f.tariffa_corso_nuoto)
        : null,
      tariffa_lezioni_private: isNuoto
        ? Number(f.tariffa_lezioni_private)
        : null,
      tariffa_1_1_corso: isNuoto
        ? Number(f.tariffa_1_1_corso)
        : null,
      tariffa_gara_agonistica_mezza_giornata:
        isNuoto && f.tariffa_gara_agonistica_mezza_giornata !== ""
          ? Number(f.tariffa_gara_agonistica_mezza_giornata)
          : null,
      tariffa_gara_agonistica_giornata_intera:
        isNuoto && f.tariffa_gara_agonistica_giornata_intera !== ""
          ? Number(f.tariffa_gara_agonistica_giornata_intera)
          : null,

      data_inizio: dataInizio,
      data_fine: null,
      attiva: true,
    };

    const vecchiaRegola = regolaModifica;
    const aggiornaStessaRegola =
      !!vecchiaRegola && vecchiaRegola.data_inizio === dataInizio;

    let nuovaRegolaId: string | null = null;

    if (aggiornaStessaRegola && vecchiaRegola) {
      const { error } = await supabase
        .from("regole_compenso")
        .update(datiRegola)
        .eq("id", vecchiaRegola.id);

      if (error) {
        setErrore(`Errore nel salvataggio della regola: ${error.message}`);
        setSalvataggio(false);
        return;
      }

      nuovaRegolaId = vecchiaRegola.id;
    } else {
      if (vecchiaRegola) {
        const giornoPrecedente = new Date(`${dataInizio}T12:00:00`);
        giornoPrecedente.setDate(giornoPrecedente.getDate() - 1);
        const dataFinePrecedente = [
          giornoPrecedente.getFullYear(),
          String(giornoPrecedente.getMonth() + 1).padStart(2, "0"),
          String(giornoPrecedente.getDate()).padStart(2, "0"),
        ].join("-");

        if (dataFinePrecedente < vecchiaRegola.data_inizio) {
          setErrore("La nuova data di inizio deve essere successiva alla data di inizio della regola precedente.");
          setSalvataggio(false);
          return;
        }

        const { error: chiusuraErrore } = await supabase
          .from("regole_compenso")
          .update({
            data_fine: dataFinePrecedente,
            attiva: false,
          })
          .eq("id", vecchiaRegola.id);

        if (chiusuraErrore) {
          setErrore(`Errore nella chiusura della vecchia tariffa: ${chiusuraErrore.message}`);
          setSalvataggio(false);
          return;
        }
      }

      const { data, error } = await supabase
        .from("regole_compenso")
        .insert(datiRegola)
        .select("id")
        .single();

      if (error || !data) {
        if (vecchiaRegola) {
          await supabase
            .from("regole_compenso")
            .update({
              data_fine: vecchiaRegola.data_fine,
              attiva: vecchiaRegola.attiva,
            })
            .eq("id", vecchiaRegola.id);
        }

        setErrore(`Errore nella creazione della nuova tariffa: ${error?.message ?? "Nessun dato restituito."}`);
        setSalvataggio(false);
        return;
      }

      nuovaRegolaId = data.id;
    }

    if (!nuovaRegolaId) {
      setErrore("Non è stato possibile identificare la regola salvata.");
      setSalvataggio(false);
      return;
    }

    if (f.tipo === "partecipanti") {
      const { error: eliminaErrore } = await supabase
        .from("fasce_compenso")
        .delete()
        .eq("regola_compenso_id", nuovaRegolaId);

      if (eliminaErrore) {
        setErrore(`La regola è stata salvata, ma non è stato possibile aggiornare le fasce: ${eliminaErrore.message}`);
        setSalvataggio(false);
        await caricaDatiCompensi();
        return;
      }

      const { error: fasceErrore } = await supabase
        .from("fasce_compenso")
        .insert([
          {
            regola_compenso_id: nuovaRegolaId,
            min_presenti: 0,
            max_presenti: soglia,
            importo: importoSotto,
          },
          {
            regola_compenso_id: nuovaRegolaId,
            min_presenti: soglia + 1,
            max_presenti: null,
            importo: importoSopra,
          },
        ]);

      if (fasceErrore) {
        setErrore(`La regola è stata salvata, ma si è verificato un errore nelle fasce: ${fasceErrore.message}`);
        setSalvataggio(false);
        await caricaDatiCompensi();
        return;
      }
    } else {
      const { error: eliminaErrore } = await supabase
        .from("fasce_compenso")
        .delete()
        .eq("regola_compenso_id", nuovaRegolaId);

      if (eliminaErrore) {
        setErrore(`La regola è stata salvata, ma non è stato possibile rimuovere le vecchie fasce: ${eliminaErrore.message}`);
        setSalvataggio(false);
        await caricaDatiCompensi();
        return;
      }
    }

    setModaleRegolaAperto(false);
    setRegolaModifica(null);
    setFormCompenso(formCompensoIniziale());
    setMessaggio("Compenso salvato correttamente.");

    await caricaDatiCompensi();
    setSalvataggio(false);
  }

  async function disattivaRegola(regola: Regola) {
    const nome = regola.disciplina_id
      ? nomeDisciplina(regola.disciplina_id)
      : nomeCategoriaDaRegola(regola);

    const conferma = window.confirm(
      `Vuoi terminare la tariffa${nome ? ` di ${nome}` : ""}? La tariffa rimarrà nello storico.`
    );

    if (!conferma) return;

    const dataFine = oggi();

    const { error } = await supabase
      .from("regole_compenso")
      .update({
        attiva: false,
        data_fine: dataFine,
      })
      .eq("id", regola.id);

    if (error) {
      setErrore(`Errore durante la chiusura della tariffa: ${error.message}`);
      return;
    }

    setMessaggio("Tariffa terminata correttamente.");
    await caricaDatiCompensi();
  }

  function nomeCategoriaDaRegola(regola: Regola) {
    const categoria = categoriaRegola(regola);

    if (categoria) {
      return nomeCategoria(categoria);
    }

    return "Categoria non identificata";
  }

  function riepilogoRegola(regola: Regola) {
    const categoria = categoriaRegola(regola);

    if (categoria === "nuoto") {
      const tariffeOrarie = [
        { nome: "Pallanuoto", valore: regola.tariffa_pallanuoto },
        { nome: "Assistenza bagnanti", valore: regola.tariffa_assistenza_bagnanti },
        { nome: "Corso di nuoto", valore: regola.tariffa_corso_nuoto },
        { nome: "Lezioni private", valore: regola.tariffa_lezioni_private },
        { nome: "1:1 nel corso", valore: regola.tariffa_1_1_corso },
      ].filter((x) => x.valore !== null);

      const tariffeGare = [
        {
          nome: "Gara agonistica mezza giornata",
          valore: regola.tariffa_gara_agonistica_mezza_giornata,
        },
        {
          nome: "Gara agonistica giornata intera",
          valore: regola.tariffa_gara_agonistica_giornata_intera,
        },
      ].filter((x) => x.valore !== null);

      const riepilogo = [
        ...tariffeOrarie.map(
          (x) => `${x.nome}: ${euro(x.valore)} / ora`
        ),
        ...tariffeGare.map(
          (x) => `${x.nome}: ${euro(x.valore)} / gara`
        ),
      ];

      if (riepilogo.length === 0) return "Tariffe non configurate";

      return riepilogo.join(" · ");
    }

    if (regola.tipo_compenso === "disciplina") {
      return `${euro(regola.importo)} / ora`;
    }

    if (regola.tipo_compenso === "fisso_mensile") {
      return `${euro(regola.importo)} / mese`;
    }

    if (regola.tipo_compenso === "percentuale_abbonamenti") {
      return `${Number(regola.percentuale ?? 0)}%`;
    }

    const f = fasce
      .filter((x) => x.regola_compenso_id === regola.id)
      .sort((a, b) => a.min_presenti - b.min_presenti);

    if (f.length === 0) return "Fasce non configurate";

    return f
      .map((x) =>
        x.max_presenti === null
          ? `Oltre ${x.min_presenti - 1}: ${euro(x.importo)}`
          : `Fino a ${x.max_presenti}: ${euro(x.importo)}`
      )
      .join(" · ");
  }

  const regoleVisibili = istruttoreCompensi
    ? regoleIstruttore(istruttoreCompensi.id).sort((a, b) =>
        b.data_inizio.localeCompare(a.data_inizio)
      )
    : [];

  const regoleAttiveVisibili = istruttoreCompensi
    ? regoleAttuali(istruttoreCompensi.id)
    : [];

  const disciplineDisponibili = discipline
    .filter(
      (d) =>
        d.attiva &&
        d.categoria === "fitness" &&
        !regoleAttiveVisibili.some((r) => r.disciplina_id === d.id)
    )
    .sort((a, b) => confrontaTesti(a.nome, b.nome));

  const disciplineSelezionabili = discipline
    .filter((d) => {
      if (!d.attiva || formCompenso.categoria !== "fitness") return false;
      if (d.categoria !== "fitness") return false;
      if (regolaModifica?.disciplina_id === d.id) return true;
      return !regoleAttiveVisibili.some((r) => r.disciplina_id === d.id);
    })
    .sort((a, b) => confrontaTesti(a.nome, b.nome));

  function renderTabellaGruppo(
    titolo: string,
    elenco: Istruttore[],
    categoria?: Categoria
  ) {
    const elencoOrdinato = [...elenco].sort(confrontaIstruttori);

    return (
      <section
        className="istruttori-category-section"
        key={categoria ?? "da-assegnare"}
      >
        <div className="istruttori-category-heading">
          <div>
            <h3>{titolo}</h3>
            <span>
              {elencoOrdinato.length}{" "}
              {elencoOrdinato.length === 1 ? "istruttore" : "istruttori"}
            </span>
          </div>
        </div>

        {elencoOrdinato.length === 0 ? (
          <div className="istruttori-category-empty">
            Nessun istruttore presente in questa categoria.
          </div>
        ) : (
          <div className="istruttori-table-wrapper">
            <table className="istruttori-table">
              <thead>
                <tr>
                  <th>ISTRUTTORE</th>
                  <th>DISCIPLINE</th>
                  <th>STATO</th>
                  <th>AZIONI</th>
                </tr>
              </thead>
              <tbody>
                {elencoOrdinato.map((istruttore) => {
                  const disciplineCategoria = categoria
                    ? disciplinePerCategoria(istruttore.id, categoria)
                    : [];

                  const haRegolaSenzaDisciplina = categoria
                    ? istruttoreHaCategoriaSenzaDisciplina(
                        istruttore.id,
                        categoria
                      )
                    : false;

                  return (
                    <tr key={istruttore.id}>
                      <td>
                        <div className="istruttore-person">
                          <div className="istruttore-avatar">
                            {istruttore.cognome.charAt(0).toUpperCase()}
                            {istruttore.nome.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <strong>
                              {nomeCompletoIstruttore(istruttore)}
                            </strong>
                            <span>Istruttore</span>
                          </div>
                        </div>
                      </td>

                      <td>
                        {categoria === "fitness" ? (
                          disciplineCategoria.length > 0 ? (
                            <div className="istruttore-discipline-list">
                              {disciplineCategoria.map((nome) => (
                                <span
                                  className="istruttore-discipline-tag"
                                  key={nome}
                                >
                                  {nome}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="istruttore-no-discipline">
                              Nessuna disciplina
                            </span>
                          )
                        ) : haRegolaSenzaDisciplina ? (
                          <span className="istruttore-no-discipline">
                            Compenso per categoria
                          </span>
                        ) : (
                          <span className="istruttore-no-discipline">
                            Non configurato
                          </span>
                        )}
                      </td>

                      <td>
                        <span
                          className={`istruttore-status ${
                            istruttore.attivo ? "active" : "inactive"
                          }`}
                        >
                          {istruttore.attivo ? "Attivo" : "Non attivo"}
                        </span>
                      </td>

                      <td>
                        <div className="istruttore-actions">
                          <button
                            className="istruttore-action compensation"
                            onClick={() => apriCompensi(istruttore)}
                            title="Gestisci compensi"
                            aria-label="Gestisci compensi"
                          >
                            <Wallet size={17} />
                          </button>

                          <button
                            className="istruttore-action edit"
                            onClick={() => apriModifica(istruttore)}
                            title="Modifica istruttore"
                            aria-label="Modifica istruttore"
                          >
                            <Pencil size={17} />
                          </button>

                          <button
                            className={`istruttore-action ${
                              istruttore.attivo ? "disable" : "enable"
                            }`}
                            onClick={() => cambiaStato(istruttore)}
                            title={
                              istruttore.attivo
                                ? "Disattiva istruttore"
                                : "Riattiva istruttore"
                            }
                            aria-label={
                              istruttore.attivo
                                ? "Disattiva istruttore"
                                : "Riattiva istruttore"
                            }
                          >
                            <Power size={17} />
                          </button>

                          <button
                            className="istruttore-action delete"
                            onClick={() => void eliminaIstruttore(istruttore)}
                            title="Elimina istruttore"
                            aria-label="Elimina istruttore"
                            disabled={
                              eliminazioneId !== null || salvataggio
                            }
                          >
                            {eliminazioneId === istruttore.id ? (
                              <LoaderCircle
                                size={17}
                                className="istruttori-loader"
                              />
                            ) : (
                              <Trash2 size={17} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="istruttori-page">
      {/* HEADER HBS */}
      <header className="istruttori-header">
        <div className="istruttori-header-main">
          <div className="istruttori-brand">
            <img
              src="/images/logo-hbs.png"
              alt="Logo HBS"
            />
          </div>

          <div className="istruttori-header-text">
            <p className="page-kicker">GESTIONE DEL PERSONALE</p>
            <h2>Istruttori</h2>
            <p className="page-description">
              Gestisci l'anagrafica, le discipline e i compensi dei tuoi istruttori.
            </p>
          </div>
        </div>

        <div className="istruttori-header-actions">
          <Link
            href="/"
            className="istruttori-dashboard-button"
            title="Torna alla Dashboard"
          >
            <LayoutDashboard size={18} />
            Dashboard
          </Link>

          <button
            className="istruttori-dashboard-button"
            onClick={esportaExcel}
            disabled={caricamento || istruttoriFiltrati.length === 0}
            title="Esporta gli istruttori in Excel"
          >
            <FileSpreadsheet size={18} />
            Excel
          </button>

          <button
            className="istruttori-dashboard-button"
            onClick={esportaPDF}
            disabled={caricamento || istruttoriFiltrati.length === 0}
            title="Esporta gli istruttori in PDF"
          >
            <FileText size={18} />
            PDF
          </button>

          <button
            className="istruttori-primary-button"
            onClick={apriNuovo}
          >
            <Plus size={19} />
            Nuovo istruttore
          </button>
        </div>
      </header>

      {/* RIEPILOGO */}
      <section className="istruttori-summary istruttori-main-section">
        <div className="istruttori-summary-card">
          <div className="istruttori-summary-icon">
            <Users size={21} />
          </div>
          <div>
            <span>Totale istruttori</span>
            <strong>{istruttori.length}</strong>
          </div>
        </div>

        <div className="istruttori-summary-card">
          <div className="istruttori-summary-icon attivi">
            <Users size={21} />
          </div>
          <div>
            <span>Istruttori attivi</span>
            <strong>{totaleAttivi}</strong>
          </div>
        </div>

        <div className="istruttori-summary-card">
          <div className="istruttori-summary-icon non-attivi">
            <Users size={21} />
          </div>
          <div>
            <span>Non attivi</span>
            <strong>{totaleNonAttivi}</strong>
          </div>
        </div>
      </section>

      {messaggio && (
        <div className="istruttori-message success">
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
        <div className="istruttori-message error">
          {errore}
          <button
            onClick={() => setErrore("")}
            aria-label="Chiudi"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ELENCO ISTRUTTORI */}
      <section className="istruttori-content istruttori-main-section">
        <div className="istruttori-toolbar">
          <div className="istruttori-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Cerca per nome o cognome..."
              value={ricerca}
              onChange={(e) => setRicerca(e.target.value)}
            />
          </div>

          <select
            value={filtro}
            onChange={(e) =>
              setFiltro(e.target.value as typeof filtro)
            }
            aria-label="Filtra istruttori"
          >
            <option value="tutti">Tutti gli istruttori</option>
            <option value="attivi">Solo attivi</option>
            <option value="non_attivi">Solo non attivi</option>
          </select>
        </div>

        {caricamento ? (
          <div className="istruttori-empty">
            <LoaderCircle
              className="istruttori-loader"
              size={30}
            />
            <p>Caricamento istruttori...</p>
          </div>
        ) : istruttoriFiltrati.length === 0 ? (
          <div className="istruttori-empty">
            <Users size={35} />
            <h3>
              {istruttori.length === 0
                ? "Nessun istruttore presente"
                : "Nessun risultato trovato"}
            </h3>
            <p>
              {istruttori.length === 0
                ? "Inserisci il primo istruttore per iniziare a utilizzare questa sezione."
                : "Prova a modificare la ricerca o il filtro selezionato."}
            </p>

            {istruttori.length === 0 && (
              <button
                className="istruttori-primary-button"
                onClick={apriNuovo}
              >
                <Plus size={18} />
                Inserisci istruttore
              </button>
            )}
          </div>
        ) : (
          <div className="istruttori-category-groups">
            {CATEGORIE.map((categoria) => {
              const elenco = istruttoriFiltrati.filter((istruttore) => {
                if (categoria.valore === "fitness") {
                  return (
                    disciplinePerCategoria(
                      istruttore.id,
                      "fitness"
                    ).length > 0
                  );
                }

                return istruttoreHaCategoriaSenzaDisciplina(
                  istruttore.id,
                  categoria.valore
                );
              });

              return renderTabellaGruppo(
                categoria.etichetta,
                elenco,
                categoria.valore
              );
            })}

            {renderTabellaGruppo(
              "Da assegnare",
              istruttoriFiltrati.filter(
                (istruttore) =>
                  !haCategoriaAssegnata(istruttore.id)
              )
            )}
          </div>
        )}
      </section>

      {/* MODALE ANAGRAFICA */}
      {modaleAperto && (
        <div
          className="istruttori-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) chiudiModale();
          }}
        >
          <div className="istruttori-modal">
            <div className="istruttori-modal-header">
              <div>
                <p className="page-kicker">ANAGRAFICA DEL PERSONALE</p>
                <h3>
                  {istruttoreModifica
                    ? "Modifica istruttore"
                    : "Nuovo istruttore"}
                </h3>
              </div>

              <button
                className="istruttori-modal-close"
                onClick={chiudiModale}
                disabled={salvataggio}
                aria-label="Chiudi finestra"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={salvaIstruttore}>
              <div className="istruttori-form-grid">
                <label>
                  Nome *
                  <input
                    type="text"
                    value={form.nome}
                    onChange={(e) =>
                      aggiornaCampo("nome", e.target.value)
                    }
                    placeholder="Inserisci il nome"
                    required
                  />
                </label>

                <label>
                  Cognome *
                  <input
                    type="text"
                    value={form.cognome}
                    onChange={(e) =>
                      aggiornaCampo("cognome", e.target.value)
                    }
                    placeholder="Inserisci il cognome"
                    required
                  />
                </label>

                <label className="full-width">
                  Note
                  <textarea
                    value={form.note}
                    onChange={(e) =>
                      aggiornaCampo("note", e.target.value)
                    }
                    placeholder="Eventuali informazioni aggiuntive..."
                    rows={3}
                  />
                </label>
              </div>

              {errore && (
                <div className="istruttori-message error">
                  {errore}
                </div>
              )}

              <div className="istruttori-modal-footer">
                <button
                  type="button"
                  className="istruttori-secondary-button"
                  onClick={chiudiModale}
                  disabled={salvataggio}
                >
                  Annulla
                </button>

                <button
                  type="submit"
                  className="istruttori-primary-button"
                  disabled={salvataggio}
                >
                  {salvataggio ? (
                    <>
                      <LoaderCircle
                        size={17}
                        className="istruttori-loader"
                      />
                      Salvataggio...
                    </>
                  ) : istruttoreModifica ? (
                    "Salva modifiche"
                  ) : (
                    "Inserisci istruttore"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE COMPENSI */}
      {compensiAperti && istruttoreCompensi && (
        <div
          className="istruttori-modal-overlay compensation-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) chiudiCompensi();
          }}
        >
          <div className="istruttori-modal compensation-modal">
            <div className="istruttori-modal-header">
              <div>
                <p className="page-kicker">CONFIGURAZIONE ECONOMICA</p>
                <h3>
                  Compensi di {nomeCompletoIstruttore(istruttoreCompensi)}
                </h3>
                <p className="compensation-subtitle">
                  Fitness: tariffe per disciplina. Altre aree: tariffe direttamente per categoria.
                </p>
              </div>

              <button
                className="istruttori-modal-close"
                onClick={chiudiCompensi}
                disabled={salvataggio}
                aria-label="Chiudi"
              >
                <X size={21} />
              </button>
            </div>

            <div className="compensation-body">
              {errore && (
                <div className="istruttori-message error">
                  {errore}
                </div>
              )}

              {messaggio && (
                <div className="istruttori-message success">
                  {messaggio}
                </div>
              )}

              <div className="compensation-section-heading">
                <div>
                  <h4>Compensi e tariffe</h4>
                  <p>
                    Le tariffe attive oggi sono mostrate per prime. Le precedenti rimangono nello storico.
                  </p>
                </div>

                <button
                  className="istruttori-primary-button"
                  onClick={apriNuovaRegola}
                >
                  <Plus size={17} />
                  Aggiungi compenso
                </button>
              </div>

              {regoleVisibili.length === 0 ? (
                <div className="compensation-empty">
                  <Wallet size={30} />
                  <strong>Nessun compenso configurato</strong>
                  <span>
                    Aggiungi una categoria e scegli la relativa tipologia di pagamento.
                  </span>
                </div>
              ) : (
                <div className="compensation-list">
                  {regoleVisibili.map((regola) => {
                    const attiva = regoleAttiveVisibili.some(
                      (r) => r.id === regola.id
                    );

                    const categoria = categoriaRegola(regola);

                    const titolo = regola.disciplina_id
                      ? nomeDisciplina(regola.disciplina_id)
                      : nomeCategoriaDaRegola(regola);

                    return (
                      <div
                        className={`compensation-card ${
                          attiva ? "" : "historical"
                        }`}
                        key={regola.id}
                      >
                        <div className="compensation-card-top">
                          <div className="compensation-discipline-icon">
                            <CalendarDays size={19} />
                          </div>

                          <div className="compensation-card-title">
                            <strong>{titolo}</strong>
                            <span>
                              {categoria
                                ? nomeCategoria(categoria)
                                : "Categoria non identificata"}{" "}
                              · {nomeTipo(regola.tipo_compenso)}
                            </span>
                          </div>

                          <span
                            className={`compensation-state ${
                              attiva ? "active" : "inactive"
                            }`}
                          >
                            {attiva ? "Attiva" : "Storico"}
                          </span>
                        </div>

                        <div className="compensation-value">
                          {riepilogoRegola(regola)}
                        </div>

                        <div className="compensation-dates">
                          Dal{" "}
                          {new Date(
                            `${regola.data_inizio}T12:00:00`
                          ).toLocaleDateString("it-IT")}
                          {regola.data_fine
                            ? ` al ${new Date(
                                `${regola.data_fine}T12:00:00`
                              ).toLocaleDateString("it-IT")}`
                            : " · senza scadenza"}
                        </div>

                        {attiva && (
                          <div className="compensation-card-actions">
                            <button
                              className="istruttori-secondary-button"
                              onClick={() =>
                                apriModificaRegola(regola)
                              }
                            >
                              <Pencil size={15} />
                              Modifica tariffa
                            </button>

                            <button
                              className="compensation-end-button"
                              onClick={() =>
                                void disattivaRegola(regola)
                              }
                            >
                              <Power size={15} />
                              Termina
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {disciplineDisponibili.length === 0 && (
                <p className="compensation-note">
                  Non ci sono discipline Fitness disponibili da associare. Puoi comunque configurare i compensi delle altre categorie.
                </p>
              )}
            </div>

            <div className="istruttori-modal-footer compensation-footer">
              <button
                className="istruttori-secondary-button"
                onClick={chiudiCompensi}
              >
                Chiudi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALE NUOVA REGOLA / MODIFICA TARIFFA */}
      {modaleRegolaAperto && istruttoreCompensi && (
        <div
          className="istruttori-modal-overlay compensation-overlay nested-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !salvataggio) {
              setModaleRegolaAperto(false);
            }
          }}
        >
          <div className="istruttori-modal rule-modal">
            <div className="istruttori-modal-header">
              <div>
                <p className="page-kicker">REGOLA DI COMPENSO</p>
                <h3>
                  {regolaModifica ? "Modifica tariffa" : "Nuovo compenso"}
                </h3>
              </div>

              <button
                className="istruttori-modal-close"
                onClick={() => setModaleRegolaAperto(false)}
                disabled={salvataggio}
                aria-label="Chiudi"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={salvaRegola}>
              <div className="istruttori-form-grid compensation-form-grid">
                <label className="full-width">
                  Area di competenza *
                  <select
                    value={formCompenso.categoria}
                    onChange={(e) =>
                      aggiornaCampoCompenso("categoria", e.target.value)
                    }
                    required
                    disabled={!!regolaModifica}
                  >
                    <option value="">
                      Seleziona un'area di competenza
                    </option>
                    {CATEGORIE.map((categoria) => (
                      <option
                        key={categoria.valore}
                        value={categoria.valore}
                      >
                        {categoria.etichetta}
                      </option>
                    ))}
                  </select>
                </label>

                {formCompenso.categoria === "fitness" && (
                  <label className="full-width">
                    Disciplina *
                    <select
                      value={formCompenso.disciplina_id}
                      onChange={(e) =>
                        aggiornaCampoCompenso(
                          "disciplina_id",
                          e.target.value
                        )
                      }
                      required
                      disabled={!!regolaModifica}
                    >
                      <option value="">Seleziona una disciplina</option>
                      {disciplineSelezionabili.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nome}
                        </option>
                      ))}
                    </select>

                    {disciplineSelezionabili.length === 0 &&
                      !regolaModifica && (
                        <span className="compensation-note">
                          Non ci sono discipline Fitness disponibili. Creane una nella sezione Discipline.
                        </span>
                      )}
                  </label>
                )}

                {formCompenso.categoria !== "fitness" &&
                  formCompenso.categoria !== "" && (
                    <div className="full-width compensation-explanation">
                      Il compenso verrà associato direttamente alla categoria{" "}
                      {nomeCategoria(formCompenso.categoria)}, senza selezionare una disciplina.
                    </div>
                  )}

                <label className="full-width">
                  Tipologia di compenso *
                  <select
                    value={formCompenso.tipo}
                    onChange={(e) =>
                      aggiornaCampoCompenso(
                        "tipo",
                        e.target.value as TipoCompenso
                      )
                    }
                    disabled={
                      !formCompenso.categoria ||
                      (!!regolaModifica &&
                        formCompenso.categoria === "nuoto")
                    }
                  >
                    {tipiDisponibili(formCompenso.categoria).map((tipo) => (
                      <option key={tipo} value={tipo}>
                        {tipo === "oraria_fissa" && "Tariffa oraria"}
                        {tipo === "partecipanti" &&
                          "Tariffa in base ai partecipanti"}
                        {tipo === "mensile" && "Fisso mensile"}
                        {tipo === "percentuale" &&
                          "Percentuale sugli abbonamenti"}
                      </option>
                    ))}
                  </select>
                </label>

                {formCompenso.categoria === "nuoto" && (
                  <>
                    <div className="full-width compensation-explanation">
                      Inserisci le tariffe orarie per ciascuna attività di Nuoto. Le tariffe delle gare agonistiche sono invece fisse per singola gara.
                    </div>

                    <label>
                      Pallanuoto
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formCompenso.tariffa_pallanuoto}
                        onChange={(e) =>
                          aggiornaCampoCompenso(
                            "tariffa_pallanuoto",
                            e.target.value
                          )
                        }
                        placeholder="Facoltativo"
                      />
                    </label>

                    <label>
                      Assistenza bagnanti (€ / ora) *
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formCompenso.tariffa_assistenza_bagnanti}
                        onChange={(e) =>
                          aggiornaCampoCompenso(
                            "tariffa_assistenza_bagnanti",
                            e.target.value
                          )
                        }
                        placeholder="Inserisci tariffa"
                        required
                      />
                    </label>

                    <label>
                      Corso di nuoto (€ / ora) *
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formCompenso.tariffa_corso_nuoto}
                        onChange={(e) =>
                          aggiornaCampoCompenso(
                            "tariffa_corso_nuoto",
                            e.target.value
                          )
                        }
                        placeholder="Inserisci tariffa"
                        required
                      />
                    </label>

                    <label>
                      Lezioni private (€ / ora) *
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formCompenso.tariffa_lezioni_private}
                        onChange={(e) =>
                          aggiornaCampoCompenso(
                            "tariffa_lezioni_private",
                            e.target.value
                          )
                        }
                        placeholder="Inserisci tariffa"
                        required
                      />
                    </label>

                    <label>
                      1:1 nel corso (€ / ora) *
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formCompenso.tariffa_1_1_corso}
                        onChange={(e) =>
                          aggiornaCampoCompenso(
                            "tariffa_1_1_corso",
                            e.target.value
                          )
                        }
                        placeholder="Inserisci tariffa"
                        required
                      />
                    </label>

                    <div className="full-width compensation-explanation">
                      **Gare agonistiche:** il compenso viene riconosciuto per ogni singola gara, indipendentemente dalle ore lavorate.
                    </div>

                    <label>
                      Gara agonistica mezza giornata (€ / gara)
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formCompenso.tariffa_gara_agonistica_mezza_giornata}
                        onChange={(e) =>
                          aggiornaCampoCompenso(
                            "tariffa_gara_agonistica_mezza_giornata",
                            e.target.value
                          )
                        }
                        placeholder="Es. 25"
                      />
                    </label>

                    <label>
                      Gara agonistica giornata intera (€ / gara)
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formCompenso.tariffa_gara_agonistica_giornata_intera}
                        onChange={(e) =>
                          aggiornaCampoCompenso(
                            "tariffa_gara_agonistica_giornata_intera",
                            e.target.value
                          )
                        }
                        placeholder="Es. 50"
                      />
                    </label>
                  </>
                )}

                {formCompenso.categoria !== "nuoto" &&
                  formCompenso.tipo === "oraria_fissa" && (
                    <label className="full-width">
                      Importo per ogni ora (€) *
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formCompenso.importo}
                        onChange={(e) =>
                          aggiornaCampoCompenso("importo", e.target.value)
                        }
                        placeholder="Es. 15"
                        required
                      />
                    </label>
                  )}

                {formCompenso.tipo === "mensile" && (
                  <label className="full-width">
                    Importo mensile (€) *
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formCompenso.importo}
                      onChange={(e) =>
                        aggiornaCampoCompenso("importo", e.target.value)
                      }
                      placeholder="Es. 500"
                      required
                    />
                  </label>
                )}

                {formCompenso.tipo === "percentuale" && (
                  <label className="full-width">
                    Percentuale sugli abbonamenti (%) *
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={formCompenso.percentuale}
                      onChange={(e) =>
                        aggiornaCampoCompenso(
                          "percentuale",
                          e.target.value
                        )
                      }
                      placeholder="Es. 10"
                      required
                    />
                  </label>
                )}

                {formCompenso.tipo === "partecipanti" && (
                  <>
                    <div className="full-width compensation-explanation">
                      Il compenso viene calcolato per ogni lezione in base al numero di partecipanti che inserirai nel calendario.
                    </div>

                    <label className="full-width">
                      Soglia partecipanti *
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={formCompenso.soglia}
                        onChange={(e) =>
                          aggiornaCampoCompenso("soglia", e.target.value)
                        }
                        required
                      />
                    </label>

                    <label>
                      Partecipanti fino a {formCompenso.soglia || "…"} *
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formCompenso.importoSotto}
                        onChange={(e) =>
                          aggiornaCampoCompenso(
                            "importoSotto",
                            e.target.value
                          )
                        }
                        placeholder="Es. 15"
                        required
                      />
                    </label>

                    <label>
                      Partecipanti oltre {formCompenso.soglia || "…"} *
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formCompenso.importoSopra}
                        onChange={(e) =>
                          aggiornaCampoCompenso(
                            "importoSopra",
                            e.target.value
                          )
                        }
                        placeholder="Es. 20"
                        required
                      />
                    </label>
                  </>
                )}

                <label className="full-width">
                  Data di inizio validità *
                  <input
                    type="date"
                    value={formCompenso.data_inizio}
                    onChange={(e) =>
                      aggiornaCampoCompenso(
                        "data_inizio",
                        e.target.value
                      )
                    }
                    required
                  />
                </label>
              </div>

              {formCompenso.tipo === "partecipanti" && (
                <div className="compensation-preview">
                  <strong>Riepilogo fasce</strong>

                  <div>
                    Da 0 a {formCompenso.soglia || "…"} partecipanti:
                    <b>
                      {formCompenso.importoSotto
                        ? euro(Number(formCompenso.importoSotto))
                        : "—"}
                    </b>
                  </div>

                  <div>
                    Da {Number(formCompenso.soglia || 0) + 1} partecipanti in su:
                    <b>
                      {formCompenso.importoSopra
                        ? euro(Number(formCompenso.importoSopra))
                        : "—"}
                    </b>
                  </div>
                </div>
              )}

              <div className="compensation-explanation">
                Le modifiche con una nuova data di validità conserveranno la regola precedente nello storico.
              </div>

              {errore && (
                <div className="istruttori-message error">
                  {errore}
                </div>
              )}

              <div className="istruttori-modal-footer">
                <button
                  type="button"
                  className="istruttori-secondary-button"
                  onClick={() => setModaleRegolaAperto(false)}
                  disabled={salvataggio}
                >
                  Annulla
                </button>

                <button
                  type="submit"
                  className="istruttori-primary-button"
                  disabled={salvataggio}
                >
                  {salvataggio ? (
                    <>
                      <LoaderCircle
                        size={17}
                        className="istruttori-loader"
                      />
                      Salvataggio...
                    </>
                  ) : (
                    "Salva compenso"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
