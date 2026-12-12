import type { Metadata } from "next";
import { Instrument_Sans, JetBrains_Mono, Source_Serif_4 } from "next/font/google";

import "./globals.css";

import { Toaster } from "sonner";

import { AppSidebar } from "@/components/app-sidebar";
import { AskSmithersPalette } from "@/components/ask-smithers-palette";
import { ThemeProvider } from "@/components/theme-provider";

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  weight: "600",
});

// The sidebar shows live counts from the vault, so nothing here is cached.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Smithers",
  description:
    "Project-centric personal-assistant workbench. Vault + Hive Mind + live data, in one place.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${instrumentSans.variable} ${jetbrainsMono.variable} ${sourceSerif.variable} bg-background font-sans text-foreground antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <div className="flex min-h-screen">
            <AppSidebar />
            <div className="flex min-w-0 flex-1 flex-col">{children}</div>
          </div>
          <AskSmithersPalette />
          <Toaster position="bottom-right" richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
