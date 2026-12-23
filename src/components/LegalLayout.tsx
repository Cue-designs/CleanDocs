import { ArrowLeft, TerminalSquare } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";

interface LegalLayoutProps {
  title: string;
  updated: string;
  children: ReactNode;
}

/** Readable long-form layout for the privacy policy and terms. */
export default function LegalLayout({ title, updated, children }: LegalLayoutProps) {
  useEffect(() => {
    document.title = `${title} · CleanDocs`;
  }, [title]);

  return (
    <div className="min-h-screen bg-zinc-950 font-sans text-zinc-300">
      <header className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/30 px-5 py-4 md:px-8">
        <Link to="/" className="flex items-center gap-3 text-white transition-opacity hover:opacity-80">
          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/20 p-1.5 text-emerald-400">
            <TerminalSquare size={18} />
          </span>
          <span className="text-xl font-bold tracking-tight">CleanDocs</span>
        </Link>
        <Link to="/" className="flex items-center gap-1.5 text-sm text-zinc-400 hover:text-emerald-300">
          <ArrowLeft size={14} /> Home
        </Link>
      </header>
      <main className="legal mx-auto max-w-3xl px-5 py-12 md:px-8">
        <h1 className="text-3xl font-bold tracking-tight text-white">{title}</h1>
        <p className="mt-2 text-sm text-zinc-500">Last updated {updated}</p>
        <div className="mt-10 space-y-8 text-[15px] leading-relaxed">{children}</div>
        <nav className="mt-16 flex gap-6 border-t border-zinc-800 pt-6 text-sm text-zinc-500" aria-label="Legal">
          <Link to="/privacy" className="hover:text-emerald-300">
            Privacy Policy
          </Link>
          <Link to="/terms" className="hover:text-emerald-300">
            Terms of Service
          </Link>
        </nav>
      </main>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-white">{title}</h2>
      <div className="space-y-3 [&_a]:text-emerald-400 [&_a]:underline [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-zinc-100">
        {children}
      </div>
    </section>
  );
}
