import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calculatePoissonMarkets } from "@/lib/poisson-football";
import { selectBestTip } from "@/lib/select-best-tip";
import { getLeagueFactor } from "@/lib/model/leagueFactors";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type TeamForm = { played: number; scored: number; conceded: number };

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function formAverage(form: TeamForm | undefined, field: "scored" | "conceded") {
  if (!form || form.played === 0) return 1.35;
  return form[field] / form.played;
}

function shrinkToBaseline(value: number, sampleSize: number) {
  const weight = Math.min(1, sampleSize / 6);
  return 1.35 * (1 - weight) + value * weight;
}

export async function GET() {
  try {
    const now = new Date();
    const end = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 3);

    const matches = await prisma.match.findMany({
      where: {
        status: "SCHEDULED",
        kickoff: { gte: now, lte: end },
      },
      include: {
        homeTeam: true,
        awayTeam: true,
        league: true,
      },
      orderBy: { kickoff: "asc" },
      take: 100,
    });

    if (matches.length === 0) {
      return NextResponse.json({
        ok: true,
        model: "deterministic_poisson_form",
        matches: 0,
        predictionsSaved: 0,
        message: "No scheduled matches in the next 3 days",
      });
    }

    const teamIds = [...new Set(matches.flatMap((m) => [m.homeTeamId, m.awayTeamId]))];
    const history = await prisma.match.findMany({
      where: {
        status: "FINISHED",
        kickoff: { lt: now },
        OR: [
          { homeTeamId: { in: teamIds } },
          { awayTeamId: { in: teamIds } },
        ],
        homeGoals: { not: null },
        awayGoals: { not: null },
      },
      orderBy: { kickoff: "desc" },
      take: 500,
      select: {
        homeTeamId: true,
        awayTeamId: true,
        homeGoals: true,
        awayGoals: true,
      },
    });

    const forms = new Map<string, TeamForm>();
    for (const id of teamIds) forms.set(id, { played: 0, scored: 0, conceded: 0 });
    for (const row of history) {
      const home = forms.get(row.homeTeamId);
      const away = forms.get(row.awayTeamId);
      if (home && home.played < 8 && row.homeGoals != null && row.awayGoals != null) {
        home.played++;
        home.scored += row.homeGoals;
        home.conceded += row.awayGoals;
      }
      if (away && away.played < 8 && row.homeGoals != null && row.awayGoals != null) {
        away.played++;
        away.scored += row.awayGoals;
        away.conceded += row.homeGoals;
      }
    }

    await prisma.predictionSnapshot.deleteMany({
      where: {
        isCorrect: null,
        matchId: { in: matches.map((m) => m.id) },
      },
    });

    const snapshots = matches.map((match) => {
      const homeForm = forms.get(match.homeTeamId);
      const awayForm = forms.get(match.awayTeamId);
      const homeAttack = shrinkToBaseline(formAverage(homeForm, "scored"), homeForm?.played || 0);
      const homeDefense = shrinkToBaseline(formAverage(homeForm, "conceded"), homeForm?.played || 0);
      const awayAttack = shrinkToBaseline(formAverage(awayForm, "scored"), awayForm?.played || 0);
      const awayDefense = shrinkToBaseline(formAverage(awayForm, "conceded"), awayForm?.played || 0);

      const homeBase = Number(match.homeTeam.xgFor) > 0
        ? Number(match.homeTeam.xgFor)
        : homeAttack;
      const awayBase = Number(match.awayTeam.xgFor) > 0
        ? Number(match.awayTeam.xgFor)
        : awayAttack;
      const homeConceding = Number(match.awayTeam.xgAgainst) > 0
        ? Number(match.awayTeam.xgAgainst)
        : awayDefense;
      const awayConceding = Number(match.homeTeam.xgAgainst) > 0
        ? Number(match.homeTeam.xgAgainst)
        : homeDefense;
      const leagueFactor = getLeagueFactor(match.league?.name || match.league?.code);

      const homeXg = clamp(((homeBase * 0.55 + homeConceding * 0.45) * 1.08) * leagueFactor, 0.2, 3.8);
      const awayXg = clamp((awayBase * 0.55 + awayConceding * 0.45) * leagueFactor, 0.2, 3.5);
      const markets = calculatePoissonMarkets(homeXg, awayXg);
      const bestTip = selectBestTip({
        homeWin: markets.homeWin,
        draw: markets.draw,
        awayWin: markets.awayWin,
        over15: markets.over15,
        over25: markets.over25,
        under35: markets.under35,
        btts: markets.bttsYes,
      });

      return {
        matchId: match.id,
        market: bestTip.market,
        pick: `${bestTip.market}: ${bestTip.pick}`,
        probability: bestTip.probability,
        homeWin: markets.homeWin,
        draw: markets.draw,
        awayWin: markets.awayWin,
        over25: markets.over25,
        under25: Number((100 - markets.over25).toFixed(2)),
        bttsYes: markets.bttsYes,
        bttsNo: markets.bttsNo,
        homeXg: Number(homeXg.toFixed(2)),
        awayXg: Number(awayXg.toFixed(2)),
        confidence: bestTip.probability >= 75 ? "A" : bestTip.probability >= 65 ? "B" : "C",
        valueScore: Math.round(bestTip.score),
      };
    });

    const saved = await prisma.predictionSnapshot.createMany({ data: snapshots });

    return NextResponse.json({
      ok: true,
      model: "deterministic_poisson_form",
      matches: matches.length,
      predictionsSaved: saved.count,
      historyMatchesUsed: history.length,
      modelInputs: "recent goals for/against, team xG where available, home advantage, league factor",
    });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "unknown_error" },
      { status: 500 }
    );
  }
}
