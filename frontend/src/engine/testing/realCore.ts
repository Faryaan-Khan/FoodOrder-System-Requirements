/// <reference types="node" />
import type { FosCore } from '../contract';

/**
 * Loads the real fos-engine package in Node for contract tests: from
 * FOS_ENGINE_PKG if set, otherwise from backend/crates/fos-engine/pkg once
 * `npm run wasm` has built it. Returns null when there is no build, so the
 * suite still runs on the test double alone.
 */
export async function loadRealCore(): Promise<FosCore | null> {
  const { existsSync } = await import('node:fs');
  const { readFile } = await import('node:fs/promises');
  const { join, resolve } = await import('node:path');
  const { fileURLToPath, pathToFileURL } = await import('node:url');
  const fromEnv = process.env.FOS_ENGINE_PKG;
  const dir = fromEnv ?? resolve(fileURLToPath(import.meta.url), '../../../../../backend/crates/fos-engine/pkg');
  if (!existsSync(join(dir, 'fos_engine_bg.wasm'))) {
    if (fromEnv) throw new Error(`FOS_ENGINE_PKG is set but ${dir} has no fos_engine_bg.wasm`);
    return null;
  }
  try {
    const pkg = (await import(/* @vite-ignore */ pathToFileURL(join(dir, 'fos_engine.js')).href)) as FosCore & {
      initSync(input: { module: BufferSource }): unknown;
    };
    pkg.initSync({ module: await readFile(join(dir, 'fos_engine_bg.wasm')) });
    return pkg;
  } catch (error) {
    throw new Error(`FOS_ENGINE_PKG is set but fos-engine could not load: ${String(error)}`);
  }
}
