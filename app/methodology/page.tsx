import Link from "next/link";

const items = [
  {
    title: "1. Daten",
    text: "Wir nutzen kommende Spiele, historische Ergebnisse, gespeicherte Quoten und frühere Prognosen.",
  },
  {
    title: "2. Modell",
    text: "Die aktuelle Prognosepipeline nutzt historische Heim- und Auswärts-Tor- sowie Gegentorwerte, eine gegnerbereinigte Ligabasis und eine normalisierte Poisson-Scorematrix. Quoten werden separat als Marktvergleich geführt.",
  },
  {
    title: "3. Auswahl",
    text: "Es werden nur Spiele mit mindestens fünf vorherigen Partien je Team und ausreichender Ligahistorie prognostiziert. Bei dünner Datenlage wird bewusst kein Pick erzeugt.",
  },
  {
    title: "4. Kontrolle",
    text: "Jede gespeicherte Prognose wird nach dem Spiel ausgewertet. Die Wahrscheinlichkeiten sind bis zur unabhängigen zeitlichen Validierung und Kalibrierung als unkalibrierte Modellschätzungen zu verstehen.",
  },
];

export default function MethodologyPage() {
  return (
    <main className="min-h-screen bg-[#050707] px-4 py-10 text-white md:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <section className="rounded-[2.5rem] border border-white/10 bg-white/[0.04] p-8">
          <p className="text-xs font-black uppercase tracking-[0.25em] text-emerald-400">
            Methodik
          </p>

          <h1 className="mt-4 text-5xl font-black">
            Wie entstehen die Daily Picks?
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-8 text-neutral-400">
            Football IQ kombiniert Daten, Quoten und Modellbewertung. Ziel sind wenige,
            verständliche und überprüfbare Prognosen.
          </p>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <div key={item.title} className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-6">
              <h2 className="text-2xl font-black">{item.title}</h2>
              <p className="mt-4 text-sm leading-7 text-neutral-400">{item.text}</p>
            </div>
          ))}
        </section>

        <Link href="/daily-picks" className="inline-flex rounded-2xl bg-emerald-400 px-5 py-3 text-sm font-black text-black">
          Daily Picks ansehen
        </Link>
      </div>
    </main>
  );
}
