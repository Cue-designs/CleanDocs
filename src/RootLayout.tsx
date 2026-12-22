import { Analytics } from "@vercel/analytics/react";
import { Toaster } from "react-hot-toast";
import { Outlet, ScrollRestoration } from "react-router-dom";

/** Wraps every page: toasts, scroll restoration and cookieless analytics. */
export default function RootLayout() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
      <Analytics />
      <Toaster
        position="top-center"
        toastOptions={{
          className: "!bg-zinc-900 !text-zinc-100 !border !border-zinc-800 !text-sm",
        }}
      />
    </>
  );
}
