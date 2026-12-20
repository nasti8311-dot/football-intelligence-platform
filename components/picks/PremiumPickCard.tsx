import Link from "next/link";
import TeamBadge from "@/components/TeamBadge";

type Props = {
  match: string;
  matchId: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamId: string;
  awayTeamId: string;
  league: string;
  kickoff?: Date | string | null;
  market: string;
  pick: string;
  probability: number;
  confidence?: string | null;
  valueScore?: number | null;
  score?: number | null;
  oddsRows?: number;
  over15?: number;
  over25?: number;
  under35?: number;
  btts?: number;
};

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <div className="text-[10px] uppercase tracking-[0.25em] text-neutral-500">{label}</div>
      <div className="mt-1 text-lg font-black text-white">{value}</div>
    </div>
  );
}

export default function PremiumPickCard({
  match, matchId, homeTeam, awayTeam, homeTeamId, awayTeamId, league, kickoff,
  market, pick, probability, confidence, valueScore, score, oddsRows = 0,
  over15, over25, under35, btts,
}: Props) {
  return (
    <Link href={`/matches/${encodeURIComponent(matchId)}`} className="group block h-full rounded-[2rem] outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
      <article className="h-full rounded-[2rem] border border-white/10 bg-gradient-to-b from-[#111827] to-[#0b1220] p-6 shadow-2xl transition-all duration-300 group-hover:-translate-y-1 group-hover:border-cyan-400/40 group-hover:shadow-cyan-500/10">
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs uppercase tracking-[0.25em] text-cyan-300">{league}</div>
          <div className="flex flex-col items-end gap-2">
            {valueScore && valueScore >= 92 ? <span className="rounded-full bg-yellow-400 px-3 py-1 text-[10px] font-black uppercase tracking-[0.25em] text-black">TOP PICK</span> : null}
            {probability >= 78 ? <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.25em] text-emerald-300">Elite Pick</span> : probability >= 70 ? <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-300">Strong Edge</span> : null}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <div className="flex min-w-0 flex-col items-center">
            <TeamBadge team={homeTeam} teamId={homeTeamId} size={68} />
            <h3 className="mt-3 line-clamp-2 text-base font-black leading-tight text-white sm:text-lg">{homeTeam}</h3>
          </div>
          <span className="text-xs font-black tracking-widest text-neutral-500">VS</span>
          <div className="flex min-w-0 flex-col items-center">
            <TeamBadge team={awayTeam} teamId={awayTeamId} size={68} />
            <h3 className="mt-3 line-clamp-2 text-base font-black leading-tight text-white sm:text-lg">{awayTeam}</h3>
          </div>
        </div>

        <p className="mt-4 text-center text-sm text-neutral-400">{kickoff ? new Date(kickoff).toLocaleString("de-DE") : "Kickoff folgt"}</p>
        <div className="mt-5 h-px bg-white/10" />
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Metric label="Markt" value={market} />
          <Metric label="Tipp" value={pick} />
          <Metric label="Wahrscheinlichkeit" value={`${probability}%`} />
          <Metric label="Modellwert" value={valueScore ?? score ?? "—"} />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Metric label="Ü1.5" value={over15 ? `${over15}%` : "—"} />
          <Metric label="Ü2.5" value={over25 ? `${over25}%` : "—"} />
          <Metric label="U3.5" value={under35 ? `${under35}%` : "—"} />
          <Metric label="BTTS" value={btts ? `${btts}%` : "—"} />
        </div>
        <div className="mt-5 flex items-center justify-between text-xs text-neutral-500">
          <span>{oddsRows} Quotenquellen · {confidence || "KI-Prognose"}</span>
          <span className="font-bold text-cyan-300 group-hover:text-white">Spiel öffnen →</span>
        </div>
      </article>
    </Link>
  );
}
