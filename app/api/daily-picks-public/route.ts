import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

import { selectBestTip } from "@/lib/select-best-tip";
import { calculateGoalMarkets } from "@/lib/goal-markets";
import { calculate1x2Consensus } from "@/lib/market-validation";

export const dynamic = "force-dynamic";

function normalizeMatchKey(name: string) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(fc|cf|afc|sc|club|football|and|&|the)\b/g, "")
    .replace(/brighton hove albion/g, "brighton")
    .replace(/brighton and hove albion/g, "brighton")
    .replace(/manchester united/g, "man united")
    .replace(/manchester city/g, "man city")
    .replace(/newcastle united/g, "newcastle")
    .replace(/wolverhampton wanderers/g, "wolves")
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

function leagueBoost(league: string) {
  const l = String(league || "").toLowerCase();

  if (l.includes("premier league") || l.includes("soccer epl")) return 10;
  if (l.includes("la liga") || l.includes("primera")) return 8;
  if (l.includes("serie a")) return 8;
  if (l.includes("bundesliga")) return 8;
  if (l.includes("ligue 1")) return 6;
  if (l.includes("mls")) return 3;

  return 0;
}

function scorePick(p: any) {
  const marketPenalty =
    p.market?.includes("Über 2.5") ? 12 :
    p.market?.includes("Unter 2.5") ? 6 :
    p.market?.includes("Beide") ? 3 :
    0;

  return Number(p.probability || 0) + Number(p.valueScore || 0) + Number(p.oddsRows || 0) - marketPenalty;
}

export async function GET() {
  const now = new Date();
  const end = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 2);

  const rows = await prisma.predictionSnapshot.findMany({
    where: {
      isCorrect: null,
      match: {
        kickoff: {
          gte: now,
          lte: end,
        },
      },
    },
    include: {
      match: {
        include: {
          league: true,
          homeTeam: true,
          awayTeam: true,
          bookmakerOdds: true,
          odds: true,
        },
      },
    },
    take: 250,
  });

  const teamIds = [...new Set(rows.flatMap((row) => [row.match.homeTeamId, row.match.awayTeamId]))];
  const historyRows = teamIds.length ? await prisma.match.findMany({
    where: {
      status: "FINISHED",
      kickoff: { lt: now },
      homeGoals: { not: null },
      awayGoals: { not: null },
      OR: [{ homeTeamId: { in: teamIds } }, { awayTeamId: { in: teamIds } }],
    },
    select: { homeTeamId: true, awayTeamId: true },
  }) : [];
  const historyCounts = new Map<string, number>();
  for (const history of historyRows) {
    historyCounts.set(history.homeTeamId, (historyCounts.get(history.homeTeamId) || 0) + 1);
    historyCounts.set(history.awayTeamId, (historyCounts.get(history.awayTeamId) || 0) + 1);
  }

  const ranked = rows
    .map((p) => {
      const oddsRows =
        (p.match.bookmakerOdds?.length || 0) +
        (p.match.odds?.length || 0);

      const homeXg = Number(p.homeXg || 1.35);
      const awayXg = Number(p.awayXg || 1.15);

      const goalMarkets = calculateGoalMarkets(homeXg, awayXg);
      const over15 = goalMarkets.over15;
      const under35 = goalMarkets.under35;
      const over25 = Number(p.over25 || goalMarkets.over25);
      const btts = Number(p.bttsYes || goalMarkets.btts);

      const homeName = p.match.homeTeam?.name || p.match.homeTeamId;
      const awayName = p.match.awayTeam?.name || p.match.awayTeamId;
      const consensus = calculate1x2Consensus(
        p.match.bookmakerOdds || [],
        homeName,
        awayName,
      );
      const model1x2 = {
        home: Number(p.homeWin || 0),
        draw: Number(p.draw || 0),
        away: Number(p.awayWin || 0),
      };
      const agrees = (model: number, market: number) => Math.abs(model - market) <= 18;
      const hasHistory = (historyCounts.get(p.match.homeTeamId) || 0) >= 5 && (historyCounts.get(p.match.awayTeamId) || 0) >= 5;
      const modelMismatch = !hasHistory || (consensus
        ? !agrees(model1x2.home, consensus.home) || !agrees(model1x2.draw, consensus.draw) || !agrees(model1x2.away, consensus.away)
        : oddsRows > 0);
      // If the match-result model materially conflicts with market consensus,
      // suppress the entire match rather than falling back to another market.
      const bestTip = selectBestTip({
        homeWin: consensus && agrees(model1x2.home, consensus.home) ? model1x2.home : 0,
        draw: consensus && agrees(model1x2.draw, consensus.draw) ? model1x2.draw : 0,
        awayWin: consensus && agrees(model1x2.away, consensus.away) ? model1x2.away : 0,
        over25,
        btts: btts,
        over15,
        under35,
      });

      return {
        id: p.matchId,
        match: `${p.match.homeTeam?.name} vs ${p.match.awayTeam?.name}`,
        league: p.match.league?.name || "Unknown",
        kickoff: p.match.kickoff,
        market: bestTip.market,
        pick: bestTip.pick,
        probability: bestTip.probability,
        confidence: consensus ? "Quoten-Konsens geprüft" : "Modell-Prognose",
        oddsConsensus: consensus ? { home: Number(consensus.home.toFixed(1)), draw: Number(consensus.draw.toFixed(1)), away: Number(consensus.away.toFixed(1)), bookmakers: consensus.bookmakers } : null,
        modelMismatch,
        valueScore: Math.round(bestTip.score || p.valueScore || 0),
        oddsRows,
        over15,
        under35,
        over25,
        btts,
        qualityScore: Number(bestTip.score || bestTip.probability || 0) + oddsRows,
      };
    })
    .filter((p) => p.probability >= 45 && !p.modelMismatch)
    .sort((a, b) => (b.qualityScore + b.probability) - (a.qualityScore + a.probability));

  const withOdds = ranked.filter((p) => p.oddsRows > 0);
  const withoutOdds = ranked.filter((p) => p.oddsRows <= 0);

  const marketCounts = new Map<string, number>();
  const leagueCounts = new Map<string, number>();
  const seenMatches = new Set<string>();
  const picks = [];

  for (const pick of [...withOdds, ...withoutOdds]) {
    const count = marketCounts.get(pick.market) || 0;
    const leagueCount = leagueCounts.get(pick.league) || 0;
    const matchKey = normalizeMatchKey(pick.match);

    if (seenMatches.has(matchKey)) continue;
    if (count >= 4) continue;
    if (leagueCount >= 5) continue;

    seenMatches.add(matchKey);
    marketCounts.set(pick.market, count + 1);
    leagueCounts.set(pick.league, leagueCount + 1);
    picks.push(pick);

    if (picks.length >= 10) break;
  }

  return NextResponse.json({
    updatedAt: new Date().toISOString(),
    totalShown: picks.length,
    withOdds: picks.filter((p) => p.oddsRows > 0).length,
    modelOnly: picks.filter((p) => p.oddsRows <= 0).length,
    target: "3-10",
    picks,
  });
}
