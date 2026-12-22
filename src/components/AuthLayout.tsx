import { TerminalSquare } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface AuthLayoutProps {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/** Centered card used by sign-in, sign-up and the other account flows. */
export default function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-10 font-sans text-zinc-100">
      <Link
        to="/"
        className="mb-8 flex items-center gap-2.5 text-white transition-opacity hover:opacity-80"
        aria-label="CleanDocs home"
      >
        <span className="rounded-md border border-emerald-500/30 bg-emerald-500/20 p-1.5 text-emerald-400">
          <TerminalSquare size={18} />
        </span>
        <span className="text-xl font-bold tracking-tight">CleanDocs</span>
      </Link>
      <main className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/30 p-8 backdrop-blur-sm">
        <div className="mb-7">
          <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>}
        </div>
        {children}
      </main>
      {footer && <div className="mt-6 text-center text-sm text-zinc-500">{footer}</div>}
    </div>
  );
}
