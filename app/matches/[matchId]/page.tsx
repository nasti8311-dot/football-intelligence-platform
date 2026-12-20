import Link from "next/link";
import { prisma } from "@/lib/prisma";
import TeamBadge from "@/components/TeamBadge";
import PlayerGallery from "@/components/matches/PlayerGallery";
import MatchCenter from "@/components/matches/MatchCenter";
import { MatchLiveProvider } from "@/components/matches/MatchLiveProvider";
import LiveScoreDisplay from "@/components/matches/LiveScoreDisplay";
import { analyzeNews } from "@/lib/news-intelligence";
import { calculate1x2Consensus } from "@/lib/market-validation";

export const dynamic = "force-dynamic";

function pct(v: number) {
  return `${Math.round(v)}%`;
}

function teamKey(name: string) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/fc|cf|afc|sc|sv|club|football|munchen|muenchen/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ matchId: string }>;
}) {
  const { matchId } = await params;

  const row = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      homeTeam: true,
      awayTeam: true,
      league: true,
      bookmakerOdds: true,
      stats: true,
    },
  });

  if (!row) {
    return (
      <main className="min-h-screen stadium-page px-4 py-10 text-white">
        <div className="mx-auto max-w-4xl">
          <section className="glass-card rounded-[2rem] p-8">
            <h1 className="text-3xl font-black">Spiel nicht gefunden</h1>
            <Link href="/" className="mt-5 inline-block text-lime-300">
              Back to picks
            </Link>
          </section>
        </div>
      </main>
    );
  }

  const matchEvents = await prisma.event.findMany({ where: { matchId }, orderBy: { minute: "asc" }, take: 100 });

  const snapshot = await prisma.predictionSnapshot.findFirst({
    where: { matchId, isCorrect: null },
    orderBy: { createdAt: "desc" },
  });

  const home = row.homeTeam?.name || row.homeTeamId;
  const away = row.awayTeam?.name || row.awayTeamId;

  const formRows = await prisma.match.findMany({
    where: {
      status: "FINISHED",
      kickoff: { lt: new Date() },
      OR: [
        { homeTeamId: row.homeTeamId },
        { awayTeamId: row.homeTeamId },
        { homeTeamId: row.awayTeamId },
        { awayTeamId: row.awayTeamId },
      ],
      homeGoals: { not: null },
      awayGoals: { not: null },
    },
    orderBy: { kickoff: "desc" },
    take: 40,
    include: { homeTeam: true, awayTeam: true, league: true },
  });

  // Optional news/calibration relations are not in the current DB schema.
  const newsRows: any[] = [];
  const newsIntel = analyzeNews(newsRows);

  // Hold back 1X2 model picks when they materially conflict with independent odds.
  const consensus = calculate1x2Consensus(row.bookmakerOdds || [], home, away);
  const homeHistoryCount = formRows.filter((m) => m.homeTeamId === row.homeTeamId || m.awayTeamId === row.homeTeamId).length;
  const awayHistoryCount = formRows.filter((m) => m.homeTeamId === row.awayTeamId || m.awayTeamId === row.awayTeamId).length;
  const snapshotMismatch = Boolean(snapshot && (
    homeHistoryCount < 5 || awayHistoryCount < 5
    || (consensus
      ? Math.abs(snapshot.homeWin - consensus.home) > 18
        || Math.abs(snapshot.draw - consensus.draw) > 18
        || Math.abs(snapshot.awayWin - consensus.away) > 18
      : row.bookmakerOdds.length > 0)
  ));

  // Match details reuse the exact stored prediction shown in Daily Picks only if validated.
  const p = snapshot && !snapshotMismatch
    ? {
        bestMarket: snapshot.market,
        bestWahrscheinlichkeit: snapshot.probability,
        homeXg: snapshot.homeXg,
        awayXg: snapshot.awayXg,
        tunedScore: snapshot.valueScore,
        valueScore: snapshot.valueScore,
        recommendation: "Modell-Prognose",
        summary: snapshot.pick,
        trends: [],
      }
    : null;

  const homeForm = formRows
    .filter((m) => {
      const h = m.homeTeam?.name || m.homeTeamId;
      const a = m.awayTeam?.name || m.awayTeamId;
      return teamKey(h) === teamKey(home) || teamKey(a) === teamKey(home);
    })
    .slice(0, 5);

  const awayForm = formRows
    .filter((m) => {
      const h = m.homeTeam?.name || m.homeTeamId;
      const a = m.awayTeam?.name || m.awayTeamId;
      return teamKey(h) === teamKey(away) || teamKey(a) === teamKey(away);
    })
    .slice(0, 5);

  return (
    <MatchLiveProvider matchId={matchId} initialStatus={row.status} initialHomeGoals={row.homeGoals} initialAwayGoals={row.awayGoals}>
    <main className="min-h-screen stadium-page px-4 pb-28 pt-4 text-white md:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="glass-card glow rounded-[2rem] p-6 md:p-10">
          <Link href="/" className="text-sm font-bold text-lime-300">
            ← Zurück zu den Tagespicks
          </Link>

          <div className="mt-8 grid items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
            <div className="text-center md:text-left">
              <TeamBadge team={home} teamId={row.homeTeamId} size={100} />
              <h1 className="mt-4 text-3xl font-black md:text-5xl">{home}</h1>
            </div>

            <div className="text-center">
              <p className="text-xs uppercase tracking-[0.3em] text-lime-300">
                {row.league?.name || "Match"}
              </p>
              <LiveScoreDisplay />
              <p className="mt-3 text-sm text-slate-400">
                {row.kickoff
                  ? new Date(row.kickoff).toLocaleString("de-DE")
                  : "Kickoff TBA"}
              </p>
            </div>

            <div className="text-center md:text-right">
              <div className="flex justify-center md:justify-end">
                <TeamBadge team={away} teamId={row.awayTeamId} size={100} />
              </div>
              <h1 className="mt-4 text-3xl font-black md:text-5xl">{away}</h1>
            </div>
          </div>
        </section>

        {snapshotMismatch && (
          <section className="rounded-3xl border border-amber-400/30 bg-amber-400/10 p-6">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-300">Prognose zurückgehalten</p>
            <h2 className="mt-2 text-xl font-black text-white">Modell und Markt stimmen nicht überein</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              Die gespeicherten 1X2-Wahrscheinlichkeiten weichen deutlich vom unabhängigen Quoten-Konsens ab
              oder es liegt kein belastbarer Quoten-Konsens vor. Deshalb zeigen wir diese Prognose nicht als Empfehlung an.
            </p>
          </section>
        )}

        {p && (
          <section className="grid gap-4 md:grid-cols-4">
            <Metric label="Top-Pick" value={p.bestMarket} />
            <Metric label="Wahrscheinlichkeit" value={pct(p.bestWahrscheinlichkeit)} />
            <Metric label="xG-Projektion" value={`${p.homeXg.toFixed(1)} : ${p.awayXg.toFixed(1)}`} />
            <Metric label="Tuned Score" value={String(p.tunedScore ?? p.valueScore)} />
          </section>
        )}

        {p && (
          <section className="glass-card rounded-[2rem] p-6">
            <p className="text-xs uppercase tracking-[0.25em] text-lime-300">
              KI-Spielanalyse
            </p>
            <h2 className="mt-2 text-3xl font-black">
              {p.recommendation || "Model Pick"} · {p.bestMarket}
            </h2>

            <p className="mt-4 text-slate-300">
              {p.summary || "Keine zusätzliche Modellbegründung verfügbar."}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {(p.trends || []).map((t: string) => (
                <span key={t} className="rounded-full bg-slate-950/70 px-3 py-2 text-xs font-bold text-slate-200">
                  {t}
                </span>
              ))}

              {newsIntel.tags.map((t: string) => (
                <span key={t} className="rounded-full bg-lime-300/10 px-3 py-2 text-xs font-bold text-lime-300">
                  {t}
                </span>
              ))}
            </div>
          </section>
        )}

        <section className="grid gap-4 md:grid-cols-2">
          <FormPanel title={`${home} Form`} rows={homeForm} team={home} />
          <FormPanel title={`${away} Form`} rows={awayForm} team={away} />
        </section>

        <MatchCenter matchId={matchId} home={home} away={away} status={row.status} stats={row.stats} events={matchEvents} />

        <PlayerGallery matchId={matchId} />

        <section className="glass-card rounded-[2rem] p-6">
          <h2 className="text-2xl font-black">News-Auswertung</h2>
          <p className="mt-2 text-sm text-slate-400">
            Risiko-Level: {newsIntel.risk} · {newsRows.length} Artikel gefunden
          </p>

          <div className="mt-5 grid gap-3">
            {newsRows.length === 0 ? (
              <div className="rounded-2xl bg-yellow-400/10 p-4 text-sm text-yellow-200">
                Noch keine gespeicherten News für dieses Spiel. Starte den News-Sync, um Artikel zu sammeln.
              </div>
            ) : (
              newsRows.map((n: any) => (
                <a
                  key={n.url}
                  href={n.url}
                  target="_blank"
                  className="rounded-2xl bg-slate-950/60 p-4 hover:bg-slate-900"
                >
                  <p className="font-black text-white">{n.title}</p>
                  <p className="mt-1 text-xs text-lime-300">{n.source || "News"}</p>
                  {n.description && (
                    <p className="mt-2 text-sm text-slate-400">{n.description}</p>
                  )}
                </a>
              ))
            )}
          </div>
        </section>
      </div>
    </main>
    </MatchLiveProvider>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass-card rounded-3xl p-5">
      <p className="text-xs uppercase tracking-[0.2em] text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-black text-lime-300">{value}</p>
    </div>
  );
}

