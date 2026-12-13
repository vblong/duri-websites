// Lazy loaders: only the asset of the selected salon is imported, so other
// customers' files are never emitted into this salon's build.
const loaders = import.meta.glob<string>("/salons/*/assets/**/*", {
  query: "?url",
  import: "default",
});

export async function resolveSalonAsset(
  slug: string,
  file: string | undefined,
): Promise<string | undefined> {
  if (!file) return undefined;
  const loader = loaders[`/salons/${slug}/assets/${file}`];
  if (!loader) {
    throw new Error(`Asset "${file}" not found in salons/${slug}/assets/.`);
  }
  return loader();
}
