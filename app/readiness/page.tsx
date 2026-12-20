import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { estimateHistoricalXg, type HistoricalMatch } from "@/lib/model/historical-xg";

export const dynamic = "force-dynamic";

export default async function ReadinessPage() {
  const now = new Date();
  const end = new Date(now.getTime() + 48 * 60 * 60 * 1000);

  const [upcoming, history, odds, resolved] = await Promise.all([
    prisma.match.findMany({
      where: { status: "SCHEDULED", kickoff: { gte: now, lte: end } },
      select: { homeTeamId: true, awayTeamId: true, leagueId: true, kickoff: true },
      orderBy: { kickoff: "asc" },
      take: 100,
    }),
    prisma.match.findMany({
      where: {
        status: "FINISHED",
        kickoff: { lt: end },
        homeGoals: { not: null },
        awayGoals: { not: null },
      },
      select: {
        homeTeamId: true,
        awayTeamId: true,
        homeGoals: true,
        awayGoals: true,
        kickoff: true,
        leagueId: true,
      },
      orderBy: { kickoff: "desc" },
      take: 10000,
    }),
    prisma.bookmakerOdds.count(),
    prisma.predictionSnapshot.count({ where: { isCorrect: { not: null } } }),
  ]);

  const historicalMatches = history as HistoricalMatch[];
  const eligible = upcoming.filter((fixture) =>
    fixture.kickoff
      ? Boolean(estimateHistoricalXg(historicalMatches, {
          homeTeamId: fixture.homeTeamId,
          awayTeamId: fixture.awayTeamId,
          leagueId: fixture.leagueId,
          kickoff: fixture.kickoff,
        }))
      : false,
  ).length;

  const ready = eligible > 0;

  return (
    <main className="min-h-screen bg-[#050707] px-4 py-8 text-white md:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-6 backdrop-blur">
          <p className="text-xs font-black uppercase tracking-[0.25em] text-emerald-400">
            Football IQ · Model Operations
          </p>
          <h1 className="mt-3 text-5xl font-black">Datenbereitschaft</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-neutral-400">
            Diese Ansicht prüft, für wie viele kommende Spiele die historische Datenbasis
            die Mindestanforderungen des aktuellen Prognosemodells erfüllt.
          </p>
          <div className="mt-6 inline-flex rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm font-bold">
            {ready ? "Datenbasis für Prognosen vorhanden" : "Warte auf ausreichende Historie"}
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-4">
          <Card label="Spiele in 48 Stunden" value={upcoming.length} />
          <Card label="Modellfähig" value={eligible} />
          <Card label="Historische Resultate" value={historicalMatches.length} />
          <Card label="Quotenangebote" value={odds} />
        </section>

        <section className="rounded-[2rem] border border-amber-400/20 bg-amber-400/[0.06] p-6">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-300">
            Modellstatus
          </p>
          <h2 className="mt-2 text-2xl font-black">Noch nicht unabhängig validiert</h2>
          <p className="mt-3 text-sm leading-7 text-neutral-300">
            Eine ausreichende Datenbasis bedeutet nicht automatisch hohe Prognosegüte.
            Wahrscheinlichkeiten bleiben unkalibrierte Modellschätzungen, bis ein
            zeitlich getrennter Backtest und ein unabhängiger Holdout abgeschlossen sind.
          </p>
        </section>

        <section className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-6">
          <h2 className="text-2xl font-black">Nächste Schritte</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-neutral-300">
            {historicalMatches.length < 20 ? <li>Mindestens 20 historische Ligaspiele importieren.</li> : null}
            {eligible === 0 ? <li>Für jedes kommende Team mindestens fünf frühere Spiele bereitstellen.</li> : null}
            {odds === 0 ? <li>ODDS_API_KEY konfigurieren und Quoten-Synchronisation prüfen.</li> : null}
            <li>Rolling Backtest unter <code>/api/cron/backtest-historical-v2</code> ausführen.</li>
            <li>Wahrscheinlichkeiten kalibrieren und auf einem unabhängigen Holdout prüfen.</li>
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/model-quality" className="rounded-2xl bg-emerald-400 px-5 py-3 text-sm font-black text-black">
              Modellqualität ansehen
            </Link>
            <Link href="/methodology" className="rounded-2xl bg-white/10 px-5 py-3 text-sm font-black text-white">
              Methodik lesen
            </Link>
          </div>
          <p className="mt-4 text-xs text-neutral-500">
            Bereits ausgewertete Snapshots: {resolved}. Die historische Gesamtbilanz kann ältere Modellversionen enthalten.
          </p>
        </section>
      </div>
    </main>
  );
}

function Card({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-[1.5rem] border border-white/10 bg-white/[0.04] p-5">
      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-500">{label}</p>
      <p className="mt-2 text-3xl font-black">{value}</p>
    </div>
  );
}
