
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Pencil,
  Power,
  X,
  LoaderCircle,
  Dumbbell,
  LayoutDashboard,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import "./discipline.css";

type Categoria =
  | "amministrazione"
  | "pulizie"
  | "beauty_farm"
  | "nuoto"
  | "sala_attrezzi"
  | "fitness"
  | "bar";

type Disciplina = {
  id: string;
  nome: string;
  descrizione: string | null;
  categoria: Categoria | null;
  attiva: boolean;
};

type FormData = {
  nome: string;
  descrizione: string;
  categoria: Categoria | "";
};

// Macro-categorie in ordine alfabetico.
const categorie: { valore: Categoria; etichetta: string }[] = [
  { valore: "amministrazione", etichetta: "Amministrazione" },
  { valore: "bar", etichetta: "Bar" },
  { valore: "beauty_farm", etichetta: "Beauty farm" },
  { valore: "fitness", etichetta: "Fitness" },
  { valore: "nuoto", etichetta: "Nuoto" },
  { valore: "pulizie", etichetta: "Pulizie" },
  { valore: "sala_attrezzi", etichetta: "Sala attrezzi" },
];

const formIniziale: FormData = {
  nome: "",
  descrizione: "",
  categoria: "",
};

function confrontaTesti(a: string, b: string) {
  return a.localeCompare(b, "it", {
    sensitivity: "base",
    numeric: true,
  });
}

function nomeCategoria(categoria: Categoria | null) {
  if (!categoria) return "Da assegnare";

  return (
    categorie.find((c) => c.valore === categoria)?.etichetta ??
    "Da assegnare"
  );
}

