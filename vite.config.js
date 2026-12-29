import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  root: "apps/web",
  plugins: [tailwindcss()],
  build: {
    rollupOptions: {
      onwarn(w, emit) {
        if (w.code !== "MODULE_LEVEL_DIRECTIVE") emit(w);
      },
    },
    outDir: "../../dist",
    emptyOutDir: true,
  },
  server: { fs: { allow: [process.cwd()] } },
});
