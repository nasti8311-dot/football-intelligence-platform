"use client";

import { useMatchLiveData } from "@/components/matches/MatchLiveProvider";

export default function LiveScoreDisplay() {
  const live = useMatchLiveData();
  if (!live) return null;
  const status = live.status || "SCHEDULED";
  const home = live.score?.home;
  const away = live.score?.away;
  const scoreAvailable = home != null && away != null;
  const liveNow = ["IN_PLAY", "PAUSED", "EXTRA_TIME", "PENALTY_SHOOTOUT", "LIVE"].includes(status);
  const label = liveNow ? "● LIVE" : status === "FINISHED" ? "FULL TIME" : status === "POSTPONED" || status === "SUSPENDED" ? "VERSCHOBEN" : status === "CANCELLED" ? "ABGESAGT" : "KICK-OFF";
  return <div className="mt-3 flex flex-col items-center gap-2">
    <p className="text-5xl font-black tabular-nums text-white">{scoreAvailable ? `${home} : ${away}` : "VS"}</p>
    <span className={`rounded-full px-3 py-1 text-[10px] font-black tracking-widest ${liveNow ? "bg-red-500/15 text-red-300" : status === "FINISHED" ? "bg-slate-700 text-slate-300" : "bg-lime-300/10 text-lime-300"}`}>{label}{liveNow && live.minute != null ? ` · ${live.minute}'` : ""}</span>
  </div>;
}
