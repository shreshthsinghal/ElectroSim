import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  title: "ElectroSim — Publication-Ready Electrochemistry. Zero Coding Required.",
  description:
    "Open-source electrochemical simulation and analysis platform. Simulate cyclic voltammetry with non-uniform grid solvers, run FOWA self-consistency checks, and benchmark catalysts — all in a light, fast interface.",
  keywords: [
    "ElectroSim",
    "electrochemistry",
    "cyclic voltammetry",
    "CV simulation",
    "FIRM solver",
    "FOWA",
    "Randles-Sevcik",
    "catalyst benchmarking",
    "Tafel slope",
    "kinetic parameters",
    "open source science",
  ],
  authors: [{ name: "ElectroSim" }],
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "ElectroSim — Publication-Ready Electrochemistry",
    description:
      "Simulate cyclic voltammetry with non-uniform grid solvers. FOWA validation, kinetic extraction, and benchmark analytics.",
    siteName: "ElectroSim",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "ElectroSim — Publication-Ready Electrochemistry",
    description:
      "Simulate cyclic voltammetry with non-uniform grid solvers. Zero coding required.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