function FormPanel({ title, rows, team }: { title: string; rows: any[]; team: string }) {
  return (
    <section className="glass-card rounded-[2rem] p-6">
      <h2 className="text-2xl font-black">{title}</h2>

      <div className="mt-5 space-y-3">
        {rows.length === 0 ? (
          <p className="text-sm text-slate-400">Keine aktuellen Ergebnisse verfügbar.</p>
        ) : (
          rows.map((m) => {
            const home = m.homeTeam?.name || m.homeTeamId;
            const away = m.awayTeam?.name || m.awayTeamId;
            const isHome = teamKey(home) === teamKey(team);
            const gf = isHome ? Number(m.homeGoals) : Number(m.awayGoals);
            const ga = isHome ? Number(m.awayGoals) : Number(m.homeGoals);
            const result = gf > ga ? "W" : gf < ga ? "L" : "D";

            return (
              <div key={m.id} className="flex items-center justify-between rounded-2xl bg-slate-950/60 p-4">
                <div>
                  <p className="font-bold text-white">{home} vs {away}</p>
                  <p className="text-xs text-slate-500">{m.league?.name || "League"}</p>
                </div>

                <div className="text-right">
                  <p className="text-xl font-black text-lime-300">{m.homeGoals}:{m.awayGoals}</p>
                  <p className="text-xs text-slate-400">{result}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
