import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeCron } from "@/lib/cron-auth";
import { estimateHistoricalXg, type HistoricalMatch } from "@/lib/model/historical-xg";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

function poisson(lambda: number, goals: number) {
  let factorial = 1;
  for (let i = 2; i <= goals; i += 1) factorial *= i;
  return (Math.exp(-lambda) * Math.pow(lambda, goals)) / factorial;
}

function outcomeProbabilities(homeXg: number, awayXg: number) {
  const maxGoals = 12;
  let mass = 0;
  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;

  for (let home = 0; home <= maxGoals; home += 1) {
    for (let away = 0; away <= maxGoals; away += 1) {
      const probability = poisson(homeXg, home) * poisson(awayXg, away);
      mass += probability;
      if (home > away) homeWin += probability;
      else if (home === away) draw += probability;
      else awayWin += probability;
    }
  }

  return [homeWin / mass, draw / mass, awayWin / mass];
}

export async function GET(request: Request) {
  const unauthorized = authorizeCron(request);
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const requestedLimit = Number(searchParams.get("limit") || 250);
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(25, Math.min(500, Math.floor(requestedLimit)))
      : 250;

    const history = await prisma.match.findMany({
      where: {
        status: "FINISHED",
        kickoff: { not: null },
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
    });

    const historicalMatches = history as HistoricalMatch[];
    const cutoffDate = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
    const targets = historicalMatches
      .filter((match) => match.kickoff && new Date(match.kickoff) >= cutoffDate)
      .slice(0, limit)
      .sort((a, b) => new Date(a.kickoff || 0).getTime() - new Date(b.kickoff || 0).getTime());

    let evaluated = 0;
    let skipped = 0;
    let brierTotal = 0;
    let logLossTotal = 0;
    let correctTopOutcome = 0;
    const byLeague = new Map<string, { evaluated: number; brier: number; logLoss: number; correct: number }>();

    for (const target of targets) {
      if (target.homeGoals === null || target.awayGoals === null || !target.kickoff) {
        skipped += 1;
        continue;
      }

      const estimate = estimateHistoricalXg(historicalMatches, {
        homeTeamId: target.homeTeamId,
        awayTeamId: target.awayTeamId,
        leagueId: target.leagueId,
        kickoff: target.kickoff,
      });

      if (!estimate) {
        skipped += 1;
        continue;
      }

      const probabilities = outcomeProbabilities(estimate.homeXg, estimate.awayXg);
      const actual = target.homeGoals > target.awayGoals
        ? 0
        : target.homeGoals === target.awayGoals
          ? 1
          : 2;
      const actualVector = [0, 0, 0];
      actualVector[actual] = 1;

      const brier = probabilities.reduce(
        (sum, probability, index) => sum + Math.pow(probability - actualVector[index], 2),
        0,
      );
      const logLoss = -Math.log(Math.max(probabilities[actual], 1e-12));
      const predicted = probabilities.indexOf(Math.max(...probabilities));
      const correct = predicted === actual;

      brierTotal += brier;
      logLossTotal += logLoss;
      if (correct) correctTopOutcome += 1;
      evaluated += 1;

      const league = target.leagueId || "unknown";
      const current = byLeague.get(league) || { evaluated: 0, brier: 0, logLoss: 0, correct: 0 };
      current.evaluated += 1;
      current.brier += brier;
      current.logLoss += logLoss;
      if (correct) current.correct += 1;
      byLeague.set(league, current);
    }

    return NextResponse.json({
      ok: true,
      model: "historical-form-poisson-v1",
      validation: "rolling_historical_backtest",
      calibrationStatus: "exploratory_not_independent_holdout",
      targetWindowDays: 365,
      requestedFixtures: targets.length,
      evaluated,
      skipped,
      metrics: evaluated ? {
        multiclassBrierScore: Number((brierTotal / evaluated).toFixed(4)),
        logLoss: Number((logLossTotal / evaluated).toFixed(4)),
        topOutcomeAccuracy: Number(((correctTopOutcome / evaluated) * 100).toFixed(2)),
      } : null,
      byLeague: Array.from(byLeague.entries()).map(([league, value]) => ({
        league,
        sampleSize: value.evaluated,
        multiclassBrierScore: Number((value.brier / value.evaluated).toFixed(4)),
        logLoss: Number((value.logLoss / value.evaluated).toFixed(4)),
        topOutcomeAccuracy: Number(((value.correct / value.evaluated) * 100).toFixed(2)),
      })),
      note: "Every target is estimated using only matches before its kickoff. This rolling backtest is diagnostic and does not replace a locked, independent holdout.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown backtest error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
