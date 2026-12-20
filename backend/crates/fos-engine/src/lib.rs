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

use fos_core::{
    EngineError, EngineResult, ErrorCode, Sen, Timestamp, auth, cart, catalogue, menu, order,
    payment, pricing, settings,
};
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

/// `allowed_actions(order, actor, now): OrderAction[]` (FR12, FR14, FR19).
#[wasm_bindgen]
pub fn allowed_actions(order: JsValue, actor: JsValue, now: &str) -> Result<JsValue, JsError> {
    plain((|| {
        Ok(order::allowed_actions(
            &arg(order, "order")?,
            &arg(actor, "actor")?,
            time(now)?,
        ))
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

/// `anonymise_order(order): Order` (NFR05).
#[wasm_bindgen]
pub fn anonymise_order(order: JsValue) -> Result<JsValue, JsError> {
    plain((|| Ok(order::anonymise_order(&arg(order, "order")?)))())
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

/* ------------------------------------------------------ Options and cart */

/// `validate_option_selection(item, option_ids): CoreResult<null>` (FR13).
#[wasm_bindgen]
pub fn validate_option_selection(item: JsValue, option_ids: JsValue) -> JsValue {
    wrap((|| {
        let ids: Vec<String> = arg(option_ids, "option_ids")?;
        menu::validate_option_selection(&arg(item, "item")?, &ids)
    })())
}

/// `price_line(item, option_ids, quantity): CoreResult<Sen>` (FR13).
#[wasm_bindgen]
pub fn price_line(item: JsValue, option_ids: JsValue, quantity: JsValue) -> JsValue {
    wrap((|| {
        let ids: Vec<String> = arg(option_ids, "option_ids")?;
        menu::price_line(&arg(item, "item")?, &ids, arg(quantity, "quantity")?)
    })())
}

/// `cart_add(cart, menu, input, new_line_id, now): CoreResult<Cart>` (FR04, FR13).
#[wasm_bindgen]
pub fn cart_add(
    cart: JsValue,
    menu: JsValue,
    input: JsValue,
    new_line_id: &str,
    now: &str,
) -> JsValue {
    wrap((|| {
        cart::cart_add(
            &arg(cart, "cart")?,
            &arg(menu, "menu")?,
            &arg(input, "input")?,
            new_line_id,
            time(now)?,
        )
    })())
}

/// `cart_set_quantity(cart, line_id, quantity, now): CoreResult<Cart>` (FR08).
#[wasm_bindgen]
pub fn cart_set_quantity(cart: JsValue, line_id: &str, quantity: JsValue, now: &str) -> JsValue {
    wrap((|| {
        cart::cart_set_quantity(
            &arg(cart, "cart")?,
            line_id,
            arg(quantity, "quantity")?,
            time(now)?,
        )
    })())
}

/// `cart_set_note(cart, line_id, note, now): CoreResult<Cart>` (FR08).
#[wasm_bindgen]
pub fn cart_set_note(cart: JsValue, line_id: &str, note: Option<String>, now: &str) -> JsValue {
    wrap((|| {
        cart::cart_set_note(&arg(cart, "cart")?, line_id, note.as_deref(), time(now)?)
    })())
}

/// `cart_remove(cart, line_id, now): CoreResult<Cart>` (FR08).
#[wasm_bindgen]
pub fn cart_remove(cart: JsValue, line_id: &str, now: &str) -> JsValue {
    wrap((|| {
        cart::cart_remove(&arg(cart, "cart")?, line_id, time(now)?)
    })())
}

/// `cart_clear(now): Cart` (FR08).
#[wasm_bindgen]
pub fn cart_clear(now: &str) -> Result<JsValue, JsError> {
    plain(time(now).map(cart::cart_clear))
}

/// `sanitize_cart(raw, now): Cart` (NFR06). Anything invalid becomes an empty
/// cart instead of an error.
#[wasm_bindgen]
pub fn sanitize_cart(raw: JsValue, now: &str) -> Result<JsValue, JsError> {
    plain((|| {
        let now = time(now)?;
        let parsed: Option<cart::Cart> = serde_wasm_bindgen::from_value(raw).ok();
        Ok(cart::sanitize_parsed_cart(parsed, now))
    })())
}

/// `price_cart(cart, menu | null, settings, signed_in, has_address, now): CartPricing` (FR05).
#[wasm_bindgen]
pub fn price_cart(
    cart: JsValue,
    menu: JsValue,
    settings: JsValue,
    signed_in: bool,
    has_address: bool,
    now: &str,
) -> Result<JsValue, JsError> {
    plain((|| {
        let menu: Option<menu::Menu> = opt_arg(menu, "menu")?;
        Ok(pricing::price_cart(
            &arg(cart, "cart")?,
            menu.as_ref(),
            &arg(settings, "settings")?,
            signed_in,
            has_address,
            time(now)?,
        ))
    })())
}

/* --------------------------------------------------------------- Orders */

/// `place_order(input): CoreResult<Transitioned>` (FR05, FR09).
#[wasm_bindgen]
pub fn place_order(input: JsValue) -> JsValue {
    wrap((|| order::place_order(&arg(input, "input")?))())
}

/// `transition(order, action, actor, stall, settings, now, options?): CoreResult<Transitioned>`
/// (FR06, FR12, FR14, FR15).
#[wasm_bindgen]
pub fn transition(
    order: JsValue,
    action: JsValue,
    actor: JsValue,
    stall: JsValue,
    settings: JsValue,
    now: &str,
    options: JsValue,
) -> JsValue {
    wrap((|| {
        let options: order::TransitionOptions = opt_arg(options, "options")?.unwrap_or_default();
        order::transition(
            &arg(order, "order")?,
            arg(action, "action")?,
            &arg(actor, "actor")?,
            &arg(stall, "stall")?,
            &arg(settings, "settings")?,
            time(now)?,
            &options,
        )
    })())
}

/// `due_delivery_steps(order, now): TransitionAction[]` (FR06).
#[wasm_bindgen]
pub fn due_delivery_steps(order: JsValue, now: &str) -> Result<JsValue, JsError> {
    plain((|| {
        Ok(order::due_delivery_steps(&arg(order, "order")?, time(now)?))
    })())
}

/// `eta_minutes(status, stall, settings): number` (FR06, FR17).
#[wasm_bindgen]
pub fn eta_minutes(status: JsValue, stall: JsValue, settings: JsValue) -> Result<JsValue, JsError> {
    plain((|| {
        Ok(order::eta_minutes(
            arg(status, "status")?,
            &arg(stall, "stall")?,
            &arg(settings, "settings")?,
        ))
    })())
}

/// `rate(order, stall, stars, actor, now): CoreResult<{ order, stall, event }>` (FR19).
#[wasm_bindgen]
pub fn rate(order: JsValue, stall: JsValue, stars: JsValue, actor: JsValue, now: &str) -> JsValue {
    wrap((|| {
        order::rate(
            &arg(order, "order")?,
            &arg(stall, "stall")?,
            arg(stars, "stars")?,
            &arg(actor, "actor")?,
            time(now)?,
        )
    })())
}

/// `reorder(order, menu, cart, new_line_ids, now): ReorderResult` (FR10).
#[wasm_bindgen]
pub fn reorder(
    order: JsValue,
    menu: JsValue,
    cart: JsValue,
    new_line_ids: JsValue,
    now: &str,
) -> Result<JsValue, JsError> {
    plain((|| {
        let ids: Vec<String> = arg(new_line_ids, "new_line_ids")?;
        Ok(order::reorder(
            &arg(order, "order")?,
            &arg(menu, "menu")?,
            &arg(cart, "cart")?,
            &ids,
            time(now)?,
        ))
    })())
}

/* ----------------------------------------------------------- Management */

/// `validate_menu_item(input): CoreResult<null>` (FR16).
#[wasm_bindgen]
pub fn validate_menu_item(input: JsValue) -> JsValue {
    wrap((|| menu::validate_menu_item(&arg(input, "input")?))())
}

/// `ids_needed_for_item(input): number` (FR16).
#[wasm_bindgen]
pub fn ids_needed_for_item(input: JsValue) -> Result<JsValue, JsError> {
    plain((|| Ok(menu::ids_needed_for_item(&arg(input, "input")?)))())
}

/// `build_menu_item(input, stall_id, id_pool, existing | null): CoreResult<MenuItem>` (FR16).
#[wasm_bindgen]
pub fn build_menu_item(
    input: JsValue,
    stall_id: &str,
    id_pool: JsValue,
    existing: JsValue,
) -> JsValue {
    wrap((|| {
        let pool: Vec<String> = arg(id_pool, "id_pool")?;
        let existing: Option<menu::MenuItem> = opt_arg(existing, "existing")?;
        menu::build_menu_item(&arg(input, "input")?, stall_id, &pool, existing.as_ref())
    })())
}

/// `validate_stall_settings(input): CoreResult<null>` (FR17).
#[wasm_bindgen]
pub fn validate_stall_settings(input: JsValue) -> JsValue {
    wrap((|| {
        settings::validate_stall_settings(&arg(input, "input")?)
    })())
}

/// `validate_platform_settings(input): CoreResult<null>` (FR05).
#[wasm_bindgen]
pub fn validate_platform_settings(input: JsValue) -> JsValue {
    wrap((|| {
        settings::validate_platform_settings(&arg(input, "input")?)
    })())
}

/* -------------------------------------------------- Payment and formatting */

/// `luhn_valid(card_number): boolean` (FR09).
#[wasm_bindgen]
#[must_use]
pub fn luhn_valid(card_number: &str) -> bool {
    payment::luhn_valid(card_number)
}

/// `card_expiry_valid(month, year, now): boolean` (FR09). An unreadable `now`
/// counts as expired.
#[wasm_bindgen]
#[must_use]
pub fn card_expiry_valid(month: u32, year: u32, now: &str) -> bool {
    now.parse()
        .is_ok_and(|now| payment::card_expiry_valid(month, year, now))
}

/// `format_myr(sen): string`, for example `"RM 12.90"` (NFR10).
#[wasm_bindgen]
pub fn format_myr(sen: JsValue) -> Result<String, JsError> {
    let amount: Sen = arg(sen, "sen").map_err(|e| JsError::new(&e.message))?;
    Ok(fos_core::format_myr(amount))
}
