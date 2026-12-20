import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { estimateHistoricalXg, type HistoricalMatch } from "@/lib/model/historical-xg";

export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  const end = new Date(now.getTime() + 48 * 60 * 60 * 1000);

  const [upcoming, history, odds, snapshots, resolved] = await Promise.all([
    prisma.match.findMany({
      where: {
        status: "SCHEDULED",
        kickoff: { gte: now, lte: end },
      },
      select: {
        homeTeamId: true,
        awayTeamId: true,
        leagueId: true,
        kickoff: true,
      },
      orderBy: { kickoff: "asc" },
      take: 100,
    }),
    prisma.match.findMany({
      where: {
        status: "FINISHED",
        kickoff: { lt: end },
        homeGoals: { not: null },
        awayGoals: { not: null },
      },
      select: {
        homeTeamId: true,
        awayTeamId: true,
        homeGoals: true,
        awayGoals: true,
        kickoff: true,
        leagueId: true,
      },
      orderBy: { kickoff: "desc" },
      take: 10000,
    }),
    prisma.bookmakerOdds.count(),
    prisma.predictionSnapshot.count(),
    prisma.predictionSnapshot.count({ where: { isCorrect: { not: null } } }),
  ]);

  const historicalMatches = history as HistoricalMatch[];
  const eligibleFixtures = upcoming.filter((fixture) =>
    fixture.kickoff
      ? Boolean(estimateHistoricalXg(historicalMatches, {
          homeTeamId: fixture.homeTeamId,
          awayTeamId: fixture.awayTeamId,
          leagueId: fixture.leagueId,
          kickoff: fixture.kickoff,
        }))
      : false,
  ).length;

  const historicalCoverageReady = historicalMatches.length >= 20;
  const predictionDataReady = eligibleFixtures > 0;

  return NextResponse.json({
    status: predictionDataReady
      ? "DATA_READY_FOR_CANDIDATE_PREDICTIONS"
      : "WAITING_FOR_HISTORICAL_DATA",
    productionReady: false,
    calibrationStatus: "NOT_VALIDATED",
    model: "historical-form-poisson-v1",
    metrics: {
      upcomingFixturesIn48Hours: upcoming.length,
      eligibleFixtures,
      finishedHistoricalMatches: historicalMatches.length,
      bookmakerOddsRows: odds,
      storedSnapshots: snapshots,
      resolvedSnapshots: resolved,
    },
    nextActions: [
      !historicalCoverageReady ? "Import at least 20 historical league matches." : null,
      !predictionDataReady ? "Build at least five prior matches for each upcoming team." : null,
      odds === 0 ? "Configure ODDS_API_KEY and verify bookmaker odds sync." : null,
      "Run the rolling historical backtest and then a locked independent holdout validation.",
      "Calibrate probabilities and publish reliability metrics before making accuracy claims.",
    ].filter(Boolean),
    note: "Data readiness is not proof of predictive accuracy. The model remains uncalibrated until independently validated.",
  });
}
