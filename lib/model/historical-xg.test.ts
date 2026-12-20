import test from "node:test";
import assert from "node:assert/strict";
import { estimateHistoricalXg, type HistoricalMatch } from "./historical-xg";

function match(
  homeTeamId: string,
  awayTeamId: string,
  homeGoals: number,
  awayGoals: number,
  day: number,
): HistoricalMatch {
  return {
    homeTeamId,
    awayTeamId,
    homeGoals,
    awayGoals,
    kickoff: new Date(Date.UTC(2026, 10, day)),
    leagueId: "league-a",
  };
}

test("uses only completed matches before kickoff", () => {
  const history: HistoricalMatch[] = [];
  for (let i = 1; i <= 5; i += 1) {
    history.push(match("home", "opponent-home-" + i, 2, 1, i));
    history.push(match("opponent-away-" + i, "away", 1, 2, i + 5));
  }
  for (let i = 11; i <= 20; i += 1) {
    history.push(match("other-home-" + i, "other-away-" + i, 1, 1, i));
  }
  // These extreme results occur after the fixture and must not affect its estimate.
  history.push(match("home", "future-opponent", 9, 0, 29));
  history.push(match("future-opponent-2", "away", 0, 9, 29));

  const estimate = estimateHistoricalXg(history, {
    homeTeamId: "home",
    awayTeamId: "away",
    leagueId: "league-a",
    kickoff: new Date(Date.UTC(2026, 11, 20)),
  });

  assert.ok(estimate);
  assert.equal(estimate.homeSample, 5);
  assert.equal(estimate.awaySample, 5);
  assert.ok(estimate.homeXg > 0);
  assert.ok(estimate.awayXg > 0);
  assert.ok(estimate.homeXg < 4.5);
  assert.ok(estimate.awayXg < 4.5);
});

test("refuses to estimate when league history is too small", () => {
  const history = [
    match("home", "opponent-1", 2, 1, 1),
    match("opponent-2", "away", 1, 2, 2),
  ];

  const estimate = estimateHistoricalXg(history, {
    homeTeamId: "home",
    awayTeamId: "away",
    leagueId: "league-a",
    kickoff: new Date(Date.UTC(2026, 11, 20)),
  });

  assert.equal(estimate, null);
});
