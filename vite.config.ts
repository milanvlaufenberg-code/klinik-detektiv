import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// base "./" → läuft auf GitHub Pages unter beliebigem Unterpfad.
export default defineConfig({
  base: "./",
  plugins: [react()],
  test: { include: ["tests/**/*.test.{ts,tsx}"] },
});
