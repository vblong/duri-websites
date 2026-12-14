import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

const salon = process.env.SALON || "be-nails";
if (!/^[a-z0-9][a-z0-9-]*$/.test(salon)) throw new Error(`Invalid salon "${salon}"`);

export default defineConfig({
  output: "static",
  outDir: `./dist/${salon}`,
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      // "@salon" points at the selected salon only, so other customers' config and
      // assets are never bundled into this build.
      alias: { "@salon": fileURLToPath(new URL(`./salons/${salon}`, import.meta.url)) },
    },
  },
});
