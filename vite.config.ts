import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // The API runs separately in development (npm run dev starts both).
      "/api": {
        target: `http://localhost:${process.env.API_PORT ?? 3000}`,
        xfwd: true,
      },
    },
  },
  build: {
    sourcemap: false,
  },
});
