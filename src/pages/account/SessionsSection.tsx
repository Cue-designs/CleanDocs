import { LogOut, Monitor, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Button, Card, Spinner } from "../../components/ui";
import { authClient, authErrorMessage } from "../../lib/auth-client";

interface SessionRow {
  id: string;
  token: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** Turns a user-agent string into "Chrome on Windows". */
function describeAgent(agent: string | null | undefined) {
  if (!agent) return { label: "Unknown device", mobile: false };
  const browser =
    /Edg\//.test(agent) ? "Edge"
    : /OPR\//.test(agent) ? "Opera"
    : /Firefox\//.test(agent) ? "Firefox"
    : /Chrome\//.test(agent) ? "Chrome"
    : /Safari\//.test(agent) ? "Safari"
    : "Browser";
  const os =
    /Windows/.test(agent) ? "Windows"
    : /iPhone|iPad/.test(agent) ? "iOS"
    : /Mac OS X/.test(agent) ? "macOS"
    : /Android/.test(agent) ? "Android"
    : /Linux/.test(agent) ? "Linux"
    : "an unknown OS";
  return { label: `${browser} on ${os}`, mobile: /Mobile|iPhone|Android/.test(agent) };
}

export default function SessionsSection({ currentToken }: { currentToken: string }) {
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    authClient.listSessions().then(({ data }) => {
      if (active) setSessions((data ?? []) as SessionRow[]);
    });
    return () => {
      active = false;
    };
  }, [version]);

  const revoke = async (token: string) => {
    setBusy(token);
    const { error } = await authClient.revokeSession({ token });
    setBusy(null);
    if (error) toast.error(authErrorMessage(error));
    else setVersion((v) => v + 1);
  };

  const revokeOthers = async () => {
    setBusy("others");
    const { error } = await authClient.revokeOtherSessions();
    setBusy(null);
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }
    toast.success("Signed out of all other devices");
    setVersion((v) => v + 1);
  };

  const sorted = [...(sessions ?? [])].sort((a, b) => {
    if (a.token === currentToken) return -1;
    if (b.token === currentToken) return 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">Active sessions</h2>
          <p className="mt-1 text-sm text-zinc-400">Devices that are signed in to your account.</p>
        </div>
        <Button
          variant="secondary"
          icon={LogOut}
          onClick={revokeOthers}
          loading={busy === "others"}
          disabled={(sessions?.length ?? 0) < 2}
          className="!py-1.5 text-xs"
        >
          Sign out everywhere else
        </Button>
      </div>

      {sessions === null ? (
        <div className="flex justify-center py-6 text-zinc-500">
          <Spinner />
        </div>
      ) : (
        <ul className="mt-5 divide-y divide-zinc-900 rounded-lg border border-zinc-800">
          {sorted.map((session) => {
            const device = describeAgent(session.userAgent);
            const Icon = device.mobile ? Smartphone : Monitor;
            const current = session.token === currentToken;
            return (
              <li key={session.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="flex min-w-0 items-center gap-3">
                  <Icon size={18} className="shrink-0 text-zinc-500" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-zinc-200">
                      {device.label}
                      {current && <span className="ml-2 text-xs text-emerald-400">This device</span>}
                    </span>
                    <span className="block text-xs text-zinc-500">
                      {session.ipAddress && !/^[0:.]+$/.test(session.ipAddress) ? `${session.ipAddress} · ` : ""}
                      Last active {new Date(session.updatedAt).toLocaleString()}
                    </span>
                  </span>
                </span>
                {!current && (
                  <Button
                    variant="ghost"
                    onClick={() => revoke(session.token)}
                    loading={busy === session.token}
                    className="!py-1.5 text-xs"
                  >
                    Sign out
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
