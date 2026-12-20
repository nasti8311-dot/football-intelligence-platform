"use client";

import { useEffect, useState } from "react";

type Player = { id: number | null; name: string; position: string | null; shirtNumber: number | null };
type Team = { id: number | null; name: string; formation: string | null; lineup: Player[]; bench: Player[] };
type Feed = {
  ok: boolean;
  status?: string;
  available?: boolean;
  teams?: Team[];
  substitutions?: { minute: number | null; injuryTime: number | null; team: string | null; playerIn: string | null; playerOut: string | null }[];
  reason?: string;
};

const statusLabel: Record<string, string> = {
  SCHEDULED: "Noch nicht begonnen", TIMED: "Anstoß terminiert", IN_PLAY: "Live",
  PAUSED: "Halbzeit / Pause", FINISHED: "Beendet", POSTPONED: "Verschoben",
  CANCELLED: "Abgesagt", SUSPENDED: "Unterbrochen",
};

export default function MatchLineups({ matchId }: { matchId: string }) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = () => fetch("/api/matches/" + encodeURIComponent(matchId) + "/lineups", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: Feed) => { if (active) setFeed(data); })
      .catch(() => { if (active) setFeed({ ok: false, reason: "Aufstellungen konnten nicht geladen werden." }); })
      .finally(() => { if (active) setLoading(false); });
    load();
    const interval = window.setInterval(load, 60_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [matchId]);

  return (
    <section className="glass-card rounded-[2rem] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-lime-300">Team-News</p>
          <h2 className="mt-2 text-2xl font-black">Aufstellungen & Auswechslungen</h2>
        </div>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-bold text-slate-300">
          {feed?.status ? statusLabel[feed.status] || feed.status : "Live-Daten"}
        </span>
      </div>

      {loading && !feed ? (
        <p className="mt-5 text-sm text-slate-400">Offizielle Teamdaten werden geladen …</p>
      ) : feed?.available && feed.teams?.length ? (
        <>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {feed.teams.map((team) => (
              <div key={team.id || team.name} className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-black text-white">{team.name}</h3>
                  {team.formation && <span className="rounded-lg bg-lime-300/10 px-2 py-1 text-xs font-bold text-lime-300">{team.formation}</span>}
                </div>
                <p className="mt-4 text-[10px] font-black uppercase tracking-[0.2em] text-lime-300">Startelf · {team.lineup.length}</p>
                <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {team.lineup.map((player, index) => (
                    <div key={player.id || player.name + index} className="flex min-w-0 items-center gap-2 rounded-xl bg-white/[0.035] px-3 py-2">
                      <span className="w-6 shrink-0 text-xs font-black text-lime-300">{player.shirtNumber ?? "—"}</span>
                      <span className="truncate text-sm text-slate-100">{player.name}</span>
                    </div>
                  ))}
                </div>
                {team.bench.length > 0 && <>
                  <p className="mt-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Ersatzbank · {team.bench.length}</p>
                  <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {team.bench.map((player, index) => (
                      <div key={player.id || player.name + index} className="flex min-w-0 items-center gap-2 rounded-xl bg-white/[0.025] px-3 py-2">
                        <span className="w-6 shrink-0 text-xs text-slate-500">{player.shirtNumber ?? "—"}</span>
                        <span className="truncate text-sm text-slate-300">{player.name}</span>
                      </div>
                    ))}
                  </div>
                </>}
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-2xl border border-white/10 bg-slate-950/40 p-4">
            <h3 className="font-black text-white">Auswechslungen</h3>
            {feed.substitutions?.length ? (
              <div className="mt-3 space-y-2">
                {feed.substitutions.map((sub, index) => (
                  <div key={index} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded-lg bg-lime-300/10 px-2 py-1 font-black text-lime-300">
                      {sub.minute != null ? String(sub.minute) + (sub.injuryTime ? "+" + sub.injuryTime : "") + "'" : "—"}
                    </span>
                    <span className="text-slate-400">{sub.team || "Team"}</span>
                    <span className="text-emerald-300">↑ {sub.playerIn || "—"}</span>
                    <span className="text-rose-300">↓ {sub.playerOut || "—"}</span>
                  </div>
                ))}
              </div>
            ) : <p className="mt-2 text-sm text-slate-400">Noch keine gemeldeten Auswechslungen.</p>}
          </div>
        </>
      ) : (
        <p className="mt-5 rounded-2xl bg-slate-950/50 p-4 text-sm text-slate-400">
          {feed?.reason || "Die offiziellen Aufstellungen sind noch nicht verfügbar."}
        </p>
      )}
      <p className="mt-4 text-[10px] text-slate-500">Quelle: football-data.org · Aktualisierung im Minutentakt</p>
    </section>
  );
}