export default function DisciplinePage() {
  const supabase = useMemo(() => createClient(), []);

  const [discipline, setDiscipline] = useState<Disciplina[]>([]);
  const [ricerca, setRicerca] = useState("");
  const [filtro, setFiltro] = useState<"tutte" | "attive" | "non_attive">(
    "tutte"
  );

  const [caricamento, setCaricamento] = useState(true);
  const [salvataggio, setSalvataggio] = useState(false);

  const [modaleAperto, setModaleAperto] = useState(false);
  const [disciplinaModifica, setDisciplinaModifica] =
    useState<Disciplina | null>(null);

  const [form, setForm] = useState<FormData>(formIniziale);
  const [messaggio, setMessaggio] = useState("");
  const [errore, setErrore] = useState("");

  async function caricaDiscipline() {
    setCaricamento(true);
    setErrore("");

    const { data, error } = await supabase
      .from("discipline")
      .select("id, nome, descrizione, categoria, attiva")
      .order("nome", { ascending: true });

    if (error) {
      setErrore(`Errore nel caricamento: ${error.message}`);
      setDiscipline([]);
    } else {
      const elencoOrdinato = ((data ?? []) as Disciplina[]).sort(
        (a, b) => confrontaTesti(a.nome, b.nome)
      );

      setDiscipline(elencoOrdinato);
    }

    setCaricamento(false);
  }

  useEffect(() => {
    void caricaDiscipline();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ricerca e filtri mantengono sempre l'ordine alfabetico.
  const disciplineFiltrate = discipline
    .filter((disciplina) => {
      const testo = ricerca.toLowerCase().trim();

      const corrispondeRicerca =
        `${disciplina.nome} ${disciplina.descrizione ?? ""} ${nomeCategoria(
          disciplina.categoria
        )}`
          .toLowerCase()
          .includes(testo);

      const corrispondeFiltro =
        filtro === "tutte" ||
        (filtro === "attive" && disciplina.attiva) ||
        (filtro === "non_attive" && !disciplina.attiva);

      return corrispondeRicerca && corrispondeFiltro;
    })
    .sort((a, b) => confrontaTesti(a.nome, b.nome));

  const totaleAttive = discipline.filter((d) => d.attiva).length;
  const totaleNonAttive = discipline.length - totaleAttive;
  const senzaCategoria = discipline.filter((d) => !d.categoria).length;

  function apriNuova() {
    setDisciplinaModifica(null);
    setForm(formIniziale);
    setErrore("");
    setMessaggio("");
    setModaleAperto(true);
  }

  function apriModifica(disciplina: Disciplina) {
    setDisciplinaModifica(disciplina);

    setForm({
      nome: disciplina.nome,
      descrizione: disciplina.descrizione ?? "",
      categoria: disciplina.categoria ?? "",
    });

    setErrore("");
    setMessaggio("");
    setModaleAperto(true);
  }

  function chiudiModale() {
    if (salvataggio) return;

    setModaleAperto(false);
    setDisciplinaModifica(null);
    setForm(formIniziale);
    setErrore("");
  }

  function aggiornaCampo(campo: keyof FormData, valore: string) {
    setForm((precedente) => ({
      ...precedente,
      [campo]: valore,
    }));
  }

  async function salvaDisciplina(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrore("");
    setMessaggio("");

    const nome = form.nome.trim();

    if (!nome) {
      setErrore("Il nome della disciplina è obbligatorio.");
      return;
    }

    if (!form.categoria) {
      setErrore("Seleziona la macro-categoria della disciplina.");
      return;
    }

    setSalvataggio(true);

    const dati = {
      nome,
      descrizione: form.descrizione.trim() || null,
      categoria: form.categoria,
    };

    let risultato;

    if (disciplinaModifica) {
      risultato = await supabase
        .from("discipline")
        .update(dati)
        .eq("id", disciplinaModifica.id);
    } else {
      risultato = await supabase.from("discipline").insert(dati);
    }

    if (risultato.error) {
      setErrore(`Errore durante il salvataggio: ${risultato.error.message}`);
      setSalvataggio(false);
      return;
    }

    setModaleAperto(false);
    setDisciplinaModifica(null);
    setForm(formIniziale);

    setMessaggio(
      disciplinaModifica
        ? "Disciplina modificata correttamente."
        : "Disciplina inserita correttamente."
    );

    await caricaDiscipline();
    setSalvataggio(false);
  }

  async function cambiaStato(disciplina: Disciplina) {
    const nuovoStato = !disciplina.attiva;

    const conferma = window.confirm(
      nuovoStato
        ? `Vuoi riattivare la disciplina "${disciplina.nome}"?`
        : `Vuoi disattivare la disciplina "${disciplina.nome}"?`
    );

    if (!conferma) return;

    setErrore("");
    setMessaggio("");

    const { error } = await supabase
      .from("discipline")
      .update({ attiva: nuovoStato })
      .eq("id", disciplina.id);

    if (error) {
      setErrore(`Errore durante la modifica: ${error.message}`);
      return;
    }

    setMessaggio(
      nuovoStato
        ? "Disciplina riattivata correttamente."
        : "Disciplina disattivata correttamente."
    );

    await caricaDiscipline();
  }

  return (
    <div className="discipline-page">
      {/* HEADER PAGINA */}
      <div className="discipline-header">
        <div className="discipline-header-main">
          <div className="discipline-brand">
            <img src="/images/logo-hbs.png" alt="Logo HBS" />
          </div>

          <div className="discipline-header-text">
            <p className="page-kicker">ORGANIZZAZIONE PALESTRA</p>
            <h2>Discipline</h2>
            <p className="page-description">
              Gestisci le discipline, le attività e le relative macro-categorie
              della palestra.
            </p>
          </div>
        </div>

        <div className="discipline-header-actions">
          <Link href="/" className="discipline-dashboard-button">
            <LayoutDashboard size={18} />
            Dashboard
          </Link>

          <button
            className="discipline-primary-button"
            onClick={apriNuova}
          >
            <Plus size={19} />
            Nuova disciplina
          </button>
        </div>
      </div>

      {/* RIEPILOGO */}
      <section className="discipline-summary">
        <div className="discipline-summary-card">
          <div className="discipline-summary-icon">
            <Dumbbell size={21} />
          </div>
          <div>
            <span>Totale discipline</span>
            <strong>{discipline.length}</strong>
          </div>
        </div>

        <div className="discipline-summary-card">
          <div className="discipline-summary-icon attive">
            <Dumbbell size={21} />
          </div>
          <div>
            <span>Discipline attive</span>
            <strong>{totaleAttive}</strong>
          </div>
        </div>

        <div className="discipline-summary-card">
          <div className="discipline-summary-icon non-attive">
            <Dumbbell size={21} />
          </div>
          <div>
            <span>Non attive</span>
            <strong>{totaleNonAttive}</strong>
          </div>
        </div>
      </section>

      {/* AVVISI */}
      {senzaCategoria > 0 && (
        <div className="discipline-message error">
          Hai {senzaCategoria}{" "}
          {senzaCategoria === 1
            ? "disciplina senza categoria."
            : "discipline senza categoria."}{" "}
          Modificale per assegnare la macro-categoria corretta.
        </div>
      )}

      {messaggio && (
        <div className="discipline-message success">
          {messaggio}
          <button onClick={() => setMessaggio("")} aria-label="Chiudi">
            <X size={16} />
          </button>
        </div>
      )}

      {errore && (
        <div className="discipline-message error">
          {errore}
          <button onClick={() => setErrore("")} aria-label="Chiudi">
            <X size={16} />
          </button>
        </div>
      )}

      {/* CONTENUTO PRINCIPALE */}
      <section className="discipline-content">
        <div className="discipline-toolbar">
          <div className="discipline-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Cerca una disciplina..."
              value={ricerca}
              onChange={(e) => setRicerca(e.target.value)}
            />
          </div>

          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value as typeof filtro)}
            aria-label="Filtra discipline"
          >
            <option value="tutte">Tutte le discipline</option>
            <option value="attive">Solo attive</option>
            <option value="non_attive">Solo non attive</option>
          </select>
        </div>

        {caricamento ? (
          <div className="discipline-empty">
            <LoaderCircle className="discipline-loader" size={30} />
            <p>Caricamento discipline...</p>
          </div>
        ) : disciplineFiltrate.length === 0 ? (
          <div className="discipline-empty">
            <Dumbbell size={35} />
            <h3>
              {discipline.length === 0
                ? "Nessuna disciplina presente"
                : "Nessun risultato trovato"}
            </h3>
            <p>
              {discipline.length === 0
                ? "Inserisci la prima disciplina per iniziare."
                : "Prova a modificare la ricerca o il filtro selezionato."}
            </p>

            {discipline.length === 0 && (
              <button
                className="discipline-primary-button"
                onClick={apriNuova}
              >
                <Plus size={18} />
                Inserisci disciplina
              </button>
            )}
          </div>
        ) : (
          <div className="discipline-table-wrapper">
            <table className="discipline-table">
              <thead>
                <tr>
                  <th>DISCIPLINA</th>
                  <th>CATEGORIA</th>
                  <th>DESCRIZIONE</th>
                  <th>STATO</th>
                  <th>AZIONI</th>
                </tr>
              </thead>

              <tbody>
                {disciplineFiltrate.map((disciplina) => (
                  <tr key={disciplina.id}>
                    <td>
                      <div className="disciplina-person">
                        <div className="disciplina-avatar">
                          <Dumbbell size={19} />
                        </div>
                        <strong>{disciplina.nome}</strong>
                      </div>
                    </td>

                    <td>
                      <span
                        className={`disciplina-category ${
                          disciplina.categoria ? "" : "unassigned"
                        }`}
                      >
                        {nomeCategoria(disciplina.categoria)}
                      </span>
                    </td>

                    <td>
                      <span className="disciplina-description">
                        {disciplina.descrizione || "—"}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`disciplina-status ${
                          disciplina.attiva ? "active" : "inactive"
                        }`}
                      >
                        {disciplina.attiva ? "Attiva" : "Non attiva"}
                      </span>
                    </td>

                    <td>
                      <div className="disciplina-actions">
                        <button
                          className="disciplina-action edit"
                          onClick={() => apriModifica(disciplina)}
                          title="Modifica disciplina"
                          aria-label="Modifica disciplina"
                        >
                          <Pencil size={17} />
                        </button>

                        <button
                          className={`disciplina-action ${
                            disciplina.attiva ? "disable" : "enable"
                          }`}
                          onClick={() => cambiaStato(disciplina)}
                          title={
                            disciplina.attiva
                              ? "Disattiva disciplina"
                              : "Riattiva disciplina"
                          }
                          aria-label={
                            disciplina.attiva
                              ? "Disattiva disciplina"
                              : "Riattiva disciplina"
                          }
                        >
                          <Power size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MODALE NUOVA / MODIFICA DISCIPLINA */}
      {modaleAperto && (
        <div
          className="discipline-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) chiudiModale();
          }}
        >
          <div className="discipline-modal">
            <div className="discipline-modal-header">
              <div>
                <p className="page-kicker">GESTIONE DISCIPLINE</p>
                <h3>
                  {disciplinaModifica
                    ? "Modifica disciplina"
                    : "Nuova disciplina"}
                </h3>
              </div>

              <button
                className="discipline-modal-close"
                onClick={chiudiModale}
                disabled={salvataggio}
                aria-label="Chiudi finestra"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={salvaDisciplina}>
              <div className="discipline-form-grid">
                <label className="full-width">
                  Nome disciplina *
                  <input
                    type="text"
                    value={form.nome}
                    onChange={(e) => aggiornaCampo("nome", e.target.value)}
                    placeholder="Es. Pilates, Yoga, Total Body..."
                    required
                  />
                </label>

                <label className="full-width">
                  Macro-categoria *
                  <select
                    value={form.categoria}
                    onChange={(e) =>
                      aggiornaCampo("categoria", e.target.value)
                    }
                    required
                  >
                    <option value="">Seleziona una categoria</option>
                    {categorie.map((categoria) => (
                      <option
                        key={categoria.valore}
                        value={categoria.valore}
                      >
                        {categoria.etichetta}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="full-width">
                  Descrizione
                  <textarea
                    value={form.descrizione}
                    onChange={(e) =>
                      aggiornaCampo("descrizione", e.target.value)
                    }
                    placeholder="Inserisci una descrizione facoltativa..."
                    rows={3}
                  />
                </label>
              </div>

              {errore && (
                <div className="discipline-message error">{errore}</div>
              )}

              <div className="discipline-modal-footer">
                <button
                  type="button"
                  className="discipline-secondary-button"
                  onClick={chiudiModale}
                  disabled={salvataggio}
                >
                  Annulla
                </button>

                <button
                  type="submit"
                  className="discipline-primary-button"
                  disabled={salvataggio}
                >
                  {salvataggio ? (
                    <>
                      <LoaderCircle
                        size={17}
                        className="discipline-loader"
                      />
                      Salvataggio...
                    </>
                  ) : disciplinaModifica ? (
                    "Salva modifiche"
                  ) : (
                    "Inserisci disciplina"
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
