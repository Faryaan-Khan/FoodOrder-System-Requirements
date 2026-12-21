// Builds the Rust core (backend/crates/fos-engine) to WebAssembly with
// wasm-pack, if the crate is present. Skips quietly before the backend lands,
// so the front end still builds on its own.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const backend = resolve(dirname(fileURLToPath(import.meta.url)), '../../backend');
const crate = resolve(backend, 'crates/fos-engine');

if (!existsSync(resolve(crate, 'Cargo.toml'))) {
  console.log('fos-engine crate not found; skipping the WebAssembly build.');
  process.exit(0);
}

execFileSync('wasm-pack', ['build', 'crates/fos-engine', '--release', '--target', 'web', '--out-dir', 'pkg'], {
  cwd: backend,
  stdio: 'inherit',
});
