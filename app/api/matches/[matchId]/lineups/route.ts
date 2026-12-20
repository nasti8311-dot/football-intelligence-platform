import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type Player = { id?: number; name?: string; position?: string | null; shirtNumber?: number | null };
type Substitution = {
  minute?: number | null;
  injuryTime?: number | null;
  team?: { id?: number; name?: string } | null;
  playerIn?: Player | null;
  playerOut?: Player | null;
};
type Team = {
  id?: number;
  name?: string;
  formation?: string | null;
  lineup?: Player[];
  bench?: Player[];
  substitutions?: Substitution[];
};

export async function GET(_request: Request, { params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;
  if (!apiKey) return NextResponse.json({ ok: false, reason: "Aufstellungsdaten sind derzeit nicht konfiguriert." }, { status: 503 });

  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { source: true, sourceId: true } });
  if (!match?.sourceId || match.source !== "football-data-api") {
    return NextResponse.json({ ok: true, available: false, reason: "Für dieses Spiel gibt es keine Aufstellungsdaten beim angebundenen Anbieter." });
  }

  try {
    const response = await fetch("https://api.football-data.org/v4/matches/" + encodeURIComponent(match.sourceId), {
      headers: { "X-Auth-Token": apiKey }, cache: "no-store",
    });
    if (!response.ok) return NextResponse.json({
      ok: false,
      reason: response.status === 403 || response.status === 429
        ? "Der Datenanbieter stellt Aufstellungen für diesen API-Zugang derzeit nicht bereit."
        : "Aufstellungsdaten konnten beim Anbieter nicht abgerufen werden.",
    });

    const data = await response.json() as {
      status?: string; lastUpdated?: string; homeTeam?: Team; awayTeam?: Team; substitutions?: Substitution[];
    };
    const home = data.homeTeam || {};
    const away = data.awayTeam || {};
    const available = Boolean((home.lineup?.length || 0) + (away.lineup?.length || 0));
    const substitutions = [
      ...(Array.isArray(data.substitutions) ? data.substitutions : []),
      ...(Array.isArray(home.substitutions) ? home.substitutions : []),
      ...(Array.isArray(away.substitutions) ? away.substitutions : []),
    ];

    const mapTeam = (team: Team, fallback: string) => ({
      id: team.id || null, name: team.name || fallback, formation: team.formation || null,
      lineup: (team.lineup || []).map((p) => ({ id: p.id || null, name: p.name || "Unbekannt", position: p.position || null, shirtNumber: p.shirtNumber || null })),
      bench: (team.bench || []).map((p) => ({ id: p.id || null, name: p.name || "Unbekannt", position: p.position || null, shirtNumber: p.shirtNumber || null })),
    });

    return NextResponse.json({
      ok: true, status: data.status || "UNKNOWN", lastUpdated: data.lastUpdated || null, available,
      teams: [mapTeam(home, "Heimteam"), mapTeam(away, "Auswärtsteam")],
      substitutions: substitutions.map((s) => ({
        minute: s.minute ?? null, injuryTime: s.injuryTime ?? null, team: s.team?.name || null,
        playerIn: s.playerIn?.name || null, playerOut: s.playerOut?.name || null,
      })).filter((s) => s.playerIn || s.playerOut),
      reason: available ? null : "Die Teams haben ihre offiziellen Aufstellungen noch nicht veröffentlicht.",
    }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } });
  } catch {
    return NextResponse.json({ ok: false, reason: "Verbindung zum Aufstellungsanbieter fehlgeschlagen." });
  }
}
