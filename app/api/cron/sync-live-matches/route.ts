import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { FOOTBALL_DATA_COMPETITIONS } from "@/lib/competitions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type ProviderEvent = {
  minute?: number | null;
  injuryTime?: number | null;
  team?: { name?: string } | null;
  scorer?: { name?: string } | null;
  assist?: { name?: string } | null;
  player?: { name?: string } | null;
  card?: string | null;
  playerIn?: { name?: string } | null;
  playerOut?: { name?: string } | null;
  type?: string | null;
};
type ProviderMatch = {
  id: number;
  status: string;
  utcDate: string;
  minute?: number | null;
  homeTeam?: { name?: string };
  awayTeam?: { name?: string };
  score?: { fullTime?: { home?: number | null; away?: number | null }; halfTime?: { home?: number | null; away?: number | null } };
  goals?: ProviderEvent[];
  bookings?: ProviderEvent[];
  substitutions?: ProviderEvent[];
};

function toStatus(status: string): "SCHEDULED" | "LIVE" | "FINISHED" | "POSTPONED" | "CANCELLED" {
  if (["IN_PLAY", "PAUSED", "EXTRA_TIME", "PENALTY_SHOOTOUT"].includes(status)) return "LIVE";
  if (status === "FINISHED") return "FINISHED";
  if (status === "POSTPONED" || status === "SUSPENDED") return "POSTPONED";
  if (status === "CANCELLED" || status === "AWARDED") return "CANCELLED";
  return "SCHEDULED";
}

function asEventRows(match: ProviderMatch, matchId: string) {
  const rows: Array<{ matchId: string; team: string; player: string | null; eventType: string; minute: number; outcome: string | null }> = [];
  for (const goal of match.goals || []) rows.push({
    matchId, team: goal.team?.name || "", player: goal.scorer?.name || null,
    eventType: goal.type === "OWN" ? "OWN_GOAL" : goal.type === "PENALTY" ? "PENALTY" : "GOAL",
    minute: goal.minute ?? 0, outcome: goal.assist?.name ? `Assist: ${goal.assist.name}` : null,
  });
  for (const booking of match.bookings || []) rows.push({
    matchId, team: booking.team?.name || "", player: booking.player?.name || null,
    eventType: booking.card === "RED" ? "RED_CARD" : "YELLOW_CARD",
    minute: booking.minute ?? 0, outcome: null,
  });
  for (const sub of match.substitutions || []) rows.push({
    matchId, team: sub.team?.name || "", player: sub.playerIn?.name || null,
    eventType: "SUBSTITUTION", minute: sub.minute ?? 0,
    outcome: sub.playerOut?.name ? `Für ${sub.playerOut.name}` : null,
  });
  return rows;
}

async function syncOne(match: ProviderMatch) {
  const dbMatch = await prisma.match.findFirst({
    where: { source: "football-data-api", sourceId: String(match.id) },
    select: { id: true },
  });
  if (!dbMatch) return { matched: false, events: 0 };

  const full = match.score?.fullTime;
  const half = match.score?.halfTime;
  await prisma.match.update({
    where: { id: dbMatch.id },
    data: {
      status: toStatus(match.status),
      homeGoals: full?.home ?? undefined,
      awayGoals: full?.away ?? undefined,
    },
  });

  if (half?.home != null && half?.away != null) {
    await prisma.matchStat.upsert({
      where: { matchId: dbMatch.id },
      create: { matchId: dbMatch.id, halfTimeHomeGoals: half.home, halfTimeAwayGoals: half.away },
      update: { halfTimeHomeGoals: half.home, halfTimeAwayGoals: half.away },
    });
  }

  const events = asEventRows(match, dbMatch.id);
  if (events.length || ["IN_PLAY", "PAUSED", "FINISHED"].includes(match.status)) {
    await prisma.event.deleteMany({ where: { matchId: dbMatch.id } });
    if (events.length) await prisma.event.createMany({ data: events });
  }
  return { matched: true, events: events.length };
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (secret && authorization !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;
  if (!apiKey) return NextResponse.json({ ok: false, error: "Missing FOOTBALL_DATA_API_KEY" }, { status: 500 });

  const now = new Date();
  const from = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const fetched = await Promise.all(FOOTBALL_DATA_COMPETITIONS.map(async (code) => {
    try {
      const url = new URL(`https://api.football-data.org/v4/competitions/${code}/matches`);
      url.searchParams.set("dateFrom", from);
      url.searchParams.set("dateTo", to);
      const response = await fetch(url, { headers: { "X-Auth-Token": apiKey }, cache: "no-store", signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
      const body = await response.json();
      return { code, matches: (body.matches || []) as ProviderMatch[] };
    } catch (error) {
      return { code, matches: [] as ProviderMatch[], error: error instanceof Error ? error.message : "Provider error" };
    }
  }));

  const allMatches = fetched.flatMap((item) => item.matches);
  let matched = 0, eventRows = 0, failures = 0;
  for (let i = 0; i < allMatches.length; i += 8) {
    const batch = await Promise.allSettled(allMatches.slice(i, i + 8).map(syncOne));
    for (const result of batch) {
      if (result.status === "rejected") failures++;
      else if (result.value.matched) { matched++; eventRows += result.value.events; }
    }
  }
  return NextResponse.json({
    ok: fetched.some((item) => !("error" in item)),
    syncedAt: new Date().toISOString(),
    window: { from, to },
    competitions: fetched.map((item) => ({ code: item.code, fetched: item.matches.length, ...("error" in item ? { error: item.error } : {}) })),
    matchesFetched: allMatches.length,
    matchesUpdated: matched,
    eventRows,
    failures,
  });
}
