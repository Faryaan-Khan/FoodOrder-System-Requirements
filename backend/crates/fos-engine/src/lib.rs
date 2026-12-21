//! `fos-engine`: the WebAssembly build of `fos-core`.
//!
//! Exports the `FosCore` interface from `docs/design/api/engine-api.ts`, with
//! the same function names and argument order. Arguments and results are
//! plain JSON-compatible values.
//!
//! - Functions that can fail return `{ ok: true, value }` or
//!   `{ ok: false, error }` and never throw. Input that does not match the
//!   contract types comes back as a `validation_failed` error.
//! - Functions that cannot fail return their value directly. They throw only
//!   when the host passes data that does not match the contract types, which
//!   is a bug in the host, not something a person can cause.
//! - Every time is an ISO 8601 UTC string; nothing reads the clock.

// Exports take owned values because wasm-bindgen hands them over that way.
#![allow(clippy::must_use_candidate, clippy::needless_pass_by_value)]

use fos_core::{EngineError, EngineResult, ErrorCode, Sen};
use serde::de::DeserializeOwned;
use wasm_bindgen::prelude::*;

/* ------------------------------------------------------------- Plumbing */

fn bad_input(name: &str, detail: &str) -> EngineError {
    EngineError::new(
        ErrorCode::ValidationFailed,
        format!("The engine was given an invalid {name}."),
    )
    .with_fields(vec![fos_core::FieldError::new(name, detail)])
}

/// Reads an argument into its contract type.
fn arg<T: DeserializeOwned>(value: JsValue, name: &str) -> EngineResult<T> {
    serde_wasm_bindgen::from_value(value).map_err(|e| bad_input(name, &e.to_string()))
}

/* ----------------------------------------------------------- Formatting */

/// `format_myr(sen): string`, for example `"RM 12.90"` (NFR10).
#[wasm_bindgen]
pub fn format_myr(sen: JsValue) -> Result<String, JsError> {
    let amount: Sen = arg(sen, "sen").map_err(|e| JsError::new(&e.message))?;
    Ok(fos_core::format_myr(amount))
}
