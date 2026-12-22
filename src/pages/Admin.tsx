import { Ban, ChevronLeft, ChevronRight, Search, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import AppHeader from "../components/AppHeader";
import { Button, FullPageSpinner, Spinner } from "../components/ui";
import { api, errorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { useMe } from "../lib/me";
import NotFound from "./NotFound";

interface Stats {
  users: number;
  verifiedUsers: number;
  proSubscribers: number;
  docs: number;
  signupsLast7Days: number;
  bannedUsers: number;
}

interface AdminUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  banned: boolean;
  banReason: string | null;
  createdAt: string;
  plan: "free" | "pro";
  docs: number;
}

interface UserPage {
  users: AdminUser[];
  page: number;
  pageSize: number;
  total: number;
}

function StatCard({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/30 px-4 py-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-white">{value ?? "—"}</p>
    </div>
  );
}

export default function Admin() {
  const { me } = useMe();
  const { data: session } = useSession();
  const [stats, setStats] = useState<Stats | null>(null);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<UserPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Admin · CleanDocs";
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(query.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!me?.isAdmin) return;
    const controller = new AbortController();
    api<Stats>("/admin/stats", { signal: controller.signal })
      .then(setStats)
      .catch(() => {});
    return () => controller.abort();
  }, [me?.isAdmin, version]);

  useEffect(() => {
    if (!me?.isAdmin) return;
    const controller = new AbortController();
    const search = new URLSearchParams({ page: String(page) });
    if (debounced) search.set("q", debounced);
    api<UserPage>(`/admin/users?${search}`, { signal: controller.signal })
      .then((result) => {
        setData(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [me?.isAdmin, debounced, page, version]);

  if (!me) return <FullPageSpinner />;
  if (!me.isAdmin) return <NotFound />;

  const ban = async (user: AdminUser) => {
    const reason = window.prompt(`Ban ${user.email}? Optional reason (kept for your records):`, "");
    if (reason === null) return;
    setBusy(user.id);
    try {
      await api(`/admin/users/${user.id}/ban`, { method: "POST", json: { reason } });
      toast.success(`${user.email} banned and signed out`);
      setVersion((v) => v + 1);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const unban = async (user: AdminUser) => {
    setBusy(user.id);
    try {
      await api(`/admin/users/${user.id}/unban`, { method: "POST", json: {} });
      toast.success(`${user.email} unbanned`);
      setVersion((v) => v + 1);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="min-h-screen bg-zinc-950 font-sans text-zinc-100">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-5 py-10 md:px-8">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
          <ShieldCheck size={22} className="text-emerald-400" /> Admin
        </h1>

        <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6" aria-label="Stats">
          <StatCard label="Users" value={stats?.users} />
          <StatCard label="Verified" value={stats?.verifiedUsers} />
          <StatCard label="Pro subscribers" value={stats?.proSubscribers} />
          <StatCard label="Saved docs" value={stats?.docs} />
          <StatCard label="Sign-ups (7 days)" value={stats?.signupsLast7Days} />
          <StatCard label="Banned" value={stats?.bannedUsers} />
        </section>

        <section className="mt-10">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-white">Users</h2>
            <div className="flex w-full max-w-sm items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-zinc-500 focus-within:border-emerald-500/50">
              <Search size={15} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name or email"
                aria-label="Search users"
                className="w-full bg-transparent text-sm text-zinc-200 placeholder-zinc-600 outline-none"
              />
            </div>
          </div>

          {error ? (
            <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
          ) : !data ? (
            <div className="flex justify-center py-12 text-zinc-500">
              <Spinner size={20} />
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-zinc-800">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-zinc-800 bg-zinc-900/50 text-xs uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">User</th>
                    <th className="px-4 py-3 font-semibold">Plan</th>
                    <th className="px-4 py-3 font-semibold">Docs</th>
                    <th className="px-4 py-3 font-semibold">Joined</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-900">
                  {data.users.map((user) => (
                    <tr key={user.id} className="hover:bg-zinc-900/30">
                      <td className="px-4 py-3">
                        <p className="font-medium text-zinc-100">{user.name || "—"}</p>
                        <p className="text-xs text-zinc-500">
                          {user.email}
                          {!user.emailVerified && <span className="ml-1.5 text-amber-400">unverified</span>}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={user.plan === "pro" ? "text-emerald-300" : "text-zinc-400"}>
                          {user.plan === "pro" ? "Pro" : "Free"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-zinc-300">{user.docs}</td>
                      <td className="px-4 py-3 text-zinc-400">{new Date(user.createdAt).toLocaleDateString()}</td>
                      <td className="px-4 py-3">
                        {user.id === session?.user.id ? (
                          <span className="text-xs text-zinc-600">You</span>
                        ) : user.banned ? (
                          <span className="text-red-300" title={user.banReason ?? undefined}>
                            Banned{user.banReason ? ` · ${user.banReason}` : ""}
                          </span>
                        ) : (
                          <span className="text-zinc-400">Active</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {user.banned ? (
                          <Button variant="secondary" onClick={() => unban(user)} loading={busy === user.id} className="!py-1.5 text-xs">
                            Unban
                          </Button>
                        ) : (
                          <Button variant="danger" icon={Ban} onClick={() => ban(user)} loading={busy === user.id} className="!py-1.5 text-xs">
                            Ban
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {data.users.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-zinc-500">
                        No users found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {data && pages > 1 && (
            <div className="mt-4 flex items-center justify-end gap-3 text-sm text-zinc-400">
              <span>
                Page {data.page} of {pages} · {data.total} users
              </span>
              <Button variant="secondary" icon={ChevronLeft} disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="!px-2.5 !py-1.5">
                <span className="sr-only">Previous page</span>
              </Button>
              <Button variant="secondary" icon={ChevronRight} disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="!px-2.5 !py-1.5">
                <span className="sr-only">Next page</span>
              </Button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
