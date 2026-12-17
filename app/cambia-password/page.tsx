
"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import {
  LockKeyhole,
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle,
  LayoutDashboard,
} from "lucide-react";
import "./cambia-password.css";

export default function CambiaPasswordPage() {
  const supabase = createClient();
  const router = useRouter();

  const [passwordAttuale, setPasswordAttuale] = useState("");
  const [nuovaPassword, setNuovaPassword] = useState("");
  const [confermaPassword, setConfermaPassword] = useState("");
  const [mostraPassword, setMostraPassword] = useState(false);
  const [caricamento, setCaricamento] = useState(false);
  const [messaggio, setMessaggio] = useState("");
  const [errore, setErrore] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setErrore("");
    setMessaggio("");

    if (nuovaPassword.length < 8) {
      setErrore("La nuova password deve contenere almeno 8 caratteri.");
      return;
    }

    if (nuovaPassword !== confermaPassword) {
      setErrore("Le due nuove password non coincidono.");
      return;
    }

    setCaricamento(true);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !sessionData.session) {
        throw new Error("Sessione non valida. Effettua nuovamente il login.");
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: nuovaPassword,
      });

      if (updateError) {
        throw updateError;
      }

      setPasswordAttuale("");
      setNuovaPassword("");
      setConfermaPassword("");
      setMessaggio("Password aggiornata correttamente.");
    } catch (err) {
      setErrore(
        err instanceof Error
          ? err.message
          : "Errore durante il cambio della password."
      );
    } finally {
      setCaricamento(false);
    }
  }

  return (
    <main className="cambia-password-page">
      <header className="cambia-password-header">
        <div className="cambia-password-header-left">
          <div className="cambia-password-brand">
            <img src="/images/logo-hbs.png" alt="Logo HBS" />
          </div>

          <div className="cambia-password-header-content">
            <span className="cambia-password-eyebrow">
              SICUREZZA ACCOUNT
            </span>

            <h1>Cambia password</h1>

            <p>Aggiorna la password del tuo account.</p>
          </div>
        </div>

        <div className="cambia-password-header-actions">
          <Link href="/" className="cambia-password-dashboard-btn">
            <LayoutDashboard size={16} />
            Dashboard
          </Link>
        </div>
      </header>

      <section className="password-card">
        <div className="password-card-icon">
          <LockKeyhole size={28} />
        </div>

        <h2>Nuova password</h2>

        <p className="password-description">
          Inserisci la nuova password e confermala per completare
          l'operazione.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="password-field">
            <label htmlFor="nuovaPassword">Nuova password</label>

            <div className="password-input-wrapper">
              <input
                id="nuovaPassword"
                type={mostraPassword ? "text" : "password"}
                value={nuovaPassword}
                onChange={(e) => setNuovaPassword(e.target.value)}
                placeholder="Inserisci la nuova password"
                minLength={8}
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setMostraPassword(!mostraPassword)}
                aria-label="Mostra o nascondi password"
              >
                {mostraPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>

          <div className="password-field">
            <label htmlFor="confermaPassword">
              Conferma nuova password
            </label>

            <input
              id="confermaPassword"
              type={mostraPassword ? "text" : "password"}
              value={confermaPassword}
              onChange={(e) => setConfermaPassword(e.target.value)}
              placeholder="Ripeti la nuova password"
              minLength={8}
              required
            />
          </div>

          {errore && (
            <div className="password-alert password-error">
              <AlertCircle size={18} />
              <span>{errore}</span>
            </div>
          )}

          {messaggio && (
            <div className="password-alert password-success">
              <CheckCircle size={18} />
              <span>{messaggio}</span>
            </div>
          )}

          <button
            type="submit"
            className="password-submit"
            disabled={caricamento}
          >
            {caricamento ? "Aggiornamento..." : "Aggiorna password"}
          </button>
        </form>
      </section>
    </main>
  );
}
