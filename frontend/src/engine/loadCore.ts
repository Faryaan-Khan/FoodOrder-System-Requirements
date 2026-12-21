import type { FosCore } from './contract';

/**
 * Loads the Rust core (`fos-engine`, built by wasm-pack into
 * backend/crates/fos-engine/pkg). The glob keeps the build working before the
 * package exists: it then resolves to nothing and starting the engine fails
 * with a clear message instead of breaking every build.
 */
const packages = import.meta.glob<{ default: (input?: unknown) => Promise<unknown> } & Partial<FosCore>>(
  '../../../backend/crates/fos-engine/pkg/fos_engine.js',
);

export async function loadCore(): Promise<FosCore> {
  const load = Object.values(packages)[0];
  if (!load) throw new Error('The order engine core (fos-engine) has not been built. Run `npm run wasm` first.');
  const pkg = await load();
  await pkg.default();
  return pkg as unknown as FosCore;
}

const manifests = import.meta.glob<string>('../../../backend/crates/fos-engine/pkg/package.json', {
  eager: true,
  import: 'version',
});

/** The fos-engine package version from wasm-pack's manifest, or null before it is built. */
export function coreVersion(): string | null {
  return Object.values(manifests)[0] ?? null;
}

export function coreIsBuilt(): boolean {
  return Object.keys(packages).length > 0;
}
