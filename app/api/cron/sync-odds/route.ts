import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ODDS_SPORT_KEYS } from "@/lib/competitions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const sports = ODDS_SPORT_KEYS;

function key(name: string) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(fc|cf|afc|sc|sv|club|football|the|de|la|rc)\b/g, " ")
    .replace(/internazionale/g, "inter")
    .replace(/athletic club/g, "athletic bilbao")
    .replace(/real sociedad de futbol/g, "real sociedad")
    .replace(/rcd espanyol de barcelona/g, "espanyol")
    .replace(/ca osasuna/g, "osasuna")
    .replace(/rc celta de vigo/g, "celta vigo")
    .replace(/deportivo alaves/g, "alaves")
    .replace(/real betis balompie/g, "real betis")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function sportLeagueMatches(sport: string, leagueName: string) {
  const league = String(leagueName || "").toLowerCase();
  const expected: Record<string, string[]> = {
    soccer_epl: ["premier league"],
    soccer_spain_la_liga: ["primera division", "la liga"],
    soccer_italy_serie_a: ["serie a"],
    soccer_germany_bundesliga: ["bundesliga"],
    soccer_uefa_champs_league: ["champions league"],
  };
  return (expected[sport] || []).some((name) => league.includes(name));
}

function implied(price: number) {
  return price > 0 ? 1 / price : 0;
}

async function syncSport(sport: string, dbMatches: any[]) {
  const apiKey = process.env.ODDS_API_KEY;

  if (!apiKey) {
    throw new Error("Missing ODDS_API_KEY");
  }

  const url =
    `https://api.the-odds-api.com/v4/sports/${sport}/odds` +
    `?apiKey=${apiKey}` +
    `&regions=eu,uk,us` +
    `&markets=h2h` +
    `&oddsFormat=decimal` +
    `&dateFormat=iso`;

  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${sport}: ${res.status} ${text}`);
  }

  const games = await res.json();

  let matched = 0;
  let saved = 0;
  const usedMatchIds = new Set<string>();

  const debug: any[] = [];
  const pendingRows: any[] = [];

  for (const game of games) {
    const oddsTime = new Date(game.commence_time).getTime();

    const candidates = dbMatches
      .map((m) => {
        const dbTime = m.kickoff ? new Date(m.kickoff).getTime() : 0;
        const hours = Math.abs(dbTime - oddsTime) / (1000 * 60 * 60);

        return {
          match: m,
          exactTeams:
            key(m.homeTeam?.name || m.homeTeamId) === key(game.home_team) &&
            key(m.awayTeam?.name || m.awayTeamId) === key(game.away_team),
          correctLeague: sportLeagueMatches(sport, m.league?.name || ""),
          hours,
        };
      })
      .filter((c) => c.hours <= 12 && c.exactTeams && c.correctLeague && !usedMatchIds.has(c.match.id))
      .sort((a, b) => {
        return a.hours - b.hours;
      });

    const best = candidates[0];

    if (debug.length < 12) {
      debug.push({
        sport,
        oddsHome: game.home_team,
        oddsAway: game.away_team,
        commence: game.commence_time,
        matched: Boolean(best),
        exactTeamAndLeagueMatch: Boolean(best),
        bestHours: best?.hours ?? null,
        dbHome: best?.match?.homeTeam?.name,
        dbAway: best?.match?.awayTeam?.name,
      });
    }

    if (!best) continue;

    const match = best.match;
    usedMatchIds.add(match.id);
    matched++;

    for (const bm of game.bookmakers || []) {
      for (const market of bm.markets || []) {
        for (const outcome of market.outcomes || []) {
          if (!outcome.price) continue;

          const outcomeName =
            market.key === "h2h"
              ? outcome.name
              : `${outcome.name} ${outcome.point ?? ""}`.trim();

          pendingRows.push({
            matchId: match.id,
            bookmaker: bm.title || bm.key,
            market: market.key,
            outcome: outcomeName,
            price: Number(outcome.price),
            impliedProb: implied(Number(outcome.price)),
            source: "the-odds-api",
          });

          saved++;
        }
      }
    }
  }

  return {
    sport,
    apiGames: games.length,
    dbMatches: dbMatches.length,
    matched,
    saved,
    debug,
    pendingRows,
  };
}

export async function GET() {
  const now = new Date();
  const to = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 3);
  const dbMatches = await prisma.match.findMany({
    where: { kickoff: { gte: now, lte: to } },
    include: { homeTeam: true, awayTeam: true, league: true },
    take: 800,
  });

  const settled = await Promise.allSettled(
    sports.map((sport) => syncSport(sport, dbMatches))
  );
  const results: any[] = [];
  const writes: any[] = [];

  settled.forEach((item, index) => {
    if (item.status === "fulfilled") {
      const { pendingRows, ...summary } = item.value;
      results.push(summary);
      writes.push(...pendingRows);
    } else {
      const error: any = item.reason;
      results.push({
        sport: sports[index],
        error: error?.name === "TimeoutError" || error?.name === "AbortError"
          ? "Odds API timeout after 12 seconds"
          : error?.message || "Unknown error",
      });
    }
  });

  // Replace only leagues whose provider endpoint succeeded. A timeout in one
  // league must not erase still-valid odds belonging to another league.
  const uniqueRows = Array.from(
    new Map(
      writes.map((row) => [
        [row.matchId, row.bookmaker, row.market, row.outcome].join("|"),
        row,
      ])
    ).values()
  );
  const successfulSports = results
    .filter((result) => !result.error)
    .map((result) => result.sport);
  const refreshMatchIds = dbMatches
    .filter((match) =>
      successfulSports.some((sport) =>
        sportLeagueMatches(sport, match.league?.name || "")
      )
    )
    .map((match) => match.id);

  let saved = 0;
  let writeError: string | null = null;
  if (refreshMatchIds.length > 0) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.bookmakerOdds.deleteMany({
          where: {
            matchId: { in: refreshMatchIds },
            source: "the-odds-api",
            market: "h2h",
          },
        });
        if (uniqueRows.length > 0) {
          const created = await tx.bookmakerOdds.createMany({
            data: uniqueRows,
            skipDuplicates: true,
          });
          saved = created.count;
        }
      });
    } catch (error: any) {
      writeError = error?.message || "Database write failed";
    }
  }

  return NextResponse.json({
    ok: results.some((r) => !r.error) && !writeError,
    syncedAt: new Date().toISOString(),
    dbMatches: dbMatches.length,
    totalOddsPrepared: uniqueRows.length,
    totalOddsSaved: saved,
    totalWriteErrors: writeError ? 1 : 0,
    writeErrorSample: writeError ? [writeError] : [],
    results,
  });
}
