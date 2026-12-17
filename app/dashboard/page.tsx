import {
  Users,
  Dumbbell,
  CalendarCheck,
  Wallet,
  Activity,
  TrendingUp,
  Trophy,
  UserRound,
  BarChart3,
} from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import "./dashboard.css";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();

  const oggi = new Date();
  const anno = oggi.getFullYear();
  const mese = oggi.getMonth() + 1;
  const numeroGiorni = new Date(anno, mese, 0).getDate();

  const primoGiorno = `${anno}-${String(mese).padStart(2, "0")}-01`;
  const ultimoGiorno = `${anno}-${String(mese).padStart(2, "0")}-${String(numeroGiorni).padStart(2, "0")}`;

  // DATI GENERALI DELLA DASHBOARD

  const [
    istruttoriResult,
    disciplineResult,
    lezioniResult,
    compensiResult,
    affluenzaLezioniResult,
    disciplineElencoResult,
    istruttoriElencoResult,
  ] = await Promise.all([
    supabase
      .from("istruttori")
      .select("id", { count: "exact", head: true })
      .eq("attivo", true),

    supabase
      .from("discipline")
      .select("id", { count: "exact", head: true })
      .eq("attiva", true),

    supabase
      .from("lezioni")
      .select("id", { count: "exact", head: true })
      .gte("data", primoGiorno)
      .lte("data", ultimoGiorno),

    supabase
      .from("compensi_mensili")
      .select("residuo")
      .eq("mese", mese)
      .eq("anno", anno),

    supabase
      .from("lezioni")
      .select("id, disciplina_id, istruttore_id, data")
      .eq("stato", "completata")
      .gte("data", primoGiorno)
      .lte("data", ultimoGiorno)
      .order("data", { ascending: true }),

    supabase
      .from("discipline")
      .select("id, nome"),

    supabase
      .from("istruttori")
      .select("id, nome, cognome"),
  ]);

  // ERRORI DELLE QUERY PRINCIPALI

  const errori: { nome: string; messaggio: string }[] = [
    { nome: "Istruttori", errore: istruttoriResult.error },
    { nome: "Discipline", errore: disciplineResult.error },
    { nome: "Lezioni", errore: lezioniResult.error },
    { nome: "Compensi", errore: compensiResult.error },
    { nome: "Affluenza", errore: affluenzaLezioniResult.error },
    { nome: "Elenco discipline", errore: disciplineElencoResult.error },
    { nome: "Elenco istruttori", errore: istruttoriElencoResult.error },
  ]
    .filter((elemento) => elemento.errore !== null)
    .map((elemento) => ({
      nome: elemento.nome,
      messaggio: elemento.errore!.message,
    }));

  const totaleIstruttori = istruttoriResult.count ?? 0;
  const totaleDiscipline = disciplineResult.count ?? 0;
  const totaleLezioni = lezioniResult.count ?? 0;

  const compensiDaSaldare = (compensiResult.data ?? []).reduce(
    (totale, compenso) => totale + Number(compenso.residuo ?? 0),
    0
  );

  // DATI AFFLUENZA

  const lezioniAffluenza = affluenzaLezioniResult.data ?? [];
  const discipline = disciplineElencoResult.data ?? [];
  const istruttori = istruttoriElencoResult.data ?? [];

  const idsLezioni = lezioniAffluenza.map((lezione) => lezione.id);

  let presenzeData: {
    lezione_id: string;
    numero_partecipanti: number | null;
  }[] = [];

  let errorePresenze: string | null = null;

  if (idsLezioni.length > 0) {
    const presenzeResult = await supabase
      .from("presenze_clienti")
      .select("lezione_id, numero_partecipanti")
      .in("lezione_id", idsLezioni);

    if (presenzeResult.error) {
      errorePresenze = presenzeResult.error.message;
    } else {
      presenzeData = presenzeResult.data ?? [];
    }
  }

  if (errorePresenze) {
    errori.push({
      nome: "Presenze clienti",
      messaggio: errorePresenze,
    });
  }

  // SOMMA PARTECIPANTI PER LEZIONE

  const partecipantiPerLezione = new Map<string, number>();

  presenzeData.forEach((presenza) => {
    const precedenti =
      partecipantiPerLezione.get(presenza.lezione_id) ?? 0;

    partecipantiPerLezione.set(
      presenza.lezione_id,
      precedenti + Number(presenza.numero_partecipanti ?? 0)
    );
  });

  // MAPPE PER RECUPERARE I NOMI

  const nomiDiscipline = new Map(
    discipline.map((disciplina) => [disciplina.id, disciplina.nome])
  );

  const nomiIstruttori = new Map(
    istruttori.map((istruttore) => [
      istruttore.id,
      `${istruttore.nome} ${istruttore.cognome}`,
    ])
  );

  // STATISTICHE GENERALI

  const partecipantiTotali = lezioniAffluenza.reduce(
    (totale, lezione) =>
      totale + (partecipantiPerLezione.get(lezione.id) ?? 0),
    0
  );

  const numeroLezioniCompletate = lezioniAffluenza.length;

  const mediaPartecipanti =
    numeroLezioniCompletate > 0
      ? partecipantiTotali / numeroLezioniCompletate
      : 0;

  // RANKING DISCIPLINE

  const rankingDisciplineMap = new Map<
    string,
    { nome: string; partecipanti: number; lezioni: number }
  >();

  lezioniAffluenza.forEach((lezione) => {
    const idDisciplina = lezione.disciplina_id;

    if (!idDisciplina) return;

    const nome =
      nomiDiscipline.get(idDisciplina) ?? "Disciplina non disponibile";

    const precedente = rankingDisciplineMap.get(idDisciplina) ?? {
      nome,
      partecipanti: 0,
      lezioni: 0,
    };

    precedente.partecipanti +=
      partecipantiPerLezione.get(lezione.id) ?? 0;

    precedente.lezioni += 1;

    rankingDisciplineMap.set(idDisciplina, precedente);
  });

  const rankingDiscipline = Array.from(
    rankingDisciplineMap.values()
  ).sort((a, b) => b.partecipanti - a.partecipanti);

  const disciplinaPiuFrequentata = rankingDiscipline[0] ?? null;

  // RANKING ISTRUTTORI

  const rankingIstruttoriMap = new Map<
    string,
    { nome: string; partecipanti: number; lezioni: number }
  >();

  lezioniAffluenza.forEach((lezione) => {
    const idIstruttore = lezione.istruttore_id;

    if (!idIstruttore) return;

    const nome =
      nomiIstruttori.get(idIstruttore) ?? "Istruttore non disponibile";

    const precedente = rankingIstruttoriMap.get(idIstruttore) ?? {
      nome,
      partecipanti: 0,
      lezioni: 0,
    };

    precedente.partecipanti +=
      partecipantiPerLezione.get(lezione.id) ?? 0;

    precedente.lezioni += 1;

    rankingIstruttoriMap.set(idIstruttore, precedente);
  });

  const rankingIstruttori = Array.from(
    rankingIstruttoriMap.values()
  ).sort((a, b) => b.partecipanti - a.partecipanti);

  // AFFLUENZA GIORNALIERA

  const partecipantiPerGiorno = new Map<string, number>();

  lezioniAffluenza.forEach((lezione) => {
    const precedente = partecipantiPerGiorno.get(lezione.data) ?? 0;

    partecipantiPerGiorno.set(
      lezione.data,
      precedente + (partecipantiPerLezione.get(lezione.id) ?? 0)
    );
  });

  const datiGiornalieri = Array.from(
    { length: numeroGiorni },
    (_, indice) => {
      const giorno = indice + 1;
      const data = `${anno}-${String(mese).padStart(2, "0")}-${String(giorno).padStart(2, "0")}`;

      return {
        giorno,
        partecipanti: partecipantiPerGiorno.get(data) ?? 0,
      };
    }
  );

  const massimoGiornaliero = Math.max(
    1,
    ...datiGiornalieri.map((giorno) => giorno.partecipanti)
  );

  const massimoDisciplina = Math.max(
    1,
    ...rankingDiscipline.map((elemento) => elemento.partecipanti)
  );

  const massimoIstruttore = Math.max(
    1,
    ...rankingIstruttori.map((elemento) => elemento.partecipanti)
  );

  // SCHEDE PRINCIPALI

  const stats = [
    {
      label: "Istruttori",
      value: totaleIstruttori.toString(),
      note: "Istruttori attivi",
      icon: Users,
    },
    {
      label: "Discipline",
      value: totaleDiscipline.toString(),
      note: "Discipline attive",
      icon: Dumbbell,
    },
    {
      label: "Lezioni del mese",
      value: totaleLezioni.toString(),
      note: "Lezioni in calendario",
      icon: CalendarCheck,
    },
    {
      label: "Compensi da saldare",
      value: compensiDaSaldare.toLocaleString("it-IT", {
        style: "currency",
        currency: "EUR",
      }),
      note: "Residuo del mese corrente",
      icon: Wallet,
    },
  ];

  const nomeMese = oggi.toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="dashboard-page">
      {/* INTESTAZIONE */}

      <div className="welcome-row">
        <div>
          <p className="page-kicker">PANORAMICA</p>
          <h2>Benvenuto nel gestionale</h2>
          <p className="page-description">
            Da qui potrai monitorare le attività del centro fitness.
          </p>
        </div>

        <span className="date-chip">
          {oggi.toLocaleDateString("it-IT", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </span>
      </div>

      {/* ERRORI */}

      {errori.length > 0 && (
        <div className="dashboard-error">
          <strong>Attenzione: alcuni dati non sono disponibili</strong>

          {errori.map((elemento) => (
            <p key={elemento.nome}>
              <b>{elemento.nome}:</b> {elemento.messaggio}
            </p>
          ))}
        </div>
      )}

      {/* SCHEDE PRINCIPALI */}

      <section className="stats-grid">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <article className="stat-card" key={stat.label}>
              <div className="stat-top">
                <span>{stat.label}</span>
                <div className="stat-icon">
                  <Icon size={19} />
                </div>
              </div>

              <strong>{stat.value}</strong>
              <p>{stat.note}</p>
            </article>
          );
        })}
      </section>

      {/* AFFLUENZA */}

      <section className="dashboard-section">
        <div className="dashboard-section-heading">
          <div>
            <p className="page-kicker">ANDAMENTO DEL CENTRO</p>
            <h2>Riepilogo affluenza</h2>
            <p>
              Dati delle lezioni completate nel mese di {nomeMese}.
            </p>
          </div>

          <a href="/affluenza" className="dashboard-section-link">
            <BarChart3 size={16} />
            Vai ad Affluenza
          </a>
        </div>

        {/* MINI STATISTICHE */}

        <div className="dashboard-affluenza-stats">
          <article className="dashboard-affluenza-card">
            <div className="dashboard-affluenza-icon red">
              <Users size={20} />
            </div>

            <div>
              <span>Partecipanti totali</span>
              <strong>{partecipantiTotali}</strong>
              <small>Nel mese corrente</small>
            </div>
          </article>

          <article className="dashboard-affluenza-card">
            <div className="dashboard-affluenza-icon green">
              <CalendarCheck size={20} />
            </div>

            <div>
              <span>Lezioni completate</span>
              <strong>{numeroLezioniCompletate}</strong>
              <small>Lezioni svolte</small>
            </div>
          </article>

          <article className="dashboard-affluenza-card">
            <div className="dashboard-affluenza-icon orange">
              <TrendingUp size={20} />
            </div>

            <div>
              <span>Media partecipanti</span>
              <strong>{mediaPartecipanti.toLocaleString("it-IT", {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}</strong>
              <small>Per lezione completata</small>
            </div>
          </article>

          <article className="dashboard-affluenza-card">
            <div className="dashboard-affluenza-icon violet">
              <Trophy size={20} />
            </div>

            <div>
              <span>Disciplina più frequentata</span>
              <strong className="dashboard-affluenza-name">
                {disciplinaPiuFrequentata?.nome ?? "Nessuna"}
              </strong>
              <small>
                {disciplinaPiuFrequentata
                  ? `${disciplinaPiuFrequentata.partecipanti} partecipanti`
                  : "Nessun dato disponibile"}
              </small>
            </div>
          </article>
        </div>

        {/* GRAFICO E CLASSIFICHE */}

        <div className="dashboard-affluenza-grid">
          <article className="dashboard-panel dashboard-daily-panel">
            <div className="dashboard-panel-heading">
              <div>
                <h3>Affluenza giornaliera</h3>
                <p>Partecipanti registrati per giorno</p>
              </div>

              <span className="dashboard-panel-badge">
                {nomeMese}
              </span>
            </div>

            {numeroLezioniCompletate > 0 ? (
              <>
                <div className="dashboard-daily-chart">
                  {datiGiornalieri.map((giorno) => {
                    const altezza =
                      giorno.partecipanti === 0
                        ? 0
                        : Math.max(
                            4,
                            (giorno.partecipanti / massimoGiornaliero) * 100
                          );

                    return (
                      <div
                        className="dashboard-day-column"
                        key={giorno.giorno}
                        title={`${giorno.giorno} ${nomeMese}: ${giorno.partecipanti} partecipanti`}
                      >
                        <span className="dashboard-day-value">
                          {giorno.partecipanti > 0
                            ? giorno.partecipanti
                            : ""}
                        </span>

                        <div className="dashboard-day-track">
                          <div
                            className={`dashboard-day-bar ${
                              giorno.partecipanti > 0 ? "active" : ""
                            }`}
                            style={{ height: `${altezza}%` }}
                          />
                        </div>

                        <span className="dashboard-day-label">
                          {giorno.giorno}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="dashboard-chart-legend">
                  <span />
                  Partecipanti
                  <small>
                    Totale: {partecipantiTotali}
                  </small>
                </div>
              </>
            ) : (
              <div className="dashboard-no-data">
                <Activity size={25} />
                <strong>Nessun dato disponibile</strong>
                <p>
                  Non risultano lezioni completate nel mese corrente.
                </p>
              </div>
            )}
          </article>

          <article className="dashboard-panel">
            <div className="dashboard-panel-heading">
              <div>
                <h3>Discipline più frequentate</h3>
                <p>Classifica per numero di partecipanti</p>
              </div>

              <span className="dashboard-panel-badge">
                {rankingDiscipline.length}
              </span>
            </div>

            {rankingDiscipline.length > 0 ? (
              <div className="dashboard-ranking-list">
                {rankingDiscipline.slice(0, 5).map((elemento, indice) => (
                  <div className="dashboard-ranking-item" key={elemento.nome}>
                    <div className="dashboard-ranking-top">
                      <div className="dashboard-ranking-name">
                        <span>{indice + 1}</span>
                        <strong>{elemento.nome}</strong>
                      </div>

                      <div className="dashboard-ranking-value">
                        <strong>{elemento.partecipanti}</strong>
                        <small>
                          {elemento.lezioni} lezioni
                        </small>
                      </div>
                    </div>

                    <div className="dashboard-progress-track">
                      <div
                        className="dashboard-progress-fill red"
                        style={{
                          width: `${(elemento.partecipanti / massimoDisciplina) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="dashboard-empty-ranking">
                Non ci sono ancora dati sulle discipline.
              </p>
            )}
          </article>

          <article className="dashboard-panel dashboard-instructors-panel">
            <div className="dashboard-panel-heading">
              <div>
                <h3>Affluenza per istruttore</h3>
                <p>Classifica per partecipanti alle lezioni</p>
              </div>

              <span className="dashboard-panel-badge">
                {rankingIstruttori.length}
              </span>
            </div>

            {rankingIstruttori.length > 0 ? (
              <div className="dashboard-ranking-list">
                {rankingIstruttori.slice(0, 5).map((elemento, indice) => (
                  <div className="dashboard-ranking-item" key={elemento.nome}>
                    <div className="dashboard-ranking-top">
                      <div className="dashboard-ranking-name">
                        <span className="instructor">
                          <UserRound size={13} />
                        </span>
                        <strong>{elemento.nome}</strong>
                      </div>

                      <div className="dashboard-ranking-value">
                        <strong>{elemento.partecipanti}</strong>
                        <small>
                          {elemento.lezioni} lezioni
                        </small>
                      </div>
                    </div>

                    <div className="dashboard-progress-track">
                      <div
                        className="dashboard-progress-fill dark"
                        style={{
                          width: `${(elemento.partecipanti / massimoIstruttore) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="dashboard-empty-ranking">
                Non ci sono ancora dati sugli istruttori.
              </p>
            )}
          </article>
        </div>
      </section>
    </div>
  );
}