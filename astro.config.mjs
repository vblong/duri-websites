import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  output: "static",
  outDir: `./dist/${process.env.SALON || "be-nails"}`,
  vite: {
    plugins: [tailwindcss()],
  },
});
