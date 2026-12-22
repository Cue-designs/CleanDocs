import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import Workspace from "./pages/Workspace.tsx";
import Home from "./pages/Home.tsx";
import Pricing from "./pages/Pricing.tsx";
import SignUp from "./pages/SignUp.tsx";
import { createBrowserRouter, RouterProvider } from "react-router-dom";

const router = createBrowserRouter([
  {
    path: "/",
    element: <Home />,
  },
  {
    path: "/workspace",
    element: <Workspace />,
  },
  {
    path: "/pricing",
    element: <Pricing />,
  },
  {
    path: "/signup",
    element: <SignUp />,
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
