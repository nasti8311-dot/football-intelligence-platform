"use client";

import { useMemo, useState } from "react";

type Stat = { homeShots?: number | null; awayShots?: number | null; homeShotsOnTarget?: number | null; awayShotsOnTarget?: number | null; homeCorners?: number | null; awayCorners?: number | null; homeYellowCards?: number | null; awayYellowCards?: number | null; homeRedCards?: number | null; awayRedCards?: number | null; halfTimeHomeGoals?: number | null; halfTimeAwayGoals?: number | null; homeXgProxy?: number | null; awayXgProxy?: number | null };
type MatchEvent = { id: string; team: string; player: string | null; eventType: string; minute: number; outcome: string | null };

const tabs = ["Übersicht", "Tore & Ereignisse", "Statistiken", "Aufstellungen"] as const;
type Tab = typeof tabs[number];

export default function MatchCenter({ home, away, status, stats, events }: { home: string; away: string; status: string; stats: Stat | null; events: MatchEvent[] }) {
  const [active, setActive] = useState<Tab>("Übersicht");
  const orderedEvents = useMemo(() => [...events].sort((a,b) => a.minute-b.minute), [events]);
  const live = status === "LIVE";
  const finished = status === "FINISHED";
  const rows = [
    ["Schüsse", stats?.homeShots, stats?.awayShots],
    ["Aufs Tor", stats?.homeShotsOnTarget, stats?.awayShotsOnTarget],
    ["Ecken", stats?.homeCorners, stats?.awayCorners],
    ["Gelbe Karten", stats?.homeYellowCards, stats?.awayYellowCards],
    ["Rote Karten", stats?.homeRedCards, stats?.awayRedCards],
    ["xG (Proxy)", stats?.homeXgProxy, stats?.awayXgProxy],
  ] as const;
  const hasStats = rows.some((r) => r[1] != null || r[2] != null);
  const eventLabel = (type: string) => ({ GOAL: "Tor", PENALTY: "Elfmeter", OWN_GOAL: "Eigentor", YELLOW_CARD: "Gelbe Karte", RED_CARD: "Rote Karte", SUBSTITUTION: "Auswechslung", HALF_TIME: "Halbzeit", FULL_TIME: "Abpfiff" } as Record<string,string>)[type.toUpperCase()] || type.replaceAll("_"," ").toLowerCase();

  return <section className="glass-card overflow-hidden rounded-[2rem]">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-5 md:px-7">
      <div><p className="text-[11px] font-black uppercase tracking-[.25em] text-lime-300">Match Center</p><h2 className="mt-1 text-2xl font-black">Spiel-Dashboard</h2></div>
      <span className={`rounded-full px-3 py-1 text-xs font-black ${live ? "bg-red-500/15 text-red-300" : finished ? "bg-slate-700/70 text-slate-300" : "bg-lime-300/10 text-lime-300"}`}>{live ? "● LIVE" : finished ? "BEENDET" : "VORSCHAU"}</span>
    </div>
    <div className="flex gap-1 overflow-x-auto border-b border-white/10 px-3 pt-2 md:px-5">
      {tabs.map((tab) => <button key={tab} onClick={() => setActive(tab)} className={`shrink-0 border-b-2 px-4 py-3 text-sm font-bold transition ${active===tab ? "border-lime-300 text-lime-300" : "border-transparent text-slate-400 hover:text-white"}`}>{tab}</button>)}
    </div>
    <div className="p-5 md:p-7">
      {active === "Übersicht" && <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl bg-slate-950/60 p-5"><p className="text-xs text-slate-500">Spielstatus</p><p className="mt-2 text-xl font-black text-white">{live ? "Läuft gerade" : finished ? "Endstand" : "Anstoß ausstehend"}</p></div>
        <div className="rounded-2xl bg-slate-950/60 p-5"><p className="text-xs text-slate-500">Halbzeit</p><p className="mt-2 text-xl font-black text-white">{stats?.halfTimeHomeGoals != null && stats?.halfTimeAwayGoals != null ? `${stats.halfTimeHomeGoals} : ${stats.halfTimeAwayGoals}` : "Noch keine Daten"}</p></div>
        <div className="rounded-2xl bg-slate-950/60 p-5"><p className="text-xs text-slate-500">Erfasste Ereignisse</p><p className="mt-2 text-xl font-black text-lime-300">{events.length}</p></div>
        <p className="text-sm text-slate-400 md:col-span-3">Spielinformationen und Statistiken werden angezeigt, sobald verifizierte Daten vom Datenanbieter vorliegen.</p>
      </div>}
      {active === "Tore & Ereignisse" && <div className="space-y-3">
        {orderedEvents.length ? orderedEvents.map((e) => <div key={e.id} className="flex items-center gap-4 rounded-xl bg-slate-950/60 p-4"><span className="w-12 shrink-0 text-lg font-black text-lime-300">{e.minute}'</span><span className="text-xl">{e.eventType.toUpperCase().includes("CARD") ? "🟨" : e.eventType.toUpperCase().includes("GOAL") ? "⚽" : e.eventType.toUpperCase().includes("SUB") ? "🔁" : "•"}</span><div className="min-w-0"><p className="font-bold text-white">{eventLabel(e.eventType)}</p><p className="truncate text-sm text-slate-400">{e.player || e.team}{e.outcome ? ` · ${e.outcome}` : ""}</p></div><span className="ml-auto text-xs text-slate-500">{e.team === home ? home : e.team === away ? away : e.team}</span></div>) : <Empty text="Für dieses Spiel sind noch keine verifizierten Ereignisse gespeichert." />}
      </div>}
      {active === "Statistiken" && <div className="space-y-4">
        {hasStats ? rows.filter((r) => r[1] != null || r[2] != null).map(([label,h,a]) => { const hv = Number(h || 0), av = Number(a || 0), total = hv+av || 1; return <div key={label}><div className="mb-2 flex justify-between text-sm"><span className="font-black text-white">{hv}</span><span className="text-slate-400">{label}</span><span className="font-black text-white">{av}</span></div><div className="flex h-2 overflow-hidden rounded-full bg-slate-800"><div className="bg-lime-400" style={{width:`${hv/total*100}%`}}/><div className="bg-slate-500" style={{width:`${av/total*100}%`}}/></div></div>}) : <Empty text="Live- und Spieldaten erscheinen hier, sobald der Anbieter sie bereitstellt." />}
        <div className="flex justify-between pt-2 text-xs text-slate-500"><span>{home}</span><span>{away}</span></div>
      </div>}
      {active === "Aufstellungen" && <div className="grid gap-4 md:grid-cols-2"><div className="rounded-2xl bg-slate-950/60 p-5"><p className="font-black text-white">{home}</p><p className="mt-2 text-sm text-slate-400">Die bestätigte Startelf wird angezeigt, sobald sie für dieses Spiel vom Datenanbieter geliefert wurde.</p></div><div className="rounded-2xl bg-slate-950/60 p-5"><p className="font-black text-white">{away}</p><p className="mt-2 text-sm text-slate-400">Ersatzbank und bestätigte Auswechslungen werden nicht durch Schätzungen ergänzt.</p></div><p className="text-xs text-slate-500 md:col-span-2">Spielerporträts und Kaderinfos findest du weiter unten im Bereich „Spieler im Fokus“.</p></div>}
    </div>
  </section>;
}

function Empty({text}:{text:string}) { return <div className="rounded-2xl border border-dashed border-white/10 bg-slate-950/40 p-6 text-sm text-slate-400">{text}</div>; }
