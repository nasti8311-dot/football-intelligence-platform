export type HistoricalMatch = {
  homeTeamId: string;
  awayTeamId: string;
  homeGoals: number | null;
  awayGoals: number | null;
  kickoff: Date | string | null;
  leagueId: string | null;
};

export type HistoricalXgEstimate = {
  homeXg: number;
  awayXg: number;
  homeSample: number;
  awaySample: number;
  leagueSample: number;
};

function mean(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function smoothedMean(values: number[], baseline: number, priorWeight = 5) {
  return (values.reduce((sum, value) => sum + value, 0) + baseline * priorWeight) /
    (values.length + priorWeight);
}

function kickoffTime(match: HistoricalMatch) {
  return match.kickoff ? new Date(match.kickoff).getTime() : 0;
}

/**
 * Estimates expected goals only from completed matches before the fixture kickoff.
 * Sparse team/league samples are shrunk toward the competition scoring baseline.
 */
export function estimateHistoricalXg(
  history: HistoricalMatch[],
  fixture: { homeTeamId: string; awayTeamId: string; leagueId: string | null; kickoff: Date | string },
  minimumTeamMatches = 5,
): HistoricalXgEstimate | null {
  const cutoff = new Date(fixture.kickoff).getTime();
  const prior = history.filter((match) =>
    match.homeGoals !== null &&
    match.awayGoals !== null &&
    kickoffTime(match) < cutoff &&
    match.homeTeamId !== match.awayTeamId
  );

  const leagueMatches = fixture.leagueId
    ? prior.filter((match) => match.leagueId === fixture.leagueId)
    : [];
  const baselineMatches = leagueMatches.length >= 20 ? leagueMatches : prior;
  if (baselineMatches.length < 20) return null;

  const leagueHomeGoals = mean(baselineMatches.map((match) => Number(match.homeGoals)));
  const leagueAwayGoals = mean(baselineMatches.map((match) => Number(match.awayGoals)));
  if (leagueHomeGoals <= 0 || leagueAwayGoals <= 0) return null;

  const teamMatches = (teamId: string) => prior
    .filter((match) => match.homeTeamId === teamId || match.awayTeamId === teamId)
    .sort((a, b) => kickoffTime(b) - kickoffTime(a))
    .slice(0, 15);

  const homeHistory = teamMatches(fixture.homeTeamId);
  const awayHistory = teamMatches(fixture.awayTeamId);
  if (homeHistory.length < minimumTeamMatches || awayHistory.length < minimumTeamMatches) return null;

  const homeVenue = homeHistory.filter((match) => match.homeTeamId === fixture.homeTeamId);
  const awayVenue = awayHistory.filter((match) => match.awayTeamId === fixture.awayTeamId);

  const homeAttackMatches = homeVenue.length >= 3 ? homeVenue : homeHistory;
  const awayDefenseMatches = awayVenue.length >= 3 ? awayVenue : awayHistory;
  const awayAttackMatches = awayVenue.length >= 3 ? awayVenue : awayHistory;
  const homeDefenseMatches = homeVenue.length >= 3 ? homeVenue : homeHistory;

  const homeGoalsFor = (match: HistoricalMatch) =>
    Number(match.homeTeamId === fixture.homeTeamId ? match.homeGoals : match.awayGoals);
  const awayGoalsAgainst = (match: HistoricalMatch) =>
    Number(match.awayTeamId === fixture.awayTeamId ? match.homeGoals : match.awayGoals);
  const awayGoalsFor = (match: HistoricalMatch) =>
    Number(match.awayTeamId === fixture.awayTeamId ? match.awayGoals : match.homeGoals);
  const homeGoalsAgainst = (match: HistoricalMatch) =>
    Number(match.homeTeamId === fixture.homeTeamId ? match.awayGoals : match.homeGoals);

  const homeAttack = smoothedMean(homeAttackMatches.map(homeGoalsFor), leagueHomeGoals) / leagueHomeGoals;
  const awayDefense = smoothedMean(awayDefenseMatches.map(awayGoalsAgainst), leagueHomeGoals) / leagueHomeGoals;
  const awayAttack = smoothedMean(awayAttackMatches.map(awayGoalsFor), leagueAwayGoals) / leagueAwayGoals;
  const homeDefense = smoothedMean(homeDefenseMatches.map(homeGoalsAgainst), leagueAwayGoals) / leagueAwayGoals;

  const homeXg = Math.max(0.2, Math.min(4.5, leagueHomeGoals * homeAttack * awayDefense));
  const awayXg = Math.max(0.2, Math.min(4.5, leagueAwayGoals * awayAttack * homeDefense));

  return {
    homeXg: Number(homeXg.toFixed(3)),
    awayXg: Number(awayXg.toFixed(3)),
    homeSample: homeHistory.length,
    awaySample: awayHistory.length,
    leagueSample: baselineMatches.length,
  };
}
