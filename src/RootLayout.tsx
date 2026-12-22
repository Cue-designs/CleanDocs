import { Toaster } from "react-hot-toast";
import { Outlet, ScrollRestoration } from "react-router-dom";

/** Wraps every page: one toast container and scroll restoration. */
export default function RootLayout() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
      <Toaster
        position="top-center"
        toastOptions={{
          className: "!bg-zinc-900 !text-zinc-100 !border !border-zinc-800 !text-sm",
        }}
      />
    </>
  );
}
