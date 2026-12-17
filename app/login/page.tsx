import { Suspense } from "react";
import LoginForm from "@/components/LoginForm";
import "./login.css";
import "@/components/login-form.css";

export default function LoginPage() {
  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="login-brand">
          <div className="brand-mark">GP</div>
          <div>
            <p className="eyebrow">GESTIONE CENTRO FITNESS</p>
            <h1>Gestionale Palestra</h1>
          </div>
        </div>
        <div className="login-intro">
          <h2>Accedi al gestionale</h2>
          <p>Inserisci le credenziali del tuo account per continuare.</p>
        </div>
        <Suspense fallback={<p>Caricamento...</p>}><LoginForm /></Suspense>
        <p className="login-footer">Accesso riservato al personale autorizzato</p>
      </section>
        <aside className="login-aside">
          <div className="aside-content">
            <span className="aside-label">ORGANIZZAZIONE · CONTROLLO · RISULTATI</span>
            <h2>Tutto il centro fitness, in un unico posto.</h2>
            <p>Gestisci istruttori, discipline, corsi, presenze e compensi da un'unica piattaforma.</p>
          </div>
          <div className="aside-bottom">GESTIONALE PALESTRA</div>
        </aside>
    </main>
  );
}
