
"use client";

import "./utenti.css";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  UserPlus,
  Users,
  Search,
  CheckCircle,
  XCircle,
  Loader2,
  LockKeyhole,
  Eye,
  EyeOff,
  X,
  LayoutDashboard,
} from "lucide-react";

type Utente = {
  id: string;
  nome: string;
  cognome: string;
  email: string;
  ruolo: "amministratore" | "responsabile" | "segretario";
  attivo: boolean;
  created_at: string;
};

export default function UtentiPage() {
  const [utenti, setUtenti] = useState<Utente[]>([]);
  const [caricamento, setCaricamento] = useState(true);
  const [salvataggio, setSalvataggio] = useState(false);
  const [salvataggioPassword, setSalvataggioPassword] = useState(false);
  const [ricerca, setRicerca] = useState("");
  const [messaggio, setMessaggio] = useState("");
  const [errore, setErrore] = useState("");

  const [nome, setNome] = useState("");
  const [cognome, setCognome] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ruolo, setRuolo] = useState<"responsabile" | "segretario">(
    "responsabile"
  );

  const [utentePassword, setUtentePassword] = useState<Utente | null>(null);
  const [nuovaPassword, setNuovaPassword] = useState("");
  const [confermaPassword, setConfermaPassword] = useState("");
  const [mostraPassword, setMostraPassword] = useState(false);

  const caricaUtenti = useCallback(async () => {
    setCaricamento(true);
    setErrore("");

    try {
      const response = await fetch("/api/utenti");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.errore || "Errore durante il caricamento.");
      }

      setUtenti(data.utenti || []);
    } catch (error) {
      setErrore(
        error instanceof Error
          ? error.message
          : "Impossibile caricare gli utenti."
      );
    } finally {
      setCaricamento(false);
    }
  }, []);

  useEffect(() => {
    caricaUtenti();
  }, [caricaUtenti]);

  async function creaUtente(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrore("");
    setMessaggio("");
    setSalvataggio(true);

    try {
      const response = await fetch("/api/utenti", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome,
          cognome,
          email,
          password,
          ruolo,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.errore || "Errore durante la creazione.");
      }

      setMessaggio("Utente creato correttamente.");
      setNome("");
      setCognome("");
      setEmail("");
      setPassword("");
      setRuolo("responsabile");

      await caricaUtenti();
    } catch (error) {
      setErrore(
        error instanceof Error
          ? error.message
          : "Impossibile creare l'utente."
      );
    } finally {
      setSalvataggio(false);
    }
  }

  async function cambiaStato(utente: Utente) {
    const nuovoStato = !utente.attivo;

    const conferma = window.confirm(
      nuovoStato
        ? `Vuoi riattivare l'account di ${utente.nome} ${utente.cognome}?`
        : `Vuoi disattivare l'account di ${utente.nome} ${utente.cognome}?`
    );

    if (!conferma) return;

    setErrore("");
    setMessaggio("");

    try {
      const response = await fetch("/api/utenti", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: utente.id,
          attivo: nuovoStato,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.errore || "Errore durante la modifica.");
      }

      setMessaggio("Stato dell'account aggiornato.");
      await caricaUtenti();
    } catch (error) {
      setErrore(
        error instanceof Error
          ? error.message
          : "Impossibile aggiornare l'account."
      );
    }
  }

  function apriCambioPassword(utente: Utente) {
    setUtentePassword(utente);
    setNuovaPassword("");
    setConfermaPassword("");
    setMostraPassword(false);
    setErrore("");
    setMessaggio("");
  }

  function chiudiCambioPassword() {
    if (salvataggioPassword) return;

    setUtentePassword(null);
    setNuovaPassword("");
    setConfermaPassword("");
    setMostraPassword(false);
  }

  async function salvaNuovaPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!utentePassword) return;

    setErrore("");
    setMessaggio("");

    if (nuovaPassword.length < 8) {
      setErrore("La password deve contenere almeno 8 caratteri.");
      return;
    }

    if (nuovaPassword !== confermaPassword) {
      setErrore("Le due password non coincidono.");
      return;
    }

    setSalvataggioPassword(true);

    try {
      const response = await fetch("/api/utenti", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: utentePassword.id,
          azione: "password",
          nuovaPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.errore || "Errore durante il cambio password.");
      }

      setMessaggio(
        `Password di ${utentePassword.nome} ${utentePassword.cognome} aggiornata correttamente.`
      );

      setUtentePassword(null);
      setNuovaPassword("");
      setConfermaPassword("");
    } catch (error) {
      setErrore(
        error instanceof Error
          ? error.message
          : "Impossibile aggiornare la password."
      );
    } finally {
      setSalvataggioPassword(false);
    }
  }

  const utentiFiltrati = utenti.filter((utente) => {
    const testo = ricerca.toLowerCase();

    return (
      `${utente.nome} ${utente.cognome}`.toLowerCase().includes(testo) ||
      utente.email.toLowerCase().includes(testo) ||
      utente.ruolo.toLowerCase().includes(testo)
    );
  });

  function nomeRuolo(ruolo: string) {
    if (ruolo === "amministratore") return "Amministratore";
    if (ruolo === "responsabile") return "Responsabile";
    return "Segretario";
  }

  return (
    <main className="utenti-page">
      {/* HEADER HBS */}
      <header className="utenti-header">
        <div className="utenti-header-left">
          <div className="utenti-brand">
            <img src="/images/logo-hbs.png" alt="Logo HBS" />
          </div>

          <div className="utenti-header-content">
            <span className="utenti-eyebrow">AREA AMMINISTRAZIONE</span>
            <h1>Gestione utenti</h1>
            <p>
              Gestisci gli account e i permessi di accesso al gestionale.
            </p>
          </div>
        </div>

        <div className="utenti-header-actions">
          <Link href="/" className="utenti-dashboard-btn">
            <LayoutDashboard size={16} />
            Dashboard
          </Link>
        </div>
      </header>

      {/* MESSAGGI */}
      {messaggio && (
        <div className="utenti-alert utenti-alert-success">
          <CheckCircle size={18} />
          {messaggio}
        </div>
      )}

      {errore && (
        <div className="utenti-alert utenti-alert-error">
          <XCircle size={18} />
          {errore}
        </div>
      )}

      {/* CREAZIONE UTENTE */}
      <section className="utenti-card">
        <div className="utenti-card-title">
          <UserPlus size={21} />
          <div>
            <h2>Crea nuovo utente</h2>
            <p>Inserisci i dati per creare un nuovo account.</p>
          </div>
        </div>

        <form onSubmit={creaUtente} className="utenti-form">
          <div className="utenti-form-grid">
            <div className="utenti-field">
              <label>Nome</label>
              <input
                type="text"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Inserisci il nome"
                required
              />
            </div>

            <div className="utenti-field">
              <label>Cognome</label>
              <input
                type="text"
                value={cognome}
                onChange={(e) => setCognome(e.target.value)}
                placeholder="Inserisci il cognome"
                required
              />
            </div>

            <div className="utenti-field">
              <label>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@email.it"
                required
              />
            </div>

            <div className="utenti-field">
              <label>Password iniziale</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Almeno 8 caratteri"
                minLength={8}
                required
              />
            </div>

            <div className="utenti-field">
              <label>Ruolo</label>
              <select
                value={ruolo}
                onChange={(e) =>
                  setRuolo(e.target.value as "responsabile" | "segretario")
                }
              >
                <option value="responsabile">Responsabile</option>
                <option value="segretario">Segretario</option>
              </select>
            </div>
          </div>

          <div className="utenti-form-actions">
            <button type="submit" disabled={salvataggio}>
              {salvataggio ? (
                <>
                  <Loader2 size={17} className="utenti-spinner" />
                  Creazione...
                </>
              ) : (
                <>
                  <UserPlus size={17} />
                  Crea utente
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* ELENCO UTENTI */}
      <section className="utenti-card">
        <div className="utenti-list-header">
          <div className="utenti-card-title">
            <Users size={21} />
            <div>
              <h2>Utenti registrati</h2>
              <p>{utenti.length} account presenti nel gestionale.</p>
            </div>
          </div>

          <div className="utenti-search">
            <Search size={18} />
            <input
              type="text"
              value={ricerca}
              onChange={(e) => setRicerca(e.target.value)}
              placeholder="Cerca utente..."
            />
          </div>
        </div>

        {caricamento ? (
          <div className="utenti-loading">
            <Loader2 size={24} className="utenti-spinner" />
            Caricamento utenti...
          </div>
        ) : utentiFiltrati.length === 0 ? (
          <div className="utenti-empty">Nessun utente trovato.</div>
        ) : (
          <div className="utenti-table-wrapper">
            <table className="utenti-table">
              <thead>
                <tr>
                  <th>Utente</th>
                  <th>Email</th>
                  <th>Ruolo</th>
                  <th>Stato</th>
                  <th>Azioni</th>
                </tr>
              </thead>

              <tbody>
                {utentiFiltrati.map((utente) => (
                  <tr key={utente.id}>
                    <td>
                      <strong>
                        {utente.nome} {utente.cognome}
                      </strong>
                    </td>

                    <td>{utente.email || "Email non disponibile"}</td>

                    <td>{nomeRuolo(utente.ruolo)}</td>

                    <td>
                      <span
                        className={
                          utente.attivo
                            ? "utenti-status attivo"
                            : "utenti-status disattivo"
                        }
                      >
                        {utente.attivo ? "Attivo" : "Disattivato"}
                      </span>
                    </td>

                    <td>
                      <div className="utenti-azioni">
                        <button
                          type="button"
                          className="utenti-action-btn cambia-password-btn"
                          onClick={() => apriCambioPassword(utente)}
                        >
                          <LockKeyhole size={14} />
                          Cambia password
                        </button>

                        {utente.ruolo === "amministratore" ? (
                          <span className="utenti-admin-label">
                            Account amministratore
                          </span>
                        ) : (
                          <button
                            type="button"
                            className={
                              utente.attivo
                                ? "utenti-action-btn disattiva"
                                : "utenti-action-btn attiva"
                            }
                            onClick={() => cambiaStato(utente)}
                          >
                            {utente.attivo ? "Disattiva" : "Riattiva"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MODALE CAMBIO PASSWORD */}
      {utentePassword && (
        <div className="password-modal-overlay">
          <div className="password-modal">
            <div className="password-modal-header">
              <div>
                <h2>Cambia password</h2>
                <p>
                  {utentePassword.nome} {utentePassword.cognome}
                </p>
              </div>

              <button
                type="button"
                className="password-modal-close"
                onClick={chiudiCambioPassword}
                disabled={salvataggioPassword}
                aria-label="Chiudi"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={salvaNuovaPassword}>
              <div className="utenti-field">
                <label>Nuova password</label>
                <div className="password-modal-input">
                  <input
                    type={mostraPassword ? "text" : "password"}
                    value={nuovaPassword}
                    onChange={(e) => setNuovaPassword(e.target.value)}
                    placeholder="Almeno 8 caratteri"
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setMostraPassword(!mostraPassword)}
                    aria-label="Mostra o nascondi password"
                  >
                    {mostraPassword ? (
                      <EyeOff size={18} />
                    ) : (
                      <Eye size={18} />
                    )}
                  </button>
                </div>
              </div>

              <div className="utenti-field">
                <label>Conferma nuova password</label>
                <input
                  type={mostraPassword ? "text" : "password"}
                  value={confermaPassword}
                  onChange={(e) => setConfermaPassword(e.target.value)}
                  placeholder="Ripeti la nuova password"
                  minLength={8}
                  required
                />
              </div>

              {errore && (
                <div className="utenti-alert utenti-alert-error">
                  <XCircle size={18} />
                  {errore}
                </div>
              )}

              <div className="password-modal-actions">
                <button
                  type="button"
                  className="password-modal-cancel"
                  onClick={chiudiCambioPassword}
                  disabled={salvataggioPassword}
                >
                  Annulla
                </button>

                <button
                  type="submit"
                  className="password-modal-save"
                  disabled={salvataggioPassword}
                >
                  {salvataggioPassword ? (
                    <>
                      <Loader2 size={16} className="utenti-spinner" />
                      Salvataggio...
                    </>
                  ) : (
                    <>
                      <CheckCircle size={16} />
                      Salva password
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
