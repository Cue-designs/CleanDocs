import { ArrowLeft, TerminalSquare } from "lucide-react";
import { Link, isRouteErrorResponse, useRouteError } from "react-router-dom";

function Shell({ code, title, body }: { code: string; title: string; body: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-6 text-center font-sans text-zinc-100">
      <span className="mb-6 rounded-md border border-emerald-500/30 bg-emerald-500/20 p-2 text-emerald-400">
        <TerminalSquare size={22} />
      </span>
      <p className="font-mono text-sm text-emerald-400">{code}</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">{title}</h1>
      <p className="mt-3 max-w-md text-sm text-zinc-400">{body}</p>
      <Link
        to="/"
        className="mt-8 inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:border-zinc-700"
      >
        <ArrowLeft size={15} /> Back to home
      </Link>
    </div>
  );
}

export default function NotFound() {
  return (
    <Shell
      code="404"
      title="Page not found"
      body="The page you're looking for doesn't exist or has moved."
    />
  );
}

/** Router error boundary: failed lazy loads and unexpected render errors. */
export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  const chunkFailed =
    error instanceof Error && /dynamically imported module|Loading chunk/i.test(error.message);
  return (
    <Shell
      code={chunkFailed ? "UPDATE" : "ERROR"}
      title={chunkFailed ? "A new version is available" : "Something went wrong"}
      body={
        chunkFailed
          ? "CleanDocs was updated while this tab was open. Reload the page to continue."
          : "An unexpected error occurred. Reload the page, and if it keeps happening, contact support."
      }
    />
  );
}
