"use client";

import { useEffect, useState } from "react";

type Player = { id?: number; name?: string; position?: string; shirtNumber?: number };
type TeamLineup = { name: string; coach: string | null; lineup: Player[]; bench: Player[] };
type Payload = { ok: boolean; available: boolean; reason?: string | null; minute?: number | null; teams?: TeamLineup[]; events?: Array<{type:string;minute:number;added?:number|null;team:string;player:string;detail:string}> };

export default function VerifiedLineups({ matchId }: { matchId: string }) {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let current = true;
    const load = () => fetch(`/api/matches/${encodeURIComponent(matchId)}/lineups`, { cache: "no-store" })
      .then((r) => r.json())
      .then((value: Payload) => { if (current) setData(value); })
      .catch(() => { if (current) setData({ok:false,available:false,reason:"Aufstellungen konnten nicht geladen werden."}); })
      .finally(() => { if (current) setLoading(false); });
    void load();
    const timer = window.setInterval(() => { void load(); }, 60000);
    return () => { current = false; window.clearInterval(timer); };
  }, [matchId]);

  if (loading) return <p className="rounded-2xl bg-slate-950/50 p-5 text-sm text-slate-400">Bestätigte Aufstellungen werden geladen …</p>;
  if (!data?.available || !data.teams?.length) return <p className="rounded-2xl border border-dashed border-white/10 bg-slate-950/40 p-5 text-sm text-slate-400">{data?.reason || "Noch keine bestätigte Aufstellung veröffentlicht. Die Daten werden automatisch erneut abgefragt."}</p>;

  const label = (position?: string) => ({Goalkeeper:"Tor",Defence:"Abwehr",Midfield:"Mittelfeld",Offence:"Angriff"} as Record<string,string>)[position || ""] || position || "Spieler";
  return <div className="space-y-5">
    <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold uppercase tracking-wider text-lime-300">Quelle: football-data.org</p><p className="text-xs text-slate-500">Aktualisierung jede Minute</p></div>
    <div className="grid gap-4 lg:grid-cols-2">
      {data.teams.map((team) => <section key={team.name} className="rounded-2xl bg-slate-950/60 p-4">
        <h3 className="font-black text-white">{team.name}</h3>
        {team.coach && <p className="mt-1 text-xs text-slate-500">Trainer: {team.coach}</p>}
        <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wider text-lime-300">Startelf · {team.lineup.length}</p>
        {team.lineup.length ? <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{team.lineup.map((p,i) => <div key={p.id || `${p.name}-${i}`} className="flex min-w-0 items-center gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lime-300/10 text-xs font-black text-lime-300">{p.shirtNumber ?? "–"}</span><span className="min-w-0"><span className="block truncate text-sm font-bold text-white">{p.name || "Spieler"}</span><span className="block text-xs text-slate-500">{label(p.position)}</span></span></div>)}</div> : <p className="text-sm text-slate-500">Noch nicht veröffentlicht.</p>}
        <p className="mb-2 mt-5 text-xs font-bold uppercase tracking-wider text-slate-400">Ersatzbank · {team.bench.length}</p>
        {team.bench.length ? <div className="flex flex-wrap gap-2">{team.bench.map((p,i) => <span key={p.id || `${p.name}-${i}`} className="rounded-full bg-white/5 px-3 py-1.5 text-xs text-slate-300">{p.shirtNumber ? `#${p.shirtNumber} ` : ""}{p.name}</span>)}</div> : <p className="text-sm text-slate-500">Keine Ersatzspieler gemeldet.</p>}
      </section>)}
    </div>
    {data.events?.length ? <section className="rounded-2xl bg-slate-950/50 p-4"><h3 className="font-black text-white">Spielereignisse</h3><div className="mt-3 space-y-2">{data.events.map((e,i) => <div key={i} className="flex items-center gap-3 border-b border-white/5 py-2 text-sm"><span className="w-12 shrink-0 font-black text-lime-300">{e.minute}{e.added ? `+${e.added}` : ""}'</span><span className="min-w-0 flex-1 text-white">{e.player}<span className="ml-2 text-xs text-slate-500">{e.detail}</span></span><span className="text-xs text-slate-500">{e.type.replaceAll("_"," ")}</span></div>)}</div></section> : null}
  </div>;
}
