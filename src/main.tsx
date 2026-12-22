import { StrictMode, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider, createBrowserRouter, type RouteObject } from "react-router-dom";
import { FullPageSpinner } from "./components/ui";
import "./index.css";
import Home from "./pages/Home.tsx";
import NotFound, { RouteError } from "./pages/NotFound.tsx";
import RootLayout from "./RootLayout.tsx";

/** Code-splits a page: its bundle loads when the route is first visited. */
function lazyPage(path: string, load: () => Promise<{ default: ComponentType }>): RouteObject {
  return { path, lazy: async () => ({ Component: (await load()).default }) };
}

const router = createBrowserRouter([
  {
    Component: RootLayout,
    errorElement: <RouteError />,
    HydrateFallback: FullPageSpinner,
    children: [
      { path: "/", Component: Home },
      lazyPage("/workspace", () => import("./pages/Workspace.tsx")),
      lazyPage("/pricing", () => import("./pages/Pricing.tsx")),
      lazyPage("/signin", () => import("./pages/auth/SignIn.tsx")),
      lazyPage("/signup", () => import("./pages/auth/SignUp.tsx")),
      lazyPage("/check-email", () => import("./pages/auth/CheckEmail.tsx")),
      lazyPage("/forgot-password", () => import("./pages/auth/ForgotPassword.tsx")),
      lazyPage("/reset-password", () => import("./pages/auth/ResetPassword.tsx")),
      lazyPage("/two-factor", () => import("./pages/auth/TwoFactor.tsx")),
      { path: "*", Component: NotFound },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
