/**
 * The port the engine host calls: pure functions from the Rust core
 * (`fos-core`, WASM package `fos-engine`). The exact signatures are the
 * `FosCore` interface in docs/design/api/engine-api.ts; Rust and TypeScript
 * both build to it. The host does the I/O around these calls and holds no
 * business rules of its own.
 */
export type { ActorContext, CoreResult, FosCore, TransitionActor } from './contract';
