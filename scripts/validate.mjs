import { readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

const base = process.cwd();
const required = [
  "package.json",
  "astro.config.mjs",
  "src/layouts/BaseLayout.astro",
  "src/pages/index.astro",
  "src/pages/impressum.astro",
  "src/pages/datenschutz.astro",
];

const missing = required.filter((file) => !existsSync(join(base, file)));
const salons = await readdir(join(base, "salons"), { withFileTypes: true });
const salonDirs = salons.filter((entry) => entry.isDirectory()).map((entry) => entry.name);

if (missing.length) {
  console.error(`Missing required files:\n- ${missing.join("\n- ")}`);
  process.exit(1);
}
if (!salonDirs.length) {
  console.error("No salon configurations found.");
  process.exit(1);
}

console.log(`Validated ${required.length} required files and ${salonDirs.length} salon config(s): ${salonDirs.join(", ")}`);
