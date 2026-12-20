# Football Analytics SaaS – Football-Data Import Edition

Professionelle Next.js/Prisma/PostgreSQL App für Fußball-Datenanalyse mit CSV-Import.

## Neu in dieser Version

- Football-Data.co.uk-kompatibler Import
- automatische Erstellung von Ligen, Teams und Matches
- Speicherung von Match-Stats und Quoten
- Elo-Neuberechnung aus echten Resultaten
- Attack/Defense-Ratings aus historischen Spielen
- Formwert aus den letzten fünf Spielen
- deterministischer xG-Proxy aus Schüssen, Schüssen aufs Tor und Ecken
- API/Importer unter `/admin/import`

## Start

```bash
npm install
npx prisma db push
npx prisma generate
npm run dev
```

Importer öffnen:

```text
http://localhost:3000/admin/import
```

Mehr Details findest du in `FOOTBALL_DATA_IMPORT.md`.


## Prognosemodell: historische Daten statt Zufallswerte

Die tägliche Prognosepipeline verwendet `historical-form-poisson-v1`:
- Erwartete Tore werden aus gegnerbereinigten Heim-/Auswärts-Tor- und Gegentorwerten abgeleitet.
- Kleine Stichproben werden zur Ligabasisrate geschrumpft.
- Es fließen ausschließlich abgeschlossene Spiele ein, deren Anstoß vor dem prognostizierten Spiel liegt.
- Die Poisson-Scorematrix wird normalisiert, bevor 1X2- und Tor-Märkte aggregiert werden.
- Für Teams mit weniger als fünf vorherigen Spielen oder weniger als 20 Ligaspielen wird keine Prognose erzeugt.

**Wichtige Einschränkung:** Das Modell liefert nachvollziehbare statistische Schätzungen, aber noch keine nachgewiesen kalibrierten Wahrscheinlichkeiten. A/B/C beschreibt in dieser Pipeline die historische Stichprobentiefe, nicht die Prognosegüte. Eine unabhängige zeitlich getrennte Validierung und Kalibrierung ist vor einer Genauigkeitsbehauptung erforderlich.

### Modelltest

```bash
npm run test:model
```


## Deployment-Konfiguration (Vercel)

Für den produktiven Betrieb müssen im Vercel-Projekt folgende Environment Variables gesetzt sein:

- `DATABASE_URL`: PostgreSQL-Verbindungszeichenfolge
- `ODDS_API_KEY`: Zugriff auf Fixtures, Ergebnisse und Quoten der The Odds API
- `CRON_SECRET`: langer zufälliger geheimer Wert für geschützte Cron-Endpunkte
- `FOOTBALL_DATA_API_KEY`: optionaler zusätzlicher Fixture-Provider für den Football-Data-Sync

Vercel muss denselben `CRON_SECRET` als Projekt-Environment-Variable verwenden, damit Cron-Aufrufe den Header `Authorization: Bearer <CRON_SECRET>` senden können. Ohne diesen Wert antworten geschützte Cron-Endpunkte in Production mit HTTP 503.

## Historische Daten vor dem ersten Prognoselauf

Die tägliche Ergebnis-Synchronisation allein liefert keine vollständige Saisonhistorie. Vor dem ersten belastbaren Prognoselauf sollten historische CSV-Spiele über `/admin/import` importiert werden. Die neue Pipeline benötigt mindestens fünf frühere Spiele pro beteiligtem Team und mindestens 20 frühere Ligaspiele als Basisrate. Andernfalls wird das Spiel bewusst übersprungen.

Die Wahrscheinlichkeiten bleiben bis zu einem zeitlich getrennten Backtest und einer Kalibrierung ausdrücklich unkalibrierte Modellschätzungen.


## Rolling Backtest (neues Modell)

Nach dem Import ausreichender Historie kann ein diagnostischer Backtest mit dem konfigurierten `CRON_SECRET` aufgerufen werden:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  "https://DEINE-DOMAIN/api/cron/backtest-historical-v2?limit=250"
```

Der Report enthält Multiclass-Brier-Score, Log Loss und Top-Outcome-Trefferquote, insgesamt und je Liga. Für jedes Testspiel werden ausschließlich frühere Ergebnisse verwendet. Das ist ein rollierender Diagnose-Backtest, noch kein unabhängiger, eingefrorener Holdout-Test.
