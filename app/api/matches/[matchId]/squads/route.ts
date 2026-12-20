import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type ProviderTeam = {
  id: number;
  name: string;
  squad?: Array<{
    id: number;
    name: string;
    position?: string | null;
    nationality?: string | null;
    shirtNumber?: number | null;
  }>;
};

type SportsDbTeam = {
  idTeam: string;
  strTeam: string;
  strTeamAlternate?: string | null;
};

type SportsDbPlayer = {
  strPlayer: string;
  strThumb?: string | null;
  strCutout?: string | null;
  strStatus?: string | null;
  strCreativeCommons?: string | null;
  strCreativeCommonsAttribution?: string | null;
};

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(fc|cf|afc|sc|sv|club|football|the)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

async function getJson<T>(url: string, headers?: HeadersInit): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers,
      next: { revalidate: 21600 },
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function getSportsDbTeams(league: string) {
  const url = new URL("https://www.thesportsdb.com/api/v1/json/123/search_all_teams.php");
  url.searchParams.set("l", league);
  const data = await getJson<{ teams?: SportsDbTeam[] }>(url.toString());
  return data?.teams || [];
}

function findSportsDbTeam(teams: SportsDbTeam[], providerName: string) {
  const target = normalize(providerName);
  return teams.find((team) => {
    const names = [team.strTeam, ...(team.strTeamAlternate || "").split(",")];
    return names.some((name) => normalize(name.trim()) === target);
  });
}

async function searchSportsDbTeam(providerName: string) {
  const url = new URL("https://www.thesportsdb.com/api/v1/json/123/searchteams.php");
  url.searchParams.set("t", providerName);
  const data = await getJson<{ teams?: SportsDbTeam[] }>(url.toString());
  return findSportsDbTeam(data?.teams || [], providerName);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ matchId: string }> }
) {
  const { matchId } = await params;
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ ok: false, players: [], reason: "Squad-Daten sind aktuell nicht verfügbar." });
  }

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { source: true, sourceId: true, league: { select: { code: true } } },
  });

  if (!match?.sourceId || match.source !== "football-data-api") {
    return NextResponse.json({ ok: true, players: [], reason: "Für dieses Spiel liegen keine Kaderdaten vor." });
  }

  const headers = { "X-Auth-Token": apiKey };
  const providerMatch = await getJson<{
    homeTeam?: { id?: number; name?: string };
    awayTeam?: { id?: number; name?: string };
  }>(`https://api.football-data.org/v4/matches/${encodeURIComponent(match.sourceId)}`, headers);

  const homeId = providerMatch?.homeTeam?.id;
  const awayId = providerMatch?.awayTeam?.id;
  if (!homeId || !awayId) {
    return NextResponse.json({ ok: true, players: [], reason: "Die Aufstellungen sind beim Datenanbieter noch nicht verfügbar." });
  }

  const [home, away] = await Promise.all([
    getJson<ProviderTeam>(`https://api.football-data.org/v4/teams/${homeId}`, headers),
    getJson<ProviderTeam>(`https://api.football-data.org/v4/teams/${awayId}`, headers),
  ]);

  const leagueLists: Record<string, string[]> = {
    PL: ["English_Premier_League"],
    PD: ["Spanish_La_Liga"],
    SA: ["Italian_Serie_A"],
    BL1: ["German_Bundesliga"],
    CL: ["English_Premier_League", "Spanish_La_Liga", "Italian_Serie_A", "German_Bundesliga"],
  };
  const leagueCodes = leagueLists[match.league?.code || ""] || [];
  const teamLists = await Promise.all(leagueCodes.map(getSportsDbTeams));
  const sportsDbTeams = teamLists.flat();

  const resolvePlayers = async (team?: ProviderTeam | null) => {
    if (!team?.name || !team.squad?.length) return [];
    const sportsDbTeam =
      findSportsDbTeam(sportsDbTeams, team.name) ||
      await searchSportsDbTeam(team.name);
    if (!sportsDbTeam) return [];

    const roster = await getJson<{ player?: SportsDbPlayer[] }>(
      `https://www.thesportsdb.com/api/v1/json/123/lookup_all_players.php?id=${encodeURIComponent(sportsDbTeam.idTeam)}`
    );
    const photos = new Map<string, { image: string; attribution: string }>(
      (roster?.player || [])
        .filter((player) => player.strPlayer && (player.strCutout || player.strThumb) && player.strCreativeCommons === "Yes")
        .map((player) => [
          normalize(player.strPlayer),
          {
            image: player.strCutout || player.strThumb || "",
            attribution: player.strCreativeCommonsAttribution || "Creative Commons",
          },
        ] as const)
    );

    return team.squad
      .map((player) => ({
        id: player.id,
        name: player.name,
        position: player.position || "Spieler",
        nationality: player.nationality || "",
        shirtNumber: player.shirtNumber,
        image: photos.get(normalize(player.name))?.image || "",
        attribution: photos.get(normalize(player.name))?.attribution || "",
      }))
      .filter((player) => player.image)
      .slice(0, 18);
  };

  const [homePlayers, awayPlayers] = await Promise.all([
    resolvePlayers(home),
    resolvePlayers(away),
  ]);

  return NextResponse.json({
    ok: true,
    source: "football-data.org + TheSportsDB",
    players: [
      ...homePlayers.map((player) => ({ ...player, team: home?.name || "Heim" })),
      ...awayPlayers.map((player) => ({ ...player, team: away?.name || "Auswärts" })),
    ],
    teams: { home: home?.name || "", away: away?.name || "" },
    reason: homePlayers.length + awayPlayers.length
      ? null
      : "Für die aktuellen Kader konnten noch keine eindeutig zugeordneten Spielerporträts gefunden werden.",
  });
}
