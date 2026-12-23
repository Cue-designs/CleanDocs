import { TerminalSquare } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import UserMenu from "./UserMenu";

const navClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm transition-colors ${isActive ? "text-emerald-300" : "text-zinc-400 hover:text-emerald-300"}`;

/** Header for the dark app pages (my docs, account, admin). */
export default function AppHeader() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 bg-zinc-900/30 px-5 py-3 md:px-8 md:py-4">
      <Link to="/" className="flex items-center gap-3 transition-opacity hover:opacity-80">
        <span className="rounded-md border border-emerald-500/30 bg-emerald-500/20 p-1.5 text-emerald-400">
          <TerminalSquare size={18} />
        </span>
        <span className="text-xl font-bold tracking-tight text-white">CleanDocs</span>
      </Link>
      <nav className="flex items-center gap-5" aria-label="App navigation">
        <NavLink to="/workspace" className={navClass}>
          Workspace
        </NavLink>
        <NavLink to="/docs" className={navClass}>
          My docs
        </NavLink>
        <NavLink to="/pricing" className={navClass}>
          Pricing
        </NavLink>
        <UserMenu />
      </nav>
    </header>
  );
}
