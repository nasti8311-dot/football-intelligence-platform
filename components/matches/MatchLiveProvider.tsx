"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Player = { id?: number; name?: string; position?: string; shirtNumber?: number };
type TeamLineup = { name: string; coach: string | null; lineup: Player[]; bench: Player[] };
export type LiveMatchData = {
  ok: boolean;
  loaded?: boolean;
  available: boolean;
  reason?: string | null;
  status?: string;
  minute?: number | null;
  score?: { home: number | null; away: number | null; halfTimeHome: number | null; halfTimeAway: number | null };
  teams?: TeamLineup[];
  events?: Array<{type:string;minute:number;added?:number|null;team:string;player:string;detail:string}>;
};
const MatchLiveContext = createContext<LiveMatchData | null>(null);

export function MatchLiveProvider({ matchId, initialStatus, initialHomeGoals, initialAwayGoals, children }: {
  matchId: string; initialStatus: string; initialHomeGoals: number | null; initialAwayGoals: number | null; children: ReactNode;
}) {
  const [data, setData] = useState<LiveMatchData>({
    ok: true, loaded: false, available: false, status: initialStatus,
    score: { home: initialHomeGoals, away: initialAwayGoals, halfTimeHome: null, halfTimeAway: null },
  });
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch(`/api/matches/${encodeURIComponent(matchId)}/lineups`, { cache: "no-store" });
        const value = await response.json() as LiveMatchData;
        if (active && response.ok) setData({ ...value, loaded: true });
      } catch { /* Keep the last confirmed state visible during provider outages. */ }
    };
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 90000);
    return () => { active = false; window.clearInterval(timer); };
  }, [matchId]);
  return <MatchLiveContext.Provider value={data}>{children}</MatchLiveContext.Provider>;
}

export function useMatchLiveData() {
  return useContext(MatchLiveContext);
}
