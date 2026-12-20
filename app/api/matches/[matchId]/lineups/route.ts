import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type Player = { id?: number; name?: string; position?: string; shirtNumber?: number };
type Team = { id?: number; name?: string; lineup?: Player[]; bench?: Player[]; coach?: { name?: string } };
type ProviderMatch = {
  status?: string;
  minute?: number | string | null;
  score?: { fullTime?: { home?: number | null; away?: number | null }; halfTime?: { home?: number | null; away?: number | null } };
  homeTeam?: Team;
  awayTeam?: Team;
  goals?: Array<{ minute?: number; injuryTime?: number | null; type?: string; team?: { name?: string }; scorer?: { name?: string }; assist?: { name?: string } | null }>;
  bookings?: Array<{ minute?: number; team?: { name?: string }; player?: { name?: string }; card?: string }>;
  substitutions?: Array<{ minute?: number; team?: { name?: string }; playerOut?: { name?: string }; playerIn?: { name?: string } }>;
};

export async function GET(_request: Request, { params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;
  if (!apiKey) return NextResponse.json({ ok: false, available: false, reason: "Aufstellungsdaten sind momentan nicht konfiguriert." });

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { source: true, sourceId: true, status: true, homeGoals: true, awayGoals: true, homeTeam: { select: { name: true } }, awayTeam: { select: { name: true } } },
  });
  if (!match || match.source !== "football-data-api" || !match.sourceId) {
    return NextResponse.json({ ok: true, available: false, reason: "Für dieses Spiel gibt es beim verbundenen Anbieter keine Live-Aufstellungsdaten." });
  }

  try {
    const response = await fetch(`https://api.football-data.org/v4/matches/${encodeURIComponent(match.sourceId)}`, {
      headers: { "X-Auth-Token": apiKey, "X-Unfold-Lineups": "true", "X-Unfold-Bookings": "true", "X-Unfold-Subs": "true", "X-Unfold-Goals": "true" },
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) {
      return NextResponse.json({ ok: false, available: false, reason: response.status === 403 || response.status === 429
        ? "Der aktuelle API-Tarif oder das Abruflimit stellt für dieses Spiel keine Aufstellungen bereit."
        : "Aufstellungen sind beim Datenanbieter aktuell nicht abrufbar." });
    }
    const data = await response.json() as ProviderMatch;
    const home = data.homeTeam || {};
    const away = data.awayTeam || {};
    const goals = (data.goals || []).map((event) => ({
      type: event.type || "GOAL", minute: event.minute ?? 0, added: event.injuryTime ?? null,
      team: event.team?.name || "", player: event.scorer?.name || "Torschütze unbekannt",
      detail: event.assist?.name ? `Assist: ${event.assist.name}` : "",
    }));
    const cards = (data.bookings || []).map((event) => ({
      type: event.card || "YELLOW_CARD", minute: event.minute ?? 0, team: event.team?.name || "",
      player: event.player?.name || "Spieler unbekannt", detail: "",
    }));
    const changes = (data.substitutions || []).map((event) => ({
      type: "SUBSTITUTION", minute: event.minute ?? 0, team: event.team?.name || "",
      player: event.playerIn?.name || "Einwechselspieler unbekannt",
      detail: event.playerOut?.name ? `Für ${event.playerOut.name}` : "",
    }));

    const providerStatus = data.status || match.status;
    const mappedStatus = ["IN_PLAY", "PAUSED", "EXTRA_TIME", "PENALTY_SHOOTOUT"].includes(providerStatus)
      ? "LIVE" : providerStatus === "FINISHED" ? "FINISHED"
      : providerStatus === "POSTPONED" || providerStatus === "SUSPENDED" ? "POSTPONED"
      : providerStatus === "CANCELLED" || providerStatus === "AWARDED" ? "CANCELLED" : "SCHEDULED";
    const fullTime = data.score?.fullTime;
    const halfTime = data.score?.halfTime;
    await prisma.match.update({
      where: { id: matchId },
      data: {
        status: mappedStatus,
        homeGoals: fullTime?.home ?? undefined,
        awayGoals: fullTime?.away ?? undefined,
      },
    });
    if (halfTime?.home != null && halfTime?.away != null) {
      await prisma.matchStat.upsert({
        where: { matchId },
        create: { matchId, halfTimeHomeGoals: halfTime.home, halfTimeAwayGoals: halfTime.away },
        update: { halfTimeHomeGoals: halfTime.home, halfTimeAwayGoals: halfTime.away },
      });
    }
    const eventRows = [
      ...(data.goals || []).map((event) => ({ matchId, team: event.team?.name || "", player: event.scorer?.name || null, eventType: event.type === "OWN" ? "OWN_GOAL" : event.type === "PENALTY" ? "PENALTY" : "GOAL", minute: event.minute ?? 0, outcome: event.assist?.name ? `Assist: ${event.assist.name}` : null })),
      ...(data.bookings || []).map((event) => ({ matchId, team: event.team?.name || "", player: event.player?.name || null, eventType: event.card === "RED" ? "RED_CARD" : "YELLOW_CARD", minute: event.minute ?? 0, outcome: null })),
      ...(data.substitutions || []).map((event) => ({ matchId, team: event.team?.name || "", player: event.playerIn?.name || null, eventType: "SUBSTITUTION", minute: event.minute ?? 0, outcome: event.playerOut?.name ? `Für ${event.playerOut.name}` : null })),
    ];
    if (["IN_PLAY", "PAUSED", "EXTRA_TIME", "PENALTY_SHOOTOUT", "FINISHED"].includes(providerStatus)) {
      await prisma.event.deleteMany({ where: { matchId } });
      if (eventRows.length) await prisma.event.createMany({ data: eventRows });
    }
    return NextResponse.json({
      ok: true,
      available: Boolean(home.lineup?.length || away.lineup?.length || home.bench?.length || away.bench?.length),
      source: "football-data.org",
      status: providerStatus,
      minute: data.minute != null ? Number(data.minute) : null,
      score: { home: fullTime?.home ?? match.homeGoals, away: fullTime?.away ?? match.awayGoals, halfTimeHome: halfTime?.home ?? null, halfTimeAway: halfTime?.away ?? null },
      teams: [
        { name: home.name || match.homeTeam?.name || "Heim", coach: home.coach?.name || null, lineup: home.lineup || [], bench: home.bench || [] },
        { name: away.name || match.awayTeam?.name || "Auswärts", coach: away.coach?.name || null, lineup: away.lineup || [], bench: away.bench || [] },
      ],
      events: [...goals, ...cards, ...changes].sort((a,b) => a.minute-b.minute),
      reason: home.lineup?.length || away.lineup?.length ? null : "Der Anbieter hat für dieses Spiel noch keine bestätigten Aufstellungen veröffentlicht.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, available: false, reason: "Die Aufstellungsdaten konnten gerade nicht geladen werden." });
  }
}
