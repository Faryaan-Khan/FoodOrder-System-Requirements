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

use fos_core::{EngineError, EngineResult, ErrorCode, Sen, Timestamp, auth, catalogue, menu};
use serde::{Serialize, de::DeserializeOwned};
use serde_wasm_bindgen::Serializer;
use wasm_bindgen::prelude::*;

/* ------------------------------------------------------------- Plumbing */

/// Serialises with JSON semantics: maps become objects, `None` becomes `null`.
fn to_js<T: Serialize>(value: &T) -> JsValue {
    value
        .serialize(&Serializer::json_compatible())
        .unwrap_or_else(|e| JsValue::from_str(&format!("serialisation failed: {e}")))
}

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

/// Reads an optional argument; `undefined` and `null` give `None`.
fn opt_arg<T: DeserializeOwned>(value: JsValue, name: &str) -> EngineResult<Option<T>> {
    if value.is_undefined() || value.is_null() {
        Ok(None)
    } else {
        arg(value, name).map(Some)
    }
}

fn time(now: &str) -> EngineResult<Timestamp> {
    now.parse()
        .map_err(|e: fos_core::time::BadTimestamp| bad_input("now", &e.to_string()))
}

#[derive(Serialize)]
#[serde(untagged)]
enum CoreResult<T: Serialize> {
    Ok { ok: bool, value: T },
    Err { ok: bool, error: EngineError },
}

/// Wraps a fallible result as `{ ok, value }` or `{ ok, error }`.
fn wrap<T: Serialize>(result: EngineResult<T>) -> JsValue {
    match result {
        Ok(value) => to_js(&CoreResult::Ok { ok: true, value }),
        Err(error) => to_js(&CoreResult::<()>::Err { ok: false, error }),
    }
}

/// For infallible functions: unwraps or throws on host bugs.
fn plain<T: Serialize>(result: EngineResult<T>) -> Result<JsValue, JsError> {
    result
        .map(|v| to_js(&v))
        .map_err(|e| JsError::new(&e.message))
}

/* ---------------------------------------------------------- Permissions */

/// `authorize(actor, action, resource): CoreResult<null>` (NFR12).
#[wasm_bindgen]
pub fn authorize(actor: JsValue, action: JsValue, resource: JsValue) -> JsValue {
    wrap((|| {
        auth::authorize(
            &arg(actor, "actor")?,
            arg(action, "action")?,
            &arg(resource, "resource")?,
        )
    })())
}

/* ------------------------------------------------------------- Accounts */

/// `validate_registration(input): CoreResult<null>` (FR01).
#[wasm_bindgen]
pub fn validate_registration(input: JsValue) -> JsValue {
    wrap((|| auth::validate_registration(&arg(input, "input")?))())
}

/// `validate_centre_setup(input, has_admin): CoreResult<null>` (FR21).
#[wasm_bindgen]
pub fn validate_centre_setup(input: JsValue, has_admin: bool) -> JsValue {
    wrap((|| {
        auth::validate_centre_setup(&arg(input, "input")?, has_admin)
    })())
}

/// `can_load_sample(has_admin, has_stalls): CoreResult<null>` (FR21).
#[wasm_bindgen]
pub fn can_load_sample(has_admin: bool, has_stalls: bool) -> JsValue {
    wrap(auth::can_load_sample(has_admin, has_stalls))
}

/// `can_remove_sample(actor, sample_loaded): CoreResult<null>` (FR21).
#[wasm_bindgen]
pub fn can_remove_sample(actor: JsValue, sample_loaded: bool) -> JsValue {
    wrap((|| {
        auth::can_remove_sample(&arg(actor, "actor")?, sample_loaded)
    })())
}

/// `validate_password_change(new_password, same_as_current): CoreResult<null>` (FR18, FR20).
#[wasm_bindgen]
pub fn validate_password_change(new_password: &str, same_as_current: bool) -> JsValue {
    wrap(auth::validate_password_change(
        new_password,
        same_as_current,
    ))
}

/// `validate_address(input): CoreResult<null>` (FR11).
#[wasm_bindgen]
pub fn validate_address(input: JsValue) -> JsValue {
    wrap((|| auth::validate_address(&arg(input, "input")?))())
}

/// `next_default_address(remaining, created_order): Id | null` (FR11).
#[wasm_bindgen]
pub fn next_default_address(
    remaining: JsValue,
    created_order: JsValue,
) -> Result<JsValue, JsError> {
    plain((|| {
        let remaining: Vec<auth::Address> = arg(remaining, "remaining")?;
        let created: Vec<String> = arg(created_order, "created_order")?;
        Ok(auth::next_default_address(&remaining, &created))
    })())
}

/* ------------------------------------------------------------ Catalogue */

/// `open_state(stall, now): OpenState` (FR02, FR17).
#[wasm_bindgen]
pub fn open_state(stall: JsValue, now: &str) -> Result<JsValue, JsError> {
    plain((|| {
        Ok(catalogue::open_state(&arg(stall, "stall")?, time(now)?))
    })())
}

/// `stall_summary(stall, items, settings, now): StallSummary` (FR02, FR05, FR07).
#[wasm_bindgen]
pub fn stall_summary(
    stall: JsValue,
    items: JsValue,
    settings: JsValue,
    now: &str,
) -> Result<JsValue, JsError> {
    plain((|| {
        let items: Vec<menu::MenuItem> = arg(items, "items")?;
        Ok(catalogue::stall_summary(
            &arg(stall, "stall")?,
            &items,
            &arg(settings, "settings")?,
            time(now)?,
        ))
    })())
}

/// `rank_stalls(summaries): StallSummary[]` (FR02).
#[wasm_bindgen]
pub fn rank_stalls(summaries: JsValue) -> Result<JsValue, JsError> {
    plain((|| {
        Ok(catalogue::rank_stalls(arg(summaries, "summaries")?))
    })())
}

/// `search_catalogue(summaries, menus, query): StallSummary[]` (FR07).
#[wasm_bindgen]
pub fn search_catalogue(
    summaries: JsValue,
    menus: JsValue,
    query: JsValue,
) -> Result<JsValue, JsError> {
    plain((|| {
        let menus: Vec<menu::Menu> = arg(menus, "menus")?;
        let query = opt_arg(query, "query")?.unwrap_or_default();
        Ok(catalogue::search_catalogue(
            arg(summaries, "summaries")?,
            &menus,
            &query,
        ))
    })())
}

/* ----------------------------------------------------------- Formatting */

/// `format_myr(sen): string`, for example `"RM 12.90"` (NFR10).
#[wasm_bindgen]
pub fn format_myr(sen: JsValue) -> Result<String, JsError> {
    let amount: Sen = arg(sen, "sen").map_err(|e| JsError::new(&e.message))?;
    Ok(fos_core::format_myr(amount))
}
