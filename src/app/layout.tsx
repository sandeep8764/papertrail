import type { Metadata } from "next";
import Link from "next/link";
import { Calendar, FileText } from "lucide-react";
import { getToday } from "@/lib/config";
import { formatLongDate } from "@/lib/dates";
import "./globals.css";

export const metadata: Metadata = {
  title: "PaperTrail — Order Tracking",
  description:
    "Operations dashboard and customer status tracker for PaperTrail official document orders.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const today = getToday();

  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-6">
              <Link
                href="/"
                className="flex items-center gap-2.5 text-[var(--ink)] hover:opacity-90"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white shadow-sm">
                  <FileText className="h-4 w-4" />
                </span>
                <span className="text-base font-semibold tracking-tight">
                  PaperTrail
                </span>
              </Link>

              <nav className="flex items-center gap-1 text-sm font-medium">
                <Link
                  href="/"
                  className="rounded-md px-3 py-1.5 text-[var(--ink-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                >
                  Operations
                </Link>
                <Link
                  href="/status"
                  className="rounded-md px-3 py-1.5 text-[var(--ink-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                >
                  Customer status
                </Link>
              </nav>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1 text-xs font-medium text-[var(--ink-muted)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Today: {formatLongDate(today)}</span>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
