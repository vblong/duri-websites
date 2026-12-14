// "@salon" is a build-time alias for salons/<selected slug> (see astro.config.mjs), so only the
// selected salon's assets are bundled. Types are checked against the Be Nails folder (tsconfig paths).
const loaders = import.meta.glob<string>("@salon/assets/**/*", {
  query: "?url",
  import: "default",
});

export async function resolveSalonAsset(file: string | undefined): Promise<string | undefined> {
  if (!file) return undefined;
  const match = Object.entries(loaders).find(([path]) => path.endsWith(`/assets/${file}`));
  if (!match) {
    throw new Error(`Asset "${file}" not found in the selected salon's assets/ folder.`);
  }
  return match[1]();
}
