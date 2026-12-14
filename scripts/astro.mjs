import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

const [command, ...args] = process.argv.slice(2);
if (!["dev", "build", "preview"].includes(command)) {
  console.error("Usage: node scripts/astro.mjs <dev|build|preview> [--salon=<slug>]");
  process.exit(1);
}

// Local secrets (for example INSTAGRAM_ACCESS_TOKEN). Real environment variables win over .env.
if (existsSync(".env")) process.loadEnvFile(".env");

const salonArg = args.find((arg) => arg.startsWith("--salon="));
const salon = salonArg?.slice("--salon=".length) || process.env.SALON || "be-nails";

if (!/^[a-z0-9][a-z0-9-]*$/.test(salon) || !existsSync(`salons/${salon}/config.ts`)) {
  console.error(`Unknown salon "${salon}". Expected salons/<slug>/config.ts.`);
  process.exit(1);
}

// astro.config.mjs and load-salon.ts read SALON; each salon builds into dist/<slug>.
process.env.SALON = salon;

const child = spawn(
  process.execPath,
  ["node_modules/astro/bin/astro.mjs", command, ...args.filter((arg) => !arg.startsWith("--salon="))],
  { stdio: "inherit", env: process.env },
);

child.on("exit", (code) => process.exit(code ?? 1));
