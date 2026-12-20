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
