// End-to-end check of the WebAssembly package from JavaScript.
//
// Build a Node copy first, then run this file:
//   wasm-pack build crates/fos-engine --target nodejs --out-dir pkg-node
//   node crates/fos-engine/tests/smoke.mjs crates/fos-engine/pkg-node
//
// It calls the exported functions and checks the result shapes the front end
// relies on.

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const pkgDir = path.resolve(process.argv[2] ?? 'crates/fos-engine/pkg-node');
const engine = createRequire(import.meta.url)(path.join(pkgDir, 'fos_engine.js'));

// Formatting.
assert.equal(engine.format_myr(1290), 'RM 12.90');

console.log('fos-engine smoke test passed');
