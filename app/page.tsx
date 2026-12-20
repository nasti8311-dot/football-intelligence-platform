import Link from "next/link";
import { prisma } from "@/lib/prisma";
import TeamBadge from "@/components/TeamBadge";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [resolved, correct, oddsRows] = await Promise.all([
    prisma.predictionSnapshot.count({ where: { isCorrect: { not: null } } }),
    prisma.predictionSnapshot.count({ where: { isCorrect: true } }),
    prisma.bookmakerOdds.count(),
  ]);
  const accuracy = resolved > 0 ? Number(((correct / resolved) * 100).toFixed(1)) : 0;
  const now = new Date();
  const end = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 3);
  const previewRows = await prisma.predictionSnapshot.findMany({
    where: { isCorrect: null, match: { kickoff: { gte: now, lte: end } } },
    include: { match: { include: { league: true, homeTeam: true, awayTeam: true, bookmakerOdds: true, odds: true } } },
    orderBy: { probability: "desc" },
    take: 25,
  });
  const previewPicks = previewRows.map((p) => ({
    id: p.matchId,
    home: p.match.homeTeam?.name || p.match.homeTeamId,
    away: p.match.awayTeam?.name || p.match.awayTeamId,
    homeTeamId: p.match.homeTeamId,
    awayTeamId: p.match.awayTeamId,
    league: p.match.league?.name || "Liga",
    market: p.market,
    pick: p.pick,
    probability: Number(p.probability || 0),
    oddsRows: (p.match.bookmakerOdds?.length || 0) + (p.match.odds?.length || 0),
  })).filter((p) => p.probability >= 45).slice(0, 3);

  return (
    <main className="min-h-screen text-white">
      <section className="relative isolate overflow-hidden border-b border-white/[.07]">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_72%_30%,rgba(163,243,107,.14),transparent_38%),linear-gradient(125deg,#0b130e_0%,#080d0a_52%,#101b13_100%)]" />
        <div className="absolute -right-24 top-10 -z-10 h-[34rem] w-[34rem] rounded-full border border-[#a3f36b]/[.07] shadow-[0_0_0_70px_rgba(163,243,107,.018),0_0_0_140px_rgba(163,243,107,.012)]" />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 md:grid-cols-[1.08fr_.92fr] md:px-8 md:py-28">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#a3f36b]/20 bg-[#a3f36b]/[.07] px-4 py-2 text-[10px] font-black uppercase tracking-[.22em] text-[#b8f58f]"><span className="h-1.5 w-1.5 rounded-full bg-[#a3f36b] shadow-[0_0_12px_#a3f36b]" />Daten. Kontext. Klarheit.</div>
            <h1 className="page-title mt-7 max-w-3xl text-6xl font-black leading-[.94] tracking-[-.065em] md:text-[5.7rem]">Fußball besser<br />verstehen.<br /><span className="text-[#a3f36b]">Nicht raten.</span></h1>
            <p className="mt-7 max-w-xl text-base leading-8 text-[#a1ada5] md:text-lg">Football IQ verbindet Matchdaten, Modellwahrscheinlichkeiten und Quoten zu einer klaren Analyse. Weniger Rauschen. Mehr Kontext. Transparent messbare Ergebnisse.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/daily-picks" className="group inline-flex items-center gap-3 rounded-xl bg-[#a3f36b] px-6 py-4 text-sm font-black text-[#0a1109] shadow-[0_12px_40px_rgba(163,243,107,.14)] transition hover:-translate-y-1 hover:bg-[#b8ff83]">Daily Picks entdecken <span className="transition group-hover:translate-x-1">→</span></Link>
              <Link href="/public-track-record" className="inline-flex items-center rounded-xl border border-white/10 bg-white/[.035] px-6 py-4 text-sm font-bold text-white transition hover:border-white/25 hover:bg-white/[.07]">Performance prüfen</Link>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-[#829187]"><span>✓ Tägliche Aktualisierung</span><span>✓ Modell-Tracking</span><span>✓ Quotenabgleich</span></div>
          </div>
          <div className="relative mx-auto w-full max-w-[500px]">
            <div className="absolute inset-8 rounded-full bg-[#a3f36b]/10 blur-3xl" />
            <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[#111b14]/90 p-5 shadow-[0_35px_100px_rgba(0,0,0,.5)] backdrop-blur-xl md:p-7">
              <div className="flex items-center justify-between border-b border-white/[.08] pb-5"><div><p className="text-[10px] font-black uppercase tracking-[.2em] text-[#829187]">Football IQ / Dashboard</p><p className="mt-1 text-lg font-black">Match intelligence</p></div><span className="rounded-full border border-[#a3f36b]/20 bg-[#a3f36b]/[.08] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#b8f58f]">Live data</span></div>
              <div className="mt-6 rounded-2xl border border-white/[.08] bg-black/20 p-5"><div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[.18em] text-[#829187]"><span>Model performance</span><span>All time</span></div><div className="mt-4 flex items-end justify-between"><div><p className="text-5xl font-black tracking-tight text-white">{accuracy}%</p><p className="mt-1 text-xs text-[#8e9b91]">Historische Trefferquote</p></div><div className="rounded-xl bg-[#a3f36b]/10 px-3 py-2 text-right"><p className="text-xl font-black text-[#b8f58f]">{resolved}</p><p className="text-[9px] font-bold uppercase tracking-wider text-[#829187]">Ausgewertet</p></div></div><div className="mt-5 h-2 overflow-hidden rounded-full bg-white/[.07]"><div className="h-full rounded-full bg-gradient-to-r from-[#5eaa53] to-[#b4f77d]" style={{ width: Math.max(0, Math.min(100, accuracy)) + "%" }} /></div></div>
              <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-2xl border border-white/[.08] bg-white/[.025] p-4"><p className="text-[9px] font-black uppercase tracking-[.16em] text-[#829187]">Quoten-Daten</p><p className="mt-2 text-2xl font-black">{oddsRows.toLocaleString("de-DE")}</p><p className="mt-1 text-[10px] text-[#718077]">Gespeicherte Einträge</p></div><div className="rounded-2xl border border-white/[.08] bg-white/[.025] p-4"><p className="text-[9px] font-black uppercase tracking-[.16em] text-[#829187]">Tagesauswahl</p><p className="mt-2 text-2xl font-black">3–10</p><p className="mt-1 text-[10px] text-[#718077]">Fokussierte Picks</p></div></div>
              <div className="mt-5 flex items-center justify-between rounded-xl bg-[#a3f36b]/[.07] px-4 py-3"><span className="text-xs font-semibold text-[#aebbb1]">Transparenz statt Versprechen</span><span className="text-xs font-black text-[#b8f58f]">FOOTBALL IQ</span></div>
            </div>
            <p className="relative mt-4 text-center text-[10px] text-[#647168]">Kennzahlen basieren auf den aktuell gespeicherten und ausgewerteten Prognosen.</p>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-black uppercase tracking-[.24em] text-[#a3f36b]">Das Prinzip</p><h2 className="mt-2 text-3xl font-black tracking-tight md:text-4xl">Ein klarer Blick aufs Spiel.</h2></div><p className="max-w-md text-sm leading-6 text-[#829187]">Drei Bausteine machen aus Rohdaten eine verständliche Entscheidungsgrundlage.</p></div>
        <div className="grid gap-3 md:grid-cols-3"><Feature number="01" title="Datenbasis" copy="Spielpläne, Teamform und verfügbare Marktdaten bilden die Grundlage." /><Feature number="02" title="Modell & Märkte" copy="Wahrscheinlichkeiten werden berechnet und mit relevanten Märkten abgeglichen." /><Feature number="03" title="Performance" copy="Abgeschlossene Prognosen werden ausgewertet – nachvollziehbar statt geschönt." /></div>
      </section>
      {previewPicks.length > 0 && <section className="mx-auto max-w-7xl px-4 pb-14 md:px-8">
        <div className="mb-6 flex items-end justify-between gap-4"><div><p className="text-[10px] font-black uppercase tracking-[.24em] text-[#a3f36b]">Ausblick</p><h2 className="mt-2 text-3xl font-black tracking-tight md:text-4xl">Im Fokus</h2></div><Link href="/daily-picks" className="text-sm font-bold text-[#b8f58f] transition hover:text-white">Alle Picks →</Link></div>
        <div className="grid gap-4 md:grid-cols-3">{previewPicks.map((p) => <Link key={p.id} href={"/matches/" + encodeURIComponent(p.id)} className="group rounded-[1.6rem] border border-white/[.08] bg-gradient-to-br from-[#142019] to-[#0c120e] p-5 transition hover:-translate-y-1 hover:border-[#a3f36b]/30 hover:shadow-[0_20px_60px_rgba(0,0,0,.25)]">
          <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-black uppercase tracking-[.16em] text-[#a3f36b]">{p.league}</span><span className="text-[10px] text-[#718077]">{p.oddsRows} Quotenquellen</span></div>
          <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center"><div className="flex min-w-0 flex-col items-center"><TeamBadge team={p.home} teamId={p.homeTeamId} size={48} /><span className="mt-2 line-clamp-2 text-xs font-bold">{p.home}</span></div><span className="text-[9px] font-black tracking-widest text-[#718077]">VS</span><div className="flex min-w-0 flex-col items-center"><TeamBadge team={p.away} teamId={p.awayTeamId} size={48} /><span className="mt-2 line-clamp-2 text-xs font-bold">{p.away}</span></div></div>
          <div className="mt-5 flex items-center justify-between border-t border-white/[.07] pt-4"><div><p className="text-[9px] uppercase tracking-wider text-[#829187]">{p.market}</p><p className="mt-1 text-lg font-black">{p.pick}</p></div><div className="text-right"><p className="text-2xl font-black text-[#b8f58f]">{Math.round(p.probability)}%</p><p className="text-[9px] text-[#829187]">Modellchance</p></div></div><p className="mt-4 text-[10px] font-bold text-[#8b9b8e] group-hover:text-[#b8f58f]">Spielanalyse öffnen ↗</p>
        </Link>)}</div>
      </section>}
      <section className="mx-auto max-w-7xl px-4 pb-20 md:px-8"><div className="relative overflow-hidden rounded-[2rem] border border-[#a3f36b]/15 bg-gradient-to-br from-[#1a2a1c] via-[#111a13] to-[#0a0e0b] p-8 md:p-12"><div className="absolute -right-12 -top-20 h-72 w-72 rounded-full bg-[#a3f36b]/[.08] blur-3xl" /><div className="relative flex flex-col items-start justify-between gap-7 md:flex-row md:items-center"><div><p className="text-[10px] font-black uppercase tracking-[.24em] text-[#a3f36b]">Dein nächster Schritt</p><h2 className="mt-3 max-w-xl text-3xl font-black tracking-tight md:text-4xl">Entdecke die aktuelle Spielauswahl.</h2><p className="mt-3 max-w-xl text-sm leading-7 text-[#9aaa9e]">Öffne einzelne Spiele, prüfe die Modellwerte und behalte die langfristige Performance im Blick.</p></div><Link href="/daily-picks" className="shrink-0 rounded-xl bg-[#a3f36b] px-6 py-4 text-sm font-black text-[#091008] transition hover:-translate-y-1 hover:bg-[#b8ff83]">Zu den Daily Picks →</Link></div></div></section>
    </main>
  );
}

function Feature({ number, title, copy }: { number: string; title: string; copy: string }) {
  return <article className="rounded-[1.5rem] border border-white/[.08] bg-white/[.025] p-6 transition hover:border-[#a3f36b]/20 hover:bg-white/[.04]"><p className="text-xs font-black tracking-[.18em] text-[#a3f36b]">{number} / IQ</p><h3 className="mt-5 text-xl font-black">{title}</h3><p className="mt-2 text-sm leading-7 text-[#829187]">{copy}</p></article>;
}