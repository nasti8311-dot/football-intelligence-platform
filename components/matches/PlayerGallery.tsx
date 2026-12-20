"use client";

import { useEffect, useState } from "react";

type Player = {
  id: number;
  name: string;
  position: string;
  nationality: string;
  shirtNumber?: number | null;
  image: string;
  attribution: string;
  team: string;
};

type SquadResponse = {
  ok: boolean;
  players?: Player[];
  reason?: string | null;
};

export default function PlayerGallery({ matchId }: { matchId: string }) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [reason, setReason] = useState("Spielerfotos werden geladen …");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`/api/matches/${encodeURIComponent(matchId)}/squads`)
      .then((response) => response.json())
      .then((data: SquadResponse) => {
        if (!active) return;
        setPlayers(data.players || []);
        setReason(data.reason || "Noch keine Spielerporträts verfügbar.");
      })
      .catch(() => {
        if (active) setReason("Spielerporträts konnten gerade nicht geladen werden.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [matchId]);

  return (
    <section className="glass-card rounded-[2rem] p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-cyan-300">Kader & Porträts</p>
          <h2 className="mt-2 text-2xl font-black">Spieler im Fokus</h2>
        </div>
        <a
          href="https://www.thesportsdb.com/"
          target="_blank"
          rel="noreferrer"
          className="text-xs text-slate-400 hover:text-cyan-300"
        >
          Bilddaten: TheSportsDB
        </a>
      </div>

      {players.length ? (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {players.map((player) => (
            <article key={`${player.team}-${player.id}`} className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/60">
              <div className="aspect-[4/5] overflow-hidden bg-slate-900">
                <img
                  src={player.image}
                  alt={player.name}
                  loading="lazy"
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="p-3">
                <p className="truncate text-sm font-black text-white">{player.name}</p>
                <p className="mt-1 truncate text-xs text-cyan-300">{player.team}</p>
                <p className="mt-1 truncate text-xs text-slate-400">
                  {player.shirtNumber ? `#${player.shirtNumber} · ` : ""}{player.position}
                </p>
                {player.attribution && <p className="mt-1 line-clamp-2 text-[10px] text-slate-500">{player.attribution}</p>}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-5 rounded-2xl bg-slate-950/50 p-4 text-sm text-slate-400">
          {loading ? "Aktuelle Kader und verfügbare Spielerbilder werden abgefragt …" : reason}
        </p>
      )}
    </section>
  );
}
