import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { FOOTBALL_DATA_COMPETITIONS } from "@/lib/competitions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const competitions = FOOTBALL_DATA_COMPETITIONS;
const DAYS_AHEAD = 14;

function slug(s: string) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\\u0300-\\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function fetchCompetition(code: string, dateFrom: string, dateTo: string, apiKey: string) {
  const url = new URL(`https://api.football-data.org/v4/competitions/${code}/matches`);
  url.searchParams.set("status", "SCHEDULED");
  url.searchParams.set("dateFrom", dateFrom);
  url.searchParams.set("dateTo", dateTo);

  const res = await fetch(url, {
    headers: { "X-Auth-Token": apiKey },
    cache: "no-store",
  });

  if (!res.ok) {
    const message = await res.text();
    throw new Error(`${code} failed: ${res.status} ${message}`);
  }

  const data = await res.json();
  return { code, matches: data.matches || [] };
}

export async function GET() {
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ ok: false, error: "Missing FOOTBALL_DATA_API_KEY" }, { status: 500 });
  }

  try {
    const now = new Date();
    const end = new Date(now.getTime() + DAYS_AHEAD * 24 * 60 * 60 * 1000);
    const dateFrom = now.toISOString().slice(0, 10);
    const dateTo = end.toISOString().slice(0, 10);

    // Fetch all competitions concurrently, but keep database writes batched.
    const fetched = await Promise.all(
      competitions.map(async (code) => {
        try {
          return await fetchCompetition(code, dateFrom, dateTo, apiKey);
        } catch (error: any) {
          return { code, matches: [], error: error?.message || "Unknown API error" };
        }
      })
    );

    const successful = fetched.filter((item) => !("error" in item));
    const leagueRows = await Promise.all(
      successful.map(async ({ code, matches }) => {
        const first = matches[0];
        return prisma.league.upsert({
          where: { code },
          update: {
            name: first?.competition?.name || code,
            country: first?.area?.name || "Unknown",
          },
          create: {
            code,
            name: first?.competition?.name || code,
            country: first?.area?.name || "Unknown",
          },
        });
      })
    );
    const leagueIds = new Map(leagueRows.map((league) => [league.code, league.id]));

    const teams = new Map<string, { id: string; name: string; shortName: string; attack: number; defense: number; elo: number; form: number; xgFor: number; xgAgainst: number }>();
    const fixtures: Array<{
      leagueId: string;
      season: string;
      kickoff: Date;
      status: "SCHEDULED";
      homeTeamId: string;
      awayTeamId: string;
      homeGoals: null;
      awayGoals: null;
      source: string;
      sourceId: string;
    }> = [];
    const importedByCompetition: Record<string, number> = {};

    for (const item of successful) {
      const leagueId = leagueIds.get(item.code);
      if (!leagueId) continue;
      importedByCompetition[item.code] = 0;

      for (const match of item.matches) {
        const home = match.homeTeam?.name;
        const away = match.awayTeam?.name;
        if (!home || !away || !match.utcDate || !match.id) continue;

        const homeId = slug(home);
        const awayId = slug(away);
        for (const [id, name] of [[homeId, home], [awayId, away]] as const) {
          if (!teams.has(id)) {
            teams.set(id, {
              id,
              name,
              shortName: name,
              attack: 50,
              defense: 50,
              elo: 1500,
              form: 0,
              xgFor: 0,
              xgAgainst: 0,
            });
          }
        }

        fixtures.push({
          leagueId,
          season: "2026/27",
          kickoff: new Date(match.utcDate),
          status: "SCHEDULED",
          homeTeamId: homeId,
          awayTeamId: awayId,
          homeGoals: null,
          awayGoals: null,
          source: "football-data-api",
          sourceId: String(match.id),
        });
        importedByCompetition[item.code]++;
      }
    }

    if (teams.size) {
      await prisma.team.createMany({ data: Array.from(teams.values()), skipDuplicates: true });
    }

    const inserted = fixtures.length
      ? await prisma.match.createMany({ data: fixtures, skipDuplicates: true })
      : { count: 0 };

    const upcoming = await prisma.match.count({
      where: { kickoff: { gt: new Date() } },
    });

    return NextResponse.json({
      ok: true,
      syncedAt: new Date().toISOString(),
      window: { dateFrom, dateTo },
      results: fetched.map((item) => ({
        code: item.code,
        fetched: item.matches.length,
        prepared: importedByCompetition[item.code] || 0,
        ...("error" in item ? { error: item.error } : {}),
      })),
      teamsPrepared: teams.size,
      fixturesPrepared: fixtures.length,
      fixturesInserted: inserted.count,
      upcoming,
    });
  } catch (error: any) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Fixture sync failed" },
      { status: 500 }
    );
  }
}
