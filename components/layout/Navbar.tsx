import Link from "next/link";

const links = [
  { href: "/daily-picks", label: "Daily Picks" },
  { href: "/public-track-record", label: "Performance" },
  { href: "/methodology", label: "Methodik" },
];

export default function Navbar() {
  return (
    <header className="floating-nav sticky top-0 z-50">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 md:px-8">
        <Link href="/" className="group flex shrink-0 items-center gap-3" aria-label="Football IQ Startseite">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#a3f36b] text-sm font-black text-[#081008] shadow-[0_0_30px_rgba(163,243,107,.2)] transition group-hover:rotate-[-5deg]">FIQ</div>
          <div><p className="text-sm font-black tracking-tight text-white">FOOTBALL IQ</p><p className="text-[9px] font-bold uppercase tracking-[.22em] text-[#829187]">Match intelligence</p></div>
        </Link>
        <nav aria-label="Hauptnavigation" className="flex items-center gap-1 overflow-x-auto">
          <Link href="/" className="hidden rounded-lg px-3 py-2 text-xs font-bold text-[#aebbb2] transition hover:bg-white/[.06] hover:text-white sm:inline-flex">Start</Link>
          {links.map((link) => <Link key={link.href} href={link.href} className="whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold text-[#aebbb2] transition hover:bg-white/[.06] hover:text-[#a3f36b] md:px-4 md:text-sm">{link.label}</Link>)}
          <Link href="/daily-picks" className="ml-1 hidden rounded-xl bg-[#a3f36b] px-4 py-2.5 text-xs font-black text-[#091008] transition hover:-translate-y-0.5 hover:bg-[#b6ff82] sm:inline-flex">Picks ansehen</Link>
        </nav>
      </div>
    </header>
  );
}