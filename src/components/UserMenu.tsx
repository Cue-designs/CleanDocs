import { FileText, LogOut, Settings, Shield } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import { signOut, useSession } from "../lib/auth-client";
import { useMe } from "../lib/me";

function Avatar({ name, image }: { name: string; image?: string | null }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  if (image) {
    return (
      <img
        src={image}
        alt=""
        referrerPolicy="no-referrer"
        className="h-8 w-8 rounded-full border border-zinc-700 object-cover"
      />
    );
  }
  return (
    <span className="grid h-8 w-8 place-items-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-xs font-bold text-emerald-300">
      {initials || "?"}
    </span>
  );
}

/** Sign in / sign up links, or the signed-in user's menu. */
export default function UserMenu({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const { data: session, isPending } = useSession();
  const { me } = useMe();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") setOpen(false);
        return;
      }
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (isPending) return <span className="h-8 w-8" aria-hidden="true" />;

  if (!session) {
    const linkClass =
      tone === "light"
        ? "text-sm font-semibold text-[#425d57] transition-colors hover:text-[#11745d]"
        : "text-sm text-zinc-400 transition-colors hover:text-emerald-300";
    return (
      <div className="flex items-center gap-3">
        <Link to="/signin" className={linkClass}>
          Sign in
        </Link>
        {tone === "dark" && (
          <Link
            to="/signup"
            className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-300 transition-all hover:border-emerald-500 hover:bg-zinc-700"
          >
            Sign up
          </Link>
        )}
      </div>
    );
  }

  const handleSignOut = async () => {
    setOpen(false);
    // Leave private pages first so their guard doesn't bounce to sign-in.
    navigate("/");
    await signOut();
    toast.success("Signed out");
  };

  const item =
    "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white";

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full transition-opacity hover:opacity-90"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
      >
        <Avatar name={session.user.name} image={session.user.image} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-60 rounded-xl border border-zinc-800 bg-zinc-950 p-1.5 shadow-2xl shadow-black/50"
        >
          <div className="border-b border-zinc-800 px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-white">{session.user.name}</p>
            <p className="truncate text-xs text-zinc-500">{session.user.email}</p>
            {me && (
              <span className="mt-2 inline-block rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                {me.plan === "pro" ? "Pro" : "Free"}
              </span>
            )}
          </div>
          <div className="py-1">
            <Link role="menuitem" to="/docs" className={item} onClick={() => setOpen(false)}>
              <FileText size={15} /> My docs
            </Link>
            <Link role="menuitem" to="/account" className={item} onClick={() => setOpen(false)}>
              <Settings size={15} /> Account settings
            </Link>
            {me?.isAdmin && (
              <Link role="menuitem" to="/admin" className={item} onClick={() => setOpen(false)}>
                <Shield size={15} /> Admin
              </Link>
            )}
          </div>
          <div className="border-t border-zinc-800 pt-1">
            <button role="menuitem" type="button" className={item} onClick={handleSignOut}>
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
