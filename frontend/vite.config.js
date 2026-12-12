import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// /api va al backend (docker compose up), así no hace falta configurar CORS en desarrollo.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": process.env.API_URL ?? "http://localhost:3000" } },
});
