import { authorizeCron } from "@/lib/cron-auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { estimateHistoricalXg, type HistoricalMatch } from "@/lib/model/historical-xg";
import { selectBestTip } from "@/lib/select-best-tip";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function poisson(lambda: number, goals: number) {
  let factorial = 1;
  for (let i = 2; i <= goals; i += 1) factorial *= i;
  return (Math.exp(-lambda) * Math.pow(lambda, goals)) / factorial;
}

function calculateMarkets(homeXg: number, awayXg: number) {
  const maxGoals = 12;
  const scores: Array<{ home: number; away: number; probability: number }> = [];
  let mass = 0;

  for (let home = 0; home <= maxGoals; home += 1) {
    for (let away = 0; away <= maxGoals; away += 1) {
      const probability = poisson(homeXg, home) * poisson(awayXg, away);
      scores.push({ home, away, probability });
      mass += probability;
    }
  }

  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;
  let over15 = 0;
  let over25 = 0;
  let under35 = 0;
  let btts = 0;

  for (const score of scores) {
    const probability = score.probability / mass;
    const total = score.home + score.away;
    if (score.home > score.away) homeWin += probability;
    else if (score.home === score.away) draw += probability;
    else awayWin += probability;
    if (total >= 2) over15 += probability;
    if (total >= 3) over25 += probability;
    if (total <= 3) under35 += probability;
    if (score.home > 0 && score.away > 0) btts += probability;
  }

  const pct = (value: number) => Number((value * 100).toFixed(2));
  return {
    homeWin: pct(homeWin),
    draw: pct(draw),
    awayWin: pct(awayWin),
    over15: pct(over15),
    over25: pct(over25),
    under35: pct(under35),
    btts: pct(btts),
    bttsNo: pct(1 - btts),
  };
}

export async function GET(request: Request) {
  const unauthorized = authorizeCron(request);
  if (unauthorized) return unauthorized;
  try {
    const now = new Date();
    const end = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    const [matches, history] = await Promise.all([
      prisma.match.findMany({
        where: {
          kickoff: { gte: now, lte: end },
          status: "SCHEDULED",
        },
        include: { league: true },
        orderBy: { kickoff: "asc" },
        take: 100,
      }),
      prisma.match.findMany({
        where: {
          kickoff: { lt: end },
          status: "FINISHED",
          homeGoals: { not: null },
          awayGoals: { not: null },
        },
        orderBy: { kickoff: "desc" },
        take: 10000,
        select: {
          homeTeamId: true,
          awayTeamId: true,
          homeGoals: true,
          awayGoals: true,
          kickoff: true,
          leagueId: true,
        },
      }),
    ]);

    const historicalMatches = history as HistoricalMatch[];
    const dayStart = new Date(now);
    dayStart.setUTCHours(0, 0, 0, 0);

    let saved = 0;
    let skipped = 0;
    const skipReasons: Record<string, number> = {};

    for (const match of matches) {
      if (!match.kickoff) {
        skipped += 1;
        skipReasons["missing_kickoff"] = (skipReasons["missing_kickoff"] || 0) + 1;
        continue;
      }

      const estimate = estimateHistoricalXg(historicalMatches, {
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        leagueId: match.leagueId,
        kickoff: match.kickoff,
      });

      if (!estimate) {
        skipped += 1;
        skipReasons["insufficient_historical_sample"] =
          (skipReasons["insufficient_historical_sample"] || 0) + 1;
        continue;
      }

      const markets = calculateMarkets(estimate.homeXg, estimate.awayXg);
      const bestTip = selectBestTip({
        homeWin: markets.homeWin,
        draw: markets.draw,
        awayWin: markets.awayWin,
        over15: markets.over15,
        over25: markets.over25,
        under35: markets.under35,
        btts: markets.btts,
      });

      const confidenceSample = Math.min(estimate.homeSample, estimate.awaySample);
      const confidence = confidenceSample >= 12 ? "A" : confidenceSample >= 8 ? "B" : "C";
      const data = {
        market: bestTip.market,
        pick: bestTip.pick,
        probability: bestTip.probability,
        homeWin: markets.homeWin,
        draw: markets.draw,
        awayWin: markets.awayWin,
        over25: markets.over25,
        under25: Number((100 - markets.over25).toFixed(2)),
        bttsYes: markets.btts,
        bttsNo: markets.bttsNo,
        homeXg: estimate.homeXg,
        awayXg: estimate.awayXg,
        confidence,
        valueScore: Math.max(0, Math.min(100, Math.round(bestTip.score))),
      };

      const existing = await prisma.predictionSnapshot.findFirst({
        where: { matchId: match.id, createdAt: { gte: dayStart } },
        orderBy: { createdAt: "desc" },
      });

      if (existing) {
        await prisma.predictionSnapshot.update({
          where: { id: existing.id },
          data,
        });
      } else {
        await prisma.predictionSnapshot.create({
          data: { matchId: match.id, ...data },
        });
      }

      saved += 1;
    }

    return NextResponse.json({
      ok: true,
      model: "historical-form-poisson-v1",
      generatedAt: now.toISOString(),
      fixturesConsidered: matches.length,
      predictionsSaved: saved,
      skipped,
      skipReasons,
      methodology: "Poisson score matrix from smoothed home/away scoring and concession rates; only completed matches before kickoff are used.",
      confidenceMeaning: "A/B/C indicates historical sample depth, not a calibrated probability grade.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown prediction error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
