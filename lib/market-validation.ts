export type OddsOutcomeRow = { bookmaker: string; outcome: string; price: number };

function canonical(value: string) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\\u0300-\\u036f]/g, "")
    .replace(/\\b(fc|cf|afc|sc|sv|club|football|the|de|la|rc)\\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\\s+/g, " ");
}

export function calculate1x2Consensus(
  rows: OddsOutcomeRow[],
  homeTeam: string,
  awayTeam: string,
) {
  const homeKey = canonical(homeTeam);
  const awayKey = canonical(awayTeam);
  if (!homeKey || !awayKey) return null;

  const byBookmaker = new Map<string, { home?: number; draw?: number; away?: number }>();
  for (const row of rows) {
    if (!Number.isFinite(row.price) || row.price <= 1) continue;
    const outcomeKey = canonical(row.outcome);
    const entry = byBookmaker.get(row.bookmaker) || {};
    if (outcomeKey === homeKey) entry.home = 1 / row.price;
    else if (outcomeKey === awayKey) entry.away = 1 / row.price;
    else if (["draw", "tie", "x"].includes(outcomeKey)) entry.draw = 1 / row.price;
    byBookmaker.set(row.bookmaker, entry);
  }

  const complete = [...byBookmaker.values()].filter(
    (entry): entry is { home: number; draw: number; away: number } =>
      entry.home != null && entry.draw != null && entry.away != null,
  );
  if (complete.length < 3) return null;

  const totals = complete.map((entry) => entry.home + entry.draw + entry.away);
  const probabilities = complete.map((entry) => ({
    home: entry.home / (entry.home + entry.draw + entry.away) * 100,
    draw: entry.draw / (entry.home + entry.draw + entry.away) * 100,
    away: entry.away / (entry.home + entry.draw + entry.away) * 100,
  }));
  return {
    home: probabilities.reduce((sum, item) => sum + item.home, 0) / probabilities.length,
    draw: probabilities.reduce((sum, item) => sum + item.draw, 0) / probabilities.length,
    away: probabilities.reduce((sum, item) => sum + item.away, 0) / probabilities.length,
    bookmakers: complete.length,
    averageOverround: (totals.reduce((sum, value) => sum + value, 0) / totals.length - 1) * 100,
  };
}

export function is1x2Market(market: string) {
  return ["Heimsieg", "Unentschieden", "Auswärtssieg"].includes(market);
}
