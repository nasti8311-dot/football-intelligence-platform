import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";
import PremiumFooter from "@/components/layout/PremiumFooter";

export const metadata: Metadata = {
  title: { default: "Football IQ | Smarter Football Insights", template: "%s | Football IQ" },
  description: "Datenbasierte Fußballprognosen, Quotenvergleich und transparente Performance-Analysen.",
  applicationName: "Football IQ",
  themeColor: "#070b0a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body className="bg-neutral-950 text-white antialiased">
        <Navbar />
        {children}
        <PremiumFooter />
      </body>
    </html>
  );
}